'use client';

import { useEffect, useState } from 'react';
import { Droplets, Info, Sun, TreePine } from 'lucide-react';
import { formatDistance } from '@/lib/karachi';
import { resolveCityHeatAndWater } from '@/lib/location';
import type { WeatherResult } from '@/lib/weather';

interface HeatWaterPanelProps {
  cityName: string;
  areaName: string;
  referenceCoords?: { lat: number; lon: number } | null;
}

function formatWeatherTime(isoLocal: string): string {
  if (!isoLocal) return 'Unknown time';
  // Open-Meteo returns local time like "2026-12-25T03:00" when timezone=auto
  const parts = isoLocal.split('T');
  if (parts.length === 2) {
    return `${parts[0]} ${parts[1].slice(0, 5)}`;
  }
  return isoLocal;
}

export default function HeatWaterPanel({
  cityName,
  areaName,
  referenceCoords,
}: HeatWaterPanelProps) {
  const isAllPakistan = cityName === 'All Pakistan';
  const effectiveCity = isAllPakistan ? '' : cityName;
  const { matchedFixture, nearbyPoints } = resolveCityHeatAndWater({
    city: effectiveCity || 'All Pakistan',
    areaName,
    referenceCoords,
    maxPointDistanceMeters: 25_000,
  });

  const originLabel =
    areaName && areaName !== 'All areas'
      ? effectiveCity
        ? `${areaName}, ${effectiveCity}`
        : areaName
      : effectiveCity || 'Pakistan';

  const [weather, setWeather] = useState<WeatherResult | null>(null);
  const [loading, setLoading] = useState(false);

  const refLat = referenceCoords?.lat;
  const refLon = referenceCoords?.lon;

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams();
    if (typeof refLat === 'number' && typeof refLon === 'number') {
      params.set('lat', String(refLat));
      params.set('lon', String(refLon));
    }
    if (cityName) params.set('city', cityName);
    if (areaName && areaName !== 'All areas') params.set('area', areaName);
    params.set('unit', 'celsius');

    setLoading(true);
    fetch(`/api/weather?${params.toString()}`, {
      signal: controller.signal,
      cache: 'no-store',
    })
      .then(async (res) => {
        const data = (await res.json()) as WeatherResult;
        if (!controller.signal.aborted) {
          setWeather(data);
        }
      })
      .catch((err) => {
        if (err instanceof Error && err.name === 'AbortError') return;
        if (!controller.signal.aborted) {
          setWeather(null);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [cityName, areaName, refLat, refLon]);

  return (
    <aside aria-label="Weather forecast and nearby water and shade">
      {weather?.available && weather.currentTemperature !== null ? (
        <div className="heat-card" data-testid="weather-model-card">
          <div className="heat-top">
            <span className="heat-title">
              <Sun size={22} /> Weather · {weather.locationLabel || originLabel}
            </span>
            <span className="heat-temp">
              {weather.currentTemperature}
              {weather.unitSymbol}
            </span>
          </div>

          <p className="heat-body" style={{ marginBottom: 6 }}>
            {weather.advisory}
          </p>

          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: '4px 12px',
              fontSize: 12.5,
              color: 'var(--ink-soft)',
              marginBottom: 8,
            }}
          >
            {weather.currentApparentTemperature !== null && (
              <span>
                Feels like{' '}
                <strong>
                  {weather.currentApparentTemperature}
                  {weather.unitSymbol}
                </strong>
              </span>
            )}
            {weather.currentHumidity !== null && (
              <span>
                Humidity <strong>{weather.currentHumidity}%</strong>
              </span>
            )}
            {weather.todayHigh !== null && weather.todayLow !== null && (
              <span>
                Today {weather.todayLow}–{weather.todayHigh}
                {weather.unitSymbol}
              </span>
            )}
          </div>

          {weather.stale && (
            <div
              style={{
                fontSize: 12,
                fontWeight: 700,
                color: 'var(--amber-ink)',
                marginBottom: 6,
              }}
            >
              Stale cached data — {weather.unavailableReason}
            </div>
          )}

          <div className="heat-foot" style={{ display: 'grid', gap: 3 }}>
            <span>
              <strong>Model forecast</strong> (not an official alert) · Updated{' '}
              {formatWeatherTime(weather.updatedAt)} ({weather.timezone}
              {weather.timezoneAbbreviation ? ` / ${weather.timezoneAbbreviation}` : ''}) · Units:{' '}
              {weather.unitSymbol}
            </span>
            <span>
              Weather data by{' '}
              <a
                href={weather.sourceUrl}
                target="_blank"
                rel="noreferrer"
                style={{ color: 'inherit', textDecoration: 'underline' }}
              >
                {weather.source}
              </a>{' '}
              (
              <a
                href={weather.licenseUrl}
                target="_blank"
                rel="noreferrer"
                style={{ color: 'inherit', textDecoration: 'underline' }}
              >
                {weather.license}
              </a>
              ) · {weather.changesNote}
            </span>
          </div>
        </div>
      ) : (
        <div className="white-card" style={{ marginBottom: 16 }}>
          <div
            style={{
              display: 'flex',
              gap: 8,
              alignItems: 'flex-start',
              color: 'var(--water)',
              fontSize: 13.5,
            }}
          >
            <Info size={18} style={{ flex: 'none', marginTop: 2 }} />
            <div>
              {loading ? (
                <span>Loading Open-Meteo model forecast for {originLabel}...</span>
              ) : (
                <>
                  <strong style={{ display: 'block', marginBottom: 2 }}>
                    Live weather forecast unavailable
                  </strong>
                  <span>
                    {weather?.unavailableReason ||
                      'Could not reach Open-Meteo right now. Carry drinking water and rest in shade during outdoor cleanups.'}
                  </span>
                </>
              )}
            </div>
          </div>
          {!loading && matchedFixture?.heatWarning && (
            <div
              style={{
                marginTop: 10,
                paddingTop: 10,
                borderTop: '1px solid var(--line)',
                fontSize: 12,
                color: 'var(--muted)',
              }}
            >
              Fallback sample fixture ({effectiveCity}): {matchedFixture.heatWarning.headline} —{' '}
              {matchedFixture.heatWarning.advisory} (Demo fixture only, not live weather).
            </div>
          )}
        </div>
      )}

      <div className="white-card">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'baseline',
            gap: 8,
            marginBottom: 10,
          }}
        >
          <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>Water &amp; shade</h3>
          <span style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--muted)' }}>
            Sample fixtures · {effectiveCity || 'Select city'}
          </span>
        </div>

        {nearbyPoints.length === 0 ? (
          <p style={{ margin: 0, fontSize: 13.5, color: 'var(--muted)' }}>
            No sample water or shade points mapped within 25 km of <strong>{originLabel}</strong>.
          </p>
        ) : (
          <>
            {nearbyPoints.slice(0, 4).map((pt) => (
              <div className="water-point-row" key={pt.id}>
                <span className={`soft-icon-box ${pt.kind === 'Water' ? 'water' : 'green'}`}>
                  {pt.kind === 'Water' ? <Droplets size={19} /> : <TreePine size={19} />}
                </span>
                <div>
                  <strong>
                    {pt.kind === 'Water' ? 'Drinking water' : 'Shaded seating'}{' '}
                    <small style={{ fontWeight: 600, color: 'var(--muted)' }}>(Sample)</small>
                  </strong>
                  <span>
                    {pt.name} · ~{formatDistance(pt.dist)} from {originLabel}
                  </span>
                </div>
              </div>
            ))}
            <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--line)' }}>
              <span style={{ fontSize: 12, color: 'var(--muted)' }}>
                Illustrative sample water/shade points for {effectiveCity} (sample fixture date:{' '}
                {nearbyPoints[0]?.verifiedDate} · not live-verified).
              </span>
            </div>
          </>
        )}
      </div>
    </aside>
  );
}
