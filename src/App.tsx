import React, { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import {
  Bath,
  BedDouble,
  Bell,
  Building2,
  Heart,
  Home,
  Layers,
  MapPin,
  MessageSquare,
  Search,
  Shield,
  SlidersHorizontal,
  User as UserIcon,
} from 'lucide-react';
import { auth, googleAuthProvider } from './lib/firebase';
import { apiFetch } from './lib/api';
import {
  AppUser,
  Area,
  BootstrapResponse,
  Category,
  City,
  Property,
  PropertyFilters,
  UserRole,
} from './types';
import { PropertyCard } from './components/PropertyCard';
import { FilterSheet } from './components/FilterSheet';
import { PropertyDetailModal } from './components/PropertyDetailModal';
import { SellerWorkspace } from './components/SellerWorkspace';
import { AdminWorkspace } from './components/AdminWorkspace';
import { InquiriesVisitsView } from './components/InquiriesVisitsView';
import {
  AuthModal,
  NotificationsView,
  ProfileView,
} from './components/NotificationsProfileViews';

type ActiveView =
  | 'explore'
  | 'saved'
  | 'inquiries'
  | 'seller'
  | 'admin'
  | 'notifications'
  | 'profile';

const DEFAULT_FILTERS: PropertyFilters = {
  q: '',
  cityId: '',
  areaId: '',
  categoryId: '',
  minRent: '',
  maxRent: '',
  bedrooms: '',
  bathrooms: '',
  furnishing: 'All',
  facilities: [],
  sort: 'newest',
};

export default function App() {
  const [view, setView] = useState<ActiveView>('explore');
  const [currentUser, setCurrentUser] = useState<AppUser | null>(null);
  const [cities, setCities] = useState<City[]>([]);
  const [areas, setAreas] = useState<Area[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [unreadNotifications, setUnreadNotifications] = useState(0);

  const [filters, setFilters] = useState<PropertyFilters>(DEFAULT_FILTERS);
  const [appliedFilters, setAppliedFilters] = useState<PropertyFilters>(DEFAULT_FILTERS);
  const [propertiesList, setPropertiesList] = useState<Property[]>([]);
  const [favouritesList, setFavouritesList] = useState<Property[]>([]);
  const [loadingProps, setLoadingProps] = useState(true);

  const [filterOpen, setFilterOpen] = useState(false);
  const [selectedProperty, setSelectedProperty] = useState<Property | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(
    null
  );

  const notify = useCallback((msg: string, type: 'success' | 'error' = 'success') => {
    setToast({ msg, type });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(timer);
  }, [toast]);

  const loadBootstrap = useCallback(async () => {
    try {
      const data = await apiFetch<BootstrapResponse>('/api/bootstrap');
      setCities(data.cities);
      setAreas(data.areas);
      setCategories(data.categories);
      setSettings(data.settings);
      setCurrentUser(data.user);
      setUnreadNotifications(data.unreadNotifications || 0);
    } catch (err) {
      console.error('Bootstrap failed:', err);
    }
  }, []);

  const loadProperties = useCallback(async (f: PropertyFilters) => {
    setLoadingProps(true);
    try {
      const params = new URLSearchParams();
      if (f.q.trim()) params.set('q', f.q.trim());
      if (f.cityId) params.set('cityId', f.cityId);
      if (f.areaId) params.set('areaId', f.areaId);
      if (f.categoryId) params.set('categoryId', f.categoryId);
      if (f.minRent) params.set('minRent', f.minRent);
      if (f.maxRent) params.set('maxRent', f.maxRent);
      if (f.bedrooms) params.set('bedrooms', f.bedrooms);
      if (f.bathrooms) params.set('bathrooms', f.bathrooms);
      if (f.furnishing && f.furnishing !== 'All') params.set('furnishing', f.furnishing);
      if (f.facilities.length > 0) params.set('facilities', f.facilities.join(','));
      if (f.sort) params.set('sort', f.sort);

      const res = await apiFetch<{ properties: Property[] }>(
        `/api/properties?${params.toString()}`
      );
      setPropertiesList(res.properties);
    } catch (err: any) {
      notify(err.message || 'Failed to load properties', 'error');
    } finally {
      setLoadingProps(false);
    }
  }, [notify]);

  const loadFavourites = useCallback(async () => {
    if (!auth.currentUser) {
      setFavouritesList([]);
      return;
    }
    try {
      const res = await apiFetch<{ properties: Property[] }>('/api/favourites');
      setFavouritesList(res.properties);
    } catch {
      // Ignore if unauthenticated
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser) {
        try {
          await apiFetch('/api/auth/session', { method: 'POST' });
        } catch (err) {
          console.error('Session sync failed:', err);
        }
      }
      await loadBootstrap();
      await loadProperties(appliedFilters);
      if (fbUser) await loadFavourites();
      else setFavouritesList([]);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    loadProperties(appliedFilters);
  }, [appliedFilters, loadProperties]);

  const handleGoogleSignIn = async (chosenRole: UserRole) => {
    setSigningIn(true);
    try {
      await signInWithPopup(auth, googleAuthProvider);
      const sessionRes = await apiFetch<{ user: AppUser }>('/api/auth/session', {
        method: 'POST',
      });
      if (!sessionRes.user.canAccessAdmin && chosenRole !== sessionRes.user.role) {
        await apiFetch('/api/users/me/role', {
          method: 'POST',
          body: JSON.stringify({ role: chosenRole }),
        });
      }
      await loadBootstrap();
      await loadProperties(appliedFilters);
      await loadFavourites();
      setAuthModalOpen(false);
      notify('Signed in to Rent House.');
    } catch (err: any) {
      notify(err.message || 'Sign in cancelled or failed.', 'error');
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setCurrentUser(null);
    setFavouritesList([]);
    setUnreadNotifications(0);
    setView('explore');
    await loadProperties(appliedFilters);
    notify('Signed out.');
  };

  const handleToggleFavourite = async (propertyId: number, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (!currentUser) {
      setAuthModalOpen(true);
      return;
    }
    const target =
      propertiesList.find((p) => p.id === propertyId) ||
      favouritesList.find((p) => p.id === propertyId) ||
      selectedProperty;
    const isCurrentlyFav = target?.isFavourited ?? false;

    try {
      await apiFetch(`/api/favourites/${propertyId}`, {
        method: isCurrentlyFav ? 'DELETE' : 'POST',
      });

      const flip = (list: Property[]) =>
        list.map((p) =>
          p.id === propertyId ? { ...p, isFavourited: !isCurrentlyFav } : p
        );
      setPropertiesList(flip);
      if (selectedProperty?.id === propertyId) {
        setSelectedProperty({ ...selectedProperty, isFavourited: !isCurrentlyFav });
      }
      await loadFavourites();
      notify(isCurrentlyFav ? 'Removed from saved properties.' : 'Saved to favourites.');
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  const handleOpenPropertyById = async (propertyId: number) => {
    try {
      const res = await apiFetch<{ property: Property }>(
        `/api/properties/${propertyId}`
      );
      setSelectedProperty(res.property);
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  const handleSwitchToSeller = async () => {
    try {
      const res = await apiFetch<{ user: AppUser }>('/api/users/me/role', {
        method: 'POST',
        body: JSON.stringify({ role: 'seller' }),
      });
      setCurrentUser(res.user);
      notify('Switched to Seller / Landlord workspace.');
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  const categoryIcon = (slug: string) => {
    if (slug === 'apartment') return <Building2 className="w-4 h-4" />;
    if (slug === 'room') return <BedDouble className="w-4 h-4" />;
    if (slug === 'portion') return <Layers className="w-4 h-4" />;
    return <Home className="w-4 h-4" />;
  };

  const minImages = Number(settings.min_property_images || 10);
  const maxImages = Number(settings.max_property_images || 20);
  const announcement = settings.announcement_banner || '';

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F7FB] text-[#14112B] pb-20 md:pb-0">
      {/* Desktop & Mobile Top Navigation Bar (Strict 3-Zone Contract) */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#E4E2F1]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Brand Title */}
          <button
            type="button"
            onClick={() => setView('explore')}
            className="font-display text-lg font-bold tracking-tight text-[#4626A8] inline-flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <Home className="w-5 h-5" />
            Rent House
          </button>

          {/* Zone 2: 4-5 Single-Line Navigation Links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#5E597A]">
            <button
              type="button"
              onClick={() => setView('explore')}
              className={`hover:text-[#14112B] hover:underline underline-offset-8 transition-colors whitespace-nowrap shrink-0 ${
                view === 'explore' ? 'text-[#4626A8] font-semibold' : ''
              }`}
            >
              Explore
            </button>
            <button
              type="button"
              onClick={() => setView('saved')}
              className={`hover:text-[#14112B] hover:underline underline-offset-8 transition-colors whitespace-nowrap shrink-0 ${
                view === 'saved' ? 'text-[#4626A8] font-semibold' : ''
              }`}
            >
              Saved
            </button>
            <button
              type="button"
              onClick={() => setView('inquiries')}
              className={`hover:text-[#14112B] hover:underline underline-offset-8 transition-colors whitespace-nowrap shrink-0 ${
                view === 'inquiries' ? 'text-[#4626A8] font-semibold' : ''
              }`}
            >
              Inquiries
            </button>
            <button
              type="button"
              onClick={() => setView('seller')}
              className={`hover:text-[#14112B] hover:underline underline-offset-8 transition-colors whitespace-nowrap shrink-0 ${
                view === 'seller' ? 'text-[#4626A8] font-semibold' : ''
              }`}
            >
              Landlord
            </button>
            {currentUser?.canAccessAdmin && (
              <button
                type="button"
                onClick={() => setView('admin')}
                className={`hover:text-[#14112B] hover:underline underline-offset-8 transition-colors whitespace-nowrap shrink-0 ${
                  view === 'admin' ? 'text-[#4626A8] font-semibold' : ''
                }`}
              >
                Admin
              </button>
            )}
          </nav>

          {/* Zone 3: 1 Primary Action */}
          <div className="flex items-center shrink-0">
            {currentUser ? (
              <button
                type="button"
                onClick={() => setView('profile')}
                className="h-10 px-4 rounded-xl bg-[#4626A8] hover:bg-[#381D8A] text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
              >
                <UserIcon className="w-4 h-4" />
                <span className="max-w-[120px] truncate">{currentUser.name}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="h-10 px-5 rounded-xl bg-[#4626A8] hover:bg-[#381D8A] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                Sign In
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        {view === 'explore' && (
          <>
            {/* Hero Search Banner */}
            <section className="relative rounded-3xl overflow-hidden border border-[#E4E2F1] min-h-[280px] sm:min-h-[320px] flex items-end">
              <img
                src="/src/assets/images/hero_modern_villa_1795683519452.jpg"
                alt="Modern residential rental house"
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#14112B]/90 via-[#14112B]/55 to-[#14112B]/25" />

              <div className="relative z-10 w-full p-5 sm:p-8 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="max-w-2xl">
                    <h1 className="font-display text-2xl sm:text-4xl font-bold text-white tracking-tight text-balance">
                      Find Your Dream Home
                    </h1>
                    {announcement && (
                      <p className="text-xs sm:text-sm text-white/85 mt-1.5">
                        {announcement}
                      </p>
                    )}
                  </div>

                  {currentUser && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setView('notifications')}
                        className="h-10 px-3.5 rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur-md text-white text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap"
                      >
                        <Bell className="w-4 h-4" />
                        Notifications
                        {unreadNotifications > 0 && (
                          <span className="font-mono tabular-nums">
                            ({unreadNotifications})
                          </span>
                        )}
                      </button>
                    </div>
                  )}
                </div>

                {/* Search & Quick Filter Bar */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    setAppliedFilters({ ...filters });
                  }}
                  className="bg-white p-2 rounded-2xl shadow-lg flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
                >
                  <div className="flex items-center gap-2 px-3 sm:border-r border-[#E4E2F1] sm:w-44">
                    <MapPin className="w-4 h-4 text-[#4626A8] shrink-0" />
                    <select
                      aria-label="Select city"
                      value={filters.cityId}
                      onChange={(e) => {
                        const next = {
                          ...filters,
                          cityId: e.target.value,
                          areaId: '',
                        };
                        setFilters(next);
                        setAppliedFilters(next);
                      }}
                      className="w-full h-10 bg-transparent text-sm font-medium text-[#14112B] focus:outline-none"
                    >
                      <option value="">All Cities</option>
                      {cities.map((c) => (
                        <option key={c.id} value={String(c.id)}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex-1 flex items-center gap-2 px-3">
                    <Search className="w-4 h-4 text-[#5E597A] shrink-0" />
                    <input
                      type="text"
                      placeholder="Search houses, DHA, Gulberg, F-7..."
                      value={filters.q}
                      onChange={(e) => setFilters({ ...filters, q: e.target.value })}
                      className="w-full h-10 text-sm text-[#14112B] placeholder:text-[#5E597A] focus:outline-none"
                    />
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setFilterOpen(true)}
                      className="h-10 px-4 rounded-xl border border-[#E4E2F1] hover:border-[#4626A8] text-xs font-semibold text-[#14112B] inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                    >
                      <SlidersHorizontal className="w-4 h-4 text-[#4626A8]" />
                      Filters
                    </button>
                    <button
                      type="submit"
                      className="h-10 px-5 rounded-xl bg-[#4626A8] hover:bg-[#381D8A] text-white text-xs font-semibold transition-colors whitespace-nowrap"
                    >
                      Search
                    </button>
                  </div>
                </form>
              </div>
            </section>

            {/* Category Interactive Filter Row */}
            <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => {
                    const next = { ...filters, categoryId: '' };
                    setFilters(next);
                    setAppliedFilters(next);
                  }}
                  className={`h-11 px-4 rounded-xl text-xs font-semibold border inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 ${
                    appliedFilters.categoryId === ''
                      ? 'bg-[#4626A8] text-white border-[#4626A8]'
                      : 'bg-white text-[#14112B] border-[#E4E2F1] hover:border-[#4626A8]'
                  }`}
                >
                  <Home className="w-4 h-4" />
                  All Rentals
                </button>
                {categories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      const next = { ...filters, categoryId: String(cat.id) };
                      setFilters(next);
                      setAppliedFilters(next);
                    }}
                    className={`h-11 px-4 rounded-xl text-xs font-semibold border inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 ${
                      appliedFilters.categoryId === String(cat.id)
                        ? 'bg-[#4626A8] text-white border-[#4626A8]'
                        : 'bg-white text-[#14112B] border-[#E4E2F1] hover:border-[#4626A8]'
                    }`}
                  >
                    {categoryIcon(cat.slug)}
                    {cat.name}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-3 self-end sm:self-center">
                <span className="text-xs text-[#5E597A] tabular-nums whitespace-nowrap">
                  {propertiesList.length} listings
                </span>
                <select
                  aria-label="Sort properties"
                  value={appliedFilters.sort}
                  onChange={(e) => {
                    const next = {
                      ...filters,
                      sort: e.target.value as PropertyFilters['sort'],
                    };
                    setFilters(next);
                    setAppliedFilters(next);
                  }}
                  className="h-10 px-3 rounded-xl border border-[#E4E2F1] bg-white text-xs font-medium text-[#14112B] focus:outline-none focus:border-[#4626A8]"
                >
                  <option value="newest">Newest First</option>
                  <option value="rent_asc">Rent: Low to High</option>
                  <option value="rent_desc">Rent: High to Low</option>
                  <option value="popular">Most Viewed</option>
                </select>
              </div>
            </section>

            {/* Popular & Filtered Listings Grid */}
            <section>
              {loadingProps ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {[1, 2, 3, 4, 5, 6].map((n) => (
                    <div
                      key={n}
                      className="h-80 rounded-2xl bg-white border border-[#E4E2F1] animate-pulse"
                    />
                  ))}
                </div>
              ) : propertiesList.length === 0 ? (
                <div className="bg-white rounded-3xl border border-[#E4E2F1] p-12 text-center space-y-3">
                  <h2 className="text-lg font-semibold text-[#14112B]">
                    No properties match your filters
                  </h2>
                  <p className="text-sm text-[#5E597A]">
                    Try widening your monthly rent range, selecting another city, or resetting active filters.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setFilters(DEFAULT_FILTERS);
                      setAppliedFilters(DEFAULT_FILTERS);
                    }}
                    className="h-10 px-5 rounded-xl bg-[#4626A8] text-white text-xs font-semibold"
                  >
                    Reset All Filters
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {propertiesList.map((prop) => (
                    <PropertyCard
                      key={prop.id}
                      property={prop}
                      onSelect={(p) => setSelectedProperty(p)}
                      onToggleFavourite={handleToggleFavourite}
                    />
                  ))}
                </div>
              )}
            </section>
          </>
        )}

        {view === 'saved' && (
          <section className="space-y-6">
            <div>
              <h1 className="text-2xl font-bold text-[#14112B]">Saved Favourites</h1>
              <p className="text-sm text-[#5E597A]">
                Properties you have bookmarked for comparison and visits.
              </p>
            </div>
            {!currentUser ? (
              <div className="bg-white rounded-3xl border border-[#E4E2F1] p-10 text-center space-y-4 max-w-xl mx-auto">
                <p className="text-sm text-[#5E597A]">
                  Sign in to save favourite properties across sessions.
                </p>
                <button
                  type="button"
                  onClick={() => setAuthModalOpen(true)}
                  className="h-11 px-6 rounded-xl bg-[#4626A8] text-white text-sm font-semibold"
                >
                  Sign In
                </button>
              </div>
            ) : favouritesList.length === 0 ? (
              <div className="bg-white rounded-3xl border border-[#E4E2F1] p-10 text-center space-y-3">
                <p className="text-sm text-[#5E597A]">
                  No saved properties yet. Tap the heart icon on any listing to save it here.
                </p>
                <button
                  type="button"
                  onClick={() => setView('explore')}
                  className="h-10 px-5 rounded-xl bg-[#4626A8] text-white text-xs font-semibold"
                >
                  Browse Properties
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {favouritesList.map((prop) => (
                  <PropertyCard
                    key={prop.id}
                    property={prop}
                    onSelect={(p) => setSelectedProperty(p)}
                    onToggleFavourite={handleToggleFavourite}
                  />
                ))}
              </div>
            )}
          </section>
        )}

        {view === 'inquiries' && (
          <InquiriesVisitsView
            currentUser={currentUser}
            onRequireAuth={() => setAuthModalOpen(true)}
            onNotify={notify}
          />
        )}

        {view === 'seller' && (
          <SellerWorkspace
            currentUser={currentUser}
            cities={cities}
            areas={areas}
            categories={categories}
            minImages={minImages}
            maxImages={maxImages}
            onRequireAuth={() => setAuthModalOpen(true)}
            onSwitchToSeller={handleSwitchToSeller}
            onSelectProperty={(p) => setSelectedProperty(p)}
            onNotify={notify}
            onCatalogUpdated={() => loadProperties(appliedFilters)}
          />
        )}

        {view === 'admin' && (
          <AdminWorkspace
            currentUser={currentUser}
            onSelectProperty={(p) => setSelectedProperty(p)}
            onNotify={notify}
            onCatalogUpdated={() => {
              loadBootstrap();
              loadProperties(appliedFilters);
            }}
          />
        )}

        {view === 'notifications' && (
          <NotificationsView
            currentUser={currentUser}
            onRequireAuth={() => setAuthModalOpen(true)}
            onUnreadCountChange={setUnreadNotifications}
            onOpenPropertyById={handleOpenPropertyById}
            onNotify={notify}
          />
        )}

        {view === 'profile' && (
          <ProfileView
            currentUser={currentUser}
            cities={cities}
            onRequireAuth={() => setAuthModalOpen(true)}
            onUserUpdated={(u) => setCurrentUser(u)}
            onSignOut={handleSignOut}
            onNotify={notify}
          />
        )}
      </main>

      {/* Mobile Bottom Tab Bar (Thumb Zone, <= 15% viewport height) */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-white/95 backdrop-blur-md border-t border-[#E4E2F1] grid grid-cols-5 items-center">
        <button
          type="button"
          onClick={() => setView('explore')}
          className={`flex flex-col items-center justify-center h-full text-[11px] font-medium ${
            view === 'explore' ? 'text-[#4626A8]' : 'text-[#5E597A]'
          }`}
        >
          <Home className="w-5 h-5 mb-0.5" />
          Home
        </button>
        <button
          type="button"
          onClick={() => setView('saved')}
          className={`flex flex-col items-center justify-center h-full text-[11px] font-medium ${
            view === 'saved' ? 'text-[#4626A8]' : 'text-[#5E597A]'
          }`}
        >
          <Heart className="w-5 h-5 mb-0.5" />
          Saved
        </button>
        <button
          type="button"
          onClick={() => setView('inquiries')}
          className={`flex flex-col items-center justify-center h-full text-[11px] font-medium ${
            view === 'inquiries' ? 'text-[#4626A8]' : 'text-[#5E597A]'
          }`}
        >
          <MessageSquare className="w-5 h-5 mb-0.5" />
          Inquiry
        </button>
        <button
          type="button"
          onClick={() =>
            setView(currentUser?.canAccessAdmin && currentUser.role === 'admin' ? 'admin' : 'seller')
          }
          className={`flex flex-col items-center justify-center h-full text-[11px] font-medium ${
            view === 'seller' || view === 'admin' ? 'text-[#4626A8]' : 'text-[#5E597A]'
          }`}
        >
          {currentUser?.canAccessAdmin && currentUser.role === 'admin' ? (
            <>
              <Shield className="w-5 h-5 mb-0.5" />
              Admin
            </>
          ) : (
            <>
              <Building2 className="w-5 h-5 mb-0.5" />
              Host
            </>
          )}
        </button>
        <button
          type="button"
          onClick={() => setView('profile')}
          className={`flex flex-col items-center justify-center h-full text-[11px] font-medium ${
            view === 'profile' ? 'text-[#4626A8]' : 'text-[#5E597A]'
          }`}
        >
          <UserIcon className="w-5 h-5 mb-0.5" />
          Profile
        </button>
      </nav>

      {/* Filter Drawer */}
      <FilterSheet
        open={filterOpen}
        onClose={() => setFilterOpen(false)}
        filters={filters}
        onChange={setFilters}
        onApply={() => setAppliedFilters({ ...filters })}
        onReset={() => {
          setFilters(DEFAULT_FILTERS);
          setAppliedFilters(DEFAULT_FILTERS);
        }}
        cities={cities}
        areas={areas}
        categories={categories}
      />

      {/* Property Detail Modal */}
      <PropertyDetailModal
        property={selectedProperty}
        currentUser={currentUser}
        onClose={() => setSelectedProperty(null)}
        onRequireAuth={() => setAuthModalOpen(true)}
        onToggleFavourite={(id) => handleToggleFavourite(id)}
        onNotify={notify}
      />

      {/* Auth & Account Type Selection Modal */}
      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onGoogleSignIn={handleGoogleSignIn}
        signingIn={signingIn}
      />

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-20 md:bottom-6 right-4 sm:right-6 z-50 px-4 py-3 rounded-xl shadow-lg text-xs font-semibold text-white transition-transform ${
            toast.type === 'error' ? 'bg-[#B91C1C]' : 'bg-[#14112B]'
          }`}
        >
          {toast.msg}
        </div>
      )}
    </div>
  );
}
