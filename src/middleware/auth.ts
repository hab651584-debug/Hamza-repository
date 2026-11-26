import { Request, Response, NextFunction } from 'express';
import { DecodedIdToken } from 'firebase-admin/auth';
import { eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { users } from '../db/schema.ts';

export const OWNER_ADMIN_EMAIL = (
  process.env.ADMIN_EMAIL || 'hab651584@gmail.com'
).toLowerCase();

export type AppUserRecord = typeof users.$inferSelect;

export interface AuthRequest extends Request {
  firebaseUser?: DecodedIdToken;
  appUser?: AppUserRecord;
}

export async function syncFirebaseUser(decoded: DecodedIdToken): Promise<AppUserRecord> {
  const email = (decoded.email || '').toLowerCase();
  const displayName = decoded.name || email.split('@')[0] || 'Rent House User';
  const avatarUrl = decoded.picture || '';
  const isDefaultAdmin = email === OWNER_ADMIN_EMAIL;

  const existing = await db
    .select()
    .from(users)
    .where(eq(users.uid, decoded.uid));

  if (existing.length > 0) {
    const [updated] = await db
      .update(users)
      .set({
        email: email || existing[0].email,
        avatarUrl: avatarUrl || existing[0].avatarUrl,
        emailVerified: Boolean(decoded.email_verified ?? true),
      })
      .where(eq(users.uid, decoded.uid))
      .returning();
    return updated;
  }

  const [created] = await db
    .insert(users)
    .values({
      uid: decoded.uid,
      name: displayName,
      email: email || `${decoded.uid}@renthouse.local`,
      avatarUrl,
      role: isDefaultAdmin ? 'admin' : 'buyer',
      sellerVerified: isDefaultAdmin,
      emailVerified: Boolean(decoded.email_verified ?? true),
      status: 'active',
    })
    .onConflictDoUpdate({
      target: users.uid,
      set: {
        email: email || `${decoded.uid}@renthouse.local`,
        avatarUrl,
      },
    })
    .returning();

  return created;
}

export const optionalAuth = async (
  req: AuthRequest,
  _res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next();
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) return next();

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.firebaseUser = decoded;
    req.appUser = await syncFirebaseUser(decoded);
  } catch {
    // Allow unauthenticated fallback on optional endpoints
  }
  next();
};

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required' });
  }

  const token = authHeader.slice('Bearer '.length).trim();
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.firebaseUser = decoded;
    const appUser = await syncFirebaseUser(decoded);
    if (appUser.status === 'suspended') {
      return res.status(403).json({
        error: 'Your account has been suspended by an administrator.',
      });
    }
    req.appUser = appUser;
    next();
  } catch (err) {
    console.error('Token verification failed:', err);
    return res.status(401).json({ error: 'Invalid or expired session token' });
  }
};

export const requireRole = (...allowedRoles: string[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.appUser) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    const isOwnerAdmin =
      req.appUser.email.toLowerCase() === OWNER_ADMIN_EMAIL &&
      allowedRoles.includes('admin');
    if (allowedRoles.includes(req.appUser.role) || isOwnerAdmin) {
      return next();
    }
    return res.status(403).json({
      error: `Access denied. Required role: ${allowedRoles.join(' or ')}`,
    });
  };
};
