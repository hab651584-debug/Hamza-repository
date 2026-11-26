import React, { useState } from 'react';
import {
  Bath,
  BedDouble,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Flag,
  Heart,
  MapPin,
  Maximize2,
  MessageSquare,
  Phone,
  ShieldCheck,
  X,
} from 'lucide-react';
import { AppUser, Property } from '../types';
import { apiFetch, formatPKR } from '../lib/api';

interface PropertyDetailModalProps {
  property: Property | null;
  currentUser: AppUser | null;
  onClose: () => void;
  onRequireAuth: () => void;
  onToggleFavourite: (propertyId: number) => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export const PropertyDetailModal: React.FC<PropertyDetailModalProps> = ({
  property,
  currentUser,
  onClose,
  onRequireAuth,
  onToggleFavourite,
  onNotify,
}) => {
  const [activeImgIdx, setActiveImgIdx] = useState(0);
  const [actionMode, setActionMode] = useState<
    'none' | 'inquiry' | 'visit' | 'report'
  >('none');
  const [inquiryMessage, setInquiryMessage] = useState('');
  const [inquiryPhone, setInquiryPhone] = useState(currentUser?.phone || '');
  const [visitDate, setVisitDate] = useState('2026-12-05');
  const [visitTime, setVisitTime] = useState('15:00');
  const [visitNotes, setVisitNotes] = useState('');
  const [reportReason, setReportReason] = useState('Inaccurate Listing Details');
  const [reportDetails, setReportDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!property) return null;

  const images =
    property.images && property.images.length > 0
      ? property.images
      : [
          {
            id: 0,
            propertyId: property.id,
            imageUrl: '/src/assets/images/prop_modern_house_1795683519349.jpg',
            sortOrder: 0,
          },
        ];

  const safeIdx = Math.min(activeImgIdx, images.length - 1);
  const currentImg = images[safeIdx]?.imageUrl;

  const handleOpenAction = (mode: 'inquiry' | 'visit' | 'report') => {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    setActionMode(mode);
  };

  const handleSendInquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiFetch('/api/inquiries', {
        method: 'POST',
        body: JSON.stringify({
          propertyId: property.id,
          message: inquiryMessage,
          phone: inquiryPhone || currentUser?.phone || '',
        }),
      });
      onNotify('Inquiry sent to the landlord.');
      setInquiryMessage('');
      setActionMode('none');
    } catch (err: any) {
      onNotify(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestVisit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiFetch('/api/visits', {
        method: 'POST',
        body: JSON.stringify({
          propertyId: property.id,
          visitDate,
          visitTime,
          notes: visitNotes,
        }),
      });
      onNotify('Property visit request submitted.');
      setVisitNotes('');
      setActionMode('none');
    } catch (err: any) {
      onNotify(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReportProperty = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiFetch('/api/complaints', {
        method: 'POST',
        body: JSON.stringify({
          propertyId: property.id,
          reason: reportReason,
          details: reportDetails,
        }),
      });
      onNotify('Report submitted to the moderation team.');
      setReportDetails('');
      setActionMode('none');
    } catch (err: any) {
      onNotify(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const whatsappNum = (property.owner?.whatsapp || property.owner?.phone || '').replace(
    /[^0-9]/g,
    ''
  );
  const telNum = (property.owner?.phone || '').replace(/[^+0-9]/g, '');
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    `${property.address}, ${property.cityName}`
  )}`;

  return (
    <div className="fixed inset-0 z-50 bg-[#14112B]/60 backdrop-blur-xs flex items-center justify-center p-0 sm:p-4 overflow-y-auto">
      <div className="bg-white w-full max-w-5xl sm:rounded-3xl overflow-hidden shadow-2xl border border-[#E4E2F1] max-h-screen sm:max-h-[92vh] flex flex-col">
        <div className="px-5 py-3.5 bg-[#4626A8] text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onClose}
              aria-label="Back to listings"
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl hover:bg-white/15 transition-colors"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <h2 className="text-base font-semibold truncate">{property.title}</h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (!currentUser) return onRequireAuth();
                onToggleFavourite(property.id);
              }}
              aria-label="Toggle favourite"
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl bg-white/15 hover:bg-white/25 transition-colors"
            >
              <Heart
                className={`w-5 h-5 ${
                  property.isFavourited ? 'fill-[#FDA4AF] text-[#FDA4AF]' : 'text-white'
                }`}
              />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close property details"
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl hover:bg-white/15 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12">
          {/* Left column: 10+ Photo Gallery & Description */}
          <div className="lg:col-span-7 p-5 space-y-5 border-b lg:border-b-0 lg:border-r border-[#E4E2F1]">
            <div className="space-y-2.5">
              <div className="relative aspect-[16/10] rounded-2xl overflow-hidden bg-[#EFEFF7]">
                <img
                  src={currentImg}
                  alt={`${property.title} photo ${safeIdx + 1}`}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                {images.length > 1 && (
                  <>
                    <button
                      type="button"
                      aria-label="Previous photo"
                      onClick={() =>
                        setActiveImgIdx(
                          (safeIdx - 1 + images.length) % images.length
                        )
                      }
                      className="absolute left-3 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] rounded-full bg-white/90 text-[#14112B] flex items-center justify-center shadow hover:bg-white"
                    >
                      <ChevronLeft className="w-5 h-5" />
                    </button>
                    <button
                      type="button"
                      aria-label="Next photo"
                      onClick={() =>
                        setActiveImgIdx((safeIdx + 1) % images.length)
                      }
                      className="absolute right-3 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] rounded-full bg-white/90 text-[#14112B] flex items-center justify-center shadow hover:bg-white"
                    >
                      <ChevronRight className="w-5 h-5" />
                    </button>
                  </>
                )}
                <div className="absolute bottom-3 right-3 px-2.5 py-1 rounded-lg bg-[#14112B]/80 text-white text-xs font-mono tabular-nums">
                  {safeIdx + 1}/{images.length}
                </div>
              </div>

              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {images.map((img, idx) => (
                  <button
                    key={`${img.id}-${idx}`}
                    type="button"
                    onClick={() => setActiveImgIdx(idx)}
                    className={`w-16 h-12 rounded-lg overflow-hidden shrink-0 border-2 transition-all ${
                      idx === safeIdx
                        ? 'border-[#4626A8] opacity-100'
                        : 'border-transparent opacity-65 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={img.imageUrl}
                      alt={`Thumbnail ${idx + 1}`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#5E597A] mb-1">
                <span className="font-semibold text-[#4626A8]">
                  {property.categoryName}
                </span>
                <span aria-hidden="true">·</span>
                <span>{property.furnishing}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{property.viewsCount} views</span>
              </div>
              <h1 className="text-xl sm:text-2xl font-bold text-[#14112B]">
                {property.title}
              </h1>
              <p className="text-sm text-[#5E597A] flex items-center gap-1.5 mt-1">
                <MapPin className="w-4 h-4 text-[#4626A8] shrink-0" />
                <span>{property.address}</span>
              </p>
            </div>

            <div className="grid grid-cols-3 gap-3 py-3 border-y border-[#E4E2F1] text-sm">
              <div className="flex items-center gap-2">
                <BedDouble className="w-4 h-4 text-[#4626A8]" />
                <span className="font-medium tabular-nums">
                  {property.bedrooms} Beds
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Bath className="w-4 h-4 text-[#4626A8]" />
                <span className="font-medium tabular-nums">
                  {property.bathrooms} Baths
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Maximize2 className="w-4 h-4 text-[#4626A8]" />
                <span className="font-medium tabular-nums">
                  {property.areaSqft.toLocaleString()} sqft
                </span>
              </div>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-[#14112B] mb-1.5">
                Property Description
              </h3>
              <p className="text-sm text-[#5E597A] leading-relaxed">
                {property.description}
              </p>
            </div>

            {property.facilities && property.facilities.length > 0 && (
              <div>
                <h3 className="text-sm font-semibold text-[#14112B] mb-2">
                  Facilities & Amenities
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {property.facilities.map((fac) => (
                    <div
                      key={fac}
                      className="flex items-center gap-2 text-xs text-[#14112B] py-1.5 px-2.5 rounded-lg bg-[#F7F7FB] border border-[#E4E2F1]"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#15803D] shrink-0" />
                      <span className="truncate">{fac}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="p-4 rounded-2xl bg-[#F7F7FB] border border-[#E4E2F1] flex items-center justify-between gap-4">
              <div>
                <div className="text-xs font-semibold text-[#5E597A]">
                  Location & Area
                </div>
                <div className="text-sm font-medium text-[#14112B] mt-0.5">
                  {property.areaName ? `${property.areaName}, ` : ''}
                  {property.cityName}
                </div>
                <div className="text-xs text-[#5E597A] font-mono tabular-nums mt-0.5">
                  {property.latitude}, {property.longitude}
                </div>
              </div>
              <a
                href={mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="h-10 px-3.5 rounded-xl border border-[#E4E2F1] bg-white text-xs font-semibold text-[#4626A8] hover:border-[#4626A8] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                Open Map
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>

          {/* Right column: Rent Summary, Landlord Info & Actions */}
          <div className="lg:col-span-5 p-5 space-y-5 bg-[#FAF9FE]">
            <div className="p-5 rounded-2xl bg-white border border-[#E4E2F1] space-y-3">
              <div className="flex items-baseline justify-between">
                <div>
                  <span className="text-xs font-medium text-[#5E597A]">
                    Monthly Rent
                  </span>
                  <div className="font-display text-2xl font-bold text-[#14112B] tabular-nums">
                    {formatPKR(property.monthlyRent)}
                    <span className="text-xs font-normal text-[#5E597A]">
                      {' '}
                      /month
                    </span>
                  </div>
                </div>
                <span className="text-xs font-semibold text-[#15803D]">
                  {property.availability === 'available' ? 'Available' : 'Rented'}
                </span>
              </div>

              {property.securityDeposit > 0 && (
                <div className="pt-2 border-t border-[#F0EEF8] flex items-center justify-between text-xs text-[#5E597A]">
                  <span>Security Deposit</span>
                  <span className="font-semibold text-[#14112B] tabular-nums">
                    {formatPKR(property.securityDeposit)}
                  </span>
                </div>
              )}
            </div>

            <div className="p-5 rounded-2xl bg-white border border-[#E4E2F1] space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs text-[#5E597A]">Listed By</div>
                  <div className="text-base font-semibold text-[#14112B] flex items-center gap-1.5 mt-0.5">
                    <span>{property.owner?.name || 'Property Owner'}</span>
                    {property.owner?.sellerVerified && (
                      <ShieldCheck
                        className="w-4 h-4 text-[#15803D]"
                        aria-label="Verified Landlord"
                      />
                    )}
                  </div>
                  <div className="text-xs text-[#5E597A]">
                    {property.owner?.city || property.cityName}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {telNum ? (
                  <a
                    href={`tel:${telNum}`}
                    className="h-11 px-3 rounded-xl border border-[#E4E2F1] bg-[#F7F7FB] hover:border-[#4626A8] text-xs font-semibold text-[#14112B] flex items-center justify-center gap-2 whitespace-nowrap"
                  >
                    <Phone className="w-4 h-4 text-[#4626A8]" />
                    Call Landlord
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleOpenAction('inquiry')}
                    className="h-11 px-3 rounded-xl border border-[#E4E2F1] bg-[#F7F7FB] text-xs font-semibold text-[#14112B] flex items-center justify-center gap-2 whitespace-nowrap"
                  >
                    <Phone className="w-4 h-4 text-[#4626A8]" />
                    Contact
                  </button>
                )}

                {whatsappNum ? (
                  <a
                    href={`https://wa.me/${whatsappNum}?text=${encodeURIComponent(
                      `Hello, I am interested in "${property.title}" listed on Rent House.`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-11 px-3 rounded-xl border border-[#E4E2F1] bg-[#ECFDF5] hover:border-[#15803D] text-xs font-semibold text-[#15803D] flex items-center justify-center gap-2 whitespace-nowrap"
                  >
                    <MessageSquare className="w-4 h-4" />
                    WhatsApp
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleOpenAction('inquiry')}
                    className="h-11 px-3 rounded-xl border border-[#E4E2F1] bg-[#F7F7FB] text-xs font-semibold text-[#14112B] flex items-center justify-center gap-2 whitespace-nowrap"
                  >
                    <MessageSquare className="w-4 h-4 text-[#4626A8]" />
                    Message
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => handleOpenAction('inquiry')}
                  className="h-11 px-3 rounded-xl bg-[#EAE4FC] hover:bg-[#DDD3FA] text-[#4626A8] text-xs font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                >
                  <MessageSquare className="w-4 h-4" />
                  Send Inquiry
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenAction('visit')}
                  className="h-11 px-3 rounded-xl bg-[#4626A8] hover:bg-[#381D8A] text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                >
                  <Calendar className="w-4 h-4" />
                  Request Visit
                </button>
              </div>
            </div>

            {actionMode === 'inquiry' && (
              <form
                onSubmit={handleSendInquiry}
                className="p-4 rounded-2xl bg-white border border-[#4626A8]/30 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-semibold text-[#14112B]">
                    Send In-App Inquiry
                  </h4>
                  <button
                    type="button"
                    onClick={() => setActionMode('none')}
                    className="text-xs text-[#5E597A] hover:text-[#14112B]"
                  >
                    Cancel
                  </button>
                </div>
                <input
                  type="tel"
                  placeholder="Your contact phone"
                  value={inquiryPhone}
                  onChange={(e) => setInquiryPhone(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-[#E4E2F1] text-sm focus:outline-none focus:border-[#4626A8]"
                />
                <textarea
                  required
                  rows={3}
                  placeholder="Ask about availability, lease terms, utilities, or family rules..."
                  value={inquiryMessage}
                  onChange={(e) => setInquiryMessage(e.target.value)}
                  className="w-full p-3 rounded-xl border border-[#E4E2F1] text-sm focus:outline-none focus:border-[#4626A8]"
                />
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full h-10 rounded-xl bg-[#4626A8] text-white text-xs font-semibold hover:bg-[#381D8A] disabled:opacity-60"
                >
                  {submitting ? 'Sending...' : 'Submit Inquiry'}
                </button>
              </form>
            )}

            {actionMode === 'visit' && (
              <form
                onSubmit={handleRequestVisit}
                className="p-4 rounded-2xl bg-white border border-[#4626A8]/30 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-semibold text-[#14112B]">
                    Schedule Property Visit
                  </h4>
                  <button
                    type="button"
                    onClick={() => setActionMode('none')}
                    className="text-xs text-[#5E597A] hover:text-[#14112B]"
                  >
                    Cancel
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <input
                    type="date"
                    required
                    value={visitDate}
                    onChange={(e) => setVisitDate(e.target.value)}
                    className="h-10 px-3 rounded-xl border border-[#E4E2F1] text-sm focus:outline-none focus:border-[#4626A8]"
                  />
                  <input
                    type="time"
                    required
                    value={visitTime}
                    onChange={(e) => setVisitTime(e.target.value)}
                    className="h-10 px-3 rounded-xl border border-[#E4E2F1] text-sm focus:outline-none focus:border-[#4626A8]"
                  />
                </div>
                <textarea
                  rows={2}
                  placeholder="Optional notes for the landlord..."
                  value={visitNotes}
                  onChange={(e) => setVisitNotes(e.target.value)}
                  className="w-full p-3 rounded-xl border border-[#E4E2F1] text-sm focus:outline-none focus:border-[#4626A8]"
                />
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full h-10 rounded-xl bg-[#4626A8] text-white text-xs font-semibold hover:bg-[#381D8A] disabled:opacity-60"
                >
                  {submitting ? 'Submitting...' : 'Confirm Visit Request'}
                </button>
              </form>
            )}

            {actionMode === 'report' && (
              <form
                onSubmit={handleReportProperty}
                className="p-4 rounded-2xl bg-white border border-[#B91C1C]/30 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-semibold text-[#B91C1C]">
                    Report Property Listing
                  </h4>
                  <button
                    type="button"
                    onClick={() => setActionMode('none')}
                    className="text-xs text-[#5E597A] hover:text-[#14112B]"
                  >
                    Cancel
                  </button>
                </div>
                <select
                  value={reportReason}
                  onChange={(e) => setReportReason(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-[#E4E2F1] text-sm"
                >
                  <option>Inaccurate Listing Details</option>
                  <option>Property Already Rented</option>
                  <option>Suspected Scam or Fraud</option>
                  <option>Duplicate Listing</option>
                  <option>Inappropriate Photos</option>
                </select>
                <textarea
                  rows={2}
                  required
                  placeholder="Describe the issue..."
                  value={reportDetails}
                  onChange={(e) => setReportDetails(e.target.value)}
                  className="w-full p-3 rounded-xl border border-[#E4E2F1] text-sm"
                />
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full h-10 rounded-xl bg-[#B91C1C] text-white text-xs font-semibold hover:bg-[#991B1B] disabled:opacity-60"
                >
                  {submitting ? 'Submitting...' : 'Submit Report'}
                </button>
              </form>
            )}

            <button
              type="button"
              onClick={() => handleOpenAction('report')}
              className="w-full py-2 text-xs font-medium text-[#5E597A] hover:text-[#B91C1C] inline-flex items-center justify-center gap-1.5"
            >
              <Flag className="w-3.5 h-3.5" />
              Report this property
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
