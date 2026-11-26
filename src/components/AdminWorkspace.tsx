import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ShieldCheck,
  Star,
  Trash2,
  UserCheck,
  XCircle,
} from 'lucide-react';
import {
  AdminLogItem,
  AppUser,
  Area,
  Category,
  City,
  ComplaintItem,
  Property,
} from '../types';
import { apiFetch, formatDateShort, formatPKR } from '../lib/api';

interface AdminOverviewData {
  stats: {
    totalUsers: number;
    totalProperties: number;
    pendingProperties: number;
    approvedProperties: number;
    openComplaints: number;
    totalInquiries: number;
    totalVisits: number;
  };
  users: AppUser[];
  properties: Property[];
  complaints: ComplaintItem[];
  categories: Category[];
  cities: City[];
  areas: Area[];
  logs: AdminLogItem[];
  settings: Record<string, string>;
}

interface AdminWorkspaceProps {
  currentUser: AppUser | null;
  onSelectProperty: (p: Property) => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
  onCatalogUpdated: () => void;
}

export const AdminWorkspace: React.FC<AdminWorkspaceProps> = ({
  currentUser,
  onSelectProperty,
  onNotify,
  onCatalogUpdated,
}) => {
  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState<
    'moderation' | 'users' | 'complaints' | 'taxonomy' | 'settings'
  >('moderation');
  const [rejectTarget, setRejectTarget] = useState<Property | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  // Taxonomy inputs
  const [newCategory, setNewCategory] = useState('');
  const [newCity, setNewCity] = useState('');
  const [newAreaCityId, setNewAreaCityId] = useState('');
  const [newAreaName, setNewAreaName] = useState('');

  // Settings & announcement
  const [requireApproval, setRequireApproval] = useState('true');
  const [bannerText, setBannerText] = useState('');
  const [broadcastTitle, setBroadcastTitle] = useState('');
  const [broadcastMessage, setBroadcastMessage] = useState('');

  const loadOverview = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<AdminOverviewData>('/api/admin/overview');
      setData(res);
      setRequireApproval(res.settings.require_admin_approval ?? 'true');
      setBannerText(res.settings.announcement_banner ?? '');
      if (res.cities[0] && !newAreaCityId) {
        setNewAreaCityId(String(res.cities[0].id));
      }
    } catch (err: any) {
      onNotify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (currentUser?.canAccessAdmin || currentUser?.role === 'admin') {
      loadOverview();
    }
  }, [currentUser?.id]);

  if (!currentUser || (!currentUser.canAccessAdmin && currentUser.role !== 'admin')) {
    return (
      <div className="max-w-xl mx-auto my-12 bg-white rounded-3xl border border-[#E4E2F1] p-8 text-center space-y-3">
        <h2 className="text-xl font-bold text-[#14112B]">Administrator Access Required</h2>
        <p className="text-sm text-[#5E597A]">
          This workspace is reserved for verified Rent House administrators to moderate properties, verify landlords, and resolve complaints.
        </p>
      </div>
    );
  }

  const handleModerate = async (
    propId: number,
    action: 'approve' | 'reject' | 'suspend' | 'feature',
    reason?: string
  ) => {
    try {
      await apiFetch(`/api/admin/properties/${propId}/moderate`, {
        method: 'PATCH',
        body: JSON.stringify({ action, reason }),
      });
      onNotify(`Property action (${action}) completed.`);
      setRejectTarget(null);
      setRejectReason('');
      loadOverview();
      onCatalogUpdated();
    } catch (err: any) {
      onNotify(err.message, 'error');
    }
  };

  const handleDeleteProp = async (propId: number) => {
    try {
      await apiFetch(`/api/admin/properties/${propId}`, { method: 'DELETE' });
      onNotify('Property removed from platform.');
      loadOverview();
      onCatalogUpdated();
    } catch (err: any) {
      onNotify(err.message, 'error');
    }
  };

  const handleUpdateUser = async (
    userId: number,
    patch: { status?: string; sellerVerified?: boolean; role?: string }
  ) => {
    try {
      await apiFetch(`/api/admin/users/${userId}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      onNotify('User account updated.');
      loadOverview();
    } catch (err: any) {
      onNotify(err.message, 'error');
    }
  };

  const handleComplaint = async (
    id: number,
    status: string,
    suspendProperty = false
  ) => {
    try {
      await apiFetch(`/api/admin/complaints/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status,
          suspendProperty,
          adminNotes: suspendProperty
            ? 'Listing suspended following report review.'
            : 'Reviewed by moderation team.',
        }),
      });
      onNotify(`Complaint marked ${status}.`);
      loadOverview();
      onCatalogUpdated();
    } catch (err: any) {
      onNotify(err.message, 'error');
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCategory.trim()) return;
    try {
      await apiFetch('/api/admin/categories', {
        method: 'POST',
        body: JSON.stringify({ name: newCategory.trim() }),
      });
      setNewCategory('');
      onNotify('Category added.');
      loadOverview();
      onCatalogUpdated();
    } catch (err: any) {
      onNotify(err.message, 'error');
    }
  };

  const handleAddCity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCity.trim()) return;
    try {
      await apiFetch('/api/admin/cities', {
        method: 'POST',
        body: JSON.stringify({ name: newCity.trim() }),
      });
      setNewCity('');
      onNotify('City added.');
      loadOverview();
      onCatalogUpdated();
    } catch (err: any) {
      onNotify(err.message, 'error');
    }
  };

  const handleAddArea = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAreaName.trim() || !newAreaCityId) return;
    try {
      await apiFetch('/api/admin/areas', {
        method: 'POST',
        body: JSON.stringify({
          cityId: Number(newAreaCityId),
          name: newAreaName.trim(),
        }),
      });
      setNewAreaName('');
      onNotify('Area added.');
      loadOverview();
      onCatalogUpdated();
    } catch (err: any) {
      onNotify(err.message, 'error');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          settings: {
            require_admin_approval: requireApproval,
            announcement_banner: bannerText,
          },
          broadcastTitle: broadcastTitle.trim() || undefined,
          broadcastMessage: broadcastMessage.trim() || undefined,
        }),
      });
      setBroadcastTitle('');
      setBroadcastMessage('');
      onNotify('Settings and announcements saved.');
      loadOverview();
      onCatalogUpdated();
    } catch (err: any) {
      onNotify(err.message, 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#14112B]">Admin Control Center</h1>
        <p className="text-sm text-[#5E597A]">
          Moderate listings, verify landlords, resolve reports, and govern platform catalog settings.
        </p>
      </div>

      {loading && !data ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-24 rounded-2xl bg-white border border-[#E4E2F1] animate-pulse" />
          ))}
        </div>
      ) : data ? (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white p-4 rounded-2xl border border-[#E4E2F1]">
              <div className="text-xs font-medium text-[#5E597A]">Total Users</div>
              <div className="font-display text-2xl font-bold text-[#14112B] tabular-nums mt-1">
                {data.stats.totalUsers}
              </div>
            </div>
            <div className="bg-white p-4 rounded-2xl border border-[#E4E2F1]">
              <div className="text-xs font-medium text-[#5E597A]">Properties</div>
              <div className="font-display text-2xl font-bold text-[#15803D] tabular-nums mt-1">
                {data.stats.totalProperties}
              </div>
            </div>
            <div className="bg-white p-4 rounded-2xl border border-[#E4E2F1]">
              <div className="text-xs font-medium text-[#5E597A]">Pending Review</div>
              <div className="font-display text-2xl font-bold text-[#B45309] tabular-nums mt-1">
                {data.stats.pendingProperties}
              </div>
            </div>
            <div className="bg-white p-4 rounded-2xl border border-[#E4E2F1]">
              <div className="text-xs font-medium text-[#5E597A]">Open Complaints</div>
              <div className="font-display text-2xl font-bold text-[#B91C1C] tabular-nums mt-1">
                {data.stats.openComplaints}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 p-1 bg-[#EFEFF7] rounded-xl w-fit overflow-x-auto max-w-full">
            {(
              [
                ['moderation', `Listings (${data.properties.length})`],
                ['users', `Users (${data.users.length})`],
                ['complaints', `Complaints (${data.complaints.length})`],
                ['taxonomy', 'Categories & Cities'],
                ['settings', 'Settings & Audit Logs'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  tab === key
                    ? 'bg-white text-[#14112B] shadow-xs'
                    : 'text-[#5E597A] hover:text-[#14112B]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {tab === 'moderation' && (
            <div className="bg-white rounded-2xl border border-[#E4E2F1] divide-y divide-[#F0EEF8]">
              {data.properties.map((prop) => (
                <div
                  key={prop.id}
                  className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <button
                      type="button"
                      onClick={() => onSelectProperty(prop)}
                      className="w-20 h-16 rounded-xl overflow-hidden bg-[#EFEFF7] shrink-0"
                    >
                      <img
                        src={prop.images?.[0]?.imageUrl || ''}
                        alt={prop.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </button>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs text-[#5E597A]">
                        <span
                          className={`font-semibold ${
                            prop.status === 'approved'
                              ? 'text-[#15803D]'
                              : prop.status === 'pending'
                                ? 'text-[#B45309]'
                                : 'text-[#B91C1C]'
                          }`}
                        >
                          {prop.status.toUpperCase()}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{prop.cityName}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{prop.images?.length || 0} photos</span>
                      </div>
                      <h3 className="text-sm font-semibold text-[#14112B] truncate">
                        {prop.title}
                      </h3>
                      <div className="text-xs text-[#5E597A] tabular-nums">
                        {formatPKR(prop.monthlyRent)} /month · Owner: {prop.owner?.name}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {prop.status !== 'approved' && (
                      <button
                        type="button"
                        onClick={() => handleModerate(prop.id, 'approve')}
                        className="h-9 px-3 rounded-lg bg-[#15803D] text-white text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Approve
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setRejectTarget(prop)}
                      className="h-9 px-3 rounded-lg border border-[#FDE68A] text-[#B45309] hover:bg-[#FFFBEB] text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Reject
                    </button>
                    <button
                      type="button"
                      onClick={() => handleModerate(prop.id, 'feature')}
                      className={`h-9 px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1 ${
                        prop.featured
                          ? 'bg-[#EAE4FC] border-[#4626A8] text-[#4626A8]'
                          : 'border-[#E4E2F1] text-[#5E597A]'
                      }`}
                    >
                      <Star className="w-3.5 h-3.5" />
                      {prop.featured ? 'Featured' : 'Feature'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteProp(prop.id)}
                      className="h-9 px-3 rounded-lg border border-[#FEE2E2] text-[#B91C1C] hover:bg-[#FEF2F2] text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Remove
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {tab === 'users' && (
            <div className="bg-white rounded-2xl border border-[#E4E2F1] overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#E4E2F1] text-xs text-[#5E597A]">
                  <tr>
                    <th className="py-3 px-4 font-semibold">User</th>
                    <th className="py-3 px-4 font-semibold">Role</th>
                    <th className="py-3 px-4 font-semibold">Status</th>
                    <th className="py-3 px-4 font-semibold">Verification</th>
                    <th className="py-3 px-4 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0EEF8]">
                  {data.users.map((u) => (
                    <tr key={u.id} className="hover:bg-[#FAF9FE]">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-[#14112B]">{u.name}</div>
                        <div className="text-xs text-[#5E597A]">{u.email}</div>
                      </td>
                      <td className="py-3 px-4 capitalize text-xs font-medium text-[#14112B]">
                        {u.role}
                      </td>
                      <td className="py-3 px-4 text-xs">
                        <span
                          className={
                            u.status === 'active'
                              ? 'text-[#15803D] font-semibold'
                              : 'text-[#B91C1C] font-semibold'
                          }
                        >
                          {u.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-xs">
                        {u.sellerVerified ? (
                          <span className="text-[#15803D] inline-flex items-center gap-1 font-medium">
                            <ShieldCheck className="w-3.5 h-3.5" />
                            Verified Landlord
                          </span>
                        ) : (
                          <span className="text-[#5E597A]">Standard</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() =>
                            handleUpdateUser(u.id, {
                              sellerVerified: !u.sellerVerified,
                            })
                          }
                          className="h-8 px-2.5 rounded-lg border border-[#E4E2F1] text-xs font-medium hover:border-[#4626A8] inline-flex items-center gap-1"
                        >
                          <UserCheck className="w-3.5 h-3.5" />
                          {u.sellerVerified ? 'Unverify' : 'Verify Seller'}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleUpdateUser(u.id, {
                              status: u.status === 'active' ? 'suspended' : 'active',
                            })
                          }
                          className="h-8 px-2.5 rounded-lg border border-[#E4E2F1] text-xs font-medium text-[#B91C1C] hover:bg-[#FEF2F2]"
                        >
                          {u.status === 'active' ? 'Suspend' : 'Activate'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'complaints' && (
            <div className="bg-white rounded-2xl border border-[#E4E2F1] divide-y divide-[#F0EEF8]">
              {data.complaints.length === 0 ? (
                <div className="p-8 text-center text-sm text-[#5E597A]">
                  No complaints or property reports filed.
                </div>
              ) : (
                data.complaints.map((c) => (
                  <div
                    key={c.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-xs">
                        <AlertTriangle className="w-3.5 h-3.5 text-[#B45309]" />
                        <span className="font-semibold text-[#14112B]">
                          {c.reason}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#5E597A]">
                          Status: <strong className="uppercase">{c.status}</strong>
                        </span>
                      </div>
                      <div className="text-sm font-medium text-[#4626A8]">
                        {c.propertyTitle}
                      </div>
                      <p className="text-xs text-[#5E597A]">
                        Reported by {c.reporterName}: {c.details}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleComplaint(c.id, 'resolved', false)}
                        className="h-9 px-3 rounded-lg bg-[#15803D] text-white text-xs font-semibold"
                      >
                        Resolve
                      </button>
                      <button
                        type="button"
                        onClick={() => handleComplaint(c.id, 'resolved', true)}
                        className="h-9 px-3 rounded-lg bg-[#B91C1C] text-white text-xs font-semibold"
                      >
                        Suspend Listing
                      </button>
                      <button
                        type="button"
                        onClick={() => handleComplaint(c.id, 'dismissed', false)}
                        className="h-9 px-3 rounded-lg border border-[#E4E2F1] text-xs font-medium"
                      >
                        Dismiss
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'taxonomy' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className="bg-white p-5 rounded-2xl border border-[#E4E2F1] space-y-4">
                <h3 className="text-sm font-semibold text-[#14112B]">Property Categories</h3>
                <form onSubmit={handleAddCategory} className="flex gap-2">
                  <input
                    type="text"
                    placeholder="e.g. Penthouse"
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value)}
                    className="flex-1 h-10 px-3 rounded-xl border border-[#E4E2F1] text-sm"
                  />
                  <button
                    type="submit"
                    className="h-10 px-4 rounded-xl bg-[#4626A8] text-white text-xs font-semibold"
                  >
                    Add
                  </button>
                </form>
                <div className="divide-y divide-[#F0EEF8] text-sm">
                  {data.categories.map((c) => (
                    <div key={c.id} className="py-2 flex items-center justify-between">
                      <span>{c.name}</span>
                      <span className="text-xs text-[#5E597A] font-mono">{c.slug}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-[#E4E2F1] space-y-4">
                <h3 className="text-sm font-semibold text-[#14112B]">Cities</h3>
                <form onSubmit={handleAddCity} className="flex gap-2">
                  <input
                    type="text"
                    placeholder="e.g. Multan"
                    value={newCity}
                    onChange={(e) => setNewCity(e.target.value)}
                    className="flex-1 h-10 px-3 rounded-xl border border-[#E4E2F1] text-sm"
                  />
                  <button
                    type="submit"
                    className="h-10 px-4 rounded-xl bg-[#4626A8] text-white text-xs font-semibold"
                  >
                    Add
                  </button>
                </form>
                <div className="divide-y divide-[#F0EEF8] text-sm">
                  {data.cities.map((c) => (
                    <div key={c.id} className="py-2">
                      {c.name}
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-[#E4E2F1] space-y-4">
                <h3 className="text-sm font-semibold text-[#14112B]">Areas & Sectors</h3>
                <form onSubmit={handleAddArea} className="space-y-2">
                  <select
                    value={newAreaCityId}
                    onChange={(e) => setNewAreaCityId(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-[#E4E2F1] bg-white text-sm"
                  >
                    {data.cities.map((c) => (
                      <option key={c.id} value={String(c.id)}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="Area name"
                      value={newAreaName}
                      onChange={(e) => setNewAreaName(e.target.value)}
                      className="flex-1 h-10 px-3 rounded-xl border border-[#E4E2F1] text-sm"
                    />
                    <button
                      type="submit"
                      className="h-10 px-4 rounded-xl bg-[#4626A8] text-white text-xs font-semibold"
                    >
                      Add
                    </button>
                  </div>
                </form>
                <div className="max-h-56 overflow-y-auto divide-y divide-[#F0EEF8] text-xs">
                  {data.areas.map((a) => (
                    <div key={a.id} className="py-2 flex items-center justify-between">
                      <span className="font-medium text-[#14112B]">{a.name}</span>
                      <span className="text-[#5E597A]">
                        {data.cities.find((c) => c.id === a.cityId)?.name}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'settings' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <form
                onSubmit={handleSaveSettings}
                className="bg-white p-5 rounded-2xl border border-[#E4E2F1] space-y-4"
              >
                <h3 className="text-base font-semibold text-[#14112B]">
                  Platform Rules & Announcements
                </h3>

                <div>
                  <label className="block text-xs font-semibold text-[#5E597A] mb-1">
                    Property Listing Moderation
                  </label>
                  <select
                    value={requireApproval}
                    onChange={(e) => setRequireApproval(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-[#E4E2F1] bg-white text-sm"
                  >
                    <option value="true">Require Admin Approval Before Publishing</option>
                    <option value="false">Auto-Approve Verified Seller Listings</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#5E597A] mb-1">
                    Home Announcement Notice
                  </label>
                  <input
                    type="text"
                    value={bannerText}
                    onChange={(e) => setBannerText(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-[#E4E2F1] text-sm"
                  />
                </div>

                <div className="pt-3 border-t border-[#F0EEF8] space-y-2">
                  <div className="text-xs font-semibold text-[#5E597A]">
                    Optional Broadcast Notification to All Users
                  </div>
                  <input
                    type="text"
                    placeholder="Announcement Title"
                    value={broadcastTitle}
                    onChange={(e) => setBroadcastTitle(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-[#E4E2F1] text-sm"
                  />
                  <textarea
                    rows={2}
                    placeholder="Announcement message..."
                    value={broadcastMessage}
                    onChange={(e) => setBroadcastMessage(e.target.value)}
                    className="w-full p-3 rounded-xl border border-[#E4E2F1] text-sm"
                  />
                </div>

                <button
                  type="submit"
                  className="h-11 px-5 rounded-xl bg-[#4626A8] hover:bg-[#381D8A] text-white text-sm font-semibold"
                >
                  Save Settings
                </button>
              </form>

              <div className="bg-white p-5 rounded-2xl border border-[#E4E2F1] space-y-3">
                <h3 className="text-base font-semibold text-[#14112B]">
                  Recent Admin Activity Logs
                </h3>
                <div className="max-h-96 overflow-y-auto divide-y divide-[#F0EEF8] text-xs">
                  {data.logs.map((log) => (
                    <div key={log.id} className="py-2.5 space-y-0.5">
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-semibold text-[#4626A8]">
                          {log.action}
                        </span>
                        <span className="text-[#5E597A] tabular-nums">
                          {formatDateShort(log.createdAt)}
                        </span>
                      </div>
                      <div className="text-[#14112B]">{log.details}</div>
                      <div className="text-[#5E597A]">By {log.adminName}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </>
      ) : null}

      {rejectTarget && (
        <div className="fixed inset-0 z-50 bg-[#14112B]/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#E4E2F1] max-w-md w-full p-5 space-y-4">
            <h3 className="text-base font-bold text-[#14112B]">
              Reject "{rejectTarget.title}"
            </h3>
            <textarea
              rows={3}
              required
              placeholder="Explain what the landlord needs to correct before resubmission..."
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              className="w-full p-3 rounded-xl border border-[#E4E2F1] text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="h-10 px-4 rounded-xl border border-[#E4E2F1] text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!rejectReason.trim()}
                onClick={() =>
                  handleModerate(rejectTarget.id, 'reject', rejectReason.trim())
                }
                className="h-10 px-4 rounded-xl bg-[#B91C1C] text-white text-xs font-semibold disabled:opacity-50"
              >
                Confirm Rejection
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
