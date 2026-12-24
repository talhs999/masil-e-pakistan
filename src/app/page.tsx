'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Plus,
  Trash2,
  Droplets,
  ChevronRight,
  MapPin,
  TreePine,
  Flame,
  Ambulance,
  Crosshair,
} from 'lucide-react';
import Header from '@/components/Header';
import HeatWaterPanel from '@/components/HeatWaterPanel';
import EmergencyModal from '@/components/EmergencyModal';
import ReportModal from '@/components/ReportModal';
import TicketModal from '@/components/TicketModal';
import AreaSearchBox from '@/components/AreaSearchBox';
import AiReportBot, { type AiPrefillPayload } from '@/components/AiReportBot';
import {
  EMERGENCY_TYPES,
  formatDistance,
  PAKISTAN_CITIES,
  WATER_TYPES,
} from '@/lib/karachi';
import {
  getCityCenter,
  inferCityWithinRadius,
  selectCityVolunteerJob,
} from '@/lib/location';
import type { ClientReport, IssueType } from '@/lib/types';

type FilterKey = 'All' | 'Waste' | 'Water' | 'My reports';

function statusClass(stage: ClientReport['stage']) {
  if (stage === 'Resolved') return 'status-resolved';
  if (stage === 'Under review') return 'status-review';
  if (stage === 'In progress') return 'status-progress';
  return 'status-open';
}

function statusLabel(stage: ClientReport['stage']) {
  if (stage === 'Under review') return 'Review';
  return stage;
}

export default function HomePage() {
  const [reports, setReports] = useState<ClientReport[]>([]);
  const [backendMode, setBackendMode] = useState<'supabase' | 'local'>('local');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [filter, setFilter] = useState<FilterKey>('All');
  const [showAll, setShowAll] = useState(false);
  const [city, setCity] = useState<string>('Karachi');
  const [area, setArea] = useState('All areas');
  const [selectedCoords, setSelectedCoords] = useState<{
    lat: number;
    lon: number;
    corroboratedCity?: string;
  } | null>(() => ({
    lat: getCityCenter('Karachi').lat,
    lon: getCityCenter('Karachi').lon,
    corroboratedCity: 'Karachi',
  }));
  const [locating, setLocating] = useState(false);
  const [locationLabel, setLocationLabel] = useState('');

  const [emergencyOpen, setEmergencyOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportInitialType, setReportInitialType] = useState<IssueType | null>(null);
  const [aiPrefill, setAiPrefill] = useState<AiPrefillPayload | null>(null);
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);

  const isCustomHomeCity =
    Boolean(city) &&
    city !== 'All Pakistan' &&
    !PAKISTAN_CITIES.some((c) => c.toLowerCase() === city.toLowerCase());

  function handleCityChange(nextCity: string) {
    setCity(nextCity);
    setArea('All areas');
    setLocationLabel('');
    if (nextCity === 'All Pakistan') {
      setSelectedCoords(null);
    } else {
      const center = getCityCenter(nextCity);
      setSelectedCoords({
        lat: center.lat,
        lon: center.lon,
        corroboratedCity: nextCity,
      });
    }
  }

  function autoDetectLocation() {
    if (!navigator.geolocation) {
      setLocationLabel('GPS available nahi — list se apna shehar aur ilaqa chunein');
      return;
    }
    setLocating(true);
    setLocationLabel('Map se aapka exact shehar aur ilaqa dhoond rahe hain...');
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lon = pos.coords.longitude;
        try {
          const res = await fetch(`/api/places?lat=${lat}&lon=${lon}`);
          if (res.ok) {
            const info = await res.json();
            if (info.outOfScope) {
              setLocationLabel('GPS location is outside Pakistan coverage.');
              setLocating(false);
              return;
            }
            if (info.verified && (info.city || info.area)) {
              const detCity = info.city || 'All Pakistan';
              const detArea = info.area || 'All areas';
              setCity(detCity);
              setArea(detArea);
              setSelectedCoords({
                lat,
                lon,
                corroboratedCity: info.city || undefined,
              });
              setLocationLabel(`Auto GPS: ${detCity} · ${detArea}`);
              setLocating(false);
              return;
            }
            if (Array.isArray(info.ambiguousCities) && info.ambiguousCities.length > 1) {
              setSelectedCoords({ lat, lon });
              setLocationLabel(
                `GPS near ${info.ambiguousCities.join(' / ')} boundary — please select your exact city above.`
              );
              setLocating(false);
              return;
            }
            if (info.source === 'approximate' && info.city && info.area) {
              setCity(info.city);
              setArea(info.area);
              setSelectedCoords({ lat, lon, corroboratedCity: info.city });
              setLocationLabel(`Auto GPS (approximate): near ${info.area}, ${info.city}`);
              setLocating(false);
              return;
            }
          }
        } catch {
          // fallback below
        }
        const nearby = inferCityWithinRadius(lat, lon, 35_000);
        if (nearby && nearby.city && nearby.area) {
          setCity(nearby.city);
          setArea(nearby.area);
          setSelectedCoords({ lat, lon, corroboratedCity: nearby.city });
          setLocationLabel(`Auto GPS (approximate): near ${nearby.area}, ${nearby.city}`);
        } else {
          setSelectedCoords({ lat, lon });
          setLocationLabel(
            `GPS (${lat.toFixed(4)}, ${lon.toFixed(4)}) — street/city unverified, please choose city manually`
          );
        }
        setLocating(false);
      },
      () => {
        setLocationLabel('Location permission band hai — upar se apna shehar aur ilaqa search karein');
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }

  const loadReports = useCallback(async (silent = false) => {
    try {
      const res = await fetch('/api/reports', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Reports load nahi ho sakin.');
      setReports(data.reports || []);
      if (data.backend) setBackendMode(data.backend);
      setLoadError('');
    } catch (err) {
      if (!silent) {
        setLoadError(err instanceof Error ? err.message : 'Reports load nahi ho sakin.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadReports(false);
    const timer = setInterval(() => {
      if (!document.hidden && !reportOpen && !selectedTicketId && !emergencyOpen) {
        loadReports(true);
      }
    }, 15000);
    return () => clearInterval(timer);
  }, [loadReports, reportOpen, selectedTicketId, emergencyOpen]);

  const filtered = reports.filter((r) => {
    if (city !== 'All Pakistan' && (r.city || 'Karachi') !== city) return false;
    if (
      area &&
      area !== 'All areas' &&
      !`${r.area} ${r.place}`.toLowerCase().includes(area.toLowerCase())
    ) {
      return false;
    }
    if (filter === 'All') return true;
    if (filter === 'My reports') return r.reportedByMe || r.mine;
    if (filter === 'Waste') return r.type === 'Garbage pile';
    if (filter === 'Water') return WATER_TYPES.includes(r.type);
    return true;
  });

  const visibleReports = showAll ? filtered : filtered.slice(0, 3);
  const selectedTicket = reports.find((r) => r.id === selectedTicketId) || null;
  const { job: firstVolunteerJob, distanceMeters: volunteerJobDist } = selectCityVolunteerJob({
    reports,
    city,
    referenceCoords: selectedCoords,
  });

  function openNewReport(type: IssueType | null) {
    setAiPrefill(null);
    setReportInitialType(type);
    setReportOpen(true);
  }

  return (
    <>
      <Header onOpenEmergency={() => setEmergencyOpen(true)} backendMode={backendMode} />

      <main className="page-shell">
        {/* Illustrated Hero Banner (Matches 01-Home.png) */}
        <section className="hero-banner">
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginBottom: 14, zIndex: 20, width: '100%' }}>
            <div className="area-pill-select" style={{ marginBottom: 0 }}>
              <MapPin size={15} color="var(--green)" />
              <select
                value={city}
                onChange={(e) => handleCityChange(e.target.value)}
                aria-label="Apna shehar chunein"
              >
                <option value="All Pakistan">All Pakistan</option>
                {isCustomHomeCity && <option value={city}>{city}</option>}
                {PAKISTAN_CITIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="hero-area-search-wrap">
              <AreaSearchBox
                city={city}
                area={area}
                compact
                allowAllAreas
                placeholder={`${city === 'All Pakistan' ? 'Pakistan' : city} area / city...`}
                onSelect={(sel) => {
                  if (sel.area === 'All areas') {
                    setArea('All areas');
                    if (city !== 'All Pakistan') {
                      const center = getCityCenter(city);
                      setSelectedCoords({
                        lat: center.lat,
                        lon: center.lon,
                        corroboratedCity: city,
                      });
                    } else {
                      setSelectedCoords(null);
                    }
                  } else {
                    setCity(sel.city);
                    setArea(sel.area);
                    setSelectedCoords({
                      lat: sel.lat,
                      lon: sel.lon,
                      corroboratedCity: sel.city,
                    });
                  }
                  setLocationLabel('');
                }}
              />
            </div>

            <button
              type="button"
              className="btn btn-sm"
              style={{ borderRadius: 12, background: 'var(--surface)' }}
              onClick={autoDetectLocation}
              disabled={locating}
            >
              <Crosshair size={14} color="var(--green)" />
              {locating ? 'Detecting...' : 'Auto GPS'}
            </button>
          </div>
          {locationLabel && (
            <small style={{ color: '#056046', fontWeight: 700, marginBottom: 8 }}>
              {locationLabel}
            </small>
          )}

          <h1>Apna Pakistan saaf rakhein.</h1>
          <p>Kachre ya paani ke masail report karein, tasdeeq karein aur safai track karein.</p>

          <button
            type="button"
            className="btn btn-primary"
            onClick={() => openNewReport(null)}
          >
            <Plus size={17} /> Report karein
          </button>
        </section>

        {/* Main 2-Column Home Grid */}
        <div className="home-grid">
          {/* Left Column: Latest Reports + Volunteer Jobs */}
          <div>
            <div className="section-bar">
              <h2>
                Taza reports — {city}
                {area !== 'All areas' ? ` · ${area}` : ''}
              </h2>
              <button
                type="button"
                className="text-link"
                onClick={() => setShowAll((s) => !s)}
              >
                {showAll ? 'Kam dekhein' : 'Sab dekhein'} <ChevronRight size={15} />
              </button>
            </div>

            <div className="filter-bar">
              <div className="filter-pills" role="tablist" aria-label="Filter reports">
                <button
                  type="button"
                  role="tab"
                  aria-selected={filter === 'All'}
                  className={`pill ${filter === 'All' ? 'active' : ''}`}
                  onClick={() => {
                    setFilter('All');
                    setShowAll(false);
                  }}
                >
                  All
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={filter === 'Waste'}
                  className={`pill ${filter === 'Waste' ? 'active' : ''}`}
                  onClick={() => {
                    setFilter('Waste');
                    setShowAll(false);
                  }}
                >
                  <Trash2 size={14} /> Kachra
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={filter === 'Water'}
                  className={`pill ${filter === 'Water' ? 'active' : ''}`}
                  onClick={() => {
                    setFilter('Water');
                    setShowAll(false);
                  }}
                >
                  <Droplets size={14} /> Paani
                </button>
              </div>

              <button
                type="button"
                className="text-link"
                onClick={() => setFilter(filter === 'My reports' ? 'All' : 'My reports')}
              >
                {filter === 'My reports' ? 'Sab reports' : 'Meri reports'} <ChevronRight size={15} />
              </button>
            </div>

            {loadError && (
              <div className="banner banner-red" role="alert">
                {loadError}
              </div>
            )}

            {loading ? (
              <div className="white-card" style={{ color: '#64786f' }}>
                Loading latest reports...
              </div>
            ) : visibleReports.length === 0 ? (
              <div className="white-card" style={{ color: '#64786f' }}>
                No reports in this view yet. Click <strong>Report karein</strong> to submit one.
              </div>
            ) : (
              <div className="report-stack">
                {visibleReports.map((r) => {
                  const isWater = WATER_TYPES.includes(r.type);
                  const isEm = EMERGENCY_TYPES.includes(r.type);
                  const catLabel = isWater ? 'Water' : isEm ? 'Emergency' : 'Waste';
                  const timeStr = new Date(r.created).toLocaleTimeString([], {
                    hour: 'numeric',
                    minute: '2-digit',
                  });

                  return (
                    <button
                      key={r.id}
                      type="button"
                      className="ticket-card"
                      onClick={() => {
                        setSelectedTicketId(r.id);
                      }}
                    >
                      <div className="thumb-wrap">
                        {r.before ? (
                          <img src={r.before} alt={r.title} />
                        ) : (
                          <div className="thumb-placeholder">
                            {isWater ? (
                              <Droplets size={24} color="#156594" />
                            ) : isEm ? (
                              r.type === 'Fire incident' ? (
                                <Flame size={24} color="#b42318" />
                              ) : (
                                <Ambulance size={24} color="#b42318" />
                              )
                            ) : (
                              <Trash2 size={24} color="#056046" />
                            )}
                          </div>
                        )}
                        {r.sample && <span className="thumb-tag">Sample</span>}
                      </div>

                      <div className="ticket-main">
                        <div className="ticket-top">
                          <span
                            className={`ticket-cat ${isWater ? 'water' : isEm ? 'emergency' : ''}`}
                          >
                            {catLabel}
                          </span>
                          <span className={`status-pill ${statusClass(r.stage)}`}>
                            {statusLabel(r.stage)}
                          </span>
                        </div>
                        <span className="ticket-title">{r.title}</span>
                        <div className="ticket-meta">
                          {r.place} · {timeStr}
                        </div>
                      </div>

                      <ChevronRight size={18} color="#64786f" style={{ flex: 'none' }} />
                    </button>
                  );
                })}
              </div>
            )}

            {/* Volunteer Jobs Card — strictly scoped to selected city */}
            <section className="white-card" style={{ marginTop: 22 }}>
              <div className="section-bar" style={{ marginBottom: 14 }}>
                <h2 style={{ fontSize: 18 }}>
                  Volunteer jobs · {city}
                </h2>
                {firstVolunteerJob && (
                  <button
                    type="button"
                    className="text-link"
                    onClick={() => {
                      setFilter('Waste');
                      setShowAll(true);
                    }}
                  >
                    View all <ChevronRight size={15} />
                  </button>
                )}
              </div>

              {firstVolunteerJob ? (
                <>
                  <div className="volunteer-row">
                    <span className="soft-icon-box green">
                      <TreePine size={20} />
                    </span>
                    <div>
                      <strong style={{ display: 'block', fontSize: 15 }}>
                        {firstVolunteerJob.area} ({firstVolunteerJob.city || 'Karachi'}) —{' '}
                        {firstVolunteerJob.title}
                      </strong>
                      <span style={{ fontSize: 12.5, color: 'var(--muted)' }}>
                        {volunteerJobDist !== null
                          ? `~${formatDistance(volunteerJobDist)} from selected location · `
                          : `${firstVolunteerJob.place} · `}
                        1 volunteer needed
                        {firstVolunteerJob.sample ? ' · Sample ticket' : ''}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    className="btn"
                    style={{ width: '100%' }}
                    onClick={() => setSelectedTicketId(firstVolunteerJob.id)}
                  >
                    <ChevronRight size={16} /> View job
                  </button>
                </>
              ) : (
                <p style={{ margin: 0, fontSize: 13.5, color: 'var(--muted)' }}>
                  No open volunteer waste-cleanup jobs in <strong>{city}</strong> right now.
                </p>
              )}
            </section>
          </div>

          {/* Right Column: Heat Alert + Water & Shade */}
          <HeatWaterPanel
            cityName={city}
            areaName={area}
            referenceCoords={
              selectedTicket &&
              (city === 'All Pakistan' || (selectedTicket.city || 'Karachi') === city)
                ? { lat: selectedTicket.lat, lon: selectedTicket.lon }
                : selectedCoords
            }
          />
        </div>
      </main>

      <EmergencyModal
        open={emergencyOpen}
        onClose={() => setEmergencyOpen(false)}
        onLogIncident={(type) => openNewReport(type)}
      />

      <ReportModal
        open={reportOpen}
        initialType={reportInitialType}
        aiPrefill={aiPrefill}
        defaultCity={city === 'All Pakistan' ? selectedCoords?.corroboratedCity || 'All Pakistan' : city}
        defaultArea={area}
        defaultCoords={selectedCoords}
        existingReports={reports}
        onClose={() => {
          setReportOpen(false);
          setAiPrefill(null);
        }}
        onCreated={(nextReports, createdId) => {
          setReports(nextReports);
          if (createdId) setSelectedTicketId(createdId);
        }}
        onConfirmedExisting={(nextReports, existingId) => {
          setReports(nextReports);
          setSelectedTicketId(existingId);
        }}
        onOpenEmergency={() => setEmergencyOpen(true)}
      />

      <AiReportBot
        currentCity={city}
        currentArea={area}
        onApplyDraft={(payload) => {
          setAiPrefill(payload);
          setReportInitialType(payload.draft.type);
          setReportOpen(true);
        }}
      />

      <TicketModal
        report={selectedTicket}
        allReports={reports}
        onClose={() => setSelectedTicketId(null)}
        onSelectTicket={(id) => setSelectedTicketId(id)}
        onUpdated={(nextReports) => setReports(nextReports)}
      />
    </>
  );
}
