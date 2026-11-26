import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { Request, Response } from 'express';
import dotenv from 'dotenv';
import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  ilike,
  inArray,
  lte,
  or,
} from 'drizzle-orm';
import { db } from './src/db/index.ts';
import {
  adminLogs,
  areas,
  categories,
  cities,
  complaints,
  favourites,
  inquiries,
  notifications,
  properties,
  propertyImages,
  systemSettings,
  users,
  visitRequests,
} from './src/db/schema.ts';
import { ensureSeeded, getSettingValue } from './src/db/seed.ts';
import {
  AuthRequest,
  OWNER_ADMIN_EMAIL,
  optionalAuth,
  requireAuth,
  requireRole,
} from './src/middleware/auth.ts';

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const uploadsDir = path.resolve(process.cwd(), 'public', 'uploads');
fs.mkdirSync(uploadsDir, { recursive: true });

app.use(express.json({ limit: '30mb' }));
app.use('/uploads', express.static(uploadsDir));

// Simple in-memory sliding-window rate limiter for mutation routes
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function rateLimit(maxHits: number, windowMs: number) {
  return (req: Request, res: Response, next: express.NextFunction) => {
    const key = `${req.ip || 'local'}:${req.path}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key);
    if (!bucket || now > bucket.resetAt) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }
    if (bucket.count >= maxHits) {
      return res.status(429).json({
        error: 'Too many requests. Please wait a moment and try again.',
      });
    }
    bucket.count += 1;
    next();
  };
}

function isSafeImageUrl(url: string): boolean {
  const trimmed = url.trim();
  return (
    trimmed.startsWith('/uploads/') ||
    trimmed.startsWith('/src/assets/images/') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://')
  );
}

async function hydrateProperties(propRows: Array<typeof properties.$inferSelect>, currentUserId?: number) {
  if (propRows.length === 0) return [];
  const propIds = propRows.map((p) => p.id);
  const ownerIds = Array.from(new Set(propRows.map((p) => p.ownerId)));
  const catIds = Array.from(new Set(propRows.map((p) => p.categoryId)));
  const cityIds = Array.from(new Set(propRows.map((p) => p.cityId)));
  const areaIds = Array.from(
    new Set(propRows.map((p) => p.areaId).filter((id): id is number => id !== null))
  );

  const [imgRows, ownerRows, catRows, cityRows, areaRows, favRows] =
    await Promise.all([
      db
        .select()
        .from(propertyImages)
        .where(inArray(propertyImages.propertyId, propIds))
        .orderBy(asc(propertyImages.sortOrder), asc(propertyImages.id)),
      db.select().from(users).where(inArray(users.id, ownerIds)),
      db.select().from(categories).where(inArray(categories.id, catIds)),
      db.select().from(cities).where(inArray(cities.id, cityIds)),
      areaIds.length > 0
        ? db.select().from(areas).where(inArray(areas.id, areaIds))
        : Promise.resolve([]),
      currentUserId
        ? db
            .select()
            .from(favourites)
            .where(
              and(
                eq(favourites.userId, currentUserId),
                inArray(favourites.propertyId, propIds)
              )
            )
        : Promise.resolve([]),
    ]);

  const imgsByProp = new Map<number, typeof imgRows>();
  for (const img of imgRows) {
    const list = imgsByProp.get(img.propertyId) || [];
    list.push(img);
    imgsByProp.set(img.propertyId, list);
  }
  const ownerMap = new Map(ownerRows.map((u) => [u.id, u]));
  const catMap = new Map(catRows.map((c) => [c.id, c]));
  const cityMap = new Map(cityRows.map((c) => [c.id, c]));
  const areaMap = new Map(areaRows.map((a) => [a.id, a]));
  const favSet = new Set(favRows.map((f) => f.propertyId));

  return propRows.map((p) => {
    const owner = ownerMap.get(p.ownerId);
    const cat = catMap.get(p.categoryId);
    const city = cityMap.get(p.cityId);
    const area = p.areaId ? areaMap.get(p.areaId) : undefined;
    return {
      ...p,
      images: imgsByProp.get(p.id) || [],
      categoryName: cat?.name || 'House',
      categorySlug: cat?.slug || 'house',
      cityName: city?.name || 'Lahore',
      areaName: area?.name || '',
      isFavourited: favSet.has(p.id),
      owner: owner
        ? {
            id: owner.id,
            name: owner.name,
            phone: owner.phone,
            whatsapp: owner.whatsapp,
            avatarUrl: owner.avatarUrl,
            sellerVerified: owner.sellerVerified,
            city: owner.city,
          }
        : null,
    };
  });
}

async function createNotification(params: {
  userId: number;
  category: string;
  title: string;
  message: string;
  relatedPropertyId?: number | null;
}) {
  await db.insert(notifications).values({
    userId: params.userId,
    category: params.category,
    title: params.title,
    message: params.message,
    relatedPropertyId: params.relatedPropertyId ?? null,
    readStatus: false,
  });
}

// Bootstrap: metadata, taxonomy, settings, and optional current user
app.get('/api/bootstrap', optionalAuth, async (req: AuthRequest, res: Response) => {
  try {
    await ensureSeeded();
    const [cityList, areaList, categoryList, settingsList] = await Promise.all([
      db.select().from(cities).where(eq(cities.active, true)).orderBy(asc(cities.name)),
      db.select().from(areas).where(eq(areas.active, true)).orderBy(asc(areas.name)),
      db.select().from(categories).where(eq(categories.active, true)).orderBy(asc(categories.id)),
      db.select().from(systemSettings),
    ]);

    const settingsMap: Record<string, string> = {};
    for (const s of settingsList) {
      settingsMap[s.key] = s.value;
    }

    let unreadCount = 0;
    let favouriteIds: number[] = [];
    if (req.appUser) {
      const [unreadRow, favRows] = await Promise.all([
        db
          .select({ value: count() })
          .from(notifications)
          .where(
            and(
              eq(notifications.userId, req.appUser.id),
              eq(notifications.readStatus, false)
            )
          ),
        db
          .select({ propertyId: favourites.propertyId })
          .from(favourites)
          .where(eq(favourites.userId, req.appUser.id)),
      ]);
      unreadCount = Number(unreadRow[0]?.value ?? 0);
      favouriteIds = favRows.map((f) => f.propertyId);
    }

    res.json({
      cities: cityList,
      areas: areaList,
      categories: categoryList,
      settings: settingsMap,
      user: req.appUser
        ? {
            ...req.appUser,
            canAccessAdmin:
              req.appUser.role === 'admin' ||
              req.appUser.email.toLowerCase() === OWNER_ADMIN_EMAIL,
          }
        : null,
      unreadNotifications: unreadCount,
      favouriteIds,
    });
  } catch (err) {
    console.error('Bootstrap error:', err);
    res.status(500).json({ error: 'Failed to load application data' });
  }
});

// Auth session sync
app.post('/api/auth/session', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    await ensureSeeded();
    const user = req.appUser!;
    res.json({
      user: {
        ...user,
        canAccessAdmin:
          user.role === 'admin' ||
          user.email.toLowerCase() === OWNER_ADMIN_EMAIL,
      },
    });
  } catch (err) {
    console.error('Session sync error:', err);
    res.status(500).json({ error: 'Failed to sync session' });
  }
});

// Switch active role (buyer/seller for all users, admin only for authorized owner email or existing admins)
app.post('/api/users/me/role', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const requestedRole = String(req.body?.role || '').toLowerCase();
    if (!['buyer', 'seller', 'admin'].includes(requestedRole)) {
      return res.status(400).json({ error: 'Invalid role selection' });
    }
    const user = req.appUser!;
    if (
      requestedRole === 'admin' &&
      user.role !== 'admin' &&
      user.email.toLowerCase() !== OWNER_ADMIN_EMAIL
    ) {
      return res.status(403).json({
        error: 'Admin workspace is restricted to authorized administrators.',
      });
    }

    const [updated] = await db
      .update(users)
      .set({ role: requestedRole })
      .where(eq(users.id, user.id))
      .returning();

    res.json({
      user: {
        ...updated,
        canAccessAdmin:
          updated.role === 'admin' ||
          updated.email.toLowerCase() === OWNER_ADMIN_EMAIL,
      },
    });
  } catch (err) {
    console.error('Role update error:', err);
    res.status(500).json({ error: 'Failed to update role' });
  }
});

// Update user profile & phone verification
app.patch('/api/users/me/profile', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = req.appUser!;
    const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 80) : user.name;
    const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim().slice(0, 30) : user.phone;
    const whatsapp = typeof req.body?.whatsapp === 'string' ? req.body.whatsapp.trim().slice(0, 30) : user.whatsapp;
    const city = typeof req.body?.city === 'string' ? req.body.city.trim().slice(0, 60) : user.city;
    const bio = typeof req.body?.bio === 'string' ? req.body.bio.trim().slice(0, 400) : user.bio;
    const verifyPhone = Boolean(req.body?.verifyPhone);

    if (!name) {
      return res.status(400).json({ error: 'Full name is required' });
    }

    const [updated] = await db
      .update(users)
      .set({
        name,
        phone,
        whatsapp: whatsapp || phone.replace(/[^0-9]/g, ''),
        city,
        bio,
        phoneVerified: verifyPhone && phone.length >= 7 ? true : user.phoneVerified,
      })
      .where(eq(users.id, user.id))
      .returning();

    if (verifyPhone && !user.phoneVerified && phone.length >= 7) {
      await createNotification({
        userId: user.id,
        category: 'system',
        title: 'Phone Verified',
        message: `Your phone number ${phone} has been verified on Rent House.`,
      });
    }

    res.json({
      user: {
        ...updated,
        canAccessAdmin:
          updated.role === 'admin' ||
          updated.email.toLowerCase() === OWNER_ADMIN_EMAIL,
      },
    });
  } catch (err) {
    console.error('Profile update error:', err);
    res.status(500).json({ error: 'Failed to update profile' });
  }
});

// Upload property images (base64 -> validated local storage with path confinement)
app.post(
  '/api/uploads',
  requireAuth,
  rateLimit(20, 60_000),
  async (req: AuthRequest, res: Response) => {
    try {
      const items = req.body?.images;
      if (!Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ error: 'No images provided' });
      }
      if (items.length > 20) {
        return res.status(400).json({ error: 'Maximum 20 images allowed per upload' });
      }

      const savedUrls: string[] = [];
      for (const item of items) {
        const dataUrl = String(item?.dataUrl || '');
        const match = dataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
        if (!match) {
          return res.status(400).json({
            error: 'Unsupported image format. Only JPEG, PNG, and WebP images are allowed.',
          });
        }
        const mime = match[1];
        const buffer = Buffer.from(match[2], 'base64');
        if (buffer.byteLength > 5 * 1024 * 1024) {
          return res.status(400).json({ error: 'Each image must be 5 MB or smaller.' });
        }

        const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
        const filename = `${crypto.randomUUID()}.${ext}`;
        const targetPath = path.resolve(uploadsDir, filename);
        if (!targetPath.startsWith(uploadsDir + path.sep)) {
          return res.status(400).json({ error: 'Invalid upload path' });
        }
        await fs.promises.writeFile(targetPath, buffer);
        savedUrls.push(`/uploads/${filename}`);
      }

      res.json({ urls: savedUrls });
    } catch (err) {
      console.error('Upload error:', err);
      res.status(500).json({ error: 'Failed to process image uploads' });
    }
  }
);

// Public property search & filtering
app.get('/api/properties', optionalAuth, async (req: AuthRequest, res: Response) => {
  try {
    await ensureSeeded();
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const cityId = req.query.cityId ? Number(req.query.cityId) : null;
    const areaId = req.query.areaId ? Number(req.query.areaId) : null;
    const categoryId = req.query.categoryId ? Number(req.query.categoryId) : null;
    const minRent = req.query.minRent ? Number(req.query.minRent) : null;
    const maxRent = req.query.maxRent ? Number(req.query.maxRent) : null;
    const bedrooms = req.query.bedrooms ? Number(req.query.bedrooms) : null;
    const bathrooms = req.query.bathrooms ? Number(req.query.bathrooms) : null;
    const furnishing = typeof req.query.furnishing === 'string' ? req.query.furnishing.trim() : '';
    const facilitiesParam = typeof req.query.facilities === 'string' ? req.query.facilities.trim() : '';
    const sort = typeof req.query.sort === 'string' ? req.query.sort : 'newest';
    const featuredOnly = req.query.featured === 'true';

    const conditions = [
      eq(properties.status, 'approved'),
      eq(properties.availability, 'available'),
    ];

    if (cityId && !Number.isNaN(cityId)) conditions.push(eq(properties.cityId, cityId));
    if (areaId && !Number.isNaN(areaId)) conditions.push(eq(properties.areaId, areaId));
    if (categoryId && !Number.isNaN(categoryId)) conditions.push(eq(properties.categoryId, categoryId));
    if (minRent !== null && !Number.isNaN(minRent)) conditions.push(gte(properties.monthlyRent, minRent));
    if (maxRent !== null && !Number.isNaN(maxRent) && maxRent > 0) conditions.push(lte(properties.monthlyRent, maxRent));
    if (bedrooms !== null && !Number.isNaN(bedrooms) && bedrooms > 0) conditions.push(gte(properties.bedrooms, bedrooms));
    if (bathrooms !== null && !Number.isNaN(bathrooms) && bathrooms > 0) conditions.push(gte(properties.bathrooms, bathrooms));
    if (furnishing && furnishing !== 'All') conditions.push(eq(properties.furnishing, furnishing));
    if (featuredOnly) conditions.push(eq(properties.featured, true));
    if (q) {
      const pattern = `%${q}%`;
      conditions.push(
        or(
          ilike(properties.title, pattern),
          ilike(properties.description, pattern),
          ilike(properties.address, pattern)
        )!
      );
    }

    const orderByClause =
      sort === 'rent_asc'
        ? asc(properties.monthlyRent)
        : sort === 'rent_desc'
          ? desc(properties.monthlyRent)
          : sort === 'popular'
            ? desc(properties.viewsCount)
            : desc(properties.createdAt);

    const rows = await db
      .select()
      .from(properties)
      .where(and(...conditions))
      .orderBy(orderByClause);

    let hydrated = await hydrateProperties(rows, req.appUser?.id);

    if (facilitiesParam) {
      const wanted = facilitiesParam
        .split(',')
        .map((f) => f.trim().toLowerCase())
        .filter(Boolean);
      if (wanted.length > 0) {
        hydrated = hydrated.filter((p) => {
          const have = (p.facilities || []).map((f) => f.toLowerCase());
          return wanted.every((w) => have.includes(w));
        });
      }
    }

    res.json({ properties: hydrated });
  } catch (err) {
    console.error('Property search error:', err);
    res.status(500).json({ error: 'Failed to search properties' });
  }
});

// Single property details
app.get('/api/properties/:id', optionalAuth, async (req: AuthRequest, res: Response) => {
  try {
    await ensureSeeded();
    const id = Number(req.params.id);
    if (Number.isNaN(id)) {
      return res.status(400).json({ error: 'Invalid property ID' });
    }

    const rows = await db.select().from(properties).where(eq(properties.id, id));
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Property not found' });
    }

    const prop = rows[0];
    const isOwnerOrAdmin =
      req.appUser &&
      (req.appUser.id === prop.ownerId || req.appUser.role === 'admin');
    if (prop.status !== 'approved' && !isOwnerOrAdmin) {
      return res.status(404).json({ error: 'Property is not publicly available' });
    }

    await db
      .update(properties)
      .set({ viewsCount: prop.viewsCount + 1 })
      .where(eq(properties.id, id));

    const [hydrated] = await hydrateProperties(
      [{ ...prop, viewsCount: prop.viewsCount + 1 }],
      req.appUser?.id
    );
    res.json({ property: hydrated });
  } catch (err) {
    console.error('Property detail error:', err);
    res.status(500).json({ error: 'Failed to load property details' });
  }
});

// Seller: list own properties
app.get('/api/seller/properties', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const rows = await db
      .select()
      .from(properties)
      .where(eq(properties.ownerId, req.appUser!.id))
      .orderBy(desc(properties.createdAt));

    const hydrated = await hydrateProperties(rows, req.appUser!.id);
    res.json({ properties: hydrated });
  } catch (err) {
    console.error('Seller properties error:', err);
    res.status(500).json({ error: 'Failed to load your listings' });
  }
});

// Seller: create property (10-20 image validation + transactional insert)
app.post(
  '/api/seller/properties',
  requireAuth,
  rateLimit(15, 60_000),
  async (req: AuthRequest, res: Response) => {
    try {
      const user = req.appUser!;
      if (user.role === 'buyer') {
        return res.status(403).json({
          error: 'Switch your account role to Seller to publish property listings.',
        });
      }

      const minImages = Number(await getSettingValue('min_property_images', '10'));
      const maxImages = Number(await getSettingValue('max_property_images', '20'));
      const requireApproval =
        (await getSettingValue('require_admin_approval', 'true')) === 'true';

      const {
        title,
        description,
        monthlyRent,
        securityDeposit,
        categoryId,
        cityId,
        areaId,
        bedrooms,
        bathrooms,
        areaSqft,
        furnishing,
        facilities,
        address,
        latitude,
        longitude,
        imageUrls,
      } = req.body || {};

      if (!title || String(title).trim().length < 5) {
        return res.status(400).json({ error: 'Property title must be at least 5 characters.' });
      }
      if (!description || String(description).trim().length < 20) {
        return res.status(400).json({ error: 'Description must be at least 20 characters.' });
      }
      if (!address || String(address).trim().length < 5) {
        return res.status(400).json({ error: 'Complete property address is required.' });
      }
      const rentNum = Number(monthlyRent);
      if (Number.isNaN(rentNum) || rentNum < 1000) {
        return res.status(400).json({ error: 'Monthly rent must be at least PKR 1,000.' });
      }

      const validUrls = Array.isArray(imageUrls)
        ? imageUrls.map((u) => String(u)).filter(isSafeImageUrl)
        : [];
      if (validUrls.length < minImages || validUrls.length > maxImages) {
        return res.status(400).json({
          error: `Please attach between ${minImages} and ${maxImages} property photos (currently ${validUrls.length}).`,
        });
      }

      const initialStatus = requireApproval ? 'pending' : 'approved';

      const created = await db.transaction(async (tx) => {
        const [prop] = await tx
          .insert(properties)
          .values({
            ownerId: user.id,
            categoryId: Number(categoryId),
            cityId: Number(cityId),
            areaId: areaId ? Number(areaId) : null,
            title: String(title).trim().slice(0, 140),
            description: String(description).trim().slice(0, 2000),
            monthlyRent: rentNum,
            securityDeposit: Math.max(0, Number(securityDeposit) || 0),
            bedrooms: Math.max(1, Number(bedrooms) || 1),
            bathrooms: Math.max(1, Number(bathrooms) || 1),
            areaSqft: Math.max(100, Number(areaSqft) || 1000),
            furnishing: String(furnishing || 'Unfurnished'),
            facilities: Array.isArray(facilities)
              ? facilities.map((f) => String(f)).slice(0, 20)
              : [],
            address: String(address).trim().slice(0, 250),
            latitude: String(latitude || '31.4697'),
            longitude: String(longitude || '74.2728'),
            status: initialStatus,
            availability: 'available',
          })
          .returning();

        await tx.insert(propertyImages).values(
          validUrls.map((url, idx) => ({
            propertyId: prop.id,
            imageUrl: url,
            sortOrder: idx,
          }))
        );

        return prop;
      });

      await createNotification({
        userId: user.id,
        category: 'system',
        title: requireApproval ? 'Listing Submitted for Review' : 'Listing Published',
        message: requireApproval
          ? `"${created.title}" is pending administrator review.`
          : `"${created.title}" is now live on Rent House.`,
        relatedPropertyId: created.id,
      });

      const [hydrated] = await hydrateProperties([created], user.id);
      res.status(201).json({ property: hydrated });
    } catch (err) {
      console.error('Create property error:', err);
      res.status(500).json({ error: 'Failed to submit property listing' });
    }
  }
);

// Seller: update own property or availability, or resubmit rejected listing
app.patch('/api/seller/properties/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const id = Number(req.params.id);
    if (Number.isNaN(id)) return res.status(400).json({ error: 'Invalid property ID' });

    const existing = await db.select().from(properties).where(eq(properties.id, id));
    if (existing.length === 0) return res.status(404).json({ error: 'Property not found' });

    const prop = existing[0];
    if (prop.ownerId !== req.appUser!.id && req.appUser!.role !== 'admin') {
      return res.status(403).json({ error: 'You do not own this property listing.' });
    }

    const body = req.body || {};
    const updates: Partial<typeof properties.$inferInsert> = {
      updatedAt: new Date(),
    };

    if (typeof body.title === 'string' && body.title.trim().length >= 5) {
      updates.title = body.title.trim().slice(0, 140);
    }
    if (typeof body.description === 'string' && body.description.trim().length >= 20) {
      updates.description = body.description.trim().slice(0, 2000);
    }
    if (body.monthlyRent !== undefined && Number(body.monthlyRent) >= 1000) {
      updates.monthlyRent = Number(body.monthlyRent);
    }
    if (body.securityDeposit !== undefined) {
      updates.securityDeposit = Math.max(0, Number(body.securityDeposit) || 0);
    }
    if (body.bedrooms !== undefined) updates.bedrooms = Math.max(1, Number(body.bedrooms));
    if (body.bathrooms !== undefined) updates.bathrooms = Math.max(1, Number(body.bathrooms));
    if (body.areaSqft !== undefined) updates.areaSqft = Math.max(100, Number(body.areaSqft));
    if (typeof body.furnishing === 'string') updates.furnishing = body.furnishing;
    if (Array.isArray(body.facilities)) updates.facilities = body.facilities.map(String);
    if (typeof body.address === 'string' && body.address.trim()) updates.address = body.address.trim();
    if (body.categoryId) updates.categoryId = Number(body.categoryId);
    if (body.cityId) updates.cityId = Number(body.cityId);
    if (body.areaId !== undefined) updates.areaId = body.areaId ? Number(body.areaId) : null;
    if (body.availability === 'available' || body.availability === 'rented') {
      updates.availability = body.availability;
    }

    if (body.resubmit === true || prop.status === 'rejected') {
      updates.status = 'pending';
      updates.rejectionReason = '';
    }

    const updated = await db.transaction(async (tx) => {
      const [row] = await tx
        .update(properties)
        .set(updates)
        .where(eq(properties.id, id))
        .returning();

      if (Array.isArray(body.imageUrls)) {
        const minImages = Number(await getSettingValue('min_property_images', '10'));
        const maxImages = Number(await getSettingValue('max_property_images', '20'));
        const validUrls: string[] = body.imageUrls.map(String).filter(isSafeImageUrl);
        if (validUrls.length < minImages || validUrls.length > maxImages) {
          throw new Error(`Please provide between ${minImages} and ${maxImages} photos.`);
        }
        await tx.delete(propertyImages).where(eq(propertyImages.propertyId, id));
        await tx.insert(propertyImages).values(
          validUrls.map((url: string, idx: number) => ({
            propertyId: id,
            imageUrl: url,
            sortOrder: idx,
          }))
        );
      }
      return row;
    });

    if (updates.availability && updates.availability !== prop.availability) {
      await createNotification({
        userId: prop.ownerId,
        category: 'system',
        title: 'Property Status Updated',
        message: `"${updated.title}" marked as ${updated.availability}.`,
        relatedPropertyId: id,
      });
    }

    const [hydrated] = await hydrateProperties([updated], req.appUser!.id);
    res.json({ property: hydrated });
  } catch (err: any) {
    console.error('Update property error:', err);
    res.status(400).json({ error: err?.message || 'Failed to update property' });
  }
});

// Seller: delete property
app.delete('/api/seller/properties/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const id = Number(req.params.id);
    if (Number.isNaN(id)) return res.status(400).json({ error: 'Invalid property ID' });

    const existing = await db.select().from(properties).where(eq(properties.id, id));
    if (existing.length === 0) return res.status(404).json({ error: 'Property not found' });

    if (existing[0].ownerId !== req.appUser!.id && req.appUser!.role !== 'admin') {
      return res.status(403).json({ error: 'Not authorized to delete this listing' });
    }

    await db.delete(properties).where(eq(properties.id, id));
    res.json({ deleted: true });
  } catch (err) {
    console.error('Delete property error:', err);
    res.status(500).json({ error: 'Failed to delete property' });
  }
});

// Buyer: Favourites
app.get('/api/favourites', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const favRows = await db
      .select()
      .from(favourites)
      .where(eq(favourites.userId, req.appUser!.id))
      .orderBy(desc(favourites.createdAt));

    if (favRows.length === 0) return res.json({ properties: [] });

    const propIds = favRows.map((f) => f.propertyId);
    const propRows = await db
      .select()
      .from(properties)
      .where(inArray(properties.id, propIds));

    const hydrated = await hydrateProperties(propRows, req.appUser!.id);
    res.json({ properties: hydrated });
  } catch (err) {
    console.error('Favourites error:', err);
    res.status(500).json({ error: 'Failed to load favourites' });
  }
});

app.post('/api/favourites/:propertyId', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const propertyId = Number(req.params.propertyId);
    if (Number.isNaN(propertyId)) return res.status(400).json({ error: 'Invalid property ID' });

    const existing = await db
      .select()
      .from(favourites)
      .where(
        and(
          eq(favourites.userId, req.appUser!.id),
          eq(favourites.propertyId, propertyId)
        )
      );

    if (existing.length === 0) {
      await db.insert(favourites).values({
        userId: req.appUser!.id,
        propertyId,
      });
    }
    res.json({ favourited: true });
  } catch (err) {
    console.error('Add favourite error:', err);
    res.status(500).json({ error: 'Failed to save favourite' });
  }
});

app.delete('/api/favourites/:propertyId', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const propertyId = Number(req.params.propertyId);
    if (Number.isNaN(propertyId)) return res.status(400).json({ error: 'Invalid property ID' });

    await db
      .delete(favourites)
      .where(
        and(
          eq(favourites.userId, req.appUser!.id),
          eq(favourites.propertyId, propertyId)
        )
      );
    res.json({ favourited: false });
  } catch (err) {
    console.error('Remove favourite error:', err);
    res.status(500).json({ error: 'Failed to remove favourite' });
  }
});

// Inquiries & Visit Requests
app.get('/api/inquiries', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.appUser!.id;
    const rows = await db
      .select()
      .from(inquiries)
      .where(or(eq(inquiries.buyerId, userId), eq(inquiries.sellerId, userId)))
      .orderBy(desc(inquiries.createdAt));

    if (rows.length === 0) return res.json({ inquiries: [] });

    const propIds = Array.from(new Set(rows.map((r) => r.propertyId)));
    const userIds = Array.from(
      new Set(rows.flatMap((r) => [r.buyerId, r.sellerId]))
    );
    const [propRows, userRows] = await Promise.all([
      db.select().from(properties).where(inArray(properties.id, propIds)),
      db.select().from(users).where(inArray(users.id, userIds)),
    ]);

    const propMap = new Map(propRows.map((p) => [p.id, p]));
    const userMap = new Map(userRows.map((u) => [u.id, u]));

    res.json({
      inquiries: rows.map((r) => ({
        ...r,
        propertyTitle: propMap.get(r.propertyId)?.title || 'Property',
        propertyRent: propMap.get(r.propertyId)?.monthlyRent || 0,
        buyerName: userMap.get(r.buyerId)?.name || 'Tenant',
        buyerEmail: userMap.get(r.buyerId)?.email || '',
        sellerName: userMap.get(r.sellerId)?.name || 'Landlord',
        sellerPhone: userMap.get(r.sellerId)?.phone || '',
        direction: r.sellerId === userId ? 'received' : 'sent',
      })),
    });
  } catch (err) {
    console.error('Inquiries load error:', err);
    res.status(500).json({ error: 'Failed to load inquiries' });
  }
});

app.post(
  '/api/inquiries',
  requireAuth,
  rateLimit(20, 60_000),
  async (req: AuthRequest, res: Response) => {
    try {
      const propertyId = Number(req.body?.propertyId);
      const message = String(req.body?.message || '').trim();
      const phone = String(req.body?.phone || req.appUser!.phone || '').trim();

      if (Number.isNaN(propertyId) || message.length < 5) {
        return res.status(400).json({ error: 'Please provide a valid inquiry message.' });
      }

      const propRows = await db.select().from(properties).where(eq(properties.id, propertyId));
      if (propRows.length === 0) return res.status(404).json({ error: 'Property not found' });
      const prop = propRows[0];

      const [created] = await db
        .insert(inquiries)
        .values({
          buyerId: req.appUser!.id,
          propertyId,
          sellerId: prop.ownerId,
          message: message.slice(0, 1000),
          phone: phone.slice(0, 30),
          status: 'pending',
        })
        .returning();

      await createNotification({
        userId: prop.ownerId,
        category: 'inquiry',
        title: 'New Inquiry',
        message: `${req.appUser!.name} inquired about "${prop.title}".`,
        relatedPropertyId: prop.id,
      });

      res.status(201).json({ inquiry: created });
    } catch (err) {
      console.error('Create inquiry error:', err);
      res.status(500).json({ error: 'Failed to send inquiry' });
    }
  }
);

app.patch('/api/inquiries/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const id = Number(req.params.id);
    if (Number.isNaN(id)) return res.status(400).json({ error: 'Invalid inquiry ID' });

    const existing = await db.select().from(inquiries).where(eq(inquiries.id, id));
    if (existing.length === 0) return res.status(404).json({ error: 'Inquiry not found' });
    const row = existing[0];

    if (row.sellerId !== req.appUser!.id && req.appUser!.role !== 'admin') {
      return res.status(403).json({ error: 'Only the property landlord can respond.' });
    }

    const status = ['pending', 'responded', 'closed'].includes(req.body?.status)
      ? req.body.status
      : 'responded';
    const sellerReply = typeof req.body?.sellerReply === 'string'
      ? req.body.sellerReply.trim().slice(0, 1000)
      : row.sellerReply;

    const [updated] = await db
      .update(inquiries)
      .set({ status, sellerReply, updatedAt: new Date() })
      .where(eq(inquiries.id, id))
      .returning();

    await createNotification({
      userId: row.buyerId,
      category: 'inquiry',
      title: 'Landlord Responded',
      message: sellerReply
        ? `Reply to your inquiry: "${sellerReply.slice(0, 80)}"`
        : `Your inquiry status changed to ${status}.`,
      relatedPropertyId: row.propertyId,
    });

    res.json({ inquiry: updated });
  } catch (err) {
    console.error('Update inquiry error:', err);
    res.status(500).json({ error: 'Failed to update inquiry' });
  }
});

app.get('/api/visits', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.appUser!.id;
    const rows = await db
      .select()
      .from(visitRequests)
      .where(or(eq(visitRequests.buyerId, userId), eq(visitRequests.sellerId, userId)))
      .orderBy(desc(visitRequests.createdAt));

    if (rows.length === 0) return res.json({ visits: [] });

    const propIds = Array.from(new Set(rows.map((r) => r.propertyId)));
    const userIds = Array.from(new Set(rows.flatMap((r) => [r.buyerId, r.sellerId])));
    const [propRows, userRows] = await Promise.all([
      db.select().from(properties).where(inArray(properties.id, propIds)),
      db.select().from(users).where(inArray(users.id, userIds)),
    ]);

    const propMap = new Map(propRows.map((p) => [p.id, p]));
    const userMap = new Map(userRows.map((u) => [u.id, u]));

    res.json({
      visits: rows.map((r) => ({
        ...r,
        propertyTitle: propMap.get(r.propertyId)?.title || 'Property',
        propertyAddress: propMap.get(r.propertyId)?.address || '',
        buyerName: userMap.get(r.buyerId)?.name || 'Tenant',
        buyerPhone: userMap.get(r.buyerId)?.phone || '',
        sellerName: userMap.get(r.sellerId)?.name || 'Landlord',
        direction: r.sellerId === userId ? 'received' : 'sent',
      })),
    });
  } catch (err) {
    console.error('Visits load error:', err);
    res.status(500).json({ error: 'Failed to load visit requests' });
  }
});

app.post(
  '/api/visits',
  requireAuth,
  rateLimit(15, 60_000),
  async (req: AuthRequest, res: Response) => {
    try {
      const propertyId = Number(req.body?.propertyId);
      const visitDate = String(req.body?.visitDate || '').trim();
      const visitTime = String(req.body?.visitTime || '').trim();
      const notes = String(req.body?.notes || '').trim();

      if (Number.isNaN(propertyId) || !visitDate || !visitTime) {
        return res.status(400).json({ error: 'Property, visit date, and time are required.' });
      }

      const propRows = await db.select().from(properties).where(eq(properties.id, propertyId));
      if (propRows.length === 0) return res.status(404).json({ error: 'Property not found' });
      const prop = propRows[0];

      const [created] = await db
        .insert(visitRequests)
        .values({
          buyerId: req.appUser!.id,
          propertyId,
          sellerId: prop.ownerId,
          visitDate: visitDate.slice(0, 20),
          visitTime: visitTime.slice(0, 20),
          notes: notes.slice(0, 500),
          status: 'pending',
        })
        .returning();

      await createNotification({
        userId: prop.ownerId,
        category: 'visit',
        title: 'Visit Request',
        message: `${req.appUser!.name} requested a visit for "${prop.title}" on ${visitDate} at ${visitTime}.`,
        relatedPropertyId: prop.id,
      });

      res.status(201).json({ visit: created });
    } catch (err) {
      console.error('Create visit error:', err);
      res.status(500).json({ error: 'Failed to request visit' });
    }
  }
);

app.patch('/api/visits/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const id = Number(req.params.id);
    if (Number.isNaN(id)) return res.status(400).json({ error: 'Invalid visit ID' });

    const existing = await db.select().from(visitRequests).where(eq(visitRequests.id, id));
    if (existing.length === 0) return res.status(404).json({ error: 'Visit request not found' });
    const row = existing[0];

    if (row.sellerId !== req.appUser!.id && req.appUser!.role !== 'admin') {
      return res.status(403).json({ error: 'Only the property landlord can manage this visit.' });
    }

    const status = ['pending', 'confirmed', 'declined', 'rescheduled'].includes(req.body?.status)
      ? req.body.status
      : 'confirmed';

    const [updated] = await db
      .update(visitRequests)
      .set({
        status,
        proposedDate: typeof req.body?.proposedDate === 'string' ? req.body.proposedDate.trim() : row.proposedDate,
        proposedTime: typeof req.body?.proposedTime === 'string' ? req.body.proposedTime.trim() : row.proposedTime,
        sellerNote: typeof req.body?.sellerNote === 'string' ? req.body.sellerNote.trim().slice(0, 500) : row.sellerNote,
        updatedAt: new Date(),
      })
      .where(eq(visitRequests.id, id))
      .returning();

    await createNotification({
      userId: row.buyerId,
      category: 'visit',
      title: `Visit ${status === 'confirmed' ? 'Confirmed' : status === 'rescheduled' ? 'Rescheduled' : 'Updated'}`,
      message:
        status === 'rescheduled' && updated.proposedDate
          ? `Landlord proposed ${updated.proposedDate} at ${updated.proposedTime}.`
          : `Your property visit request was marked as ${status}.`,
      relatedPropertyId: row.propertyId,
    });

    res.json({ visit: updated });
  } catch (err) {
    console.error('Update visit error:', err);
    res.status(500).json({ error: 'Failed to update visit' });
  }
});

// Report / Complaint submission
app.post(
  '/api/complaints',
  requireAuth,
  rateLimit(10, 60_000),
  async (req: AuthRequest, res: Response) => {
    try {
      const propertyId = Number(req.body?.propertyId);
      const reason = String(req.body?.reason || '').trim();
      const details = String(req.body?.details || '').trim();

      if (Number.isNaN(propertyId) || reason.length < 3) {
        return res.status(400).json({ error: 'Property and complaint reason are required.' });
      }

      const [created] = await db
        .insert(complaints)
        .values({
          reporterId: req.appUser!.id,
          propertyId,
          reason: reason.slice(0, 120),
          details: details.slice(0, 1000),
          status: 'open',
        })
        .returning();

      // Notify admins
      const admins = await db.select().from(users).where(eq(users.role, 'admin'));
      for (const admin of admins) {
        await createNotification({
          userId: admin.id,
          category: 'system',
          title: 'Complaint Reported',
          message: `Listing #${propertyId} reported for "${reason}".`,
          relatedPropertyId: propertyId,
        });
      }

      res.status(201).json({ complaint: created });
    } catch (err) {
      console.error('Create complaint error:', err);
      res.status(500).json({ error: 'Failed to submit report' });
    }
  }
);

// Notifications
app.get('/api/notifications', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const rows = await db
      .select()
      .from(notifications)
      .where(eq(notifications.userId, req.appUser!.id))
      .orderBy(desc(notifications.createdAt));

    res.json({ notifications: rows });
  } catch (err) {
    console.error('Notifications error:', err);
    res.status(500).json({ error: 'Failed to load notifications' });
  }
});

app.patch('/api/notifications/:id/read', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const id = Number(req.params.id);
    if (Number.isNaN(id)) return res.status(400).json({ error: 'Invalid notification ID' });

    await db
      .update(notifications)
      .set({ readStatus: true })
      .where(and(eq(notifications.id, id), eq(notifications.userId, req.appUser!.id)));

    res.json({ ok: true });
  } catch (err) {
    console.error('Read notification error:', err);
    res.status(500).json({ error: 'Failed to mark notification read' });
  }
});

app.post('/api/notifications/read-all', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    await db
      .update(notifications)
      .set({ readStatus: true })
      .where(eq(notifications.userId, req.appUser!.id));
    res.json({ ok: true });
  } catch (err) {
    console.error('Read all notifications error:', err);
    res.status(500).json({ error: 'Failed to mark notifications read' });
  }
});

// Admin Module Routes
app.get(
  '/api/admin/overview',
  requireAuth,
  requireRole('admin'),
  async (_req: AuthRequest, res: Response) => {
    try {
      const [
        allUsers,
        allProps,
        allComplaints,
        allCats,
        allCities,
        allAreas,
        logs,
        settingsRows,
        inqCountRow,
        visitCountRow,
      ] = await Promise.all([
        db.select().from(users).orderBy(desc(users.createdAt)),
        db.select().from(properties).orderBy(desc(properties.createdAt)),
        db.select().from(complaints).orderBy(desc(complaints.createdAt)),
        db.select().from(categories).orderBy(asc(categories.id)),
        db.select().from(cities).orderBy(asc(cities.name)),
        db.select().from(areas).orderBy(asc(areas.name)),
        db.select().from(adminLogs).orderBy(desc(adminLogs.createdAt)).limit(50),
        db.select().from(systemSettings),
        db.select({ value: count() }).from(inquiries),
        db.select({ value: count() }).from(visitRequests),
      ]);

      const hydratedProps = await hydrateProperties(allProps);
      const userMap = new Map(allUsers.map((u) => [u.id, u]));
      const propMap = new Map(allProps.map((p) => [p.id, p]));

      const settingsMap: Record<string, string> = {};
      for (const s of settingsRows) settingsMap[s.key] = s.value;

      res.json({
        stats: {
          totalUsers: allUsers.length,
          totalProperties: allProps.length,
          pendingProperties: allProps.filter((p) => p.status === 'pending').length,
          approvedProperties: allProps.filter((p) => p.status === 'approved').length,
          openComplaints: allComplaints.filter((c) => c.status === 'open').length,
          totalInquiries: Number(inqCountRow[0]?.value ?? 0),
          totalVisits: Number(visitCountRow[0]?.value ?? 0),
        },
        users: allUsers,
        properties: hydratedProps,
        complaints: allComplaints.map((c) => ({
          ...c,
          reporterName: userMap.get(c.reporterId)?.name || 'User',
          propertyTitle: propMap.get(c.propertyId)?.title || `Listing #${c.propertyId}`,
        })),
        categories: allCats,
        cities: allCities,
        areas: allAreas,
        logs: logs.map((l) => ({
          ...l,
          adminName: userMap.get(l.adminId)?.name || 'Admin',
        })),
        settings: settingsMap,
      });
    } catch (err) {
      console.error('Admin overview error:', err);
      res.status(500).json({ error: 'Failed to load admin overview' });
    }
  }
);

app.patch(
  '/api/admin/properties/:id/moderate',
  requireAuth,
  requireRole('admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const id = Number(req.params.id);
      if (Number.isNaN(id)) return res.status(400).json({ error: 'Invalid property ID' });

      const existing = await db.select().from(properties).where(eq(properties.id, id));
      if (existing.length === 0) return res.status(404).json({ error: 'Property not found' });
      const prop = existing[0];

      const action = String(req.body?.action || '');
      const reason = String(req.body?.reason || '').trim();

      let nextStatus = prop.status;
      let nextFeatured = prop.featured;
      let rejectionReason = prop.rejectionReason;
      let notifTitle = '';
      let notifMsg = '';

      if (action === 'approve') {
        nextStatus = 'approved';
        rejectionReason = '';
        notifTitle = 'Property Approved';
        notifMsg = `Your listing "${prop.title}" has been approved and is now live.`;
      } else if (action === 'reject') {
        if (!reason) {
          return res.status(400).json({ error: 'Please provide a rejection reason for the seller.' });
        }
        nextStatus = 'rejected';
        rejectionReason = reason;
        notifTitle = 'Property Rejected';
        notifMsg = `"${prop.title}" needs updates: ${reason}`;
      } else if (action === 'suspend') {
        nextStatus = 'suspended';
        rejectionReason = reason || 'Suspended by moderation team';
        notifTitle = 'Property Suspended';
        notifMsg = `"${prop.title}" was suspended: ${rejectionReason}`;
      } else if (action === 'feature') {
        nextFeatured = !prop.featured;
      } else {
        return res.status(400).json({ error: 'Invalid moderation action' });
      }

      const [updated] = await db
        .update(properties)
        .set({
          status: nextStatus,
          featured: nextFeatured,
          rejectionReason,
          updatedAt: new Date(),
        })
        .where(eq(properties.id, id))
        .returning();

      await db.insert(adminLogs).values({
        adminId: req.appUser!.id,
        action: `PROPERTY_${action.toUpperCase()}`,
        targetType: 'property',
        targetId: id,
        details: reason || `${prop.title} -> ${nextStatus}`,
      });

      if (notifTitle) {
        await createNotification({
          userId: prop.ownerId,
          category: 'system',
          title: notifTitle,
          message: notifMsg,
          relatedPropertyId: id,
        });
      }

      res.json({ property: updated });
    } catch (err) {
      console.error('Moderate property error:', err);
      res.status(500).json({ error: 'Failed to moderate property' });
    }
  }
);

app.delete(
  '/api/admin/properties/:id',
  requireAuth,
  requireRole('admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const id = Number(req.params.id);
      if (Number.isNaN(id)) return res.status(400).json({ error: 'Invalid property ID' });

      const existing = await db.select().from(properties).where(eq(properties.id, id));
      if (existing.length === 0) return res.status(404).json({ error: 'Property not found' });

      await db.delete(properties).where(eq(properties.id, id));
      await db.insert(adminLogs).values({
        adminId: req.appUser!.id,
        action: 'PROPERTY_DELETED',
        targetType: 'property',
        targetId: id,
        details: `Deleted listing "${existing[0].title}"`,
      });
      res.json({ deleted: true });
    } catch (err) {
      console.error('Admin delete property error:', err);
      res.status(500).json({ error: 'Failed to delete property' });
    }
  }
);

app.patch(
  '/api/admin/users/:id',
  requireAuth,
  requireRole('admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const id = Number(req.params.id);
      if (Number.isNaN(id)) return res.status(400).json({ error: 'Invalid user ID' });

      const existing = await db.select().from(users).where(eq(users.id, id));
      if (existing.length === 0) return res.status(404).json({ error: 'User not found' });

      const target = existing[0];
      const updates: Partial<typeof users.$inferInsert> = {};
      if (req.body?.status === 'active' || req.body?.status === 'suspended') {
        updates.status = req.body.status;
      }
      if (typeof req.body?.sellerVerified === 'boolean') {
        updates.sellerVerified = req.body.sellerVerified;
      }
      if (['buyer', 'seller', 'admin'].includes(req.body?.role)) {
        updates.role = req.body.role;
      }

      const [updated] = await db
        .update(users)
        .set(updates)
        .where(eq(users.id, id))
        .returning();

      await db.insert(adminLogs).values({
        adminId: req.appUser!.id,
        action: 'USER_UPDATED',
        targetType: 'user',
        targetId: id,
        details: `Updated ${target.email}: ${JSON.stringify(updates)}`,
      });

      if (typeof req.body?.sellerVerified === 'boolean' && req.body.sellerVerified) {
        await createNotification({
          userId: id,
          category: 'system',
          title: 'Landlord Verified',
          message: 'Your landlord account has been verified by Rent House.',
        });
      }

      res.json({ user: updated });
    } catch (err) {
      console.error('Admin user update error:', err);
      res.status(500).json({ error: 'Failed to update user' });
    }
  }
);

app.patch(
  '/api/admin/complaints/:id',
  requireAuth,
  requireRole('admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const id = Number(req.params.id);
      if (Number.isNaN(id)) return res.status(400).json({ error: 'Invalid complaint ID' });

      const existing = await db.select().from(complaints).where(eq(complaints.id, id));
      if (existing.length === 0) return res.status(404).json({ error: 'Complaint not found' });

      const status = ['open', 'investigating', 'resolved', 'dismissed'].includes(req.body?.status)
        ? req.body.status
        : 'resolved';
      const adminNotes = typeof req.body?.adminNotes === 'string'
        ? req.body.adminNotes.trim().slice(0, 500)
        : existing[0].adminNotes;

      const [updated] = await db
        .update(complaints)
        .set({ status, adminNotes, updatedAt: new Date() })
        .where(eq(complaints.id, id))
        .returning();

      if (req.body?.suspendProperty === true) {
        await db
          .update(properties)
          .set({
            status: 'suspended',
            rejectionReason: adminNotes || 'Suspended following complaint review',
            updatedAt: new Date(),
          })
          .where(eq(properties.id, existing[0].propertyId));
      }

      await db.insert(adminLogs).values({
        adminId: req.appUser!.id,
        action: 'COMPLAINT_UPDATED',
        targetType: 'complaint',
        targetId: id,
        details: `Complaint #${id} marked ${status}`,
      });

      res.json({ complaint: updated });
    } catch (err) {
      console.error('Admin complaint error:', err);
      res.status(500).json({ error: 'Failed to update complaint' });
    }
  }
);

app.post(
  '/api/admin/categories',
  requireAuth,
  requireRole('admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const name = String(req.body?.name || '').trim();
      if (!name) return res.status(400).json({ error: 'Category name is required' });
      const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      const [created] = await db
        .insert(categories)
        .values({ name, slug, icon: String(req.body?.icon || 'home'), active: true })
        .returning();

      await db.insert(adminLogs).values({
        adminId: req.appUser!.id,
        action: 'CATEGORY_CREATED',
        targetType: 'category',
        targetId: created.id,
        details: `Added category "${name}"`,
      });
      res.status(201).json({ category: created });
    } catch (err) {
      console.error('Add category error:', err);
      res.status(400).json({ error: 'Category already exists or invalid' });
    }
  }
);

app.post(
  '/api/admin/cities',
  requireAuth,
  requireRole('admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const name = String(req.body?.name || '').trim();
      if (!name) return res.status(400).json({ error: 'City name is required' });
      const [created] = await db.insert(cities).values({ name, active: true }).returning();
      await db.insert(adminLogs).values({
        adminId: req.appUser!.id,
        action: 'CITY_CREATED',
        targetType: 'city',
        targetId: created.id,
        details: `Added city "${name}"`,
      });
      res.status(201).json({ city: created });
    } catch (err) {
      console.error('Add city error:', err);
      res.status(400).json({ error: 'City already exists or invalid' });
    }
  }
);

app.post(
  '/api/admin/areas',
  requireAuth,
  requireRole('admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const cityId = Number(req.body?.cityId);
      const name = String(req.body?.name || '').trim();
      if (Number.isNaN(cityId) || !name) {
        return res.status(400).json({ error: 'City and area name are required' });
      }
      const [created] = await db
        .insert(areas)
        .values({ cityId, name, active: true })
        .returning();
      await db.insert(adminLogs).values({
        adminId: req.appUser!.id,
        action: 'AREA_CREATED',
        targetType: 'area',
        targetId: created.id,
        details: `Added area "${name}"`,
      });
      res.status(201).json({ area: created });
    } catch (err) {
      console.error('Add area error:', err);
      res.status(400).json({ error: 'Failed to create area' });
    }
  }
);

app.patch(
  '/api/admin/settings',
  requireAuth,
  requireRole('admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const updates = req.body?.settings;
      if (!updates || typeof updates !== 'object') {
        return res.status(400).json({ error: 'Invalid settings payload' });
      }

      for (const [key, value] of Object.entries(updates)) {
        const val = String(value);
        await db
          .insert(systemSettings)
          .values({ key, value: val, updatedAt: new Date() })
          .onConflictDoUpdate({
            target: systemSettings.key,
            set: { value: val, updatedAt: new Date() },
          });
      }

      if (typeof req.body?.broadcastTitle === 'string' && req.body.broadcastTitle.trim()) {
        const allUsers = await db.select().from(users);
        for (const u of allUsers) {
          await createNotification({
            userId: u.id,
            category: 'system',
            title: req.body.broadcastTitle.trim(),
            message: String(req.body.broadcastMessage || '').trim(),
          });
        }
      }

      await db.insert(adminLogs).values({
        adminId: req.appUser!.id,
        action: 'SETTINGS_UPDATED',
        targetType: 'system',
        targetId: null,
        details: 'Updated platform configuration settings',
      });

      res.json({ ok: true });
    } catch (err) {
      console.error('Admin settings error:', err);
      res.status(500).json({ error: 'Failed to update settings' });
    }
  }
);

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Rent House server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
