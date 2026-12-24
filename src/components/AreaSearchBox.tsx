'use client';

import { useEffect, useRef, useState } from 'react';
import { MapPin, Search, Loader2 } from 'lucide-react';
import { getAreasForCity } from '@/lib/karachi';

export interface PlaceSelection {
  city: string;
  area: string;
  landmark?: string;
  lat: number;
  lon: number;
}

interface AreaSearchBoxProps {
  city: string;
  area: string;
  placeholder?: string;
  compact?: boolean;
  allowAllAreas?: boolean;
  onSelect: (sel: PlaceSelection) => void;
}

interface ApiPlaceResult {
  city: string;
  area: string;
  landmark: string;
  displayName: string;
  lat: number;
  lon: number;
}

/**
 * OSMF Nominatim-compliant Area & Street Picker:
 * - Typing filters local built-in neighbourhoods ONLY (ZERO keystroke/autocomplete network calls!).
 * - Remote map lookup (/api/places?explicit=1) fires ONLY when the user explicitly presses Enter
 *   or clicks the "Search map" button.
 * - Displays required © OpenStreetMap contributors attribution & cached provenance.
 */
export default function AreaSearchBox({
  city,
  area,
  placeholder,
  compact = false,
  allowAllAreas = false,
  onSelect,
}: AreaSearchBoxProps) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [remoteResults, setRemoteResults] = useState<ApiPlaceResult[]>([]);
  const [remoteMeta, setRemoteMeta] = useState<{
    attribution: string;
    cached: boolean;
    notice?: string;
    searchedFor: string;
  } | null>(null);
  const boxRef = useRef<HTMLDivElement | null>(null);

  const presetAreas = getAreasForCity(city);

  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  // Reset remote results when city changes
  useEffect(() => {
    setRemoteResults([]);
    setRemoteMeta(null);
  }, [city]);

  async function runExplicitRemoteSearch() {
    const trimmed = query.trim();
    if (trimmed.length < 2 || loading) return;

    setLoading(true);
    setOpen(true);
    try {
      const res = await fetch(
        `/api/places?explicit=1&city=${encodeURIComponent(city)}&q=${encodeURIComponent(trimmed)}`
      );
      const data = await res.json();
      if (res.ok) {
        setRemoteResults(data.results || []);
        setRemoteMeta({
          attribution: data.attribution || '',
          cached: Boolean(data.cached),
          notice: data.notice,
          searchedFor: trimmed,
        });
      } else {
        setRemoteResults([]);
        setRemoteMeta({
          attribution: '',
          cached: false,
          notice: data.error || 'Map search could not complete.',
          searchedFor: trimmed,
        });
      }
    } catch {
      setRemoteResults([]);
      setRemoteMeta({
        attribution: '',
        cached: false,
        notice: 'Offline or map service unreachable — pick a local area or drop a map pin.',
        searchedFor: trimmed,
      });
    } finally {
      setLoading(false);
    }
  }

  const filteredPresets = query.trim()
    ? presetAreas.filter((a) =>
        `${a.name} ${a.city}`.toLowerCase().includes(query.trim().toLowerCase())
      )
    : presetAreas;

  return (
    <div ref={boxRef} className="area-search-root">
      <div className={compact ? 'area-pill-select area-search-input-row' : 'area-search-box-row'}>
        <Search size={14} color="var(--green)" style={{ flex: 'none' }} />
        <input
          type="text"
          value={open ? query : area === 'All areas' ? 'Tamam ilaqe (All areas)' : area}
          onFocus={() => {
            setQuery('');
            setOpen(true);
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              runExplicitRemoteSearch();
            } else if (e.key === 'ArrowDown') {
              setOpen(true);
            }
          }}
          placeholder={
            placeholder ||
            `${city === 'All Pakistan' ? 'Pakistan' : city} area / street...`
          }
          aria-label="Filter area or press Enter to search map"
        />
        {query.trim().length >= 2 && (
          <button
            type="button"
            className="area-explicit-search-btn"
            disabled={loading}
            onClick={runExplicitRemoteSearch}
            title="Explicitly search map for this street or city"
          >
            {loading ? <Loader2 size={13} /> : 'Find'}
          </button>
        )}
      </div>

      {open && (
        <div className="area-suggestions-dropdown">
          <div style={{ padding: '4px 8px', fontSize: 11, fontWeight: 700, color: 'var(--muted)' }}>
            {query.trim().length >= 2
              ? 'Local presets below · Press Enter or "Find" to search full street map'
              : `${city} local areas (type & press Find for any street/town)`}
          </div>

          {query.trim().length >= 2 && (
            <button
              type="button"
              className="area-explicit-banner-btn"
              disabled={loading}
              onClick={runExplicitRemoteSearch}
            >
              <Search size={13} />
              <span>
                {loading
                  ? `Searching map for "${query.trim()}"...`
                  : `Search street map for "${query.trim()}" (${city})`}
              </span>
            </button>
          )}

          {remoteMeta?.notice && (
            <div style={{ padding: '6px 8px', fontSize: 11.5, color: 'var(--amber)' }}>
              {remoteMeta.notice}
            </div>
          )}

          {/* Explicit Map Search Results */}
          {remoteResults.length > 0 && (
            <div style={{ borderBottom: '1px solid var(--line)', marginBottom: 4, paddingBottom: 4 }}>
              {remoteResults.map((r, i) => (
                <button
                  key={`rem-${i}`}
                  type="button"
                  className="area-option-btn"
                  onClick={() => {
                    onSelect({
                      city: r.city,
                      area: r.area,
                      landmark: r.landmark,
                      lat: r.lat,
                      lon: r.lon,
                    });
                    setQuery('');
                    setOpen(false);
                  }}
                >
                  <MapPin size={14} color="var(--green)" style={{ flex: 'none', marginTop: 3 }} />
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <strong style={{ display: 'block', fontSize: 13 }}>
                      {r.area} · {r.city}
                    </strong>
                    <span
                      style={{
                        display: 'block',
                        fontSize: 11.5,
                        color: 'var(--muted)',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {r.displayName}
                    </span>
                  </div>
                </button>
              ))}
              {remoteMeta?.attribution && (
                <div style={{ padding: '4px 8px', fontSize: 10.5, color: 'var(--muted)' }}>
                  {remoteMeta.attribution}
                  {remoteMeta.cached ? ' · Cached' : ''}
                </div>
              )}
            </div>
          )}

          {remoteMeta &&
            !loading &&
            !remoteMeta.notice &&
            remoteResults.length === 0 && (
              <div style={{ padding: '6px 8px', fontSize: 12, color: 'var(--muted)' }}>
                No map match found for &ldquo;{remoteMeta.searchedFor}&rdquo; in Pakistan.
              </div>
            )}

          {allowAllAreas && !query.trim() && (
            <button
              type="button"
              className="area-option-btn"
              style={{
                background: area === 'All areas' ? 'var(--green-soft)' : 'transparent',
                fontWeight: 700,
              }}
              onClick={() => {
                const first = presetAreas[0];
                onSelect({
                  city,
                  area: 'All areas',
                  lat: first?.lat ?? 30.3753,
                  lon: first?.lon ?? 69.3451,
                });
                setOpen(false);
              }}
            >
              Tamam ilaqe — {city} (All areas)
            </button>
          )}

          {/* Local Offline Preset Areas */}
          {filteredPresets.map((a) => (
            <button
              key={`${a.city}-${a.name}`}
              type="button"
              className="area-option-btn"
              style={{
                background: area === a.name ? 'var(--green-soft)' : 'transparent',
              }}
              onClick={() => {
                onSelect({
                  city: a.city,
                  area: a.name,
                  lat: a.lat,
                  lon: a.lon,
                });
                setQuery('');
                setOpen(false);
              }}
            >
              <MapPin size={14} color="var(--green)" style={{ flex: 'none' }} />
              <span style={{ minWidth: 0 }}>
                <strong>{a.name}</strong>{' '}
                {city === 'All Pakistan' && (
                  <span style={{ color: 'var(--muted)', fontSize: 12 }}>({a.city})</span>
                )}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
