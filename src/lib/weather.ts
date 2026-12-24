import {
  isValidCoordinatePair,
  isWithinPakistanBounds,
  KARACHI_AREAS,
} from './karachi';
import { findKnownCityCenter } from './location';
import type { KarachiArea } from './types';

export const OPEN_METEO_BASE_URL = 'https://api.open-meteo.com/v1/forecast';
export const OPEN_METEO_ATTRIBUTION_NAME = 'Open-Meteo';
export const OPEN_METEO_URL = 'https://open-meteo.com/';
export const OPEN_METEO_LICENSE_NAME = 'CC BY 4.0';
export const OPEN_METEO_LICENSE_URL = 'https://creativecommons.org/licenses/by/4.0/';
export const OPEN_METEO_CHANGES_NOTE = 'Values rounded and formatted for local display';
export const OPEN_METEO_DISCLAIMER =
  'Model forecast (Open-Meteo) — not an official weather alert.';

export type TemperatureUnit = 'celsius' | 'fahrenheit';
export type WindSpeedUnit = 'kmh' | 'mph';

export interface WeatherCoords {
  lat: number;
  lon: number;
  label: string;
}

export interface WeatherResolution {
  available: boolean;
  status: number;
  outOfScope?: boolean;
  coords?: WeatherCoords;
  reason?: string;
}

export interface OpenMeteoApiResponse {
  latitude?: number;
  longitude?: number;
  timezone?: string;
  timezone_abbreviation?: string;
  utc_offset_seconds?: number;
  current_units?: {
    temperature_2m?: string;
    apparent_temperature?: string;
    relative_humidity_2m?: string;
  };
  current?: {
    time?: string;
    temperature_2m?: number;
    relative_humidity_2m?: number;
    apparent_temperature?: number;
    weather_code?: number;
  };
  hourly_units?: {
    temperature_2m?: string;
  };
  hourly?: {
    time?: string[];
    temperature_2m?: number[];
  };
}

export interface WeatherResult {
  available: boolean;
  outOfScope?: boolean;
  cached: boolean;
  stale: boolean;
  source: string;
  sourceUrl: string;
  license: string;
  licenseUrl: string;
  changesNote: string;
  modelDisclaimer: string;
  locationLabel: string;
  coordinates: { lat: number; lon: number } | null;
  updatedAt: string;
  fetchedAt: string;
  timezone: string;
  timezoneAbbreviation: string;
  temperatureUnit: TemperatureUnit;
  unitSymbol: '°C' | '°F';
  windSpeedUnit: WindSpeedUnit;
  currentTemperature: number | null;
  currentApparentTemperature: number | null;
  currentHumidity: number | null;
  todayHigh: number | null;
  todayLow: number | null;
  advisory: string;
  unavailableReason?: string;
}

const WEATHER_CACHE_TTL_MS = 15 * 60 * 1000; // 15 min TTL to conserve free non-commercial quota
const WEATHER_STALE_MAX_MS = 60 * 60 * 1000; // Allow clearly-labeled stale fallback up to 60 min on outage

interface WeatherCacheEntry {
  result: WeatherResult;
  expiresAt: number;
  staleUntil: number;
}

const weatherCache = new Map<string, WeatherCacheEntry>();

export function clearWeatherCacheForTests(): void {
  weatherCache.clear();
}

export function isValidWeatherCoordinate(lat: number, lon: number): boolean {
  return isValidCoordinatePair(lat, lon) && isWithinPakistanBounds(lat, lon);
}

/**
 * Resolves coordinates for the Open-Meteo weather endpoint:
 * - Explicit lat/lon: rejects invalid ranges (400) and out-of-Pakistan points (outOfScope, 0 network calls).
 * - Known city / area: resolves exact preset area or city center coordinates.
 * - Unrecognized city without explicit coordinates OR "All Pakistan" without a selected area:
 *   returns available: false with an honest reason instead of silently labeling Pakistan's
 *   geographic center or Karachi as that city!
 */
export function resolveWeatherCoords(params: {
  lat?: string | null;
  lon?: string | null;
  city?: string | null;
  area?: string | null;
}): WeatherResolution {
  const latRaw = (params.lat ?? '').trim();
  const lonRaw = (params.lon ?? '').trim();
  const city = (params.city ?? '').trim();
  const area = (params.area ?? '').trim();

  if (latRaw || lonRaw) {
    if (!latRaw || !lonRaw) {
      return {
        available: false,
        status: 400,
        reason: 'Both lat and lon query parameters must be provided together.',
      };
    }
    const lat = Number(latRaw);
    const lon = Number(lonRaw);
    if (!isValidCoordinatePair(lat, lon)) {
      return {
        available: false,
        status: 400,
        reason: 'Invalid coordinate range. Latitude must be [-90, 90] and longitude [-180, 180].',
      };
    }
    if (!isWithinPakistanBounds(lat, lon)) {
      return {
        available: false,
        status: 200,
        outOfScope: true,
        reason: 'Coordinates are outside Pakistan coverage — weather forecast unavailable.',
      };
    }

    const labelParts = [
      area && area !== 'All areas' ? area : '',
      city && city !== 'All Pakistan' ? city : '',
    ].filter(Boolean);
    const label =
      labelParts.length > 0
        ? labelParts.join(', ')
        : `${lat.toFixed(3)}, ${lon.toFixed(3)}`;

    return {
      available: true,
      status: 200,
      coords: { lat, lon, label },
    };
  }

  if (city && city !== 'All Pakistan') {
    if (area && area !== 'All areas') {
      const exactArea = KARACHI_AREAS.find(
        (a: KarachiArea) =>
          a.city.toLowerCase() === city.toLowerCase() &&
          a.name.toLowerCase() === area.toLowerCase()
      );
      if (exactArea) {
        return {
          available: true,
          status: 200,
          coords: {
            lat: exactArea.lat,
            lon: exactArea.lon,
            label: `${exactArea.name}, ${exactArea.city}`,
          },
        };
      }
    }

    const known = findKnownCityCenter(city);
    if (known) {
      return {
        available: true,
        status: 200,
        coords: {
          lat: known.lat,
          lon: known.lon,
          label: known.city,
        },
      };
    }

    // Do NOT mislabel Pakistan's geographic center as an unrecognized city!
    return {
      available: false,
      status: 200,
      reason: `Exact coordinates are required for "${city}". Search or pin the area to load a local forecast.`,
    };
  }

  if (area && area !== 'All areas') {
    const match = KARACHI_AREAS.find(
      (a: KarachiArea) => a.name.toLowerCase() === area.toLowerCase()
    );
    if (match) {
      return {
        available: true,
        status: 200,
        coords: {
          lat: match.lat,
          lon: match.lon,
          label: `${match.name}, ${match.city}`,
        },
      };
    }
  }

  return {
    available: false,
    status: 200,
    reason: 'Choose a city or area in Pakistan to load a local Open-Meteo model forecast.',
  };
}

/**
 * Builds the documented Open-Meteo REST API URL using snake_case query parameters.
 * No API key required; free for non-commercial use under CC BY 4.0.
 */
export function buildOpenMeteoUrl(
  lat: number,
  lon: number,
  options?: {
    temperatureUnit?: TemperatureUnit;
    windSpeedUnit?: WindSpeedUnit;
    forecastDays?: number;
  }
): string {
  const temperatureUnit = options?.temperatureUnit ?? 'celsius';
  const windSpeedUnit = options?.windSpeedUnit ?? 'kmh';
  const forecastDays = options?.forecastDays ?? 1;

  const params = new URLSearchParams({
    latitude: lat.toFixed(4),
    longitude: lon.toFixed(4),
    current: 'temperature_2m,relative_humidity_2m,apparent_temperature,weather_code',
    hourly: 'temperature_2m',
    temperature_unit: temperatureUnit,
    wind_speed_unit: windSpeedUnit,
    timezone: 'auto',
    forecast_days: String(forecastDays),
  });
  return `${OPEN_METEO_BASE_URL}?${params.toString()}`;
}

export function buildWeatherAdvisory(tempC: number | null): string {
  if (tempC === null) {
    return 'Carry drinking water and take shaded breaks during outdoor cleanups.';
  }
  if (tempC >= 40) {
    return 'Model shows very high heat — avoid midday cleanups (12–4 pm), hydrate often, and rest in shade.';
  }
  if (tempC >= 35) {
    return 'Model shows warm conditions — schedule cleanups early morning or evening and carry water.';
  }
  if (tempC >= 25) {
    return 'Model shows mild-to-warm conditions — wear gloves and keep drinking water handy.';
  }
  return 'Model shows cooler conditions — comfortable for outdoor cleanups; wear gloves and masks.';
}

function buildUnavailableResult(params: {
  reason: string;
  locationLabel: string;
  temperatureUnit: TemperatureUnit;
  windSpeedUnit: WindSpeedUnit;
  outOfScope?: boolean;
}): WeatherResult {
  return {
    available: false,
    outOfScope: params.outOfScope,
    cached: false,
    stale: false,
    source: OPEN_METEO_ATTRIBUTION_NAME,
    sourceUrl: OPEN_METEO_URL,
    license: OPEN_METEO_LICENSE_NAME,
    licenseUrl: OPEN_METEO_LICENSE_URL,
    changesNote: OPEN_METEO_CHANGES_NOTE,
    modelDisclaimer: OPEN_METEO_DISCLAIMER,
    locationLabel: params.locationLabel,
    coordinates: null,
    updatedAt: '',
    fetchedAt: new Date().toISOString(),
    timezone: '',
    timezoneAbbreviation: '',
    temperatureUnit: params.temperatureUnit,
    unitSymbol: params.temperatureUnit === 'fahrenheit' ? '°F' : '°C',
    windSpeedUnit: params.windSpeedUnit,
    currentTemperature: null,
    currentApparentTemperature: null,
    currentHumidity: null,
    todayHigh: null,
    todayLow: null,
    advisory: '',
    unavailableReason: params.reason,
  };
}

function weatherCacheKey(lat: number, lon: number, unit: TemperatureUnit): string {
  // Round to 2 decimals (~1.1 km) to conserve Open-Meteo non-commercial request volume
  return `${lat.toFixed(2)},${lon.toFixed(2)}:${unit}`;
}

export async function fetchOpenMeteoWeather(params: {
  lat: number;
  lon: number;
  locationLabel?: string;
  temperatureUnit?: TemperatureUnit;
  windSpeedUnit?: WindSpeedUnit;
  fetchImpl?: typeof fetch;
  nowMs?: number;
}): Promise<WeatherResult> {
  const temperatureUnit = params.temperatureUnit ?? 'celsius';
  const windSpeedUnit = params.windSpeedUnit ?? 'kmh';
  const locationLabel =
    params.locationLabel || `${params.lat.toFixed(3)}, ${params.lon.toFixed(3)}`;
  const fetchImpl = params.fetchImpl ?? fetch;
  const now = params.nowMs ?? Date.now();

  if (!isValidCoordinatePair(params.lat, params.lon)) {
    return buildUnavailableResult({
      reason: 'Invalid coordinate range.',
      locationLabel,
      temperatureUnit,
      windSpeedUnit,
    });
  }

  if (!isWithinPakistanBounds(params.lat, params.lon)) {
    return buildUnavailableResult({
      reason: 'Coordinates are outside Pakistan coverage.',
      locationLabel,
      temperatureUnit,
      windSpeedUnit,
      outOfScope: true,
    });
  }

  const key = weatherCacheKey(params.lat, params.lon, temperatureUnit);
  const existing = weatherCache.get(key);
  if (existing && existing.expiresAt > now) {
    return {
      ...existing.result,
      locationLabel,
      cached: true,
      stale: false,
    };
  }

  let response: Response;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    response = await fetchImpl(
      buildOpenMeteoUrl(params.lat, params.lon, {
        temperatureUnit,
        windSpeedUnit,
        forecastDays: 1,
      }),
      {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      }
    );
    clearTimeout(timer);
  } catch {
    if (existing && existing.staleUntil > now) {
      return {
        ...existing.result,
        locationLabel,
        cached: true,
        stale: true,
        unavailableReason: 'Live refresh failed (offline or timeout) — showing stale cached forecast.',
      };
    }
    return buildUnavailableResult({
      reason: 'Weather provider unreachable (offline or timeout).',
      locationLabel,
      temperatureUnit,
      windSpeedUnit,
    });
  }

  if (!response.ok) {
    const reason =
      response.status === 429
        ? 'Open-Meteo rate limit reached (HTTP 429) — please try again shortly.'
        : `Open-Meteo returned HTTP ${response.status}.`;
    if (existing && existing.staleUntil > now) {
      return {
        ...existing.result,
        locationLabel,
        cached: true,
        stale: true,
        unavailableReason: `${reason} Showing stale cached forecast.`,
      };
    }
    return buildUnavailableResult({
      reason,
      locationLabel,
      temperatureUnit,
      windSpeedUnit,
    });
  }

  let data: OpenMeteoApiResponse;
  try {
    data = (await response.json()) as OpenMeteoApiResponse;
  } catch {
    return buildUnavailableResult({
      reason: 'Open-Meteo returned invalid JSON.',
      locationLabel,
      temperatureUnit,
      windSpeedUnit,
    });
  }

  const rawTemp = data.current?.temperature_2m;
  const hourlyTemps = Array.isArray(data.hourly?.temperature_2m)
    ? data.hourly!.temperature_2m.filter((v): v is number => typeof v === 'number' && Number.isFinite(v))
    : [];

  if (typeof rawTemp !== 'number' || !Number.isFinite(rawTemp) || !data.timezone) {
    return buildUnavailableResult({
      reason: 'Open-Meteo response did not include current temperature or timezone.',
      locationLabel,
      temperatureUnit,
      windSpeedUnit,
    });
  }

  const roundedTemp = Math.round(rawTemp);
  const roundedApparent =
    typeof data.current?.apparent_temperature === 'number' &&
    Number.isFinite(data.current.apparent_temperature)
      ? Math.round(data.current.apparent_temperature)
      : null;
  const roundedHumidity =
    typeof data.current?.relative_humidity_2m === 'number' &&
    Number.isFinite(data.current.relative_humidity_2m)
      ? Math.round(data.current.relative_humidity_2m)
      : null;

  const todayHigh = hourlyTemps.length > 0 ? Math.round(Math.max(...hourlyTemps)) : null;
  const todayLow = hourlyTemps.length > 0 ? Math.round(Math.min(...hourlyTemps)) : null;

  const tempForAdvisoryC =
    temperatureUnit === 'fahrenheit' ? ((rawTemp - 32) * 5) / 9 : rawTemp;

  const unitSymbol: '°C' | '°F' =
    data.current_units?.temperature_2m === '°F' || temperatureUnit === 'fahrenheit'
      ? '°F'
      : '°C';

  const result: WeatherResult = {
    available: true,
    cached: false,
    stale: false,
    source: OPEN_METEO_ATTRIBUTION_NAME,
    sourceUrl: OPEN_METEO_URL,
    license: OPEN_METEO_LICENSE_NAME,
    licenseUrl: OPEN_METEO_LICENSE_URL,
    changesNote: OPEN_METEO_CHANGES_NOTE,
    modelDisclaimer: OPEN_METEO_DISCLAIMER,
    locationLabel,
    coordinates: { lat: params.lat, lon: params.lon },
    updatedAt: data.current?.time || new Date(now).toISOString(),
    fetchedAt: new Date(now).toISOString(),
    timezone: data.timezone,
    timezoneAbbreviation: data.timezone_abbreviation || '',
    temperatureUnit,
    unitSymbol,
    windSpeedUnit,
    currentTemperature: roundedTemp,
    currentApparentTemperature: roundedApparent,
    currentHumidity: roundedHumidity,
    todayHigh,
    todayLow,
    advisory: buildWeatherAdvisory(tempForAdvisoryC),
  };

  weatherCache.set(key, {
    result,
    expiresAt: now + WEATHER_CACHE_TTL_MS,
    staleUntil: now + WEATHER_STALE_MAX_MS,
  });

  return result;
}
