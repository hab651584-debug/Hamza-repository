import React, { useEffect, useState } from 'react';
import {
  Bell,
  Building2,
  Calendar,
  CheckCheck,
  CheckCircle2,
  Home,
  LogOut,
  MessageSquare,
  Shield,
  User as UserIcon,
  X,
} from 'lucide-react';
import { AppUser, City, NotificationItem, UserRole } from '../types';
import { apiFetch, formatDateShort } from '../lib/api';

interface NotificationsViewProps {
  currentUser: AppUser | null;
  onRequireAuth: () => void;
  onUnreadCountChange: (count: number) => void;
  onOpenPropertyById: (propertyId: number) => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export const NotificationsView: React.FC<NotificationsViewProps> = ({
  currentUser,
  onRequireAuth,
  onUnreadCountChange,
  onOpenPropertyById,
  onNotify,
}) => {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [filter, setFilter] = useState<'all' | 'system' | 'inquiry' | 'visit'>('all');
  const [loading, setLoading] = useState(false);

  const loadNotifications = async () => {
    if (!currentUser) return;
    setLoading(true);
    try {
      const res = await apiFetch<{ notifications: NotificationItem[] }>('/api/notifications');
      setItems(res.notifications);
      onUnreadCountChange(res.notifications.filter((n) => !n.readStatus).length);
    } catch (err: any) {
      onNotify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadNotifications();
  }, [currentUser?.id]);

  if (!currentUser) {
    return (
      <div className="max-w-xl mx-auto my-12 bg-white rounded-3xl border border-[#E4E2F1] p-8 text-center space-y-4">
        <h2 className="text-xl font-bold text-[#14112B]">Notifications Inbox</h2>
        <p className="text-sm text-[#5E597A]">
          Sign in to receive real-time property approval updates, tenant inquiries, and visit confirmations.
        </p>
        <button
          type="button"
          onClick={onRequireAuth}
          className="h-11 px-6 rounded-xl bg-[#4626A8] text-white text-sm font-semibold"
        >
          Sign In
        </button>
      </div>
    );
  }

  const handleMarkRead = async (n: NotificationItem) => {
    if (!n.readStatus) {
      await apiFetch(`/api/notifications/${n.id}/read`, { method: 'PATCH' });
      const next = items.map((i) => (i.id === n.id ? { ...i, readStatus: true } : i));
      setItems(next);
      onUnreadCountChange(next.filter((i) => !i.readStatus).length);
    }
    if (n.relatedPropertyId) {
      onOpenPropertyById(n.relatedPropertyId);
    }
  };

  const handleMarkAllRead = async () => {
    await apiFetch('/api/notifications/read-all', { method: 'POST' });
    setItems((prev) => prev.map((i) => ({ ...i, readStatus: true })));
    onUnreadCountChange(0);
  };

  const filtered = items.filter((n) => (filter === 'all' ? true : n.category === filter));

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#14112B]">Notifications</h1>
          <p className="text-sm text-[#5E597A]">
            Activity alerts across approvals, inquiries, and visit schedules.
          </p>
        </div>
        {items.some((n) => !n.readStatus) && (
          <button
            type="button"
            onClick={handleMarkAllRead}
            className="h-10 px-4 rounded-xl border border-[#E4E2F1] bg-white hover:border-[#4626A8] text-xs font-semibold text-[#4626A8] inline-flex items-center gap-1.5"
          >
            <CheckCheck className="w-4 h-4" />
            Mark All Read
          </button>
        )}
      </div>

      <div className="flex items-center gap-1 p-1 bg-[#EFEFF7] rounded-xl w-fit">
        {(
          [
            ['all', `All (${items.length})`],
            ['system', 'System'],
            ['inquiry', 'Inquiries'],
            ['visit', 'Visits'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setFilter(key)}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              filter === key
                ? 'bg-white text-[#14112B] shadow-xs'
                : 'text-[#5E597A] hover:text-[#14112B]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-20 rounded-2xl bg-white border border-[#E4E2F1] animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#E4E2F1] p-10 text-center text-sm text-[#5E597A]">
          You are all caught up. No notifications in this category.
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-[#E4E2F1] divide-y divide-[#F0EEF8]">
          {filtered.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => handleMarkRead(n)}
              className={`w-full text-left p-4 flex items-start gap-3.5 transition-colors hover:bg-[#FAF9FE] ${
                n.readStatus ? 'opacity-75' : 'bg-[#FAF8FF]'
              }`}
            >
              <div className="w-10 h-10 rounded-xl bg-[#EAE4FC] text-[#4626A8] flex items-center justify-center shrink-0">
                {n.category === 'inquiry' ? (
                  <MessageSquare className="w-5 h-5" />
                ) : n.category === 'visit' ? (
                  <Calendar className="w-5 h-5" />
                ) : (
                  <Bell className="w-5 h-5" />
                )}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-[#14112B]">{n.title}</span>
                  <span className="text-xs text-[#5E597A] tabular-nums shrink-0">
                    {formatDateShort(n.createdAt)}
                  </span>
                </div>
                <p className="text-xs text-[#5E597A] mt-0.5">{n.message}</p>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

interface ProfileViewProps {
  currentUser: AppUser | null;
  cities: City[];
  onRequireAuth: () => void;
  onUserUpdated: (user: AppUser) => void;
  onSignOut: () => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  currentUser,
  cities,
  onRequireAuth,
  onUserUpdated,
  onSignOut,
  onNotify,
}) => {
  const [name, setName] = useState(currentUser?.name || '');
  const [phone, setPhone] = useState(currentUser?.phone || '');
  const [whatsapp, setWhatsapp] = useState(currentUser?.whatsapp || '');
  const [city, setCity] = useState(currentUser?.city || 'Lahore');
  const [bio, setBio] = useState(currentUser?.bio || '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (currentUser) {
      setName(currentUser.name);
      setPhone(currentUser.phone);
      setWhatsapp(currentUser.whatsapp);
      setCity(currentUser.city || 'Lahore');
      setBio(currentUser.bio || '');
    }
  }, [currentUser?.id]);

  if (!currentUser) {
    return (
      <div className="max-w-xl mx-auto my-12 bg-white rounded-3xl border border-[#E4E2F1] p-8 text-center space-y-4">
        <h2 className="text-xl font-bold text-[#14112B]">Account & Profile</h2>
        <p className="text-sm text-[#5E597A]">
          Sign in to manage your profile, verify your phone number, or switch between Tenant and Landlord roles.
        </p>
        <button
          type="button"
          onClick={onRequireAuth}
          className="h-11 px-6 rounded-xl bg-[#4626A8] text-white text-sm font-semibold"
        >
          Sign In
        </button>
      </div>
    );
  }

  const handleSaveProfile = async (e: React.FormEvent, verifyPhone = false) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiFetch<{ user: AppUser }>('/api/users/me/profile', {
        method: 'PATCH',
        body: JSON.stringify({ name, phone, whatsapp, city, bio, verifyPhone }),
      });
      onUserUpdated(res.user);
      onNotify(verifyPhone ? 'Phone verified and profile saved.' : 'Profile updated.');
    } catch (err: any) {
      onNotify(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleRoleSwitch = async (role: UserRole) => {
    try {
      const res = await apiFetch<{ user: AppUser }>('/api/users/me/role', {
        method: 'POST',
        body: JSON.stringify({ role }),
      });
      onUserUpdated(res.user);
      onNotify(`Switched active workspace to ${role}.`);
    } catch (err: any) {
      onNotify(err.message, 'error');
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="bg-white rounded-2xl border border-[#E4E2F1] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          {currentUser.avatarUrl ? (
            <img
              src={currentUser.avatarUrl}
              alt={currentUser.name}
              referrerPolicy="no-referrer"
              className="w-16 h-16 rounded-2xl object-cover border border-[#E4E2F1]"
            />
          ) : (
            <div className="w-16 h-16 rounded-2xl bg-[#EAE4FC] text-[#4626A8] flex items-center justify-center">
              <UserIcon className="w-7 h-7" />
            </div>
          )}
          <div>
            <h1 className="text-xl font-bold text-[#14112B]">{currentUser.name}</h1>
            <div className="text-xs text-[#5E597A]">{currentUser.email}</div>
            <div className="flex items-center gap-2 text-xs mt-1">
              <span className="font-semibold text-[#4626A8] capitalize">
                {currentUser.role} Account
              </span>
              {currentUser.phoneVerified && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#15803D] inline-flex items-center gap-1 font-medium">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Phone Verified
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onSignOut}
          className="h-10 px-4 rounded-xl border border-[#E4E2F1] hover:border-[#B91C1C] text-xs font-semibold text-[#B91C1C] inline-flex items-center gap-2 self-start sm:self-center"
        >
          <LogOut className="w-4 h-4" />
          Sign Out
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-[#E4E2F1] p-6 space-y-3">
        <h2 className="text-sm font-semibold text-[#14112B]">Select Account Type</h2>
        <p className="text-xs text-[#5E597A]">
          Switch between Buyer / Tenant browsing, Seller / Landlord listing management, or Admin moderation.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
          <button
            type="button"
            onClick={() => handleRoleSwitch('buyer')}
            className={`p-4 rounded-2xl border text-left transition-all ${
              currentUser.role === 'buyer'
                ? 'border-[#4626A8] bg-[#FAF8FF]'
                : 'border-[#E4E2F1] hover:border-[#4626A8]'
            }`}
          >
            <Home className="w-5 h-5 text-[#15803D] mb-2" />
            <div className="text-sm font-semibold text-[#14112B]">Buyer / Tenant</div>
            <div className="text-xs text-[#5E597A]">Search, save, & book visits</div>
          </button>

          <button
            type="button"
            onClick={() => handleRoleSwitch('seller')}
            className={`p-4 rounded-2xl border text-left transition-all ${
              currentUser.role === 'seller'
                ? 'border-[#4626A8] bg-[#FAF8FF]'
                : 'border-[#E4E2F1] hover:border-[#4626A8]'
            }`}
          >
            <Building2 className="w-5 h-5 text-[#2563EB] mb-2" />
            <div className="text-sm font-semibold text-[#14112B]">Seller / Landlord</div>
            <div className="text-xs text-[#5E597A]">List & manage properties</div>
          </button>

          {currentUser.canAccessAdmin && (
            <button
              type="button"
              onClick={() => handleRoleSwitch('admin')}
              className={`p-4 rounded-2xl border text-left transition-all ${
                currentUser.role === 'admin'
                  ? 'border-[#4626A8] bg-[#FAF8FF]'
                  : 'border-[#E4E2F1] hover:border-[#4626A8]'
              }`}
            >
              <Shield className="w-5 h-5 text-[#4626A8] mb-2" />
              <div className="text-sm font-semibold text-[#14112B]">Admin</div>
              <div className="text-xs text-[#5E597A]">Complete moderation control</div>
            </button>
          )}
        </div>
      </div>

      <form
        onSubmit={(e) => handleSaveProfile(e, false)}
        className="bg-white rounded-2xl border border-[#E4E2F1] p-6 space-y-4"
      >
        <h2 className="text-base font-semibold text-[#14112B]">Profile Information</h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#5E597A] mb-1">
              Full Name
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full h-11 px-3 rounded-xl border border-[#E4E2F1] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#5E597A] mb-1">
              Primary City
            </label>
            <select
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="w-full h-11 px-3 rounded-xl border border-[#E4E2F1] bg-white text-sm"
            >
              {cities.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#5E597A] mb-1">
              Phone Number
            </label>
            <div className="flex gap-2">
              <input
                type="tel"
                placeholder="+92 300 1234567"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="flex-1 h-11 px-3 rounded-xl border border-[#E4E2F1] text-sm font-mono"
              />
              {!currentUser.phoneVerified && phone.length >= 7 && (
                <button
                  type="button"
                  onClick={(e) => handleSaveProfile(e, true)}
                  className="h-11 px-3 rounded-xl bg-[#EAE4FC] text-[#4626A8] text-xs font-semibold whitespace-nowrap"
                >
                  Verify
                </button>
              )}
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#5E597A] mb-1">
              WhatsApp Number
            </label>
            <input
              type="tel"
              placeholder="923001234567"
              value={whatsapp}
              onChange={(e) => setWhatsapp(e.target.value)}
              className="w-full h-11 px-3 rounded-xl border border-[#E4E2F1] text-sm font-mono"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#5E597A] mb-1">
            Bio / Preferences
          </label>
          <textarea
            rows={3}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            className="w-full p-3 rounded-xl border border-[#E4E2F1] text-sm"
          />
        </div>

        <button
          type="submit"
          disabled={saving}
          className="h-11 px-6 rounded-xl bg-[#4626A8] hover:bg-[#381D8A] text-white text-sm font-semibold disabled:opacity-50"
        >
          {saving ? 'Saving...' : 'Save Profile'}
        </button>
      </form>
    </div>
  );
};

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onGoogleSignIn: (selectedRole: UserRole) => Promise<void>;
  signingIn: boolean;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  open,
  onClose,
  onGoogleSignIn,
  signingIn,
}) => {
  const [selectedRole, setSelectedRole] = useState<UserRole>('buyer');
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-[#14112B]/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl border border-[#E4E2F1] max-w-md w-full overflow-hidden shadow-2xl">
        <div className="relative h-36 bg-[#4626A8] p-6 text-white flex flex-col justify-between">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in"
            className="absolute top-4 right-4 min-w-[36px] min-h-[36px] rounded-xl hover:bg-white/15 flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-2 font-display text-lg font-bold">
            <Home className="w-5 h-5" />
            Rent House
          </div>
          <div>
            <h2 className="text-xl font-bold">Welcome to Rent House</h2>
            <p className="text-xs text-white/80">
              Select how you want to continue and sign in with Google.
            </p>
          </div>
        </div>

        <div className="p-6 space-y-5">
          <div className="space-y-2.5">
            <label className="block text-xs font-semibold text-[#5E597A]">
              Select Account Type
            </label>
            <button
              type="button"
              onClick={() => setSelectedRole('buyer')}
              className={`w-full p-3.5 rounded-2xl border flex items-center gap-3 text-left transition-colors ${
                selectedRole === 'buyer'
                  ? 'border-[#4626A8] bg-[#FAF8FF]'
                  : 'border-[#E4E2F1] hover:border-[#4626A8]'
              }`}
            >
              <div className="w-10 h-10 rounded-xl bg-[#ECFDF5] text-[#15803D] flex items-center justify-center shrink-0">
                <Home className="w-5 h-5" />
              </div>
              <div>
                <div className="text-sm font-semibold text-[#14112B]">Buyer / Tenant</div>
                <div className="text-xs text-[#5E597A]">
                  Search & find your dream home, save favourites, book visits
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setSelectedRole('seller')}
              className={`w-full p-3.5 rounded-2xl border flex items-center gap-3 text-left transition-colors ${
                selectedRole === 'seller'
                  ? 'border-[#4626A8] bg-[#FAF8FF]'
                  : 'border-[#E4E2F1] hover:border-[#4626A8]'
              }`}
            >
              <div className="w-10 h-10 rounded-xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center shrink-0">
                <Building2 className="w-5 h-5" />
              </div>
              <div>
                <div className="text-sm font-semibold text-[#14112B]">Seller / Landlord</div>
                <div className="text-xs text-[#5E597A]">
                  List and manage rental properties & respond to inquiries
                </div>
              </div>
            </button>
          </div>

          <button
            type="button"
            disabled={signingIn}
            onClick={() => onGoogleSignIn(selectedRole)}
            className="w-full h-12 rounded-xl bg-[#4626A8] hover:bg-[#381D8A] text-white text-sm font-semibold flex items-center justify-center gap-2.5 transition-colors disabled:opacity-60"
          >
            <svg className="w-5 h-5 bg-white rounded-full p-0.5" viewBox="0 0 24 24">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
              />
            </svg>
            {signingIn ? 'Signing in...' : 'Continue with Google'}
          </button>
        </div>
      </div>
    </div>
  );
};
