'use client';

import { useEffect, useState } from 'react';
import {
  X,
  CheckCircle2,
  HandHelping,
  MapPin,
  AlertTriangle,
  Sparkles,
  Link2,
  Upload,
  Columns2,
} from 'lucide-react';
import { distanceMeters, EMERGENCY_TYPES, formatDistance, WATER_TYPES } from '@/lib/karachi';
import { compressImageFile } from '@/lib/image';
import type { ClientReport } from '@/lib/types';
import AccessibleModal from './AccessibleModal';

interface TicketModalProps {
  report: ClientReport | null;
  allReports: ClientReport[];
  onClose: () => void;
  onSelectTicket: (id: string) => void;
  onUpdated: (reports: ClientReport[]) => void;
}

export default function TicketModal({
  report,
  allReports,
  onClose,
  onSelectTicket,
  onUpdated,
}: TicketModalProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [afterPreview, setAfterPreview] = useState('');
  const [actorName, setActorName] = useState('');
  const [actorPhone, setActorPhone] = useState('');
  const [showFakeBox, setShowFakeBox] = useState(false);
  const [fakeReason, setFakeReason] = useState('');
  const [fakeSuccess, setFakeSuccess] = useState('');
  const [stackedPhotos, setStackedPhotos] = useState(false);

  useEffect(() => {
    setError('');
    setShowFakeBox(false);
    setFakeSuccess('');
    try {
      const saved = JSON.parse(localStorage.getItem('masailUser') || '{}');
      if (saved.name) setActorName(saved.name);
      if (saved.phone) setActorPhone(saved.phone);
    } catch {
      // ignore
    }
  }, [report?.id]);

  if (!report) return null;

  const isEmergency = EMERGENCY_TYPES.includes(report.type);
  const isWater = WATER_TYPES.includes(report.type);
  const isClaimableWaste = report.type === 'Garbage pile';

  const related = allReports
    .filter((other) => other.id !== report.id && other.type !== report.type)
    .map((other) => ({
      other,
      dist: distanceMeters(report.lat, report.lon, other.lat, other.lon),
    }))
    .filter((x) => x.dist <= 120)
    .sort((a, b) => a.dist - b.dist);

  async function runAction(payload: Record<string, unknown>, requireIdentity = false) {
    if (requireIdentity && (!actorName.trim() || !actorPhone.trim())) {
      setError('Tasdeeq ya claim karne ke liye apna naam aur mobile number likhein.');
      return;
    }
    if (actorName.trim() || actorPhone.trim()) {
      try {
        localStorage.setItem(
          'masailUser',
          JSON.stringify({ name: actorName.trim(), phone: actorPhone.trim() })
        );
      } catch {
        // ignore
      }
    }

    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...payload,
          actorName: actorName.trim(),
          actorPhone: actorPhone.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Action fail ho gaya.');
      setAfterPreview('');
      onUpdated(data.reports);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action fail ho gaya.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAfterFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    try {
      setAfterPreview(await compressImageFile(file));
    } catch {
      setError('Tasveer read nahi ho saki.');
    }
  }

  const stageClass =
    report.stage === 'Resolved'
      ? 'status-resolved'
      : report.stage === 'Under review'
        ? 'status-review'
        : report.stage === 'In progress'
          ? 'status-progress'
          : 'status-open';

  return (
    <AccessibleModal open={Boolean(report)} onClose={onClose} labelledBy="ticket-title">
      <div className="modal-head">
        <div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 6 }}>
            <span className={`status-pill ${stageClass}`}>{report.stage}</span>
            <span style={{ fontSize: 12.5, fontWeight: 700, color: isWater ? 'var(--water)' : 'var(--green)' }}>
              {report.type}
            </span>
            {report.assignedTeam && (
              <span style={{ fontSize: 12, color: 'var(--water)', fontWeight: 700 }}>
                · {report.assignedTeam}
              </span>
            )}
            {report.sample && (
              <span className="status-pill status-open" title="Illustrative demo record">
                Sample Demo Ticket
              </span>
            )}
          </div>
          <h2 id="ticket-title">
            {report.title}
            {report.sample ? ' (Sample)' : ''}
          </h2>
        </div>
        <button
          type="button"
          data-autofocus="true"
          className="btn btn-sm"
          onClick={onClose}
          aria-label="Close"
        >
          <X size={16} />
        </button>
      </div>

      {report.sample && (
        <div className="banner banner-amber" style={{ fontSize: 12.5 }}>
          <strong>Sample demo fixture:</strong> Ye hackathon walkthrough ke liye illustrative
          demo record hai (real live complaint nahi).
        </div>
      )}

      <div style={{ fontSize: 13.5, color: 'var(--muted)', display: 'flex', flexWrap: 'wrap', gap: 12, marginBottom: 10, alignItems: 'center' }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          <MapPin size={14} /> {report.place} · {report.city || 'Karachi'}
        </span>
        <a
          href={`https://www.google.com/maps?q=${report.lat},${report.lon}`}
          target="_blank"
          rel="noreferrer"
          className="text-link"
          style={{ fontSize: 12.5 }}
        >
          Google Maps par dekhein ↗
        </a>
        <span>
          <strong>{report.confirmations}</strong> tasdeeq
        </span>
        <span>ID: {report.id.slice(0, 8)}</span>
      </div>

      {report.description && <p style={{ marginTop: 4, fontSize: 14 }}>{report.description}</p>}

      {report.reuseFlagged && (
        <div className="banner banner-amber">
          <AlertTriangle size={15} style={{ verticalAlign: 'text-bottom', marginRight: 6 }} />
          <strong>Photo Reuse Alert:</strong> {report.reuseReason}
        </div>
      )}

      {(report.fakeFlags || 0) > 0 && (
        <div className="banner banner-red">
          <AlertTriangle size={15} style={{ verticalAlign: 'text-bottom', marginRight: 6 }} />
          <strong>Fake Report Flag ({report.fakeFlags}):</strong> Admin review ke liye bheja gaya
          hai. Delete sirf Platform Admin proof ke saath kar sakta hai.
        </div>
      )}

      {report.reviewNote && report.stage !== 'Resolved' && (
        <div className="banner banner-amber">
          <strong>Officer ne nayi tasveer mangi hai:</strong> {report.reviewNote}
        </div>
      )}

      {(report.before || report.after) && (
        <div>
          {report.before && report.after && (
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 6 }}>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setStackedPhotos((s) => !s)}
              >
                <Columns2 size={14} />{' '}
                {stackedPhotos ? 'Side-by-side compare' : 'Expand stacked view'}
              </button>
            </div>
          )}
          <div className={`photo-compare ${stackedPhotos ? 'stacked' : ''}`}>
            {report.before && (
              <div className="photo-frame">
                <img src={report.before} alt="Before site evidence" />
                {report.sample && (
                  <span className="thumb-tag" style={{ bottom: 42 }}>
                    Before · Sample
                  </span>
                )}
                <div className="photo-caption">
                  Pehle (Before){report.sample ? ' · Sample' : ''} ·{' '}
                  {new Date(report.created).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </div>
              </div>
            )}
            {report.after && (
              <div className="photo-frame">
                <img src={report.after} alt="After completion evidence" />
                {report.sample && (
                  <span className="thumb-tag" style={{ bottom: 42 }}>
                    After · Sample
                  </span>
                )}
                <div className="photo-caption">
                  Baad (After){report.sample ? ' · Sample' : ''} ·{' '}
                  {report.afterUploadedBy || 'Officer'}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {(report.aiReason || report.recyclingTip) && (
        <div className="banner banner-green" style={{ fontSize: 13 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 2 }}>
            <Sparkles size={14} />
            <strong>Photo Check: {report.aiVerdict}</strong>
          </div>
          {report.aiReason && <div style={{ fontWeight: 500 }}>{report.aiReason}</div>}
          {report.recyclingTip && (
            <div style={{ marginTop: 4, fontWeight: 500 }}>♻ {report.recyclingTip}</div>
          )}
        </div>
      )}

      {isWater && report.stage !== 'Resolved' && (
        <div className="banner banner-water" style={{ fontSize: 13 }}>
          <strong>Municipal Water Queue:</strong> Paani ki leakage aur drainage ke masail municipal
          Water Queue / Officer Desk hal karta hai (volunteer street-sweeping job nahi). Aap neeche
          is masle ki <strong>tasdeeq (Confirm sighting)</strong> kar sakte hain.
        </div>
      )}

      {/* Easy Name + Phone inputs for Confirm (Tasdeeq) & Waste-only Volunteer Claim */}
      {report.stage !== 'Resolved' &&
        (!report.confirmed || (isClaimableWaste && report.stage === 'Open')) && (
          <div
            style={{
              marginTop: 12,
              padding: 14,
              borderRadius: 14,
              background: 'var(--surface-subtle)',
              border: '1px solid var(--line)',
            }}
          >
            <strong style={{ fontSize: 13.5, display: 'block', marginBottom: 8 }}>
              {isClaimableWaste
                ? 'Tasdeeq ya Safai Claim karne ke liye Naam aur Number (private):'
                : 'Masle ki Tasdeeq (Confirm sighting) ke liye Naam aur Number (private):'}
            </strong>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 8, marginBottom: 10 }}>
              <input
                type="text"
                placeholder="Aapka Naam (e.g. Bilal)"
                value={actorName}
                onChange={(e) => setActorName(e.target.value)}
                style={{ padding: '9px 11px', borderRadius: 10, border: '1px solid var(--line-strong)', background: 'var(--surface)', color: 'var(--ink)' }}
              />
              <input
                type="tel"
                placeholder="Mobile Number (03XX-XXXXXXX)"
                value={actorPhone}
                onChange={(e) => setActorPhone(e.target.value)}
                style={{ padding: '9px 11px', borderRadius: 10, border: '1px solid var(--line-strong)', background: 'var(--surface)', color: 'var(--ink)' }}
              />
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {!report.confirmed && (
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={busy}
                  onClick={() => runAction({ action: 'confirm', id: report.id }, true)}
                >
                  <CheckCircle2 size={15} /> Report ki tasdeeq karein
                </button>
              )}
              {isClaimableWaste && report.stage === 'Open' && (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={busy}
                  onClick={() => runAction({ action: 'claim', id: report.id }, true)}
                >
                  <HandHelping size={15} /> Safai ka kaam claim karein
                </button>
              )}
            </div>
          </div>
        )}

      {/* Volunteer completion photo upload (Waste cleanup jobs only) */}
      {isClaimableWaste && report.mine && report.stage !== 'Resolved' && (
        <div
          style={{
            marginTop: 14,
            padding: 14,
            borderRadius: 14,
            background: 'var(--green-soft)',
            border: '1px solid var(--line-strong)',
          }}
        >
          <strong style={{ fontSize: 13.5, display: 'block', marginBottom: 6 }}>
            Safai mukammal? After-photo upload karein (Officer Desk review ke liye):
          </strong>
          <input type="file" accept="image/*" capture="environment" onChange={handleAfterFile} />
          {afterPreview && (
            <div style={{ marginTop: 8 }}>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={busy}
                onClick={() =>
                  runAction({ action: 'submit_evidence', id: report.id, photo: afterPreview })
                }
              >
                <Upload size={14} /> After-photo jama karein
              </button>
            </div>
          )}
        </div>
      )}

      {error && (
        <div className="field-error" role="alert">
          {error}
        </div>
      )}

      {fakeSuccess && (
        <div className="banner banner-green" style={{ marginTop: 10 }}>
          {fakeSuccess}
        </div>
      )}

      {/* Flag Fake Report */}
      <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--line)' }}>
        {!showFakeBox ? (
          <button
            type="button"
            className="text-link"
            style={{ color: 'var(--red)', fontSize: 13 }}
            onClick={() => {
              setShowFakeBox(true);
              setFakeSuccess('');
            }}
          >
            <AlertTriangle size={14} /> Fake ya ghalat report? Flag karein (Admin review)
          </button>
        ) : (
          <div style={{ background: 'var(--red-soft)', border: '1px solid var(--red-border)', borderRadius: 12, padding: 12 }}>
            <strong style={{ fontSize: 13, color: 'var(--red)', display: 'block', marginBottom: 6 }}>
              Fake Report Flag (Delete sirf Platform Admin proof ke saath kar sakta hai)
            </strong>
            <input
              type="text"
              maxLength={200}
              placeholder="Wajah likhein (maslan: purani photo hai / jagah ghalat hai)"
              value={fakeReason}
              onChange={(e) => setFakeReason(e.target.value)}
              style={{ width: '100%', padding: '8px 10px', borderRadius: 9, border: '1px solid var(--red-border)', background: 'var(--surface)', color: 'var(--ink)', marginBottom: 8 }}
            />
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="btn btn-emergency btn-sm"
                disabled={busy || !fakeReason.trim()}
                onClick={async () => {
                  await runAction({ action: 'mark_fake', id: report.id, reason: fakeReason.trim() });
                  setFakeReason('');
                  setShowFakeBox(false);
                  setFakeSuccess('Fake report flag Admin ko bhej diya gaya hai.');
                }}
              >
                Fake Flag Bhejein
              </button>
              <button type="button" className="btn btn-sm" onClick={() => setShowFakeBox(false)}>
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Nearby linked issues */}
      {related.length > 0 && (
        <div style={{ marginTop: 16 }}>
          <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--water)', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 5 }}>
            <Link2 size={14} /> Paas ka doosra masla (alag status rakhta hai)
          </div>
          {related.map(({ other, dist }) => (
            <div
              key={other.id}
              style={{
                borderLeft: '3px solid var(--water)',
                background: 'var(--water-soft)',
                padding: '10px 12px',
                borderRadius: '0 10px 10px 0',
                marginBottom: 8,
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 10,
                flexWrap: 'wrap',
              }}
            >
              <div>
                <strong style={{ display: 'block', fontSize: 13.5 }}>
                  {other.title}
                  {other.sample ? ' (Sample)' : ''}
                </strong>
                <span style={{ fontSize: 12, color: 'var(--ink-soft)' }}>
                  {other.type} · <strong>{other.stage}</strong> · {formatDistance(dist)} door
                </span>
              </div>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => onSelectTicket(other.id)}
              >
                Ticket kholein
              </button>
            </div>
          ))}
        </div>
      )}

      {report.history.length > 0 && (
        <div style={{ marginTop: 18 }}>
          <strong style={{ fontSize: 13, color: 'var(--muted)' }}>Status aur Tasdeeq History</strong>
          <ul className="history-list">
            {report.history.map((h, idx) => (
              <li key={idx}>
                <strong>{h.stage}</strong> — {h.note}
                <small>
                  {h.actorRole} · {new Date(h.at).toLocaleString()}
                </small>
              </li>
            ))}
          </ul>
        </div>
      )}
    </AccessibleModal>
  );
}
