import React, { useEffect, useState } from 'react';
import { Calendar, CheckCircle2, Clock, MessageSquare, Send, XCircle } from 'lucide-react';
import { AppUser, InquiryItem, VisitItem } from '../types';
import { apiFetch, formatDateShort, formatPKR } from '../lib/api';

interface InquiriesVisitsViewProps {
  currentUser: AppUser | null;
  onRequireAuth: () => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export const InquiriesVisitsView: React.FC<InquiriesVisitsViewProps> = ({
  currentUser,
  onRequireAuth,
  onNotify,
}) => {
  const [tab, setTab] = useState<'inquiries' | 'visits'>('inquiries');
  const [inquiriesList, setInquiriesList] = useState<InquiryItem[]>([]);
  const [visitsList, setVisitsList] = useState<VisitItem[]>([]);
  const [loading, setLoading] = useState(false);

  const [replyTargetId, setReplyTargetId] = useState<number | null>(null);
  const [replyText, setReplyText] = useState('');

  const [rescheduleId, setRescheduleId] = useState<number | null>(null);
  const [proposedDate, setProposedDate] = useState('2026-12-06');
  const [proposedTime, setProposedTime] = useState('17:00');
  const [sellerNote, setSellerNote] = useState('');

  const loadData = async () => {
    if (!currentUser) return;
    setLoading(true);
    try {
      const [inqRes, visRes] = await Promise.all([
        apiFetch<{ inquiries: InquiryItem[] }>('/api/inquiries'),
        apiFetch<{ visits: VisitItem[] }>('/api/visits'),
      ]);
      setInquiriesList(inqRes.inquiries);
      setVisitsList(visRes.visits);
    } catch (err: any) {
      onNotify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [currentUser?.id]);

  if (!currentUser) {
    return (
      <div className="max-w-xl mx-auto my-12 bg-white rounded-3xl border border-[#E4E2F1] p-8 text-center space-y-4">
        <h2 className="text-xl font-bold text-[#14112B]">Inquiries & Visit Requests</h2>
        <p className="text-sm text-[#5E597A]">
          Sign in to track your rental inquiries, landlord replies, and scheduled property visits.
        </p>
        <button
          type="button"
          onClick={onRequireAuth}
          className="h-11 px-6 rounded-xl bg-[#4626A8] text-white text-sm font-semibold hover:bg-[#381D8A]"
        >
          Sign In
        </button>
      </div>
    );
  }

  const handleSendReply = async (inquiryId: number) => {
    if (!replyText.trim()) return;
    try {
      await apiFetch(`/api/inquiries/${inquiryId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'responded', sellerReply: replyText.trim() }),
      });
      setReplyTargetId(null);
      setReplyText('');
      onNotify('Reply sent to tenant.');
      loadData();
    } catch (err: any) {
      onNotify(err.message, 'error');
    }
  };

  const handleVisitAction = async (
    visitId: number,
    status: 'confirmed' | 'declined' | 'rescheduled'
  ) => {
    try {
      await apiFetch(`/api/visits/${visitId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status,
          proposedDate: status === 'rescheduled' ? proposedDate : undefined,
          proposedTime: status === 'rescheduled' ? proposedTime : undefined,
          sellerNote: sellerNote.trim() || undefined,
        }),
      });
      setRescheduleId(null);
      setSellerNote('');
      onNotify(`Visit request marked ${status}.`);
      loadData();
    } catch (err: any) {
      onNotify(err.message, 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#14112B]">
            Inquiries & Scheduled Visits
          </h1>
          <p className="text-sm text-[#5E597A]">
            Communication history and property tour confirmations between tenants and landlords.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#EFEFF7] rounded-xl w-fit">
          <button
            type="button"
            onClick={() => setTab('inquiries')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              tab === 'inquiries'
                ? 'bg-white text-[#14112B] shadow-xs'
                : 'text-[#5E597A] hover:text-[#14112B]'
            }`}
          >
            Inquiries ({inquiriesList.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('visits')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              tab === 'visits'
                ? 'bg-white text-[#14112B] shadow-xs'
                : 'text-[#5E597A] hover:text-[#14112B]'
            }`}
          >
            Property Visits ({visitsList.length})
          </button>
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2].map((n) => (
            <div key={n} className="h-28 rounded-2xl bg-white border border-[#E4E2F1] animate-pulse" />
          ))}
        </div>
      ) : tab === 'inquiries' ? (
        inquiriesList.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#E4E2F1] p-10 text-center text-sm text-[#5E597A]">
            No inquiries yet. Open any property listing to contact a landlord.
          </div>
        ) : (
          <div className="space-y-3">
            {inquiriesList.map((inq) => (
              <div
                key={inq.id}
                className="bg-white rounded-2xl border border-[#E4E2F1] p-5 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs text-[#5E597A]">
                      {inq.direction === 'received'
                        ? `Received from ${inq.buyerName}`
                        : `Sent to ${inq.sellerName}`}
                      <span aria-hidden="true"> · </span>
                      <span>{formatDateShort(inq.createdAt)}</span>
                    </div>
                    <h3 className="text-base font-semibold text-[#14112B]">
                      {inq.propertyTitle}
                      <span className="text-xs font-normal text-[#4626A8] ml-2 tabular-nums">
                        {formatPKR(inq.propertyRent)} /mo
                      </span>
                    </h3>
                  </div>

                  <span
                    className={`text-xs font-semibold inline-flex items-center gap-1 ${
                      inq.status === 'responded'
                        ? 'text-[#15803D]'
                        : inq.status === 'pending'
                          ? 'text-[#B45309]'
                          : 'text-[#5E597A]'
                    }`}
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    {inq.status.charAt(0).toUpperCase() + inq.status.slice(1)}
                  </span>
                </div>

                <p className="text-sm text-[#14112B] bg-[#F7F7FB] p-3.5 rounded-xl border border-[#E4E2F1]">
                  {inq.message}
                  {inq.phone && (
                    <span className="block text-xs text-[#5E597A] mt-1 font-mono">
                      Contact: {inq.phone}
                    </span>
                  )}
                </p>

                {inq.sellerReply && (
                  <div className="p-3.5 rounded-xl bg-[#ECFDF5] border border-[#BBF7D0] text-sm text-[#14532D]">
                    <span className="text-xs font-semibold block mb-0.5">
                      Landlord Reply
                    </span>
                    {inq.sellerReply}
                  </div>
                )}

                {inq.direction === 'received' && (
                  <div>
                    {replyTargetId === inq.id ? (
                      <div className="flex gap-2">
                        <input
                          type="text"
                          placeholder="Write your reply..."
                          value={replyText}
                          onChange={(e) => setReplyText(e.target.value)}
                          className="flex-1 h-10 px-3 rounded-xl border border-[#E4E2F1] text-sm"
                        />
                        <button
                          type="button"
                          onClick={() => handleSendReply(inq.id)}
                          className="h-10 px-4 rounded-xl bg-[#4626A8] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                        >
                          <Send className="w-3.5 h-3.5" />
                          Send
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setReplyTargetId(inq.id);
                          setReplyText(inq.sellerReply || '');
                        }}
                        className="h-9 px-3.5 rounded-lg bg-[#EAE4FC] text-[#4626A8] text-xs font-semibold hover:bg-[#DDD3FA]"
                      >
                        {inq.sellerReply ? 'Update Reply' : 'Reply to Tenant'}
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )
      ) : visitsList.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#E4E2F1] p-10 text-center text-sm text-[#5E597A]">
          No visit requests yet. Open any property listing to schedule a tour.
        </div>
      ) : (
        <div className="space-y-3">
          {visitsList.map((v) => (
            <div
              key={v.id}
              className="bg-white rounded-2xl border border-[#E4E2F1] p-5 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs text-[#5E597A]">
                    {v.direction === 'received'
                      ? `Requested by ${v.buyerName}`
                      : `Host: ${v.sellerName}`}
                  </div>
                  <h3 className="text-base font-semibold text-[#14112B]">
                    {v.propertyTitle}
                  </h3>
                  <div className="text-xs text-[#5E597A] flex items-center gap-3 mt-1 tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-[#4626A8]" />
                      {v.visitDate}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-[#4626A8]" />
                      {v.visitTime}
                    </span>
                  </div>
                </div>

                <span
                  className={`text-xs font-semibold inline-flex items-center gap-1 ${
                    v.status === 'confirmed'
                      ? 'text-[#15803D]'
                      : v.status === 'declined'
                        ? 'text-[#B91C1C]'
                        : 'text-[#B45309]'
                  }`}
                >
                  {v.status === 'confirmed' ? (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  ) : v.status === 'declined' ? (
                    <XCircle className="w-3.5 h-3.5" />
                  ) : (
                    <Clock className="w-3.5 h-3.5" />
                  )}
                  {v.status.charAt(0).toUpperCase() + v.status.slice(1)}
                </span>
              </div>

              {v.notes && (
                <p className="text-xs text-[#5E597A] bg-[#F7F7FB] p-3 rounded-xl">
                  Tenant note: {v.notes}
                </p>
              )}

              {v.status === 'rescheduled' && v.proposedDate && (
                <div className="p-3 rounded-xl bg-[#FFFBEB] text-xs text-[#B45309]">
                  Proposed alternate slot: <strong>{v.proposedDate}</strong> at{' '}
                  <strong>{v.proposedTime}</strong>
                  {v.sellerNote ? ` — ${v.sellerNote}` : ''}
                </div>
              )}

              {v.direction === 'received' && v.status === 'pending' && (
                <div className="space-y-2 pt-2 border-t border-[#F0EEF8]">
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleVisitAction(v.id, 'confirmed')}
                      className="h-9 px-3.5 rounded-lg bg-[#15803D] text-white text-xs font-semibold"
                    >
                      Confirm Visit
                    </button>
                    <button
                      type="button"
                      onClick={() => setRescheduleId(v.id)}
                      className="h-9 px-3.5 rounded-lg bg-[#EAE4FC] text-[#4626A8] text-xs font-semibold"
                    >
                      Propose Another Time
                    </button>
                    <button
                      type="button"
                      onClick={() => handleVisitAction(v.id, 'declined')}
                      className="h-9 px-3.5 rounded-lg border border-[#FEE2E2] text-[#B91C1C] text-xs font-semibold"
                    >
                      Decline
                    </button>
                  </div>

                  {rescheduleId === v.id && (
                    <div className="p-3 rounded-xl bg-[#F7F7FB] border border-[#E4E2F1] space-y-2">
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="date"
                          value={proposedDate}
                          onChange={(e) => setProposedDate(e.target.value)}
                          className="h-9 px-2.5 rounded-lg border border-[#E4E2F1] text-xs bg-white"
                        />
                        <input
                          type="time"
                          value={proposedTime}
                          onChange={(e) => setProposedTime(e.target.value)}
                          className="h-9 px-2.5 rounded-lg border border-[#E4E2F1] text-xs bg-white"
                        />
                      </div>
                      <input
                        type="text"
                        placeholder="Optional note for tenant"
                        value={sellerNote}
                        onChange={(e) => setSellerNote(e.target.value)}
                        className="w-full h-9 px-2.5 rounded-lg border border-[#E4E2F1] text-xs bg-white"
                      />
                      <button
                        type="button"
                        onClick={() => handleVisitAction(v.id, 'rescheduled')}
                        className="h-9 px-4 rounded-lg bg-[#4626A8] text-white text-xs font-semibold"
                      >
                        Send Alternate Proposal
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
