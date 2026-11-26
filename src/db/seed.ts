import { count, eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  adminLogs,
  areas,
  categories,
  cities,
  complaints,
  inquiries,
  notifications,
  properties,
  propertyImages,
  roles,
  systemSettings,
  users,
  visitRequests,
} from './schema.ts';

const SAMPLE_IMAGES = [
  '/src/assets/images/prop_modern_house_1795683519349.jpg',
  '/src/assets/images/hero_modern_villa_1795683519452.jpg',
  '/src/assets/images/prop_cozy_portion_1795683520239.jpg',
  '/src/assets/images/prop_interior_kitchen_1795683521202.jpg',
  '/src/assets/images/prop_furnished_room_1795683520881.jpg',
  '/src/assets/images/prop_luxury_apartment_1795683519875.jpg',
];

function buildTenImages(primaryIdx: number): string[] {
  const result: string[] = [];
  for (let i = 0; i < 10; i++) {
    result.push(SAMPLE_IMAGES[(primaryIdx + i) % SAMPLE_IMAGES.length]);
  }
  return result;
}

let seedPromise: Promise<void> | null = null;

export async function ensureSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = runSeed().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  return seedPromise;
}

async function runSeed(): Promise<void> {
  const existingCities = await db.select({ value: count() }).from(cities);
  if (Number(existingCities[0]?.value ?? 0) > 0) {
    return;
  }

  await db
    .insert(roles)
    .values([{ name: 'admin' }, { name: 'seller' }, { name: 'buyer' }])
    .onConflictDoNothing();

  const insertedCities = await db
    .insert(cities)
    .values([
      { name: 'Lahore', active: true },
      { name: 'Islamabad', active: true },
      { name: 'Karachi', active: true },
      { name: 'Rawalpindi', active: true },
    ])
    .returning();

  const cityByName = new Map(insertedCities.map((c) => [c.name, c.id]));

  const areaRows = [
    { cityId: cityByName.get('Lahore')!, name: 'DHA Phase 1' },
    { cityId: cityByName.get('Lahore')!, name: 'DHA Phase 5' },
    { cityId: cityByName.get('Lahore')!, name: 'DHA Phase 6' },
    { cityId: cityByName.get('Lahore')!, name: 'Gulberg III' },
    { cityId: cityByName.get('Lahore')!, name: 'Bahria Town' },
    { cityId: cityByName.get('Lahore')!, name: 'Model Town' },
    { cityId: cityByName.get('Lahore')!, name: 'Johar Town' },
    { cityId: cityByName.get('Islamabad')!, name: 'F-7 Markaz' },
    { cityId: cityByName.get('Islamabad')!, name: 'F-10' },
    { cityId: cityByName.get('Islamabad')!, name: 'E-11' },
    { cityId: cityByName.get('Islamabad')!, name: 'G-11' },
    { cityId: cityByName.get('Islamabad')!, name: 'Bahria Enclave' },
    { cityId: cityByName.get('Karachi')!, name: 'Clifton Block 4' },
    { cityId: cityByName.get('Karachi')!, name: 'DHA Phase 6' },
    { cityId: cityByName.get('Karachi')!, name: 'PECHS' },
    { cityId: cityByName.get('Rawalpindi')!, name: 'Bahria Town Phase 7' },
    { cityId: cityByName.get('Rawalpindi')!, name: 'Chaklala Scheme III' },
  ];

  const insertedAreas = await db.insert(areas).values(areaRows).returning();
  const areaKey = (cityName: string, areaName: string) =>
    insertedAreas.find(
      (a) => a.cityId === cityByName.get(cityName) && a.name === areaName
    )?.id ?? null;

  const insertedCats = await db
    .insert(categories)
    .values([
      { name: 'House', slug: 'house', icon: 'home', active: true },
      { name: 'Apartment', slug: 'apartment', icon: 'building', active: true },
      { name: 'Room', slug: 'room', icon: 'bed', active: true },
      { name: 'Portion', slug: 'portion', icon: 'layers', active: true },
    ])
    .returning();

  const catBySlug = new Map(insertedCats.map((c) => [c.slug, c.id]));

  const insertedUsers = await db
    .insert(users)
    .values([
      {
        uid: 'seed-landlord-tariq',
        name: 'Tariq Mahmood',
        email: 'tariq.mahmood@renthouse.pk',
        phone: '+92 300 8421904',
        whatsapp: '923008421904',
        role: 'seller',
        status: 'active',
        sellerVerified: true,
        emailVerified: true,
        phoneVerified: true,
        city: 'Lahore',
        bio: 'Verified residential landlord managing family homes and modern villas across DHA and Gulberg.',
      },
      {
        uid: 'seed-landlord-ayesha',
        name: 'Ayesha Siddiqui',
        email: 'ayesha.siddiqui@renthouse.pk',
        phone: '+92 321 5509182',
        whatsapp: '923215509182',
        role: 'seller',
        status: 'active',
        sellerVerified: true,
        emailVerified: true,
        phoneVerified: true,
        city: 'Islamabad',
        bio: 'Property manager specializing in executive apartments and sunlit portions in Islamabad & Karachi.',
      },
      {
        uid: 'seed-buyer-ahmed',
        name: 'Ahmed Khan',
        email: 'ahmed.khan@renthouse.pk',
        phone: '+92 333 4109283',
        whatsapp: '923334109283',
        role: 'buyer',
        status: 'active',
        sellerVerified: false,
        emailVerified: true,
        phoneVerified: true,
        city: 'Lahore',
        bio: 'Looking for a quiet 3-bedroom family residence in DHA Lahore.',
      },
    ])
    .returning();

  const tariq = insertedUsers[0];
  const ayesha = insertedUsers[1];
  const ahmed = insertedUsers[2];

  const seedListings = [
    {
      ownerId: tariq.id,
      categoryId: catBySlug.get('house')!,
      cityId: cityByName.get('Lahore')!,
      areaId: areaKey('Lahore', 'DHA Phase 1'),
      title: 'Modern House in DHA Phase 1',
      description:
        'A modern and spacious 3-bedroom residence featuring sunlit living areas, quartz modular kitchen, landscaped front lawn, double car porch, and 24/7 gated security near DHA Phase 1 Main Boulevard.',
      monthlyRent: 65000,
      securityDeposit: 130000,
      bedrooms: 3,
      bathrooms: 3,
      areaSqft: 2000,
      furnishing: 'Semi-Furnished',
      facilities: ['Parking', 'Security', 'Garden', 'Backup Power', 'Gas', 'AC Units'],
      address: 'Street 14, Sector K, DHA Phase 1, Lahore',
      latitude: '31.4712',
      longitude: '74.3741',
      status: 'approved',
      availability: 'available',
      featured: true,
      viewsCount: 248,
      imgOffset: 0,
    },
    {
      ownerId: tariq.id,
      categoryId: catBySlug.get('house')!,
      cityId: cityByName.get('Lahore')!,
      areaId: areaKey('Lahore', 'DHA Phase 5'),
      title: 'Contemporary Family Home — DHA Phase 5',
      description:
        'Bright corner residence with open lounge, tiled terrace, servant quarter, and walkable access to Sector C park and international schools.',
      monthlyRent: 45000,
      securityDeposit: 90000,
      bedrooms: 3,
      bathrooms: 2,
      areaSqft: 1800,
      furnishing: 'Unfurnished',
      facilities: ['Parking', 'Security', 'Gas', 'Water Bore', 'Terrace'],
      address: 'Lane 7, Sector C, DHA Phase 5, Lahore',
      latitude: '31.4614',
      longitude: '74.4079',
      status: 'approved',
      availability: 'available',
      featured: true,
      viewsCount: 192,
      imgOffset: 1,
    },
    {
      ownerId: ayesha.id,
      categoryId: catBySlug.get('apartment')!,
      cityId: cityByName.get('Islamabad')!,
      areaId: areaKey('Islamabad', 'F-7 Markaz'),
      title: 'The Azura Skyview Apartment',
      description:
        'Fully furnished executive apartment overlooking Margalla Hills with wrap-around glass balcony, concierge reception, basement parking, and high-speed fiber readiness.',
      monthlyRent: 85000,
      securityDeposit: 170000,
      bedrooms: 2,
      bathrooms: 2,
      areaSqft: 1450,
      furnishing: 'Furnished',
      facilities: ['Elevator', 'Parking', 'Security', 'AC Units', 'Backup Power', 'Balcony'],
      address: 'Suite 402, Azura Residences, F-7 Markaz, Islamabad',
      latitude: '33.7215',
      longitude: '73.0561',
      status: 'approved',
      availability: 'available',
      featured: true,
      viewsCount: 315,
      imgOffset: 5,
    },
    {
      ownerId: tariq.id,
      categoryId: catBySlug.get('portion')!,
      cityId: cityByName.get('Lahore')!,
      areaId: areaKey('Lahore', 'Gulberg III'),
      title: 'Sunlit Upper Portion with Oak Interiors',
      description:
        'Independent upper portion with separate electricity and gas meters, double-height living room windows, modern kitchen island, and private rooftop sit-out.',
      monthlyRent: 52000,
      securityDeposit: 104000,
      bedrooms: 3,
      bathrooms: 2,
      areaSqft: 1650,
      furnishing: 'Semi-Furnished',
      facilities: ['Separate Meter', 'Parking', 'Terrace', 'Gas', 'Water Bore'],
      address: 'Block E-II, Gulberg III, Lahore',
      latitude: '31.5094',
      longitude: '74.3498',
      status: 'approved',
      availability: 'available',
      featured: false,
      viewsCount: 143,
      imgOffset: 2,
    },
    {
      ownerId: ayesha.id,
      categoryId: catBySlug.get('room')!,
      cityId: cityByName.get('Islamabad')!,
      areaId: areaKey('Islamabad', 'G-11'),
      title: 'Executive Furnished Private Room Suite',
      description:
        'Quiet single-occupancy suite ideal for professionals or postgraduate students. Includes queen oak bed, study desk, inverter AC, attached bath, and shared designer kitchen.',
      monthlyRent: 24000,
      securityDeposit: 24000,
      bedrooms: 1,
      bathrooms: 1,
      areaSqft: 420,
      furnishing: 'Furnished',
      facilities: ['Wi-Fi', 'AC Units', 'Backup Power', 'Laundry', 'Security'],
      address: 'Street 32, Sector G-11/2, Islamabad',
      latitude: '33.6685',
      longitude: '72.9996',
      status: 'approved',
      availability: 'available',
      featured: false,
      viewsCount: 118,
      imgOffset: 4,
    },
    {
      ownerId: ayesha.id,
      categoryId: catBySlug.get('house')!,
      cityId: cityByName.get('Karachi')!,
      areaId: areaKey('Karachi', 'Clifton Block 4'),
      title: 'Clifton Sea-Breeze Luxury Villa',
      description:
        'Architect-designed 4-bedroom luxury villa minutes from Clifton Beach. Features Italian stone kitchen, central cooling, solar hybrid backup, and landscaped courtyard.',
      monthlyRent: 120000,
      securityDeposit: 240000,
      bedrooms: 4,
      bathrooms: 4,
      areaSqft: 2800,
      furnishing: 'Furnished',
      facilities: ['Parking', 'Security', 'Garden', 'Backup Power', 'AC Units', 'Servant Quarter'],
      address: 'Khayaban-e-Jami, Clifton Block 4, Karachi',
      latitude: '24.8138',
      longitude: '67.0299',
      status: 'approved',
      availability: 'available',
      featured: true,
      viewsCount: 274,
      imgOffset: 1,
    },
    {
      ownerId: tariq.id,
      categoryId: catBySlug.get('house')!,
      cityId: cityByName.get('Lahore')!,
      areaId: areaKey('Lahore', 'Bahria Town'),
      title: 'Brand New Designer Villa — Bahria Town',
      description:
        'Newly constructed 10-marla designer house with waterfall quartz island, spacious basement lounge, and underground utilities.',
      monthlyRent: 95000,
      securityDeposit: 190000,
      bedrooms: 4,
      bathrooms: 4,
      areaSqft: 2400,
      furnishing: 'Unfurnished',
      facilities: ['Parking', 'Security', 'Backup Power', 'Gas', 'Garden'],
      address: 'Sector C, Tulip Extension, Bahria Town, Lahore',
      latitude: '31.3665',
      longitude: '74.1823',
      status: 'pending',
      availability: 'available',
      featured: false,
      viewsCount: 12,
      imgOffset: 3,
    },
  ];

  const insertedProps = [];
  for (const item of seedListings) {
    const { imgOffset, ...propValues } = item;
    const [created] = await db.insert(properties).values(propValues).returning();
    insertedProps.push(created);

    const imgs = buildTenImages(imgOffset).map((url, idx) => ({
      propertyId: created.id,
      imageUrl: url,
      sortOrder: idx,
    }));
    await db.insert(propertyImages).values(imgs);
  }

  const firstProp = insertedProps[0];
  const thirdProp = insertedProps[2];

  await db.insert(inquiries).values([
    {
      buyerId: ahmed.id,
      propertyId: firstProp.id,
      sellerId: tariq.id,
      message: 'Is the residence available for a family moving in on the 1st of next month? Does rent include society maintenance?',
      phone: '+92 333 4109283',
      sellerReply: 'Yes, available from the 1st. Society maintenance is PKR 3,500/month paid directly to DHA.',
      status: 'responded',
    },
  ]);

  await db.insert(visitRequests).values([
    {
      buyerId: ahmed.id,
      propertyId: thirdProp.id,
      sellerId: ayesha.id,
      visitDate: '2026-12-02',
      visitTime: '16:30',
      notes: 'Would like to inspect the balcony view and basement parking.',
      status: 'pending',
    },
  ]);

  await db.insert(complaints).values([
    {
      reporterId: ahmed.id,
      propertyId: insertedProps[4].id,
      reason: 'Pricing or Utility Clarification',
      details: 'Listing description should clarify whether electricity backup charges are included in monthly rent.',
      status: 'open',
    },
  ]);

  await db.insert(notifications).values([
    {
      userId: tariq.id,
      category: 'inquiry',
      title: 'New inquiry received',
      message: 'Ahmed Khan inquired about Modern House in DHA Phase 1.',
      relatedPropertyId: firstProp.id,
      readStatus: false,
    },
    {
      userId: tariq.id,
      category: 'system',
      title: 'Property Approved',
      message: 'Modern House in DHA Phase 1 has been approved and is live for tenants.',
      relatedPropertyId: firstProp.id,
      readStatus: false,
    },
    {
      userId: ayesha.id,
      category: 'visit',
      title: 'Visit Request',
      message: 'Ahmed Khan requested a property visit on 2026-12-02 at 16:30.',
      relatedPropertyId: thirdProp.id,
      readStatus: false,
    },
  ]);

  await db.insert(systemSettings).values([
    { key: 'require_admin_approval', value: 'true' },
    { key: 'min_property_images', value: '10' },
    { key: 'max_property_images', value: '20' },
    {
      key: 'announcement_banner',
      value: 'Verified landlords & 10-photo inspection guarantee across Lahore, Islamabad, and Karachi.',
    },
  ]);

  await db.insert(adminLogs).values([
    {
      adminId: tariq.id,
      action: 'INITIALIZED_CATALOG',
      targetType: 'system',
      targetId: null,
      details: 'Seeded Rent House cities, categories, and initial residential listings.',
    },
  ]);
}

export async function getSettingValue(key: string, fallback: string): Promise<string> {
  const rows = await db
    .select()
    .from(systemSettings)
    .where(eq(systemSettings.key, key));
  return rows[0]?.value ?? fallback;
}
