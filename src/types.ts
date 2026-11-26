export type UserRole = 'buyer' | 'seller' | 'admin';

export interface AppUser {
  id: number;
  uid: string;
  name: string;
  email: string;
  phone: string;
  whatsapp: string;
  avatarUrl: string;
  role: UserRole;
  status: string;
  sellerVerified: boolean;
  emailVerified: boolean;
  phoneVerified: boolean;
  city: string;
  bio: string;
  createdAt: string;
  canAccessAdmin?: boolean;
}

export interface City {
  id: number;
  name: string;
  active: boolean;
}

export interface Area {
  id: number;
  cityId: number;
  name: string;
  active: boolean;
}

export interface Category {
  id: number;
  name: string;
  slug: string;
  icon: string;
  active: boolean;
}

export interface PropertyImage {
  id: number;
  propertyId: number;
  imageUrl: string;
  sortOrder: number;
}

export interface PropertyOwner {
  id: number;
  name: string;
  phone: string;
  whatsapp: string;
  avatarUrl: string;
  sellerVerified: boolean;
  city: string;
}

export interface Property {
  id: number;
  ownerId: number;
  categoryId: number;
  cityId: number;
  areaId: number | null;
  title: string;
  description: string;
  monthlyRent: number;
  securityDeposit: number;
  bedrooms: number;
  bathrooms: number;
  areaSqft: number;
  furnishing: string;
  facilities: string[];
  address: string;
  latitude: string;
  longitude: string;
  status: 'pending' | 'approved' | 'rejected' | 'suspended';
  availability: 'available' | 'rented';
  rejectionReason: string;
  featured: boolean;
  viewsCount: number;
  createdAt: string;
  updatedAt: string;
  images: PropertyImage[];
  categoryName: string;
  categorySlug: string;
  cityName: string;
  areaName: string;
  isFavourited: boolean;
  owner: PropertyOwner | null;
}

export interface InquiryItem {
  id: number;
  buyerId: number;
  propertyId: number;
  sellerId: number;
  message: string;
  phone: string;
  sellerReply: string;
  status: 'pending' | 'responded' | 'closed';
  createdAt: string;
  propertyTitle: string;
  propertyRent: number;
  buyerName: string;
  buyerEmail: string;
  sellerName: string;
  sellerPhone: string;
  direction: 'sent' | 'received';
}

export interface VisitItem {
  id: number;
  buyerId: number;
  propertyId: number;
  sellerId: number;
  visitDate: string;
  visitTime: string;
  notes: string;
  proposedDate: string;
  proposedTime: string;
  sellerNote: string;
  status: 'pending' | 'confirmed' | 'declined' | 'rescheduled';
  createdAt: string;
  propertyTitle: string;
  propertyAddress: string;
  buyerName: string;
  buyerPhone: string;
  sellerName: string;
  direction: 'sent' | 'received';
}

export interface NotificationItem {
  id: number;
  userId: number;
  category: string;
  title: string;
  message: string;
  relatedPropertyId: number | null;
  readStatus: boolean;
  createdAt: string;
}

export interface ComplaintItem {
  id: number;
  reporterId: number;
  propertyId: number;
  reason: string;
  details: string;
  status: 'open' | 'investigating' | 'resolved' | 'dismissed';
  adminNotes: string;
  createdAt: string;
  reporterName: string;
  propertyTitle: string;
}

export interface AdminLogItem {
  id: number;
  adminId: number;
  adminName: string;
  action: string;
  targetType: string;
  targetId: number | null;
  details: string;
  createdAt: string;
}

export interface BootstrapResponse {
  cities: City[];
  areas: Area[];
  categories: Category[];
  settings: Record<string, string>;
  user: AppUser | null;
  unreadNotifications: number;
  favouriteIds: number[];
}

export interface PropertyFilters {
  q: string;
  cityId: string;
  areaId: string;
  categoryId: string;
  minRent: string;
  maxRent: string;
  bedrooms: string;
  bathrooms: string;
  furnishing: string;
  facilities: string[];
  sort: 'newest' | 'rent_asc' | 'rent_desc' | 'popular';
}
