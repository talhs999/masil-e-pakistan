import {
  isValidCoordinatePair,
  isWithinPakistanBounds,
  PAKISTAN_CITIES,
} from './karachi';
import { inferCityWithinRadius } from './location';

export const OSM_ATTRIBUTION =
  '© OpenStreetMap contributors (ODbL) · Search via Nominatim';
export const GOOGLE_ATTRIBUTION = 'Geocoding powered by Google Maps';

export const DEFAULT_OSM_USER_AGENT =
  process.env.OSM_USER_AGENT ||
  'MasailEPakistanCivicApp/1.0 (Saylani-Hackathon-Local-Demo)';

export interface ReverseGeocodeResult {
  source: 'google' | 'openstreetmap' | 'approximate' | 'unknown' | 'out_of_scope';
  verified: boolean;
  outOfScope?: boolean;
  ambiguousCities?: string[];
  cached?: boolean;
  attribution?: string;
  city: string | null;
  area: string | null;
  landmark: string;
  displayName: string;
  lat: number;
  lon: number;
}

export interface ForwardPlaceItem {
  city: string;
  area: string;
  landmark: string;
  displayName: string;
  lat: number;
  lon: number;
}

export interface ForwardSearchResponse {
  source: 'google' | 'openstreetmap' | 'none';
  cached: boolean;
  attribution: string;
  results: ForwardPlaceItem[];
  notice?: string;
}

export function normalizeDetectedCity(
  addr: Record<string, string | undefined>
): string | null {
  const raw =
    addr.city ||
    addr.town ||
    addr.municipality ||
    addr.county ||
    addr.state_district ||
    '';

  if (!raw.trim()) return null;
  const matched = PAKISTAN_CITIES.find((c) => raw.toLowerCase().includes(c.toLowerCase()));
  return matched || raw.trim();
}

export function extractDetectedArea(
  addr: Record<string, string | undefined>,
  fallbackName?: string
): string | null {
  const val =
    addr.suburb ||
    addr.neighbourhood ||
    addr.quarter ||
    addr.city_district ||
    addr.borough ||
    addr.village ||
    addr.road ||
    fallbackName ||
    '';
  return val.trim() ? val.trim() : null;
}

/**
 * Safe fallback when reverse-geocoding is offline, rate-limited, out-of-Pakistan, or ambiguous.
 * NEVER fabricates 'Karachi' or attributes unverified results to OpenStreetMap!
 */
export function buildUnverifiedReverseFallback(
  lat: number,
  lon: number,
  hintCity?: string
): ReverseGeocodeResult {
  if (!isWithinPakistanBounds(lat, lon)) {
    return {
      source: 'out_of_scope',
      verified: false,
      outOfScope: true,
      cached: false,
      attribution: '',
      city: null,
      area: null,
      landmark: `${lat.toFixed(4)}, ${lon.toFixed(4)}`,
      displayName: 'Coordinates are outside Pakistan coverage area.',
      lat,
      lon,
    };
  }

  const nearby = inferCityWithinRadius(lat, lon, 35_000);
  if (nearby?.ambiguousCities && nearby.ambiguousCities.length > 1) {
    return {
      source: 'unknown',
      verified: false,
      ambiguousCities: nearby.ambiguousCities,
      cached: false,
      attribution: '',
      city: null,
      area: null,
      landmark: `${lat.toFixed(4)}, ${lon.toFixed(4)}`,
      displayName: `Ambiguous boundary between ${nearby.ambiguousCities.join(' / ')} — please confirm city manually.`,
      lat,
      lon,
    };
  }

  if (nearby && nearby.city && nearby.area) {
    return {
      source: 'approximate',
      verified: false,
      cached: false,
      attribution: '',
      city: nearby.city,
      area: nearby.area,
      landmark: `Near ${nearby.area} (${lat.toFixed(4)}, ${lon.toFixed(4)})`,
      displayName: `Approximate: near ${nearby.area}, ${nearby.city} (offline/unverified)`,
      lat,
      lon,
    };
  }

  const safeHint = hintCity && hintCity !== 'All Pakistan' ? hintCity : null;

  return {
    source: 'unknown',
    verified: false,
    cached: false,
    attribution: '',
    city: safeHint,
    area: null,
    landmark: `${lat.toFixed(4)}, ${lon.toFixed(4)}`,
    displayName: `Unverified coordinates (${lat.toFixed(4)}, ${lon.toFixed(4)})`,
    lat,
    lon,
  };
}

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_CACHE_ENTRIES = 500;
const MIN_NOMINATIM_INTERVAL_MS = 1100; // Strictly > 1000 ms (<= 1 req/sec global cap per OSMF policy)

const forwardCache = new Map<string, CacheEntry<ForwardSearchResponse>>();
const reverseCache = new Map<string, CacheEntry<ReverseGeocodeResult>>();

let nominatimChain: Promise<void> = Promise.resolve();
let lastNominatimRequestAt = 0;

function pruneCache<T>(map: Map<string, CacheEntry<T>>) {
  if (map.size <= MAX_CACHE_ENTRIES) return;
  const firstKey = map.keys().next().value;
  if (firstKey !== undefined) map.delete(firstKey);
}

export function clearPlacesCacheForTests() {
  forwardCache.clear();
  reverseCache.clear();
  lastNominatimRequestAt = 0;
  nominatimChain = Promise.resolve();
}

async function scheduleNominatimCall<T>(
  task: () => Promise<T>,
  minIntervalMs = MIN_NOMINATIM_INTERVAL_MS
): Promise<T> {
  let release!: () => void;
  const prev = nominatimChain;
  nominatimChain = new Promise<void>((res) => {
    release = res;
  });

  await prev;
  try {
    const now = Date.now();
    const elapsed = now - lastNominatimRequestAt;
    if (lastNominatimRequestAt > 0 && elapsed < minIntervalMs) {
      await new Promise((r) => setTimeout(r, minIntervalMs - elapsed));
    }
    lastNominatimRequestAt = Date.now();
    return await task();
  } finally {
    release();
  }
}

export class PlacesPolicyError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export async function explicitForwardGeocode(params: {
  query: string;
  city?: string;
  explicit: boolean;
  googleApiKey?: string;
  fetchImpl?: typeof fetch;
  minIntervalMs?: number;
}): Promise<ForwardSearchResponse> {
  if (!params.explicit) {
    throw new PlacesPolicyError(
      'Typeahead autocomplete is disabled per OSMF Nominatim Usage Policy. Submit an explicit search.',
      400
    );
  }

  const q = params.query.trim();
  if (q.length < 2) {
    return { source: 'none', cached: false, attribution: '', results: [] };
  }

  const city = (params.city || '').trim();
  const cacheKey = `${city.toLowerCase()}::${q.toLowerCase()}`;
  const hit = forwardCache.get(cacheKey);
  if (hit && hit.expiresAt > Date.now()) {
    return { ...hit.value, cached: true };
  }

  const doFetch = params.fetchImpl ?? fetch;
  const fullQuery =
    city && city !== 'All Pakistan' && !q.toLowerCase().includes(city.toLowerCase())
      ? `${q}, ${city}, Pakistan`
      : `${q}, Pakistan`;

  if (params.googleApiKey) {
    try {
      const gRes = await doFetch(
        `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(fullQuery)}&region=pk&key=${encodeURIComponent(params.googleApiKey)}`,
        { signal: AbortSignal.timeout(5000) }
      );
      if (gRes.ok) {
        const gData = await gRes.json();
        if (Array.isArray(gData.results) && gData.results.length > 0) {
          const results: ForwardPlaceItem[] = gData.results
            .slice(0, 6)
            .map((item: Record<string, unknown>) => {
              const comps =
                (item.address_components as { long_name: string; types: string[] }[]) || [];
              const findComp = (t: string) => comps.find((c) => c.types.includes(t))?.long_name;
              const detCity =
                findComp('locality') ||
                findComp('administrative_area_level_2') ||
                (city && city !== 'All Pakistan' ? city : 'Unverified city');
              const detArea =
                findComp('sublocality_level_1') ||
                findComp('sublocality') ||
                findComp('neighborhood') ||
                findComp('route') ||
                q;
              const geom = item.geometry as { location: { lat: number; lng: number } };
              return {
                city: detCity,
                area: detArea,
                landmark: findComp('route') || detArea,
                displayName: String(item.formatted_address || `${detArea}, ${detCity}`),
                lat: geom.location.lat,
                lon: geom.location.lng,
              };
            })
            .filter((r: ForwardPlaceItem) => isWithinPakistanBounds(r.lat, r.lon));

          const payload: ForwardSearchResponse = {
            source: 'google',
            cached: false,
            attribution: GOOGLE_ATTRIBUTION,
            results,
          };
          pruneCache(forwardCache);
          forwardCache.set(cacheKey, { value: payload, expiresAt: Date.now() + CACHE_TTL_MS });
          return payload;
        }
      }
    } catch {
      // Fall through gracefully
    }
  }

  try {
    const osmRes = await scheduleNominatimCall(
      () =>
        doFetch(
          `https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=pk&addressdetails=1&limit=6&q=${encodeURIComponent(fullQuery)}`,
          {
            headers: {
              'User-Agent': DEFAULT_OSM_USER_AGENT,
              'Accept-Language': 'en,ur',
            },
            signal: AbortSignal.timeout(5000),
          }
        ),
      params.minIntervalMs
    );

    if (!osmRes.ok) {
      return {
        source: 'none',
        cached: false,
        attribution: '',
        results: [],
        notice:
          osmRes.status === 429
            ? 'Map search rate limit reached — choose a local area or drop a map pin.'
            : 'Map search temporarily unavailable — choose a local area or drop a map pin.',
      };
    }

    const items = (await osmRes.json()) as Array<{
      display_name: string;
      name?: string;
      lat: string;
      lon: string;
      address?: Record<string, string | undefined>;
    }>;

    const results: ForwardPlaceItem[] = items
      .map((item) => {
        const addr = item.address || {};
        const detCity =
          normalizeDetectedCity(addr) ||
          (city && city !== 'All Pakistan' ? city : 'Unverified city');
        const detArea = extractDetectedArea(addr, item.name) || q;
        const road = addr.road || item.name || detArea;
        return {
          city: detCity,
          area: detArea,
          landmark: road,
          displayName: item.display_name,
          lat: Number(item.lat),
          lon: Number(item.lon),
        };
      })
      .filter((r) => isWithinPakistanBounds(r.lat, r.lon));

    const payload: ForwardSearchResponse = {
      source: 'openstreetmap',
      cached: false,
      attribution: OSM_ATTRIBUTION,
      results,
    };
    pruneCache(forwardCache);
    forwardCache.set(cacheKey, { value: payload, expiresAt: Date.now() + CACHE_TTL_MS });
    return payload;
  } catch {
    return {
      source: 'none',
      cached: false,
      attribution: '',
      results: [],
      notice: 'Offline or map service unreachable — select a preset area or use Manual Entry.',
    };
  }
}

export async function reverseGeocodeCoordinates(params: {
  lat: number;
  lon: number;
  hintCity?: string;
  googleApiKey?: string;
  fetchImpl?: typeof fetch;
  minIntervalMs?: number;
}): Promise<ReverseGeocodeResult> {
  const { lat, lon } = params;
  if (!isValidCoordinatePair(lat, lon)) {
    throw new PlacesPolicyError(
      'Invalid coordinate range: latitude must be between -90 and 90, longitude between -180 and 180.',
      400
    );
  }

  // Reject out-of-Pakistan points (e.g. 0,0) immediately — zero Nominatim traffic and zero false Karachi attribution!
  if (!isWithinPakistanBounds(lat, lon)) {
    return buildUnverifiedReverseFallback(lat, lon, params.hintCity);
  }

  const cacheKey = `${lat.toFixed(4)},${lon.toFixed(4)}`;
  const hit = reverseCache.get(cacheKey);
  if (hit && hit.expiresAt > Date.now()) {
    return { ...hit.value, cached: true, lat, lon };
  }

  const doFetch = params.fetchImpl ?? fetch;

  if (params.googleApiKey) {
    try {
      const gRes = await doFetch(
        `https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lon}&key=${encodeURIComponent(params.googleApiKey)}`,
        { signal: AbortSignal.timeout(5000) }
      );
      if (gRes.ok) {
        const gData = await gRes.json();
        const first = gData.results?.[0];
        if (first) {
          const comps: { long_name: string; types: string[] }[] = first.address_components || [];
          const findComp = (t: string) => comps.find((c) => c.types.includes(t))?.long_name;
          const country = comps.find((c) => c.types.includes('country'));
          if (country && !country.long_name.toLowerCase().includes('pakistan')) {
            return {
              source: 'out_of_scope',
              verified: false,
              outOfScope: true,
              cached: false,
              attribution: GOOGLE_ATTRIBUTION,
              city: null,
              area: null,
              landmark: `${lat.toFixed(4)}, ${lon.toFixed(4)}`,
              displayName: 'Location is outside Pakistan.',
              lat,
              lon,
            };
          }
          const detCity = findComp('locality') || findComp('administrative_area_level_2') || null;
          const detArea =
            findComp('sublocality_level_1') ||
            findComp('sublocality') ||
            findComp('neighborhood') ||
            findComp('route') ||
            null;
          const detRoad = findComp('route') || findComp('premise') || detArea || '';

          if (detCity || detArea) {
            const payload: ReverseGeocodeResult = {
              source: 'google',
              verified: true,
              cached: false,
              attribution: GOOGLE_ATTRIBUTION,
              city: detCity,
              area: detArea,
              landmark: detRoad,
              displayName: first.formatted_address,
              lat,
              lon,
            };
            pruneCache(reverseCache);
            reverseCache.set(cacheKey, { value: payload, expiresAt: Date.now() + CACHE_TTL_MS });
            return payload;
          }
        }
      }
    } catch {
      // Fall through
    }
  }

  try {
    const osmRes = await scheduleNominatimCall(
      () =>
        doFetch(
          `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lon}&zoom=17&addressdetails=1`,
          {
            headers: {
              'User-Agent': DEFAULT_OSM_USER_AGENT,
              'Accept-Language': 'en,ur',
            },
            signal: AbortSignal.timeout(5000),
          }
        ),
      params.minIntervalMs
    );

    if (osmRes.ok) {
      const osm = await osmRes.json();
      if (!osm.error) {
        const addr = (osm.address || {}) as Record<string, string | undefined>;
        if (addr.country_code && addr.country_code.toLowerCase() !== 'pk') {
          return {
            source: 'out_of_scope',
            verified: false,
            outOfScope: true,
            cached: false,
            attribution: OSM_ATTRIBUTION,
            city: null,
            area: null,
            landmark: `${lat.toFixed(4)}, ${lon.toFixed(4)}`,
            displayName: 'Location is outside Pakistan.',
            lat,
            lon,
          };
        }
        const detCity = normalizeDetectedCity(addr);
        const detArea = extractDetectedArea(addr, osm.name);
        if (detCity || detArea) {
          const detLandmark =
            [addr.amenity, addr.shop, addr.building, addr.road, addr.neighbourhood]
              .filter(Boolean)
              .slice(0, 2)
              .join(', ') ||
            detArea ||
            detCity ||
            `${lat.toFixed(4)}, ${lon.toFixed(4)}`;

          const payload: ReverseGeocodeResult = {
            source: 'openstreetmap',
            verified: true,
            cached: false,
            attribution: OSM_ATTRIBUTION,
            city: detCity,
            area: detArea || detCity,
            landmark: detLandmark,
            displayName: osm.display_name || `${detArea || ''}, ${detCity || ''}`,
            lat,
            lon,
          };
          pruneCache(reverseCache);
          reverseCache.set(cacheKey, { value: payload, expiresAt: Date.now() + CACHE_TTL_MS });
          return payload;
        }
      }
    }
  } catch {
    // Offline / timeout -> honest unverified fallback
  }

  return buildUnverifiedReverseFallback(lat, lon, params.hintCity);
}
