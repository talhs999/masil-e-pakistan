'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Crosshair, ExternalLink, MapPin, Navigation } from 'lucide-react';
import { PAKISTAN_CITIES } from '@/lib/karachi';
import { resolveCitySwitch } from '@/lib/location';
import AreaSearchBox from './AreaSearchBox';

declare global {
  interface Window {
    google?: {
      maps: {
        Map: new (
          el: HTMLElement,
          opts: {
            center: { lat: number; lng: number };
            zoom: number;
            mapTypeControl?: boolean;
            streetViewControl?: boolean;
          }
        ) => {
          addListener: (
            event: string,
            cb: (e: { latLng?: { lat: () => number; lng: () => number } }) => void
          ) => void;
          panTo: (pos: { lat: number; lng: number }) => void;
        };
        Marker: new (opts: {
          position: { lat: number; lng: number };
          map: unknown;
          draggable?: boolean;
        }) => {
          setPosition: (pos: { lat: number; lng: number }) => void;
          addListener: (
            event: string,
            cb: (e: { latLng?: { lat: () => number; lng: () => number } }) => void
          ) => void;
        };
      };
    };
  }
}

interface MapPickerProps {
  city: string;
  area: string;
  lat: number;
  lon: number;
  onChange: (next: {
    city: string;
    area: string;
    landmark?: string;
    lat: number;
    lon: number;
    mode: 'gps' | 'pin' | 'manual';
    ambiguousCities?: string[];
  }) => void;
}

export default function MapPicker({ city, area, lat, lon, onChange }: MapPickerProps) {
  const [mode, setMode] = useState<'gps' | 'pin' | 'manual'>('pin');
  const [gpsStatus, setGpsStatus] = useState<string>('');
  const [googleReady, setGoogleReady] = useState(false);

  const mapDivRef = useRef<HTMLDivElement | null>(null);
  const gMapRef = useRef<InstanceType<NonNullable<Window['google']>['maps']['Map']> | null>(null);
  const gMarkerRef = useRef<InstanceType<NonNullable<Window['google']>['maps']['Marker']> | null>(null);

  const leafletMapRef = useRef<import('leaflet').Map | null>(null);
  const leafletMarkerRef = useRef<import('leaflet').Marker | null>(null);
  const lookupSeqRef = useRef(0);
  const latestCityRef = useRef(city);
  const latestAreaRef = useRef(area);
  const latestOnChangeRef = useRef(onChange);

  latestCityRef.current = city;
  latestAreaRef.current = area;
  latestOnChangeRef.current = onChange;

  const googleApiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;

  const isCustomCity =
    Boolean(city) &&
    city !== 'All Pakistan' &&
    !PAKISTAN_CITIES.some((c) => c.toLowerCase() === city.toLowerCase());

  const cancelPendingLookupAndClearStatus = useCallback((nextMessage = '') => {
    lookupSeqRef.current += 1;
    setGpsStatus(nextMessage);
  }, []);

  const reverseLookup = useCallback(
    async (nLat: number, nLon: number, nextMode: 'gps' | 'pin') => {
      const seq = ++lookupSeqRef.current;
      setGpsStatus('Verifying pin address on map...');
      latestOnChangeRef.current({
        city: latestCityRef.current,
        area: latestAreaRef.current,
        lat: nLat,
        lon: nLon,
        mode: nextMode,
      });

      try {
        const res = await fetch(
          `/api/places?lat=${nLat}&lon=${nLon}&city=${encodeURIComponent(latestCityRef.current)}`
        );
        if (seq !== lookupSeqRef.current) return;

        if (res.ok) {
          const info = await res.json();
          if (seq !== lookupSeqRef.current) return;

          if (info.outOfScope) {
            setGpsStatus(
              'Selected pin is outside Pakistan coverage — please choose a location inside Pakistan.'
            );
            return;
          }

          if (info.verified && (info.area || info.city)) {
            const detCity = info.city || latestCityRef.current;
            const detArea = info.area || detCity;
            latestOnChangeRef.current({
              city: detCity,
              area: detArea,
              landmark: info.landmark,
              lat: nLat,
              lon: nLon,
              mode: nextMode,
            });
            setGpsStatus(
              `Map detected: ${detArea}, ${detCity}${
                info.source === 'openstreetmap' ? ' (© OpenStreetMap contributors)' : ''
              }`
            );
            return;
          }

          if (Array.isArray(info.ambiguousCities) && info.ambiguousCities.length > 1) {
            latestOnChangeRef.current({
              city: latestCityRef.current,
              area: latestAreaRef.current,
              lat: nLat,
              lon: nLon,
              mode: nextMode,
              ambiguousCities: info.ambiguousCities,
            });
            setGpsStatus(
              `Boundary area (${info.ambiguousCities.join(' / ')}) — please confirm exact city below.`
            );
            return;
          }

          if (info.source === 'approximate' && info.city && info.area) {
            latestOnChangeRef.current({
              city: info.city,
              area: info.area,
              landmark: info.landmark,
              lat: nLat,
              lon: nLon,
              mode: nextMode,
            });
            setGpsStatus(
              `Offline/unverified street — approximate area near ${info.area}, ${info.city}. Please confirm manually.`
            );
            return;
          }

          setGpsStatus(
            `Coordinates pinned (${nLat.toFixed(4)}, ${nLon.toFixed(4)}) — street could not be verified automatically, please check city & area.`
          );
          return;
        }
      } catch {
        if (seq !== lookupSeqRef.current) return;
      }

      setGpsStatus(
        `Coordinates pinned (${nLat.toFixed(4)}, ${nLon.toFixed(4)}) — offline or unmapped area, please confirm city & landmark manually.`
      );
    },
    []
  );

  useEffect(() => {
    if (!googleApiKey) return;
    if (window.google?.maps) {
      setGoogleReady(true);
      return;
    }
    const existing = document.getElementById('google-maps-sdk');
    if (existing) {
      existing.addEventListener('load', () => setGoogleReady(true), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.id = 'google-maps-sdk';
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(googleApiKey)}`;
    script.async = true;
    script.onload = () => setGoogleReady(true);
    document.head.appendChild(script);
  }, [googleApiKey]);

  useEffect(() => {
    if (!googleApiKey || !googleReady || !window.google?.maps || !mapDivRef.current || mode === 'manual') {
      return;
    }
    if (!gMapRef.current) {
      const map = new window.google.maps.Map(mapDivRef.current, {
        center: { lat, lng: lon },
        zoom: 15,
        mapTypeControl: false,
        streetViewControl: false,
      });
      const marker = new window.google.maps.Marker({
        position: { lat, lng: lon },
        map,
        draggable: true,
      });
      map.addListener('click', (e) => {
        if (!e.latLng) return;
        const nLat = Number(e.latLng.lat().toFixed(6));
        const nLon = Number(e.latLng.lng().toFixed(6));
        marker.setPosition({ lat: nLat, lng: nLon });
        reverseLookup(nLat, nLon, 'pin');
      });
      marker.addListener('dragend', (e) => {
        if (!e.latLng) return;
        const nLat = Number(e.latLng.lat().toFixed(6));
        const nLon = Number(e.latLng.lng().toFixed(6));
        reverseLookup(nLat, nLon, 'pin');
      });
      gMapRef.current = map;
      gMarkerRef.current = marker;
    } else {
      gMapRef.current.panTo({ lat, lng: lon });
      gMarkerRef.current?.setPosition({ lat, lng: lon });
    }
  }, [googleApiKey, googleReady, lat, lon, mode, reverseLookup]);

  useEffect(() => {
    if (googleApiKey || mode === 'manual' || !mapDivRef.current) return;
    let cancelled = false;

    async function initLeaflet() {
      const L = (await import('leaflet')).default;
      if (cancelled || !mapDivRef.current) return;

      if (!leafletMapRef.current) {
        const map = L.map(mapDivRef.current, {
          center: [lat, lon],
          zoom: 15,
          zoomControl: true,
        });

        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          attribution: '&copy; OpenStreetMap contributors',
          maxZoom: 19,
        }).addTo(map);

        const pinIcon = L.divIcon({
          className: 'custom-civic-pin',
          html: `<div style="width:28px;height:28px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:#056046;border:3px solid #ffffff;box-shadow:0 3px 10px rgba(0,0,0,0.35);display:grid;place-items:center;"><div style="width:8px;height:8px;border-radius:50%;background:#ffffff;"></div></div>`,
          iconSize: [28, 28],
          iconAnchor: [14, 28],
        });

        const marker = L.marker([lat, lon], { draggable: true, icon: pinIcon }).addTo(map);

        map.on('click', (e: import('leaflet').LeafletMouseEvent) => {
          const nLat = Number(e.latlng.lat.toFixed(6));
          const nLon = Number(e.latlng.lng.toFixed(6));
          marker.setLatLng([nLat, nLon]);
          reverseLookup(nLat, nLon, 'pin');
        });

        marker.on('dragend', () => {
          const pos = marker.getLatLng();
          const nLat = Number(pos.lat.toFixed(6));
          const nLon = Number(pos.lng.toFixed(6));
          reverseLookup(nLat, nLon, 'pin');
        });

        leafletMapRef.current = map;
        leafletMarkerRef.current = marker;
        setTimeout(() => map.invalidateSize(), 150);
      } else {
        leafletMapRef.current.setView([lat, lon], leafletMapRef.current.getZoom(), { animate: true });
        leafletMarkerRef.current?.setLatLng([lat, lon]);
      }
    }

    initLeaflet();
    return () => {
      cancelled = true;
    };
  }, [googleApiKey, mode, lat, lon, reverseLookup]);

  useEffect(() => {
    if (mode === 'manual' && leafletMapRef.current) {
      leafletMapRef.current.remove();
      leafletMapRef.current = null;
      leafletMarkerRef.current = null;
    }
  }, [mode]);

  useEffect(() => {
    return () => {
      if (leafletMapRef.current) {
        leafletMapRef.current.remove();
        leafletMapRef.current = null;
        leafletMarkerRef.current = null;
      }
    };
  }, []);

  function useCurrentGps() {
    setMode('gps');
    if (!navigator.geolocation) {
      cancelPendingLookupAndClearStatus(
        'GPS available nahi — map par pin lagayein ya upar ilaqa search karein.'
      );
      return;
    }
    cancelPendingLookupAndClearStatus('GPS se aapka shehar aur gali dhoond rahe hain...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nLat = Number(pos.coords.latitude.toFixed(6));
        const nLon = Number(pos.coords.longitude.toFixed(6));
        reverseLookup(nLat, nLon, 'gps');
      },
      () => {
        cancelPendingLookupAndClearStatus(
          'Location permission band hai — upar ilaqa search karein ya map par click karein.'
        );
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }

  return (
    <div className="field">
      <label>Shehar aur Ilaqa / Gali (Preset ya Map Search)</label>
      <div className="map-modes">
        <button
          type="button"
          className={`btn btn-sm ${mode === 'gps' ? 'btn-primary' : ''}`}
          onClick={useCurrentGps}
        >
          <Crosshair size={14} /> Current GPS
        </button>
        <button
          type="button"
          className={`btn btn-sm ${mode === 'pin' ? 'btn-primary' : ''}`}
          onClick={() => {
            setMode('pin');
            cancelPendingLookupAndClearStatus('');
          }}
        >
          <MapPin size={14} /> Map Pin
        </button>
        <button
          type="button"
          className={`btn btn-sm ${mode === 'manual' ? 'btn-primary' : ''}`}
          onClick={() => {
            setMode('manual');
            cancelPendingLookupAndClearStatus('');
          }}
        >
          <Navigation size={14} /> Manual Entry
        </button>
      </div>

      {mode === 'manual' ? (
        <div className="city-area-grid">
          <div>
            <input
              type="text"
              list="pakistan-cities-datalist"
              value={city === 'All Pakistan' ? '' : city}
              onChange={(e) => {
                const nextCity = e.target.value;
                const switched = resolveCitySwitch(nextCity);
                onChange({
                  city: nextCity,
                  area,
                  lat: switched.lat,
                  lon: switched.lon,
                  mode: 'manual',
                });
              }}
              placeholder="Shehar / Town (e.g. Sialkot)"
              aria-label="Manual city or town name"
            />
            <datalist id="pakistan-cities-datalist">
              {PAKISTAN_CITIES.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </div>
          <input
            type="text"
            value={area === 'All areas' ? '' : area}
            onChange={(e) =>
              onChange({
                city,
                area: e.target.value,
                lat,
                lon,
                mode: 'manual',
              })
            }
            placeholder="Ilaqa / Mohalla / Sector (e.g. Cantt, F-10)"
            aria-label="Manual area or neighbourhood"
          />
        </div>
      ) : (
        <div className="city-area-grid">
          <select
            value={city}
            onChange={(e) => {
              const switched = resolveCitySwitch(e.target.value);
              cancelPendingLookupAndClearStatus('');
              onChange({
                city: switched.city,
                area: switched.area,
                lat: switched.lat,
                lon: switched.lon,
                mode,
              });
            }}
            aria-label="Shehar"
          >
            <option value="All Pakistan">All Pakistan (Any city)</option>
            {isCustomCity && <option value={city}>{city}</option>}
            {PAKISTAN_CITIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <AreaSearchBox
            city={city}
            area={area}
            placeholder={
              city === 'All Pakistan'
                ? 'Type any Pakistan city/street & press Find...'
                : `${city} area / street (press Find for map)...`
            }
            onSelect={(sel) => {
              cancelPendingLookupAndClearStatus('');
              onChange({
                city: sel.city,
                area: sel.area,
                landmark: sel.landmark,
                lat: sel.lat,
                lon: sel.lon,
                mode,
              });
            }}
          />
        </div>
      )}

      {mode !== 'manual' && (
        <div>
          <div className="map-canvas-box">
            <div ref={mapDivRef} style={{ width: '100%', height: '100%', zIndex: 1 }} />
          </div>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 8,
              flexWrap: 'wrap',
              marginTop: 6,
              fontSize: 12,
              color: 'var(--muted)',
            }}
          >
            <span>
              Selected: <strong>{area || 'Choose area'}, {city}</strong> ({lat.toFixed(4)}, {lon.toFixed(4)})
            </span>
            <a
              href={`https://www.google.com/maps?q=${lat},${lon}`}
              target="_blank"
              rel="noreferrer"
              className="text-link"
              style={{ fontSize: 12 }}
            >
              Google Maps par kholein <ExternalLink size={12} />
            </a>
          </div>
        </div>
      )}

      {gpsStatus && (
        <small style={{ display: 'block', marginTop: 6, color: 'var(--green)', fontWeight: 600 }}>
          {gpsStatus}
        </small>
      )}
    </div>
  );
}
