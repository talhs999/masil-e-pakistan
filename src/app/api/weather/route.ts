import { NextResponse } from 'next/server';
import {
  fetchOpenMeteoWeather,
  OPEN_METEO_ATTRIBUTION_NAME,
  OPEN_METEO_CHANGES_NOTE,
  OPEN_METEO_DISCLAIMER,
  OPEN_METEO_LICENSE_NAME,
  OPEN_METEO_LICENSE_URL,
  OPEN_METEO_URL,
  resolveWeatherCoords,
  type TemperatureUnit,
  type WindSpeedUnit,
} from '@/lib/weather';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const lat = searchParams.get('lat');
  const lon = searchParams.get('lon');
  const city = searchParams.get('city');
  const area = searchParams.get('area');

  const unitParam = (searchParams.get('unit') || 'celsius').toLowerCase();
  const temperatureUnit: TemperatureUnit =
    unitParam === 'fahrenheit' ? 'fahrenheit' : 'celsius';
  const windParam = (searchParams.get('wind_unit') || 'kmh').toLowerCase();
  const windSpeedUnit: WindSpeedUnit = windParam === 'mph' ? 'mph' : 'kmh';

  const resolution = resolveWeatherCoords({ lat, lon, city, area });
  if (!resolution.available || !resolution.coords) {
    return NextResponse.json(
      {
        available: false,
        outOfScope: Boolean(resolution.outOfScope),
        cached: false,
        stale: false,
        source: OPEN_METEO_ATTRIBUTION_NAME,
        sourceUrl: OPEN_METEO_URL,
        license: OPEN_METEO_LICENSE_NAME,
        licenseUrl: OPEN_METEO_LICENSE_URL,
        changesNote: OPEN_METEO_CHANGES_NOTE,
        modelDisclaimer: OPEN_METEO_DISCLAIMER,
        locationLabel: city || area || '',
        coordinates: null,
        updatedAt: '',
        fetchedAt: new Date().toISOString(),
        timezone: '',
        timezoneAbbreviation: '',
        temperatureUnit,
        unitSymbol: temperatureUnit === 'fahrenheit' ? '°F' : '°C',
        windSpeedUnit,
        currentTemperature: null,
        currentApparentTemperature: null,
        currentHumidity: null,
        todayHigh: null,
        todayLow: null,
        advisory: '',
        unavailableReason: resolution.reason || 'Weather forecast unavailable.',
      },
      { status: resolution.status, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const result = await fetchOpenMeteoWeather({
    lat: resolution.coords.lat,
    lon: resolution.coords.lon,
    locationLabel: resolution.coords.label,
    temperatureUnit,
    windSpeedUnit,
  });

  return NextResponse.json(result, {
    headers: { 'Cache-Control': 'no-store' },
  });
}
