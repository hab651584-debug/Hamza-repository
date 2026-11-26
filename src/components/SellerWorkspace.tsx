import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Edit3,
  Eye,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { AppUser, Area, Category, City, Property } from '../types';
import { apiFetch, compressImageToDataUrl, formatPKR } from '../lib/api';

interface SellerWorkspaceProps {
  currentUser: AppUser | null;
  cities: City[];
  areas: Area[];
  categories: Category[];
  minImages: number;
  maxImages: number;
  onRequireAuth: () => void;
  onSwitchToSeller: () => Promise<void>;
  onSelectProperty: (p: Property) => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
  onCatalogUpdated: () => void;
}

const FACILITY_PRESETS = [
  'Parking',
  'Security',
  'Garden',
  'Backup Power',
  'AC Units',
  'Elevator',
  'Wi-Fi',
  'Gas',
  'Terrace',
  'Separate Meter',
  'Water Bore',
  'Servant Quarter',
];

const CURATED_GALLERY_URLS = [
  '/src/assets/images/prop_modern_house_1795683519349.jpg',
  '/src/assets/images/hero_modern_villa_1795683519452.jpg',
  '/src/assets/images/prop_cozy_portion_1795683520239.jpg',
  '/src/assets/images/prop_interior_kitchen_1795683521202.jpg',
  '/src/assets/images/prop_furnished_room_1795683520881.jpg',
  '/src/assets/images/prop_luxury_apartment_1795683519875.jpg',
];

export const SellerWorkspace: React.FC<SellerWorkspaceProps> = ({
  currentUser,
  cities,
  areas,
  categories,
  minImages,
  maxImages,
  onRequireAuth,
  onSwitchToSeller,
  onSelectProperty,
  onNotify,
  onCatalogUpdated,
}) => {
  const [listings, setListings] = useState<Property[]>([]);
  const [loading, setLoading] = useState(false);
  const [statusTab, setStatusTab] = useState<'all' | 'pending' | 'approved' | 'rejected' | 'rented'>('all');
  const [formOpen, setFormOpen] = useState(false);
  const [editingProperty, setEditingProperty] = useState<Property | null>(null);

  const loadListings = async () => {
    if (!currentUser) return;
    setLoading(true);
    try {
      const data = await apiFetch<{ properties: Property[] }>('/api/seller/properties');
      setListings(data.properties);
    } catch (err: any) {
      onNotify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (currentUser && (currentUser.role === 'seller' || currentUser.role === 'admin')) {
      loadListings();
    }
  }, [currentUser?.id, currentUser?.role]);

  if (!currentUser) {
    return (
      <div className="max-w-xl mx-auto my-12 bg-white rounded-3xl border border-[#E4E2F1] p-8 text-center space-y-4">
        <h2 className="text-xl font-bold text-[#14112B]">Landlord & Seller Portal</h2>
        <p className="text-sm text-[#5E597A]">
          Sign in with your account to list rental properties, upload 10–20 photos, and manage tenant inquiries.
        </p>
        <button
          type="button"
          onClick={onRequireAuth}
          className="h-11 px-6 rounded-xl bg-[#4626A8] text-white text-sm font-semibold hover:bg-[#381D8A]"
        >
          Sign In to Continue
        </button>
      </div>
    );
  }

  if (currentUser.role === 'buyer') {
    return (
      <div className="max-w-xl mx-auto my-12 bg-white rounded-3xl border border-[#E4E2F1] p-8 text-center space-y-4">
        <h2 className="text-xl font-bold text-[#14112B]">Switch to Seller / Landlord Mode</h2>
        <p className="text-sm text-[#5E597A]">
          Your account is currently in Buyer / Tenant mode. Activate Seller mode to publish and manage rental properties.
        </p>
        <button
          type="button"
          onClick={onSwitchToSeller}
          className="h-11 px-6 rounded-xl bg-[#4626A8] text-white text-sm font-semibold hover:bg-[#381D8A]"
        >
          Switch to Seller Account
        </button>
      </div>
    );
  }

  const handleToggleRented = async (prop: Property) => {
    const nextAvail = prop.availability === 'available' ? 'rented' : 'available';
    try {
      await apiFetch(`/api/seller/properties/${prop.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ availability: nextAvail }),
      });
      onNotify(`Property marked as ${nextAvail}.`);
      loadListings();
      onCatalogUpdated();
    } catch (err: any) {
      onNotify(err.message, 'error');
    }
  };

  const handleDelete = async (prop: Property) => {
    try {
      await apiFetch(`/api/seller/properties/${prop.id}`, { method: 'DELETE' });
      onNotify('Property deleted.');
      loadListings();
      onCatalogUpdated();
    } catch (err: any) {
      onNotify(err.message, 'error');
    }
  };

  const approvedCount = listings.filter((p) => p.status === 'approved').length;
  const pendingCount = listings.filter((p) => p.status === 'pending').length;
  const totalViews = listings.reduce((acc, p) => acc + (p.viewsCount || 0), 0);

  const filtered = listings.filter((p) => {
    if (statusTab === 'all') return true;
    if (statusTab === 'rented') return p.availability === 'rented';
    return p.status === statusTab;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#14112B]">My Properties</h1>
          <p className="text-sm text-[#5E597A]">
            Manage your rental listings, photo galleries, and availability status.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditingProperty(null);
            setFormOpen(true);
          }}
          className="h-11 px-5 rounded-xl bg-[#4626A8] hover:bg-[#381D8A] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          Add New Property
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-[#E4E2F1]">
          <div className="text-xs font-medium text-[#5E597A]">Total Listings</div>
          <div className="font-display text-2xl font-bold text-[#14112B] tabular-nums mt-1">
            {listings.length}
          </div>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-[#E4E2F1]">
          <div className="text-xs font-medium text-[#5E597A]">Approved & Live</div>
          <div className="font-display text-2xl font-bold text-[#15803D] tabular-nums mt-1">
            {approvedCount}
          </div>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-[#E4E2F1]">
          <div className="text-xs font-medium text-[#5E597A]">Pending Review</div>
          <div className="font-display text-2xl font-bold text-[#B45309] tabular-nums mt-1">
            {pendingCount}
          </div>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-[#E4E2F1]">
          <div className="text-xs font-medium text-[#5E597A]">Total Views</div>
          <div className="font-display text-2xl font-bold text-[#4626A8] tabular-nums mt-1">
            {totalViews.toLocaleString()}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1 p-1 bg-[#EFEFF7] rounded-xl w-fit overflow-x-auto max-w-full">
        {(
          [
            ['all', `All (${listings.length})`],
            ['approved', `Approved (${approvedCount})`],
            ['pending', `Pending (${pendingCount})`],
            ['rejected', 'Rejected'],
            ['rented', 'Rented'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setStatusTab(key)}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              statusTab === key
                ? 'bg-white text-[#14112B] shadow-xs'
                : 'text-[#5E597A] hover:text-[#14112B]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2].map((n) => (
            <div key={n} className="h-36 rounded-2xl bg-white border border-[#E4E2F1] animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#E4E2F1] p-10 text-center space-y-3">
          <p className="text-sm text-[#5E597A]">No properties match this status tab.</p>
          <button
            type="button"
            onClick={() => {
              setEditingProperty(null);
              setFormOpen(true);
            }}
            className="h-10 px-4 rounded-xl bg-[#EAE4FC] text-[#4626A8] text-xs font-semibold hover:bg-[#DDD3FA]"
          >
            Add Your First Property
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filtered.map((prop) => (
            <div
              key={prop.id}
              className="bg-white rounded-2xl border border-[#E4E2F1] p-4 flex flex-col sm:flex-row gap-4"
            >
              <button
                type="button"
                onClick={() => onSelectProperty(prop)}
                className="w-full sm:w-40 aspect-[4/3] rounded-xl overflow-hidden bg-[#EFEFF7] shrink-0"
              >
                <img
                  src={prop.images?.[0]?.imageUrl || CURATED_GALLERY_URLS[0]}
                  alt={prop.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </button>

              <div className="flex-1 min-w-0 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[#5E597A] truncate">
                      {prop.categoryName} · {prop.cityName}
                    </span>
                    <span
                      className={`text-xs font-semibold inline-flex items-center gap-1 shrink-0 ${
                        prop.status === 'approved'
                          ? 'text-[#15803D]'
                          : prop.status === 'pending'
                            ? 'text-[#B45309]'
                            : 'text-[#B91C1C]'
                      }`}
                    >
                      {prop.status === 'approved' ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : (
                        <AlertCircle className="w-3.5 h-3.5" />
                      )}
                      {prop.status.charAt(0).toUpperCase() + prop.status.slice(1)}
                    </span>
                  </div>

                  <h3 className="text-base font-semibold text-[#14112B] truncate mt-0.5">
                    {prop.title}
                  </h3>
                  <div className="font-display text-base font-bold text-[#4626A8] tabular-nums mt-1">
                    {formatPKR(prop.monthlyRent)}
                    <span className="text-xs font-normal text-[#5E597A]"> /month</span>
                    <span className="text-xs font-normal text-[#5E597A] ml-2">
                      · {prop.images?.length || 0} photos · {prop.availability}
                    </span>
                  </div>

                  {prop.status === 'rejected' && prop.rejectionReason && (
                    <div className="mt-2 p-2.5 rounded-xl bg-[#FEF2F2] text-xs text-[#B91C1C]">
                      Rejection note: {prop.rejectionReason}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#F0EEF8]">
                  <button
                    type="button"
                    onClick={() => onSelectProperty(prop)}
                    className="h-9 px-3 rounded-lg border border-[#E4E2F1] text-xs font-medium text-[#14112B] hover:border-[#4626A8] inline-flex items-center gap-1.5"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Preview
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingProperty(prop);
                      setFormOpen(true);
                    }}
                    className="h-9 px-3 rounded-lg border border-[#E4E2F1] text-xs font-medium text-[#14112B] hover:border-[#4626A8] inline-flex items-center gap-1.5"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    {prop.status === 'rejected' ? 'Edit & Resubmit' : 'Edit'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleRented(prop)}
                    className="h-9 px-3 rounded-lg border border-[#E4E2F1] text-xs font-medium text-[#14112B] hover:border-[#4626A8] inline-flex items-center gap-1.5"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    {prop.availability === 'available' ? 'Mark Rented' : 'Mark Available'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(prop)}
                    className="h-9 px-3 rounded-lg border border-[#FEE2E2] text-xs font-medium text-[#B91C1C] hover:bg-[#FEF2F2] inline-flex items-center gap-1.5 ml-auto"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {formOpen && (
        <PropertyFormModal
          initial={editingProperty}
          cities={cities}
          areas={areas}
          categories={categories}
          minImages={minImages}
          maxImages={maxImages}
          onClose={() => setFormOpen(false)}
          onSaved={() => {
            setFormOpen(false);
            loadListings();
            onCatalogUpdated();
          }}
          onNotify={onNotify}
        />
      )}
    </div>
  );
};

interface PropertyFormModalProps {
  initial: Property | null;
  cities: City[];
  areas: Area[];
  categories: Category[];
  minImages: number;
  maxImages: number;
  onClose: () => void;
  onSaved: () => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

const PropertyFormModal: React.FC<PropertyFormModalProps> = ({
  initial,
  cities,
  areas,
  categories,
  minImages,
  maxImages,
  onClose,
  onSaved,
  onNotify,
}) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [title, setTitle] = useState(initial?.title || '');
  const [categoryId, setCategoryId] = useState(
    String(initial?.categoryId || categories[0]?.id || '')
  );
  const [cityId, setCityId] = useState(
    String(initial?.cityId || cities[0]?.id || '')
  );
  const [areaId, setAreaId] = useState(
    initial?.areaId ? String(initial.areaId) : ''
  );
  const [address, setAddress] = useState(initial?.address || '');
  const [monthlyRent, setMonthlyRent] = useState(
    initial ? String(initial.monthlyRent) : ''
  );
  const [securityDeposit, setSecurityDeposit] = useState(
    initial ? String(initial.securityDeposit) : '0'
  );
  const [bedrooms, setBedrooms] = useState(String(initial?.bedrooms || 3));
  const [bathrooms, setBathrooms] = useState(String(initial?.bathrooms || 2));
  const [areaSqft, setAreaSqft] = useState(String(initial?.areaSqft || 1800));
  const [furnishing, setFurnishing] = useState(
    initial?.furnishing || 'Semi-Furnished'
  );
  const [facilities, setFacilities] = useState<string[]>(
    initial?.facilities || ['Parking', 'Security', 'Gas']
  );
  const [description, setDescription] = useState(initial?.description || '');
  const [imageUrls, setImageUrls] = useState<string[]>(
    initial?.images?.map((i) => i.imageUrl) || []
  );
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  const cityAreas = areas.filter((a) => String(a.cityId) === cityId);

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    if (imageUrls.length + files.length > maxImages) {
      onNotify(`Maximum ${maxImages} images allowed per property.`, 'error');
      return;
    }

    setUploading(true);
    try {
      const compressedPayload: Array<{ name: string; dataUrl: string }> = [];
      for (const file of files) {
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
          throw new Error(`Unsupported file type: ${file.name}`);
        }
        const dataUrl = await compressImageToDataUrl(file);
        compressedPayload.push({ name: file.name, dataUrl });
      }
      const res = await apiFetch<{ urls: string[] }>('/api/uploads', {
        method: 'POST',
        body: JSON.stringify({ images: compressedPayload }),
      });
      setImageUrls((prev) => [...prev, ...res.urls]);
      onNotify(`${res.urls.length} photo(s) uploaded.`);
    } catch (err: any) {
      onNotify(err.message, 'error');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleFillSamplePhotos = () => {
    const needed = Math.max(0, minImages - imageUrls.length);
    if (needed === 0) return;
    const additions: string[] = [];
    for (let i = 0; i < needed; i++) {
      additions.push(CURATED_GALLERY_URLS[(imageUrls.length + i) % CURATED_GALLERY_URLS.length]);
    }
    setImageUrls((prev) => [...prev, ...additions]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (imageUrls.length < minImages || imageUrls.length > maxImages) {
      onNotify(
        `Please include between ${minImages} and ${maxImages} property photos.`,
        'error'
      );
      return;
    }
    setSaving(true);
    try {
      const payload = {
        title,
        categoryId: Number(categoryId),
        cityId: Number(cityId),
        areaId: areaId ? Number(areaId) : null,
        address,
        monthlyRent: Number(monthlyRent),
        securityDeposit: Number(securityDeposit) || 0,
        bedrooms: Number(bedrooms),
        bathrooms: Number(bathrooms),
        areaSqft: Number(areaSqft),
        furnishing,
        facilities,
        description,
        imageUrls,
        resubmit: initial?.status === 'rejected',
      };

      if (initial) {
        await apiFetch(`/api/seller/properties/${initial.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        onNotify('Property updated successfully.');
      } else {
        await apiFetch('/api/seller/properties', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        onNotify('Property submitted for review.');
      }
      onSaved();
    } catch (err: any) {
      onNotify(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const toggleFacility = (fac: string) => {
    setFacilities((prev) =>
      prev.includes(fac) ? prev.filter((f) => f !== fac) : [...prev, fac]
    );
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#14112B]/60 backdrop-blur-xs flex items-center justify-center p-0 sm:p-4">
      <div className="bg-white w-full max-w-2xl sm:rounded-3xl border border-[#E4E2F1] shadow-2xl overflow-hidden max-h-screen sm:max-h-[92vh] flex flex-col">
        <div className="px-5 py-4 bg-[#4626A8] text-white flex items-center justify-between shrink-0">
          <div>
            <h2 className="text-base font-semibold">
              {initial ? 'Edit Property Listing' : 'Add New Property'}
            </h2>
            <p className="text-xs text-white/80">Step {step} of 3</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl hover:bg-white/15"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-5">
          <div className="flex items-center gap-2">
            {[1, 2, 3].map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setStep(s as 1 | 2 | 3)}
                className={`flex-1 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                  step === s
                    ? 'bg-[#EAE4FC] text-[#4626A8] border-[#4626A8]'
                    : 'bg-[#F7F7FB] text-[#5E597A] border-[#E4E2F1]'
                }`}
              >
                {s === 1 ? '1. Core Details' : s === 2 ? '2. Specs & Features' : `3. Photos (${imageUrls.length}/${minImages})`}
              </button>
            ))}
          </div>

          {step === 1 && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#5E597A] mb-1">
                  Property Title
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Modern House in DHA Phase 1"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl border border-[#E4E2F1] text-sm focus:outline-none focus:border-[#4626A8]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#5E597A] mb-1">
                    Property Type
                  </label>
                  <select
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl border border-[#E4E2F1] bg-white text-sm"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={String(c.id)}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#5E597A] mb-1">
                    Monthly Rent (PKR)
                  </label>
                  <input
                    type="number"
                    required
                    min={1000}
                    placeholder="65000"
                    value={monthlyRent}
                    onChange={(e) => setMonthlyRent(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl border border-[#E4E2F1] text-sm tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#5E597A] mb-1">
                    City
                  </label>
                  <select
                    value={cityId}
                    onChange={(e) => {
                      setCityId(e.target.value);
                      setAreaId('');
                    }}
                    className="w-full h-11 px-3 rounded-xl border border-[#E4E2F1] bg-white text-sm"
                  >
                    {cities.map((c) => (
                      <option key={c.id} value={String(c.id)}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#5E597A] mb-1">
                    Area / Sector
                  </label>
                  <select
                    value={areaId}
                    onChange={(e) => setAreaId(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl border border-[#E4E2F1] bg-white text-sm"
                  >
                    <option value="">Select Area</option>
                    {cityAreas.map((a) => (
                      <option key={a.id} value={String(a.id)}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#5E597A] mb-1">
                    Security Deposit (PKR)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={securityDeposit}
                    onChange={(e) => setSecurityDeposit(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl border border-[#E4E2F1] text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#5E597A] mb-1">
                    Street Address
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Street 14, Sector K, DHA Phase 1"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl border border-[#E4E2F1] text-sm"
                  />
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#5E597A] mb-1">
                    Bedrooms
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={bedrooms}
                    onChange={(e) => setBedrooms(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl border border-[#E4E2F1] text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#5E597A] mb-1">
                    Bathrooms
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={bathrooms}
                    onChange={(e) => setBathrooms(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl border border-[#E4E2F1] text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#5E597A] mb-1">
                    Size (Sqft)
                  </label>
                  <input
                    type="number"
                    min={100}
                    value={areaSqft}
                    onChange={(e) => setAreaSqft(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl border border-[#E4E2F1] text-sm tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#5E597A] mb-1">
                  Furnishing Status
                </label>
                <select
                  value={furnishing}
                  onChange={(e) => setFurnishing(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl border border-[#E4E2F1] bg-white text-sm"
                >
                  <option value="Furnished">Furnished</option>
                  <option value="Semi-Furnished">Semi-Furnished</option>
                  <option value="Unfurnished">Unfurnished</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#5E597A] mb-1.5">
                  Facilities & Amenities
                </label>
                <div className="flex flex-wrap gap-2">
                  {FACILITY_PRESETS.map((fac) => (
                    <button
                      key={fac}
                      type="button"
                      onClick={() => toggleFacility(fac)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                        facilities.includes(fac)
                          ? 'bg-[#EAE4FC] text-[#4626A8] border-[#4626A8]'
                          : 'bg-white text-[#5E597A] border-[#E4E2F1]'
                      }`}
                    >
                      {fac}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#5E597A] mb-1">
                  Description (min 20 characters)
                </label>
                <textarea
                  required
                  rows={4}
                  placeholder="Describe layout, nearby parks/schools, backup power, and rental terms..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full p-3 rounded-xl border border-[#E4E2F1] text-sm"
                />
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <div className="p-5 rounded-2xl border-2 border-dashed border-[#CBC6EA] bg-[#F7F7FB] text-center space-y-3">
                <Camera className="w-8 h-8 mx-auto text-[#4626A8]" />
                <div>
                  <div className="text-sm font-semibold text-[#14112B]">
                    Upload Property Photos ({minImages}–{maxImages} Images Required)
                  </div>
                  <p className="text-xs text-[#5E597A] mt-0.5">
                    Images are automatically resized and compressed before upload. Currently{' '}
                    <span className="font-mono font-semibold text-[#4626A8] tabular-nums">
                      {imageUrls.length} / {maxImages}
                    </span>{' '}
                    attached.
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  <label className="h-10 px-4 rounded-xl bg-[#4626A8] hover:bg-[#381D8A] text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer">
                    <Upload className="w-4 h-4" />
                    {uploading ? 'Compressing & Uploading...' : 'Select Photos'}
                    <input
                      type="file"
                      multiple
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleFileSelect}
                      className="hidden"
                    />
                  </label>
                  {imageUrls.length < minImages && (
                    <button
                      type="button"
                      onClick={handleFillSamplePhotos}
                      className="h-10 px-4 rounded-xl border border-[#E4E2F1] bg-white hover:border-[#4626A8] text-xs font-semibold text-[#14112B]"
                    >
                      Auto-fill to {minImages} Photos
                    </button>
                  )}
                </div>
              </div>

              {imageUrls.length > 0 && (
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5">
                  {imageUrls.map((url, idx) => (
                    <div
                      key={`${url}-${idx}`}
                      className="relative aspect-[4/3] rounded-xl overflow-hidden border border-[#E4E2F1] group"
                    >
                      <img
                        src={url}
                        alt={`Upload ${idx + 1}`}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        aria-label="Remove photo"
                        onClick={() =>
                          setImageUrls((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="absolute top-1 right-1 w-6 h-6 rounded-full bg-[#14112B]/80 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                      <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-[#14112B]/70 text-white text-[10px] font-mono">
                        {idx + 1}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="pt-4 border-t border-[#E4E2F1] flex items-center justify-between gap-3">
            {step > 1 ? (
              <button
                type="button"
                onClick={() => setStep((s) => (s - 1) as 1 | 2 | 3)}
                className="h-11 px-4 rounded-xl border border-[#E4E2F1] text-sm font-medium text-[#14112B]"
              >
                Previous
              </button>
            ) : (
              <div />
            )}

            {step < 3 ? (
              <button
                type="button"
                onClick={() => setStep((s) => (s + 1) as 1 | 2 | 3)}
                className="h-11 px-6 rounded-xl bg-[#4626A8] hover:bg-[#381D8A] text-white text-sm font-semibold"
              >
                Next Step
              </button>
            ) : (
              <button
                type="submit"
                disabled={saving || imageUrls.length < minImages}
                className="h-11 px-6 rounded-xl bg-[#4626A8] hover:bg-[#381D8A] text-white text-sm font-semibold disabled:opacity-50"
              >
                {saving
                  ? 'Saving Listing...'
                  : initial
                    ? 'Save Changes'
                    : 'Submit Listing'}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};
