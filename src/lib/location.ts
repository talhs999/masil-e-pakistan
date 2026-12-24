import {
  distanceMeters,
  isWithinPakistanBounds,
  KARACHI_AREAS,
  PAKISTAN_CITIES,
  type PakistanCity,
} from './karachi';
import type { ClientReport, KarachiArea } from './types';

export const PAKISTAN_GEOGRAPHIC_CENTER = { lat: 30.3753, lon: 69.3451 };

export const CITY_CENTERS: Record<PakistanCity, { lat: number; lon: number; defaultArea: string }> = {
  Karachi: { lat: 24.921, lon: 67.092, defaultArea: 'Gulshan-e-Iqbal' },
  Lahore: { lat: 31.5105, lon: 74.3441, defaultArea: 'Gulberg & Liberty' },
  Islamabad: { lat: 33.7215, lon: 73.0561, defaultArea: 'F-6 / F-7 & Blue Area' },
  Rawalpindi: { lat: 33.6007, lon: 73.0679, defaultArea: 'Saddar & Satellite Town' },
  Faisalabad: { lat: 31.418, lon: 73.112, defaultArea: 'D-Ground & Peoples Colony' },
  Multan: { lat: 30.1978, lon: 71.4697, defaultArea: 'Cantt & Gulgasht Colony' },
  Peshawar: { lat: 34.008, lon: 71.482, defaultArea: 'Hayatabad & University Town' },
  Quetta: { lat: 30.1798, lon: 66.975, defaultArea: 'Jinnah Road & Satellite Town' },
  Hyderabad: { lat: 25.3792, lon: 68.3683, defaultArea: 'Latifabad & Qasimabad' },
  Sialkot: { lat: 32.4945, lon: 74.5229, defaultArea: 'Cantt, Paris Road & Saddar Bazar' },
  Gujranwala: { lat: 32.1877, lon: 74.1945, defaultArea: 'Satellite Town & GT Road' },
  Bahawalpur: { lat: 29.3956, lon: 71.6836, defaultArea: 'Model Town & Farid Gate' },
  Sargodha: { lat: 32.0836, lon: 72.6711, defaultArea: 'University Road & Satellite Town' },
  Sukkur: { lat: 27.7052, lon: 68.8574, defaultArea: 'Barrage Road & Military Road' },
  Abbottabad: { lat: 34.1688, lon: 73.2215, defaultArea: 'Mandian & Supply Bazar' },
  Mardan: { lat: 34.1986, lon: 72.0404, defaultArea: 'Sheikh Maltoon & Bank Road' },
  Gwadar: { lat: 25.1264, lon: 62.3225, defaultArea: 'Marine Drive & New Town' },
  Muzaffarabad: { lat: 34.37, lon: 73.4711, defaultArea: 'Upper Plate & Secretariat Road' },
  Gilgit: { lat: 35.9208, lon: 74.3144, defaultArea: 'Jutial & River View Road' },
};

export function findKnownCityCenter(
  city: string
): { city: PakistanCity; lat: number; lon: number; defaultArea: string } | null {
  const trimmed = (city || '').trim().toLowerCase();
  if (!trimmed || trimmed === 'all pakistan') return null;
  for (const c of PAKISTAN_CITIES) {
    if (c.toLowerCase() === trimmed) {
      return { city: c, ...CITY_CENTERS[c] };
    }
  }
  return null;
}

export function getCityCenter(city: string): { lat: number; lon: number; defaultArea: string } {
  const found = findKnownCityCenter(city);
  if (found) {
    return { lat: found.lat, lon: found.lon, defaultArea: found.defaultArea };
  }
  return {
    lat: PAKISTAN_GEOGRAPHIC_CENTER.lat,
    lon: PAKISTAN_GEOGRAPHIC_CENTER.lon,
    defaultArea: city && city !== 'All Pakistan' ? city : '',
  };
}

/**
 * Checks whether a coordinate pair sits in an overlapping / ambiguous metropolitan zone
 * (e.g. Islamabad & Rawalpindi within 25 km of each other) or conflicts with a selected city.
 */
export function detectOverlappingCitiesAtCoords(
  lat: number,
  lon: number,
  radiusMeters = 25_000
): PakistanCity[] {
  if (!isWithinPakistanBounds(lat, lon)) return [];
  const matches: Array<{ city: PakistanCity; dist: number }> = [];
  for (const city of PAKISTAN_CITIES) {
    const c = CITY_CENTERS[city];
    const d = distanceMeters(lat, lon, c.lat, c.lon);
    if (d <= radiusMeters) {
      matches.push({ city, dist: d });
    }
  }
  return matches.sort((a, b) => a.dist - b.dist).map((m) => m.city);
}

export interface InheritedLocationResult {
  city: string;
  area: string;
  lat: number;
  lon: number;
  needsCityConfirmation: boolean;
  conflictNotice: string;
  candidateCities: string[];
}

/**
 * Resolves initial coordinates, city, and area for ReportModal based on Home's current state.
 * - Supports non-listed nationwide cities (e.g. Daska, Chitral, Kotli, Sialkot) without falling back to Karachi!
 * - Uses corroborated coordsCity provenance instead of a naive 80 km radius check!
 * - Detects overlapping-city ambiguity (e.g. Islamabad vs Rawalpindi) or mismatched city vs coordinates
 *   and requests explicit user confirmation instead of silently guessing by radius.
 */
export function resolveInheritedLocation(params: {
  homeCity: string;
  homeArea: string;
  homeCoords?: { lat: number; lon: number; corroboratedCity?: string } | null;
}): InheritedLocationResult {
  const rawCity = (params.homeCity || '').trim();
  const hasExplicitCity = Boolean(rawCity && rawCity !== 'All Pakistan');
  const coords = params.homeCoords;
  const hasValidCoords = Boolean(
    coords && Number.isFinite(coords.lat) && Number.isFinite(coords.lon)
  );

  // Case A: Home has valid coordinates (from search, preset, or GPS)
  if (hasValidCoords && coords) {
    const corroborated = (coords.corroboratedCity || '').trim();

    // 1. Corroborated place city (e.g. user searched Sialkot, Daska, F-10 Islamabad, or Saddar Rawalpindi)
    if (corroborated && corroborated !== 'All Pakistan') {
      if (hasExplicitCity && rawCity.toLowerCase() !== corroborated.toLowerCase()) {
        // Explicit mismatch between selected city dropdown and pinned/searched place city!
        return {
          city: rawCity,
          area: params.homeArea && params.homeArea !== 'All areas' ? params.homeArea : corroborated,
          lat: coords.lat,
          lon: coords.lon,
          needsCityConfirmation: true,
          conflictNotice: `Selected city is "${rawCity}" while pinned coordinates belong to "${corroborated}". Please confirm which city applies.`,
          candidateCities: [rawCity, corroborated],
        };
      }

      const areaName =
        params.homeArea && params.homeArea !== 'All areas'
          ? params.homeArea
          : findKnownCityCenter(corroborated)?.defaultArea || corroborated;

      return {
        city: corroborated,
        area: areaName,
        lat: coords.lat,
        lon: coords.lon,
        needsCityConfirmation: false,
        conflictNotice: '',
        candidateCities: [corroborated],
      };
    }

    // 2. Uncorroborated coordinates (e.g. raw GPS or pin drop without geocoder city confirmation)
    const overlapping = detectOverlappingCitiesAtCoords(coords.lat, coords.lon, 25_000);
    if (overlapping.length > 1) {
      const chosen =
        hasExplicitCity &&
        overlapping.some((c) => c.toLowerCase() === rawCity.toLowerCase())
          ? rawCity
          : overlapping[0];
      return {
        city: chosen,
        area:
          params.homeArea && params.homeArea !== 'All areas'
            ? params.homeArea
            : findKnownCityCenter(chosen)?.defaultArea || chosen,
        lat: coords.lat,
        lon: coords.lon,
        needsCityConfirmation: true,
        conflictNotice: `Coordinates sit near overlapping cities (${overlapping.join(' / ')}). Please confirm the exact city before submitting.`,
        candidateCities: overlapping,
      };
    }

    if (hasExplicitCity) {
      const known = findKnownCityCenter(rawCity);
      // If known city center is far (>45 km) from uncorroborated coords (e.g. stale Karachi coords when Home switched to Islamabad),
      // do NOT pair stale Karachi coords with Islamabad!
      if (known && distanceMeters(coords.lat, coords.lon, known.lat, known.lon) > 45_000) {
        return {
          city: known.city,
          area:
            params.homeArea && params.homeArea !== 'All areas'
              ? params.homeArea
              : known.defaultArea,
          lat: known.lat,
          lon: known.lon,
          needsCityConfirmation: false,
          conflictNotice: '',
          candidateCities: [known.city],
        };
      }

      return {
        city: rawCity,
        area:
          params.homeArea && params.homeArea !== 'All areas'
            ? params.homeArea
            : known?.defaultArea || rawCity,
        lat: coords.lat,
        lon: coords.lon,
        needsCityConfirmation: false,
        conflictNotice: '',
        candidateCities: [rawCity],
      };
    }
  }

  // Case B: No valid coordinates on Home — resolve from city / area name
  if (hasExplicitCity) {
    if (params.homeArea && params.homeArea !== 'All areas') {
      const preset = KARACHI_AREAS.find(
        (a) =>
          a.city.toLowerCase() === rawCity.toLowerCase() &&
          a.name.toLowerCase() === params.homeArea.toLowerCase()
      );
      if (preset) {
        return {
          city: preset.city,
          area: preset.name,
          lat: preset.lat,
          lon: preset.lon,
          needsCityConfirmation: false,
          conflictNotice: '',
          candidateCities: [preset.city],
        };
      }
    }

    const known = findKnownCityCenter(rawCity);
    if (known) {
      return {
        city: known.city,
        area:
          params.homeArea && params.homeArea !== 'All areas'
            ? params.homeArea
            : known.defaultArea,
        lat: known.lat,
        lon: known.lon,
        needsCityConfirmation: false,
        conflictNotice: '',
        candidateCities: [known.city],
      };
    }

    // Non-listed custom Pakistan city without coordinates yet -> center on Pakistan overview, keep custom city name!
    return {
      city: rawCity,
      area: params.homeArea && params.homeArea !== 'All areas' ? params.homeArea : rawCity,
      lat: PAKISTAN_GEOGRAPHIC_CENTER.lat,
      lon: PAKISTAN_GEOGRAPHIC_CENTER.lon,
      needsCityConfirmation: false,
      conflictNotice: '',
      candidateCities: [rawCity],
    };
  }

  // Case C: Home is set to "All Pakistan" with no specific city/place chosen yet -> neutral Pakistan center or Karachi default ONLY when nothing chosen
  return {
    city: 'Karachi',
    area: 'Gulshan-e-Iqbal',
    lat: CITY_CENTERS.Karachi.lat,
    lon: CITY_CENTERS.Karachi.lon,
    needsCityConfirmation: false,
    conflictNotice: '',
    candidateCities: ['Karachi'],
  };
}

export function resolveCitySwitch(nextCity: string): {
  city: string;
  area: string;
  lat: number;
  lon: number;
} {
  if (!nextCity || nextCity === 'All Pakistan') {
    return {
      city: 'All Pakistan',
      area: '',
      lat: PAKISTAN_GEOGRAPHIC_CENTER.lat,
      lon: PAKISTAN_GEOGRAPHIC_CENTER.lon,
    };
  }
  const known = findKnownCityCenter(nextCity);
  if (known) {
    return {
      city: known.city,
      area: known.defaultArea,
      lat: known.lat,
      lon: known.lon,
    };
  }
  return {
    city: nextCity,
    area: nextCity,
    lat: PAKISTAN_GEOGRAPHIC_CENTER.lat,
    lon: PAKISTAN_GEOGRAPHIC_CENTER.lon,
  };
}

export function resolveCityHeatAndWater(params: {
  city: string;
  areaName: string;
  referenceCoords?: { lat: number; lon: number } | null;
  maxPointDistanceMeters?: number;
}): {
  matchedFixture: KarachiArea | null;
  refLat: number;
  refLon: number;
  nearbyPoints: Array<KarachiArea['points'][number] & { dist: number }>;
  isExactAreaMatch: boolean;
} {
  const maxDist = params.maxPointDistanceMeters ?? 25_000;
  const targetCity = params.city === 'All Pakistan' ? '' : params.city;

  const cityFixtures = targetCity
    ? KARACHI_AREAS.filter((a) => a.city.toLowerCase() === targetCity.toLowerCase())
    : [];

  if (cityFixtures.length === 0) {
    const lat = params.referenceCoords?.lat ?? PAKISTAN_GEOGRAPHIC_CENTER.lat;
    const lon = params.referenceCoords?.lon ?? PAKISTAN_GEOGRAPHIC_CENTER.lon;
    return {
      matchedFixture: null,
      refLat: lat,
      refLon: lon,
      nearbyPoints: [],
      isExactAreaMatch: false,
    };
  }

  const exact =
    params.areaName && params.areaName !== 'All areas'
      ? cityFixtures.find((a) => a.name.toLowerCase() === params.areaName.toLowerCase())
      : undefined;

  let chosen: KarachiArea | null = exact ?? null;
  if (!chosen && params.referenceCoords) {
    let best: KarachiArea | null = null;
    let bestD = Infinity;
    for (const f of cityFixtures) {
      const d = distanceMeters(params.referenceCoords.lat, params.referenceCoords.lon, f.lat, f.lon);
      if (d < bestD) {
        bestD = d;
        best = f;
      }
    }
    if (best && bestD <= 35_000) {
      chosen = best;
    }
  }
  if (!chosen) {
    chosen = cityFixtures[0];
  }

  const center = getCityCenter(targetCity || chosen.city);
  const refLat = params.referenceCoords?.lat ?? (exact ? exact.lat : center.lat);
  const refLon = params.referenceCoords?.lon ?? (exact ? exact.lon : center.lon);

  const allCityPoints = cityFixtures.flatMap((f) => f.points);
  const nearbyPoints = allCityPoints
    .map((p) => ({
      ...p,
      dist: distanceMeters(refLat, refLon, p.lat, p.lon),
    }))
    .filter((p) => p.dist <= maxDist)
    .sort((a, b) => a.dist - b.dist);

  return {
    matchedFixture: chosen,
    refLat,
    refLon,
    nearbyPoints,
    isExactAreaMatch: Boolean(exact),
  };
}

export function selectCityVolunteerJob(params: {
  reports: ClientReport[];
  city: string;
  referenceCoords?: { lat: number; lon: number } | null;
}): { job: ClientReport | null; distanceMeters: number | null } {
  const candidates = params.reports.filter((r) => {
    const reportCity = r.city || 'Karachi';
    if (params.city !== 'All Pakistan' && reportCity.toLowerCase() !== params.city.toLowerCase()) {
      return false;
    }
    return r.type === 'Garbage pile' && r.stage === 'Open';
  });

  if (candidates.length === 0) {
    return { job: null, distanceMeters: null };
  }

  if (!params.referenceCoords) {
    return { job: candidates[0], distanceMeters: null };
  }

  const withDist = candidates
    .map((job) => ({
      job,
      dist: distanceMeters(params.referenceCoords!.lat, params.referenceCoords!.lon, job.lat, job.lon),
    }))
    .sort((a, b) => a.dist - b.dist);

  const best = withDist[0];
  return {
    job: best.job,
    distanceMeters: best.dist <= 50_000 ? best.dist : null,
  };
}

/**
 * Infers nearest known Pakistan city ONLY if:
 * 1. Coordinates are inside Pakistan bounds, AND
 * 2. Coordinates fall within maxRadiusMeters of a single unambiguous city!
 * If two neighboring cities overlap (e.g. Islamabad & Rawalpindi within 25 km), returns null with ambiguousCities
 * so callers never guess silently by radius alone!
 */
export function inferCityWithinRadius(
  lat: number,
  lon: number,
  maxRadiusMeters = 35_000
): {
  city: PakistanCity | null;
  area: string | null;
  distance: number;
  ambiguousCities?: PakistanCity[];
} | null {
  if (!isWithinPakistanBounds(lat, lon)) return null;

  const matches: Array<{ city: PakistanCity; area: string; dist: number }> = [];
  for (const city of PAKISTAN_CITIES) {
    const c = CITY_CENTERS[city];
    let bestD = distanceMeters(lat, lon, c.lat, c.lon);
    let bestArea = c.defaultArea;

    for (const a of KARACHI_AREAS) {
      if (a.city === city) {
        const ad = distanceMeters(lat, lon, a.lat, a.lon);
        if (ad < bestD) {
          bestD = ad;
          bestArea = a.name;
        }
      }
    }

    if (bestD <= maxRadiusMeters) {
      matches.push({ city, area: bestArea, dist: bestD });
    }
  }

  if (matches.length === 0) return null;
  matches.sort((a, b) => a.dist - b.dist);

  // If two cities are both within 22 km (e.g., Islamabad & Rawalpindi boundary), treat as ambiguous!
  const closeCompetitors = matches.filter((m) => m.dist <= 22_000 || m.dist - matches[0].dist <= 8_000);
  if (closeCompetitors.length > 1) {
    return {
      city: null,
      area: null,
      distance: matches[0].dist,
      ambiguousCities: closeCompetitors.map((m) => m.city),
    };
  }

  return {
    city: matches[0].city,
    area: matches[0].area,
    distance: matches[0].dist,
  };
}
