'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { X, Upload, CheckCircle2, AlertTriangle, PhoneCall, Info } from 'lucide-react';
import {
  distanceMeters,
  EMERGENCY_TYPES,
  formatDistance,
  ISSUE_TYPES,
} from '@/lib/karachi';
import { resolveInheritedLocation } from '@/lib/location';
import {
  resolveLandmarkOnLocationChange,
  resolveModalOpenState,
  type LandmarkSource,
} from '@/lib/reportDraft';
import { inspectAndCompressImageFile } from '@/lib/image';
import type { PhotoAuthenticityReport } from '@/lib/photoAuthenticity';
import type { ClientReport, IssueType } from '@/lib/types';
import AccessibleModal from './AccessibleModal';
import type { AiPrefillPayload } from './AiReportBot';
import MapPicker from './MapPicker';

interface ReportModalProps {
  open: boolean;
  initialType?: IssueType | null;
  aiPrefill?: AiPrefillPayload | null;
  defaultCity?: string;
  defaultArea: string;
  defaultCoords?: { lat: number; lon: number; corroboratedCity?: string } | null;
  existingReports: ClientReport[];
  onClose: () => void;
  onCreated: (reports: ClientReport[], createdId?: string) => void;
  onConfirmedExisting: (reports: ClientReport[], existingId: string) => void;
  onOpenEmergency: () => void;
}

const TYPE_LABELS: Record<IssueType, string> = {
  'Garbage pile': 'Kachre ka dher (Garbage)',
  'Standing water': 'Jama paani (Standing water)',
  'Water leak': 'Paani ki leakage (Water leak)',
  'Fire incident': 'Aag ka hadsa (Fire)',
  'Ambulance request': 'Ambulance madad',
};

export default function ReportModal({
  open,
  initialType,
  aiPrefill = null,
  defaultCity = 'Karachi',
  defaultArea,
  defaultCoords = null,
  existingReports,
  onClose,
  onCreated,
  onConfirmedExisting,
  onOpenEmergency,
}: ReportModalProps) {
  const initialLoc = resolveInheritedLocation({
    homeCity: defaultCity,
    homeArea: defaultArea,
    homeCoords: defaultCoords,
  });

  const [selectedType, setSelectedType] = useState<IssueType | null>(initialType ?? null);
  const [reporterName, setReporterName] = useState('');
  const [reporterPhone, setReporterPhone] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [city, setCity] = useState(initialLoc.city);
  const [area, setArea] = useState(initialLoc.area);
  const [place, setPlace] = useState('');
  const [landmarkSource, setLandmarkSource] = useState<LandmarkSource>('empty');
  const [restoredDraft, setRestoredDraft] = useState(false);
  const [lat, setLat] = useState(initialLoc.lat);
  const [lon, setLon] = useState(initialLoc.lon);
  const [cityConflict, setCityConflict] = useState<{
    needsConfirmation: boolean;
    notice: string;
    candidates: string[];
  }>({
    needsConfirmation: initialLoc.needsCityConfirmation,
    notice: initialLoc.conflictNotice,
    candidates: initialLoc.candidateCities,
  });
  const [photoData, setPhotoData] = useState('');
  const [photoAuth, setPhotoAuth] = useState<PhotoAuthenticityReport | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const wasOpenRef = useRef(false);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('masailUser') || '{}');
      if (saved.name) setReporterName(saved.name);
      if (saved.phone) setReporterPhone(saved.phone);
    } catch {
      // ignore
    }
  }, [open]);

  function resetDraftToHome(targetType: IssueType | null = null) {
    const inherited = resolveInheritedLocation({
      homeCity: defaultCity,
      homeArea: defaultArea,
      homeCoords: defaultCoords,
    });
    setSelectedType(targetType);
    setTitle('');
    setDescription('');
    setPlace('');
    setLandmarkSource('empty');
    setPhotoData('');
    setPhotoAuth(null);
    setCity(inherited.city);
    setArea(inherited.area);
    setLat(inherited.lat);
    setLon(inherited.lon);
    setCityConflict({
      needsConfirmation: inherited.needsCityConfirmation,
      notice: inherited.conflictNotice,
      candidates: inherited.candidateCities,
    });
    setRestoredDraft(false);
    setError('');
  }

  useEffect(() => {
    const justOpened = open && !wasOpenRef.current;

    if (justOpened) {
      if (aiPrefill?.draft) {
        const d = aiPrefill.draft;
        const aiLoc = resolveInheritedLocation({
          homeCity: d.city || defaultCity,
          homeArea: d.area || defaultArea,
          homeCoords: defaultCoords,
        });
        setSelectedType(d.type);
        setTitle(d.title);
        setDescription(d.description);
        setPlace(d.landmark || '');
        setLandmarkSource(d.landmark ? 'user' : 'empty');
        setCity(aiLoc.city);
        setArea(d.area || aiLoc.area);
        setLat(aiLoc.lat);
        setLon(aiLoc.lon);
        setCityConflict({
          needsConfirmation: aiLoc.needsCityConfirmation,
          notice: aiLoc.conflictNotice,
          candidates: aiLoc.candidateCities,
        });
        if (aiPrefill.photoData) setPhotoData(aiPrefill.photoData);
        if (aiPrefill.photoAuthenticity) setPhotoAuth(aiPrefill.photoAuthenticity);
        setRestoredDraft(false);
        setError('');
        wasOpenRef.current = open;
        return;
      }

      const inherited = resolveInheritedLocation({
        homeCity: defaultCity,
        homeArea: defaultArea,
        homeCoords: defaultCoords,
      });
      const resolved = resolveModalOpenState({
        initialType: initialType ?? null,
        existingDraft: {
          selectedType,
          title,
          description,
          photoData,
          place,
          landmarkSource,
          city,
          area,
          lat,
          lon,
        },
        inheritedLocation: inherited,
      });

      setSelectedType(resolved.selectedType);
      setTitle(resolved.title);
      setDescription(resolved.description);
      setPhotoData(resolved.photoData);
      setPlace(resolved.place);
      setLandmarkSource(resolved.landmarkSource);
      setCity(resolved.city);
      setArea(resolved.area);
      setLat(resolved.lat);
      setLon(resolved.lon);
      setCityConflict({
        needsConfirmation: resolved.needsCityConfirmation,
        notice: resolved.conflictNotice,
        candidates: resolved.candidateCities,
      });
      setRestoredDraft(resolved.restoredDraft);
      setError('');
    }
    wasOpenRef.current = open;
  }, [
    open,
    defaultCity,
    defaultArea,
    defaultCoords,
    initialType,
    aiPrefill,
    selectedType,
    title,
    description,
    photoData,
    place,
    landmarkSource,
    city,
    area,
    lat,
    lon,
  ]);

  const activeType = selectedType ?? initialType ?? null;
  const isEmergency = activeType ? EMERGENCY_TYPES.includes(activeType) : false;

  // Separate live resident sightings from sample demo fixtures so demo data is NEVER presented as live evidence!
  const { nearbyLiveDuplicates, nearbySampleCount } = useMemo(() => {
    if (!activeType || isEmergency) {
      return { nearbyLiveDuplicates: [], nearbySampleCount: 0 };
    }
    const inRadius = existingReports
      .filter((r) => r.type === activeType && r.stage !== 'Resolved')
      .map((r) => ({ report: r, dist: distanceMeters(lat, lon, r.lat, r.lon) }))
      .filter((x) => x.dist <= 100)
      .sort((a, b) => a.dist - b.dist);

    return {
      nearbyLiveDuplicates: inRadius.filter((x) => !x.report.sample).slice(0, 3),
      nearbySampleCount: inRadius.filter((x) => x.report.sample).length,
    };
  }, [activeType, isEmergency, existingReports, lat, lon]);

  function persistContact(name: string, phone: string) {
    try {
      localStorage.setItem('masailUser', JSON.stringify({ name: name.trim(), phone: phone.trim() }));
    } catch {
      // ignore
    }
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    try {
      const { dataUrl, authenticity } = await inspectAndCompressImageFile(file);
      setPhotoAuth(authenticity);
      if (!authenticity.allowed) {
        setPhotoData('');
        setError(authenticity.summary);
        return;
      }
      setPhotoData(dataUrl);
    } catch {
      setError('Tasveer load nahi ho saki. Doosri fresh camera photo select karein.');
    }
  }

  async function handleConfirmExisting(id: string) {
    if (!reporterName.trim() || !reporterPhone.trim()) {
      setError('Tasdeeq karne ke liye apna naam aur mobile number likhein.');
      return;
    }
    persistContact(reporterName, reporterPhone);
    setSubmitting(true);
    setError('');
    try {
      const res = await fetch('/api/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'confirm',
          id,
          actorName: reporterName.trim(),
          actorPhone: reporterPhone.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Tasdeeq nahi ho saki.');
      onConfirmedExisting(data.reports, id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Tasdeeq nahi ho saki.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!activeType) return;
    if (!reporterName.trim() || !reporterPhone.trim()) {
      setError('Apna naam aur mobile number zaroor likhein.');
      return;
    }
    if (!city.trim() || city === 'All Pakistan') {
      setError('Report jama karne se pehle shehar (City) muntakhib ya type karein.');
      return;
    }
    if (!area.trim() || area === 'All areas') {
      setError('Apna ilaqa / mohalla select ya type karein.');
      return;
    }
    if (cityConflict.needsConfirmation) {
      setError('Upar diye gaye buttons se exact shehar (City) confirm karein.');
      return;
    }
    if (!isEmergency && !photoData) {
      setError('Report bhejne se pehle fresh camera photo (< 24 ghante purani) lagayein.');
      return;
    }
    if (!isEmergency && photoAuth && !photoAuth.allowed) {
      setError(photoAuth.summary);
      return;
    }

    persistContact(reporterName, reporterPhone);
    setSubmitting(true);
    setError('');
    try {
      let aiVerdict = isEmergency ? 'Emergency logged' : 'Pending review';
      let aiReason = photoAuth?.summary || '';
      let recyclingTip = '';

      if (!isEmergency && photoData) {
        try {
          const aiRes = await fetch('/api/verify-photo', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              photo: photoData,
              type: activeType,
              title,
              authenticitySummary: photoAuth?.summary || '',
            }),
          });
          if (aiRes.ok) {
            const aiData = await aiRes.json();
            aiVerdict = aiData.verdict || aiVerdict;
            const authTag = aiData.authenticityVerdict
              ? ` [${aiData.authenticityVerdict}: ${aiData.authenticityNote || ''}]`
              : '';
            aiReason = `${aiData.reason || ''}${authTag}`.trim();
            recyclingTip = aiData.recyclingTip || '';
          }
        } catch {
          // Graceful fallback
        }
      }

      const res = await fetch('/api/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create',
          type: activeType,
          reporterName: reporterName.trim(),
          reporterPhone: reporterPhone.trim(),
          title,
          description,
          city: city.trim(),
          area: area.trim(),
          place: `${place.trim()} · ${area.trim()}`,
          lat,
          lon,
          photo: photoData,
          aiVerdict,
          aiReason,
          recyclingTip,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Report submit nahi ho saki.');

      setSelectedType(null);
      setTitle('');
      setDescription('');
      setPlace('');
      setLandmarkSource('empty');
      setRestoredDraft(false);
      setPhotoData('');
      setPhotoAuth(null);
      onCreated(data.reports, data.createdId);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload fail hua. Aapki maloomat mehfooz hain.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AccessibleModal open={open} onClose={onClose} labelledBy="report-modal-title">
      <div className="modal-head">
        <div>
          <p className="kicker">Nayi Report Darj Karein</p>
          <h2 id="report-modal-title">
            {activeType ? TYPE_LABELS[activeType] : 'Masla muntakhib karein'}
          </h2>
        </div>
        <button type="button" className="btn btn-sm" onClick={onClose} aria-label="Close">
          <X size={16} />
        </button>
      </div>

      {!activeType ? (
        <div>
          <p style={{ marginTop: 0, color: 'var(--muted)', fontSize: 14 }}>
            Apni gali ya ilaqe ka masla chunein. Fire ya Ambulance ke liye fori rabta (Emergency
            help) upar maujood hai.
          </p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 10 }}>
            {ISSUE_TYPES.map((t, idx) => {
              const em = EMERGENCY_TYPES.includes(t);
              return (
                <button
                  key={t}
                  type="button"
                  data-autofocus={idx === 0 ? 'true' : undefined}
                  className={`btn ${em ? 'btn-emergency' : ''}`}
                  style={{ minHeight: 58, justifyContent: 'flex-start' }}
                  onClick={() => setSelectedType(t)}
                >
                  {TYPE_LABELS[t]}
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit}>
          {restoredDraft && (
            <div className="banner banner-amber" role="status">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <span>
                  Saved draft restored ({city}{area ? ` · ${area}` : ''}).
                </span>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => resetDraftToHome(initialType ?? null)}
                >
                  Discard draft &amp; reset
                </button>
              </div>
            </div>
          )}

          {isEmergency && (
            <div className="banner banner-red">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <span>
                  <AlertTriangle size={15} style={{ verticalAlign: 'text-bottom', marginRight: 5 }} />
                  Ticket bhejne se emergency call nahi lagti — fori rabte ke liye neeche button
                  dabayein.
                </span>
                <button
                  type="button"
                  className="btn btn-emergency btn-sm"
                  onClick={() => {
                    onClose();
                    onOpenEmergency();
                  }}
                >
                  <PhoneCall size={14} /> Emergency Rabta
                </button>
              </div>
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10 }}>
            <div className="field" style={{ marginTop: 0 }}>
              <label htmlFor="reporter-name">Aapka Naam (Your Name)</label>
              <input
                id="reporter-name"
                data-autofocus="true"
                required
                maxLength={60}
                placeholder="Maslan: Ahmed Ali"
                value={reporterName}
                onChange={(e) => setReporterName(e.target.value)}
              />
            </div>
            <div className="field" style={{ marginTop: 0 }}>
              <label htmlFor="reporter-phone">Mobile Number (Private — Admin/Officer only)</label>
              <input
                id="reporter-phone"
                type="tel"
                required
                maxLength={24}
                placeholder="03XX-XXXXXXX"
                value={reporterPhone}
                onChange={(e) => setReporterPhone(e.target.value)}
              />
            </div>
          </div>

          {!isEmergency && (
            <div className="field">
              <label htmlFor="report-photo">Site ki Tasveer (Live Camera ya &lt; 24 ghante purani photo)</label>
              <input
                id="report-photo"
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleFileChange}
              />
              {photoAuth && (
                <div
                  className={`banner ${
                    !photoAuth.allowed
                      ? 'banner-red'
                      : photoAuth.freshness === 'fresh'
                        ? 'banner-green'
                        : 'banner-amber'
                  }`}
                  style={{ marginTop: 8, marginBottom: 0, fontSize: 12.5 }}
                >
                  {photoAuth.summary}
                </div>
              )}
              {photoData && (
                <div className="photo-frame" style={{ marginTop: 8 }}>
                  <img src={photoData} alt="Selected site preview" />
                  <div className="photo-caption">
                    <Upload size={13} style={{ verticalAlign: 'middle', marginRight: 5 }} />
                    Tasveer tayyar hai (EXIF checked &amp; stripped for privacy)
                  </div>
                </div>
              )}
            </div>
          )}

          <MapPicker
            city={city}
            area={area}
            lat={lat}
            lon={lon}
            onChange={({ city: c, area: a, landmark, lat: la, lon: lo, ambiguousCities }) => {
              setCity(c);
              setArea(a);
              setLat(la);
              setLon(lo);
              if (ambiguousCities && ambiguousCities.length > 1) {
                setCityConflict({
                  needsConfirmation: true,
                  notice: `Pin sits near ${ambiguousCities.join(' / ')} boundary. Confirm exact city:`,
                  candidates: ambiguousCities,
                });
              } else {
                setCityConflict({ needsConfirmation: false, notice: '', candidates: [] });
              }
              const nextLandmark = resolveLandmarkOnLocationChange({
                currentPlace: place,
                landmarkSource,
                incomingLandmark: landmark,
              });
              setPlace(nextLandmark.place);
              setLandmarkSource(nextLandmark.landmarkSource);
            }}
          />

          {cityConflict.needsConfirmation && (
            <div className="banner banner-amber" style={{ marginTop: 10 }}>
              <div style={{ marginBottom: 8 }}>{cityConflict.notice}</div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {cityConflict.candidates.map((cand) => (
                  <button
                    key={cand}
                    type="button"
                    className={`btn btn-sm ${city === cand ? 'btn-primary' : ''}`}
                    onClick={() => {
                      setCity(cand);
                      setCityConflict({ needsConfirmation: false, notice: '', candidates: [] });
                    }}
                  >
                    Confirm {cand}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Live resident duplicates within 100m (Sample demo records are NEVER offered as live evidence!) */}
          {nearbyLiveDuplicates.length > 0 && (
            <div className="banner banner-amber" style={{ marginTop: 12 }}>
              <div style={{ fontWeight: 700, marginBottom: 6 }}>
                100 metre ke andar yehi live report maujood hai — duplicate ke bajaye tasdeeq karein?
              </div>
              {nearbyLiveDuplicates.map(({ report, dist }) => (
                <div
                  key={report.id}
                  style={{
                    background: 'var(--surface)',
                    border: '1px solid var(--amber-border)',
                    borderRadius: 10,
                    padding: 10,
                    marginTop: 6,
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 10,
                    flexWrap: 'wrap',
                  }}
                >
                  <div>
                    <strong style={{ display: 'block', fontSize: 13.5, color: 'var(--ink)' }}>
                      {report.title}
                    </strong>
                    <span style={{ fontSize: 12, color: 'var(--muted)' }}>
                      {report.place} · {formatDistance(dist)} door · {report.confirmations} tasdeeq
                    </span>
                  </div>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={submitting || report.confirmed}
                    onClick={() => handleConfirmExisting(report.id)}
                  >
                    <CheckCircle2 size={14} />{' '}
                    {report.confirmed ? 'Tasdeeq shuda' : 'Tasdeeq karein'}
                  </button>
                </div>
              ))}
            </div>
          )}

          {nearbyLiveDuplicates.length === 0 && nearbySampleCount > 0 && (
            <div
              className="banner banner-water"
              style={{ marginTop: 10, fontSize: 12.5, display: 'flex', gap: 7, alignItems: 'center' }}
            >
              <Info size={15} style={{ flex: 'none' }} />
              <span>
                Note: {nearbySampleCount} illustrative <strong>Sample</strong> demo ticket(s) near
                this spot are excluded from live duplicate confirmation. You can submit a real
                report below.
              </span>
            </div>
          )}

          <div className="field">
            <label htmlFor="report-title">Masle ka mukhtasar bayan (Short description)</label>
            <input
              id="report-title"
              required
              maxLength={120}
              placeholder={
                activeType === 'Garbage pile'
                  ? 'Maslan: Gali ke kone par kachre ka dher'
                  : 'Maslan: Blue shutter ke paas paani ka pipe phata hua hai'
              }
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="report-landmark">Qareebi Nishani (Landmark / Gali / Masjid)</label>
            <input
              id="report-landmark"
              required
              maxLength={100}
              placeholder="Maslan: Block 13-D, Green gate ke samne"
              value={place}
              onChange={(e) => {
                const val = e.target.value;
                setPlace(val);
                setLandmarkSource(val.trim() ? 'user' : 'empty');
              }}
            />
          </div>

          <div className="field">
            <label htmlFor="report-notes">Mazeed tafseel (Optional)</label>
            <textarea
              id="report-notes"
              rows={2}
              maxLength={400}
              placeholder="Volunteers ya municipal team ke liye koi khaas baat..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          {error && (
            <div className="field-error" role="alert">
              {error}
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, marginTop: 16 }}>
            <button
              type="button"
              className="btn"
              onClick={() => {
                setSelectedType(null);
                setError('');
              }}
            >
              ← Masla badlein
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Bhej rahe hain...' : 'Report jama karein'}
            </button>
          </div>
        </form>
      )}
    </AccessibleModal>
  );
}
