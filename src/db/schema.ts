import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const roles = pgTable('roles', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
});

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  name: text('name').notNull(),
  email: text('email').notNull(),
  phone: text('phone').notNull().default(''),
  whatsapp: text('whatsapp').notNull().default(''),
  avatarUrl: text('avatar_url').notNull().default(''),
  role: text('role').notNull().default('buyer'),
  status: text('status').notNull().default('active'),
  sellerVerified: boolean('seller_verified').notNull().default(false),
  emailVerified: boolean('email_verified').notNull().default(true),
  phoneVerified: boolean('phone_verified').notNull().default(false),
  city: text('city').notNull().default('Lahore'),
  bio: text('bio').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const cities = pgTable('cities', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  active: boolean('active').notNull().default(true),
});

export const areas = pgTable('areas', {
  id: serial('id').primaryKey(),
  cityId: integer('city_id')
    .references(() => cities.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  active: boolean('active').notNull().default(true),
});

export const categories = pgTable('categories', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  slug: text('slug').notNull().unique(),
  icon: text('icon').notNull().default('home'),
  active: boolean('active').notNull().default(true),
});

export const properties = pgTable('properties', {
  id: serial('id').primaryKey(),
  ownerId: integer('owner_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  categoryId: integer('category_id')
    .references(() => categories.id)
    .notNull(),
  cityId: integer('city_id')
    .references(() => cities.id)
    .notNull(),
  areaId: integer('area_id').references(() => areas.id),
  title: text('title').notNull(),
  description: text('description').notNull(),
  monthlyRent: integer('monthly_rent').notNull(),
  securityDeposit: integer('security_deposit').notNull().default(0),
  bedrooms: integer('bedrooms').notNull().default(1),
  bathrooms: integer('bathrooms').notNull().default(1),
  areaSqft: integer('area_sqft').notNull().default(1000),
  furnishing: text('furnishing').notNull().default('Unfurnished'),
  facilities: jsonb('facilities').$type<string[]>().notNull().default([]),
  address: text('address').notNull(),
  latitude: text('latitude').notNull().default('31.4697'),
  longitude: text('longitude').notNull().default('74.2728'),
  status: text('status').notNull().default('pending'),
  availability: text('availability').notNull().default('available'),
  rejectionReason: text('rejection_reason').notNull().default(''),
  featured: boolean('featured').notNull().default(false),
  viewsCount: integer('views_count').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const propertyImages = pgTable('property_images', {
  id: serial('id').primaryKey(),
  propertyId: integer('property_id')
    .references(() => properties.id, { onDelete: 'cascade' })
    .notNull(),
  imageUrl: text('image_url').notNull(),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const favourites = pgTable('favourites', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  propertyId: integer('property_id')
    .references(() => properties.id, { onDelete: 'cascade' })
    .notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const inquiries = pgTable('inquiries', {
  id: serial('id').primaryKey(),
  buyerId: integer('buyer_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  propertyId: integer('property_id')
    .references(() => properties.id, { onDelete: 'cascade' })
    .notNull(),
  sellerId: integer('seller_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  message: text('message').notNull(),
  phone: text('phone').notNull().default(''),
  sellerReply: text('seller_reply').notNull().default(''),
  status: text('status').notNull().default('pending'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const visitRequests = pgTable('visit_requests', {
  id: serial('id').primaryKey(),
  buyerId: integer('buyer_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  propertyId: integer('property_id')
    .references(() => properties.id, { onDelete: 'cascade' })
    .notNull(),
  sellerId: integer('seller_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  visitDate: text('visit_date').notNull(),
  visitTime: text('visit_time').notNull(),
  notes: text('notes').notNull().default(''),
  proposedDate: text('proposed_date').notNull().default(''),
  proposedTime: text('proposed_time').notNull().default(''),
  sellerNote: text('seller_note').notNull().default(''),
  status: text('status').notNull().default('pending'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const complaints = pgTable('complaints', {
  id: serial('id').primaryKey(),
  reporterId: integer('reporter_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  propertyId: integer('property_id')
    .references(() => properties.id, { onDelete: 'cascade' })
    .notNull(),
  reason: text('reason').notNull(),
  details: text('details').notNull().default(''),
  status: text('status').notNull().default('open'),
  adminNotes: text('admin_notes').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const notifications = pgTable('notifications', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  category: text('category').notNull().default('system'),
  title: text('title').notNull(),
  message: text('message').notNull(),
  relatedPropertyId: integer('related_property_id'),
  readStatus: boolean('read_status').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const adminLogs = pgTable('admin_logs', {
  id: serial('id').primaryKey(),
  adminId: integer('admin_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  action: text('action').notNull(),
  targetType: text('target_type').notNull(),
  targetId: integer('target_id'),
  details: text('details').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const systemSettings = pgTable('system_settings', {
  id: serial('id').primaryKey(),
  key: text('key').notNull().unique(),
  value: text('value').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const citiesRelations = relations(cities, ({ many }) => ({
  areas: many(areas),
  properties: many(properties),
}));

export const areasRelations = relations(areas, ({ one, many }) => ({
  city: one(cities, {
    fields: [areas.cityId],
    references: [cities.id],
  }),
  properties: many(properties),
}));

export const propertiesRelations = relations(properties, ({ one, many }) => ({
  owner: one(users, {
    fields: [properties.ownerId],
    references: [users.id],
  }),
  category: one(categories, {
    fields: [properties.categoryId],
    references: [categories.id],
  }),
  city: one(cities, {
    fields: [properties.cityId],
    references: [cities.id],
  }),
  area: one(areas, {
    fields: [properties.areaId],
    references: [areas.id],
  }),
  images: many(propertyImages),
}));

export const propertyImagesRelations = relations(propertyImages, ({ one }) => ({
  property: one(properties, {
    fields: [propertyImages.propertyId],
    references: [properties.id],
  }),
}));
