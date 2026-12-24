import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Isolated local store for tests — ZERO remote Supabase or live Nominatim calls!
const tmpDir = mkdtempSync(path.join(os.tmpdir(), 'masail-test-'));
process.env.SAAF_DATA = tmpDir;
process.env.SAAF_FORCE_LOCAL = '1';

import {
  canOfficerActOnReport,
  signDeskCookieValue,
  verifyDeskCookieValue,
} from '../src/lib/auth';
import { computeFocusWrapIndex, shouldCloseDialogOnKey } from '../src/lib/dialog';
import { distanceMeters, isValidCoordinatePair, isWithinPakistanBounds } from '../src/lib/karachi';
import {
  inferCityWithinRadius,
  resolveCityHeatAndWater,
  resolveCitySwitch,
  resolveInheritedLocation,
  selectCityVolunteerJob,
} from '../src/lib/location';
import {
  clearAiAssistantStateForTests,
  parseCivicReportLocally,
  runAiReportAssistant,
} from '../src/lib/aiAssistant';
import {
  evaluatePhotoAuthenticity,
  parseExifDateString,
} from '../src/lib/photoAuthenticity';
import {
  clearPhotoVerifyStateForTests,
  DEFAULT_GEMINI_PHOTO_MODEL,
  verifyCivicPhoto,
} from '../src/lib/photoVerify';
import {
  buildUnverifiedReverseFallback,
  clearPlacesCacheForTests,
  explicitForwardGeocode,
  extractDetectedArea,
  normalizeDetectedCity,
  OSM_ATTRIBUTION,
  PlacesPolicyError,
  reverseGeocodeCoordinates,
} from '../src/lib/places';
import {
  resolveLandmarkOnLocationChange,
  resolveModalOpenState,
} from '../src/lib/reportDraft';
import { listOrgs, listReports, mutateOrg, mutateReport, StoreError } from '../src/lib/store';
import {
  buildOpenMeteoUrl,
  clearWeatherCacheForTests,
  fetchOpenMeteoWeather,
  OPEN_METEO_LICENSE_NAME,
  resolveWeatherCoords,
} from '../src/lib/weather';

test.after(() => {
  try {
    rmSync(tmpDir, { recursive: true, force: true });
  } catch {
    // ignore cleanup warnings on Windows
  }
});

// ============================================================================
// 1. Nationwide Location Inheritance, Sialkot/Custom Cities & Overlap Disambiguation
// ============================================================================

test('Home -> ReportModal inherits dynamic Islamabad F-10 selection instead of Karachi/Gulshan-e-Iqbal', () => {
  const inherited = resolveInheritedLocation({
    homeCity: 'Islamabad',
    homeArea: 'F-10',
    homeCoords: { lat: 33.6912, lon: 73.0145, corroboratedCity: 'Islamabad' },
  });

  assert.equal(inherited.city, 'Islamabad');
  assert.equal(inherited.area, 'F-10');
  assert.equal(inherited.lat, 33.6912);
  assert.equal(inherited.lon, 73.0145);
  assert.equal(inherited.needsCityConfirmation, false);
});

test('Nationwide Sialkot & non-listed town (Daska) inherit accurately from All Pakistan Home search', () => {
  // Listed nationwide city selected under All Pakistan search
  const sialkot = resolveInheritedLocation({
    homeCity: 'All Pakistan',
    homeArea: 'Cantt, Paris Road & Saddar Bazar',
    homeCoords: { lat: 32.4945, lon: 74.5229, corroboratedCity: 'Sialkot' },
  });
  assert.equal(sialkot.city, 'Sialkot');
  assert.equal(sialkot.lat, 32.4945);
  assert.equal(sialkot.lon, 74.5229);
  assert.notEqual(sialkot.city, 'Karachi');

  // Non-listed town (Daska) selected via map search
  const daska = resolveInheritedLocation({
    homeCity: 'Daska',
    homeArea: 'College Road',
    homeCoords: { lat: 32.3242, lon: 74.3503, corroboratedCity: 'Daska' },
  });
  assert.equal(daska.city, 'Daska');
  assert.equal(daska.area, 'College Road');
  assert.equal(daska.lat, 32.3242);
  assert.equal(daska.lon, 74.3503);
});

test('Overlapping cities (Islamabad vs Rawalpindi) require explicit confirmation instead of radius guessing', () => {
  // Faizabad / IJP Road sits ~7 km from Islamabad center and ~7 km from Rawalpindi center
  const faizabadLat = 33.662;
  const faizabadLon = 73.075;

  const inferred = inferCityWithinRadius(faizabadLat, faizabadLon, 35_000);
  assert.ok(inferred);
  assert.equal(inferred?.city, null);
  assert.ok(inferred?.ambiguousCities?.includes('Islamabad'));
  assert.ok(inferred?.ambiguousCities?.includes('Rawalpindi'));

  // Uncorroborated coordinates in overlapping zone flag needsCityConfirmation
  const inheritedOverlap = resolveInheritedLocation({
    homeCity: 'Islamabad',
    homeArea: 'Faizabad',
    homeCoords: { lat: faizabadLat, lon: faizabadLon },
  });
  assert.equal(inheritedOverlap.needsCityConfirmation, true);
  assert.ok(inheritedOverlap.candidateCities.includes('Islamabad'));
  assert.ok(inheritedOverlap.candidateCities.includes('Rawalpindi'));

  // Explicit mismatch between selected city (Islamabad) and corroborated place city (Rawalpindi)
  const mismatch = resolveInheritedLocation({
    homeCity: 'Islamabad',
    homeArea: 'Saddar',
    homeCoords: { lat: 33.6007, lon: 73.0679, corroboratedCity: 'Rawalpindi' },
  });
  assert.equal(mismatch.needsCityConfirmation, true);
  assert.deepEqual(mismatch.candidateCities, ['Islamabad', 'Rawalpindi']);
});

test('Home -> ReportModal rejects stale Karachi coordinates when Home city is switched to Islamabad', () => {
  const inherited = resolveInheritedLocation({
    homeCity: 'Islamabad',
    homeArea: 'All areas',
    homeCoords: { lat: 24.921, lon: 67.092 },
  });

  assert.equal(inherited.city, 'Islamabad');
  assert.notEqual(inherited.area, 'Gulshan-e-Iqbal');
  assert.ok(inherited.lat > 33 && inherited.lon > 72.5);
});

test('MapPicker city switch recenters pin coordinates to target city instead of keeping Karachi pin', () => {
  const toIslamabad = resolveCitySwitch('Islamabad');
  assert.equal(toIslamabad.city, 'Islamabad');
  assert.ok(toIslamabad.lat > 33.5 && toIslamabad.lon > 72.8);

  const toSialkot = resolveCitySwitch('Sialkot');
  assert.equal(toSialkot.city, 'Sialkot');
  assert.ok(toSialkot.lat > 32.4 && toSialkot.lon > 74.4);
  assert.ok(distanceMeters(toIslamabad.lat, toIslamabad.lon, toSialkot.lat, toSialkot.lon) > 150_000);
});

// ============================================================================
// 2. Heat/Water & Volunteer Job City Isolation
// ============================================================================

test('Heat & Water panel isolates points by city and never leaks 1000+ km Karachi points on Lahore/Islamabad/Sialkot', () => {
  const isbF10 = resolveCityHeatAndWater({
    city: 'Islamabad',
    areaName: 'F-10',
    referenceCoords: { lat: 33.6912, lon: 73.0145 },
  });
  assert.equal(isbF10.matchedFixture?.city, 'Islamabad');
  assert.ok(isbF10.nearbyPoints.length > 0);
  for (const pt of isbF10.nearbyPoints) {
    assert.ok(pt.dist <= 25_000);
  }

  const unmappedTown = resolveCityHeatAndWater({
    city: 'Daska',
    areaName: 'College Road',
    referenceCoords: { lat: 32.3242, lon: 74.3503 },
  });
  assert.equal(unmappedTown.matchedFixture, null);
  assert.equal(unmappedTown.nearbyPoints.length, 0);
});

test('Volunteer jobs filter strictly by selected city and compute real distances without hardcoded 350 m', async () => {
  const { reports } = await listReports('session-1', 'public');
  const syntheticLahoreJob = {
    ...reports[0],
    id: 'TEST-LHR-1',
    type: 'Garbage pile' as const,
    stage: 'Open' as const,
    city: 'Lahore',
    area: 'Gulberg & Liberty',
    place: 'Liberty Market · Gulberg',
    lat: 31.5108,
    lon: 74.3444,
  };
  const allWithLahore = [...reports, syntheticLahoreJob];

  const isbJob = selectCityVolunteerJob({
    reports: allWithLahore,
    city: 'Islamabad',
    referenceCoords: { lat: 33.6912, lon: 73.0145 },
  });
  assert.equal(isbJob.job, null);

  const lhrJob = selectCityVolunteerJob({
    reports: allWithLahore,
    city: 'Lahore',
    referenceCoords: { lat: 31.5105, lon: 74.3441 },
  });
  assert.equal(lhrJob.job?.city, 'Lahore');
  assert.ok(lhrJob.distanceMeters !== null && lhrJob.distanceMeters < 1000);
});

// ============================================================================
// 3. OSMF Nominatim Policy, Coordinate Ranges, Out-of-Pakistan (0,0) & Mocked Failure States
// ============================================================================

test('Invalid coordinates (999,999) are rejected with 400 and out-of-Pakistan (0,0) never fabricates Karachi or OSM provenance', async () => {
  clearPlacesCacheForTests();
  let networkCalls = 0;
  const forbiddenFetch: typeof fetch = async () => {
    networkCalls += 1;
    throw new Error('Should not call external geocoder for invalid or out-of-Pakistan coords');
  };

  assert.equal(isValidCoordinatePair(999, 999), false);
  assert.equal(isWithinPakistanBounds(0, 0), false);

  // lat=999, lon=999 -> throws PlacesPolicyError(400) with 0 network calls
  await assert.rejects(
    () =>
      reverseGeocodeCoordinates({
        lat: 999,
        lon: 999,
        fetchImpl: forbiddenFetch,
      }),
    (err: unknown) => err instanceof PlacesPolicyError && err.status === 400
  );

  // lat=0, lon=0 -> returns out_of_scope, city: null, attribution: '', 0 network calls!
  const zeroZero = await reverseGeocodeCoordinates({
    lat: 0,
    lon: 0,
    fetchImpl: forbiddenFetch,
  });
  assert.equal(zeroZero.source, 'out_of_scope');
  assert.equal(zeroZero.outOfScope, true);
  assert.equal(zeroZero.verified, false);
  assert.equal(zeroZero.city, null);
  assert.equal(zeroZero.area, null);
  assert.equal(zeroZero.attribution, '');
  assert.equal(networkCalls, 0);
});

test('OSMF Nominatim policy: blocks non-explicit autocomplete, caches repeats, enforces User-Agent/attribution & throttles calls', async () => {
  clearPlacesCacheForTests();
  const callTimestamps: number[] = [];
  const seenHeaders: Array<Record<string, string>> = [];

  const mockFetch: typeof fetch = async (input, init) => {
    callTimestamps.push(Date.now());
    seenHeaders.push((init?.headers as Record<string, string>) || {});
    const url = String(input);

    if (url.includes('/search?')) {
      return new Response(
        JSON.stringify([
          {
            display_name: 'Paris Road, Sialkot, Punjab, Pakistan',
            name: 'Paris Road',
            lat: '32.4945',
            lon: '74.5229',
            address: { road: 'Paris Road', city: 'Sialkot', country_code: 'pk' },
          },
        ]),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    return new Response(
      JSON.stringify({
        display_name: 'F-10 Markaz, Islamabad, Pakistan',
        name: 'F-10 Markaz',
        address: { suburb: 'F-10', city: 'Islamabad', road: 'Double Road', country_code: 'pk' },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  };

  // 1. Non-explicit forward search (autocomplete) MUST throw 400 with 0 network calls
  await assert.rejects(
    () =>
      explicitForwardGeocode({
        query: 'Sialkot',
        city: 'All Pakistan',
        explicit: false,
        fetchImpl: mockFetch,
      }),
    (err: unknown) => err instanceof PlacesPolicyError && err.status === 400
  );
  assert.equal(callTimestamps.length, 0);

  // 2. Explicit search succeeds, attaches User-Agent & © OpenStreetMap contributors attribution
  const firstSearch = await explicitForwardGeocode({
    query: 'Paris Road',
    city: 'Sialkot',
    explicit: true,
    fetchImpl: mockFetch,
    minIntervalMs: 80,
  });
  assert.equal(firstSearch.source, 'openstreetmap');
  assert.equal(firstSearch.cached, false);
  assert.equal(firstSearch.attribution, OSM_ATTRIBUTION);
  assert.equal(firstSearch.results[0]?.city, 'Sialkot');
  assert.ok(seenHeaders[0]?.['User-Agent']?.includes('MasailEPakistanCivicApp'));
  assert.equal(callTimestamps.length, 1);

  // 3. Repeat explicit search hits TTL cache with 0 additional fetch calls
  const cachedSearch = await explicitForwardGeocode({
    query: 'Paris Road',
    city: 'Sialkot',
    explicit: true,
    fetchImpl: mockFetch,
    minIntervalMs: 80,
  });
  assert.equal(cachedSearch.cached, true);
  assert.equal(callTimestamps.length, 1);

  // 4. Subsequent reverse geocode is spaced by >= minIntervalMs in global queue
  const rev = await reverseGeocodeCoordinates({
    lat: 33.6912,
    lon: 73.0145,
    fetchImpl: mockFetch,
    minIntervalMs: 80,
  });
  assert.equal(rev.source, 'openstreetmap');
  assert.equal(rev.verified, true);
  assert.equal(rev.city, 'Islamabad');
  assert.equal(rev.attribution, OSM_ATTRIBUTION);
  assert.equal(callTimestamps.length, 2);
  assert.ok(callTimestamps[1] - callTimestamps[0] >= 70);
});

test('Provider failures (429 / offline / empty Nominatim result) degrade gracefully without fabricating Karachi', async () => {
  clearPlacesCacheForTests();
  assert.equal(normalizeDetectedCity({}), null);
  assert.equal(extractDetectedArea({}), null);

  const failingFetch: typeof fetch = async () =>
    new Response(JSON.stringify({ error: 'Unable to geocode' }), { status: 429 });

  const failedSearch = await explicitForwardGeocode({
    query: 'Unknown Bazar',
    city: 'All Pakistan',
    explicit: true,
    fetchImpl: failingFetch,
    minIntervalMs: 1,
  });
  assert.equal(failedSearch.source, 'none');
  assert.equal(failedSearch.results.length, 0);
  assert.ok(failedSearch.notice?.includes('rate limit'));

  // Remote Balochistan point under provider failure -> source: 'unknown', city: null (NOT Karachi!)
  const failedReverse = await reverseGeocodeCoordinates({
    lat: 28.95,
    lon: 64.41,
    fetchImpl: failingFetch,
    minIntervalMs: 1,
  });
  assert.equal(failedReverse.verified, false);
  assert.equal(failedReverse.source, 'unknown');
  assert.equal(failedReverse.city, null);
  assert.equal(failedReverse.attribution, '');

  const fallbackCheck = buildUnverifiedReverseFallback(31.34, 69.45);
  assert.equal(fallbackCheck.city, null);
});

// ============================================================================
// 4. Dialog Keyboard Focus Trap, Escape & Mobile 320px/400px Structural Checks
// ============================================================================

test('Dialog keyboard helper closes on Escape and wraps Tab / Shift+Tab within dialog focusables', () => {
  assert.equal(shouldCloseDialogOnKey('Escape'), true);
  assert.equal(shouldCloseDialogOnKey('Esc'), true);
  assert.equal(shouldCloseDialogOnKey('Enter'), false);

  // Shift+Tab from first element (e.g. focused Close X) wraps to last element inside dialog
  assert.equal(computeFocusWrapIndex(5, 0, true), 4);
  // Tab from last element wraps to first element inside dialog
  assert.equal(computeFocusWrapIndex(5, 4, false), 0);
  // Middle element proceeds normally (null)
  assert.equal(computeFocusWrapIndex(5, 2, false), null);
  assert.equal(computeFocusWrapIndex(5, 2, true), null);
  // If focus ever drifted outside (-1), Tab / Shift+Tab pulls it back into dialog
  assert.equal(computeFocusWrapIndex(5, -1, false), 0);
  assert.equal(computeFocusWrapIndex(5, -1, true), 4);
});

test('Responsive CSS enforces 320px/400px non-clipping header, single-column city/area inputs, and side-by-side compare', () => {
  const css = readFileSync(path.join(process.cwd(), 'src/app/globals.css'), 'utf8');
  assert.ok(css.includes('@media (max-width: 680px)'));
  assert.ok(css.includes('@media (max-width: 360px)'));
  assert.ok(css.includes('.city-area-grid'));
  // Ensure mobile header-right wraps with space-between instead of overflowing flex-end off left edge
  assert.ok(css.includes('justify-content: space-between'));
  // Ensure mobile photo-compare stays 2-column side-by-side unless .stacked is toggled
  assert.ok(css.includes('.photo-compare:not(.stacked)'));
  // Local Supabase schema revokes direct base-table grants and exposes PII-free public views
  const sql = readFileSync(path.join(process.cwd(), 'supabase/schema.sql'), 'utf8');
  assert.ok(sql.includes('revoke all on table public.reports from public, anon, authenticated;'));
  assert.ok(sql.includes('create or replace view public.public_reports as'));
  assert.ok(!/public_reports[\s\S]*reporter_phone/.test(sql.split('public_organizations')[0]));
});

// ============================================================================
// 5. Role Access Control (Anon/Public, Resident, Officer, Admin), PII Stripping & Water Claim Guard
// ============================================================================

test('Access control & PII privacy: strips phones from public reads, blocks water volunteer claim, and enforces HMAC roles', async () => {
  // Signed cookie verification & tamper rejection
  const officerToken = signDeskCookieValue('officer', 'Sanitation Officer');
  const adminToken = signDeskCookieValue('admin', 'Platform Admin');
  assert.equal(verifyDeskCookieValue(officerToken).role, 'officer');
  assert.equal(verifyDeskCookieValue(adminToken).role, 'admin');
  assert.equal(verifyDeskCookieValue(`${officerToken}tampered`).role, 'public');
  assert.equal(verifyDeskCookieValue(undefined).role, 'public');

  // Water tickets CANNOT be claimed as volunteer street-sweeping jobs
  await assert.rejects(
    () =>
      mutateReport(
        {
          action: 'claim',
          id: 'MP-1043',
          actorName: 'Bilal',
          actorPhone: '0311-1112222',
        },
        'volunteer-water',
        'public'
      ),
    (err: unknown) => err instanceof StoreError && err.status === 400
  );

  const beforeJpeg = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAEBAQEBAQ==';
  const freshAfterJpeg = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/9kFRESHPHOTO==';

  // Resident creates a report in Sialkot with private phone number
  const created = await mutateReport(
    {
      action: 'create',
      type: 'Garbage pile',
      city: 'Sialkot',
      area: 'Cantt, Paris Road & Saddar Bazar',
      place: 'Paris Road · Sialkot',
      title: 'Overflowing bin on Paris Road',
      lat: 32.4945,
      lon: 74.5229,
      photo: beforeJpeg,
      reporterName: 'Zain',
      reporterPhone: '0300-9998887',
    },
    'resident-sialkot',
    'public'
  );
  assert.ok(created.createdId);

  // Public / anonymous read MUST NOT expose reporterPhone, reporterName, claimantPhone, or org contact email!
  const publicView = await listReports('anonymous-viewer', 'public');
  const pubTicket = publicView.reports.find((r) => r.id === created.createdId);
  assert.equal(pubTicket?.city, 'Sialkot');
  assert.equal(pubTicket?.reporterPhone, undefined);
  assert.equal(pubTicket?.reporterName, undefined);
  assert.equal(JSON.stringify(pubTicket?.history).includes('0300-9998887'), false);

  const publicOrgs = await listOrgs('public');
  assert.ok(publicOrgs.every((o) => o.status === 'Approved' && o.contact === ''));

  // Anonymous / resident spoofing body.demoOfficer=true or body.demoAdmin=true is rejected with 403!
  await assert.rejects(
    () =>
      mutateReport(
        { action: 'assign', id: created.createdId, team: 'Sanitation Queue', demoOfficer: true },
        'anonymous-viewer',
        'public'
      ),
    (err: unknown) => err instanceof StoreError && err.status === 403
  );
  await assert.rejects(
    () =>
      mutateReport(
        { action: 'resolve', id: created.createdId, photo: freshAfterJpeg, demoOfficer: true },
        'anonymous-viewer',
        'public'
      ),
    (err: unknown) => err instanceof StoreError && err.status === 403
  );
  await assert.rejects(
    () =>
      mutateOrg({ action: 'approve', id: 'org-demo-2' }, 'public'),
    (err: unknown) => err instanceof StoreError && err.status === 403
  );

  // Authorized Officer CAN see operational contact info, assign, block reused photo, and resolve waste while water stays Open,
  // but CANNOT admin_delete or approve orgs!
  const officerView = await listReports('officer-session', 'officer');
  const offTicket = officerView.reports.find((r) => r.id === created.createdId);
  assert.equal(offTicket?.reporterPhone, '0300-9998887');

  await assert.rejects(
    () =>
      mutateReport(
        { action: 'resolve', id: created.createdId, photo: beforeJpeg },
        'officer-session',
        'officer',
        'Sanitation Officer'
      ),
    (err: unknown) => err instanceof StoreError && err.status === 409
  );

  await mutateReport(
    { action: 'resolve', id: 'MP-1042', photo: freshAfterJpeg },
    'officer-session',
    'officer',
    'Sanitation Officer'
  );
  const afterResolve = (await listReports('anonymous-viewer', 'public')).reports;
  assert.equal(afterResolve.find((r) => r.id === 'MP-1042')?.stage, 'Resolved');
  assert.equal(afterResolve.find((r) => r.id === 'MP-1043')?.stage, 'Open');

  await assert.rejects(
    () =>
      mutateReport(
        { action: 'admin_delete', id: created.createdId, proofReason: 'Officer trying admin delete' },
        'officer-session',
        'officer'
      ),
    (err: unknown) => err instanceof StoreError && err.status === 403
  );
  await assert.rejects(
    () => mutateOrg({ action: 'approve', id: 'org-demo-2' }, 'officer'),
    (err: unknown) => err instanceof StoreError && err.status === 403
  );

  // Authorized Platform Admin CAN approve orgs (seeing contact) and delete fake/test report with proof
  const adminOrgs = await mutateOrg({ action: 'approve', id: 'org-demo-2' }, 'admin');
  const approvedOrg = adminOrgs.find((o) => o.id === 'org-demo-2');
  assert.equal(approvedOrg?.status, 'Approved');
  assert.equal(approvedOrg?.contact, 'ops@waterwatch.demo');

  const afterAdminDelete = await mutateReport(
    {
      action: 'admin_delete',
      id: created.createdId,
      proofReason: 'Verified test record cleanup by Platform Admin',
    },
    'admin-session',
    'admin',
    'Platform Admin'
  );
  assert.equal(
    afterAdminDelete.reports.some((r) => r.id === created.createdId),
    false
  );
});

// ============================================================================
// 6. Open-Meteo Weather Integration (Documented snake_case Params, Unknown Cities, Cache & Stale)
// ============================================================================

test('Open-Meteo URL uses documented snake_case parameters and rejects invalid/out-of-scope/unrecognized-city coords', () => {
  const urlF = buildOpenMeteoUrl(24.921, 67.092, {
    temperatureUnit: 'fahrenheit',
    windSpeedUnit: 'mph',
    forecastDays: 1,
  });
  assert.ok(urlF.includes('temperature_unit=fahrenheit'));
  assert.ok(urlF.includes('wind_speed_unit=mph'));
  assert.ok(urlF.includes('forecast_days=1'));
  assert.ok(urlF.includes('timezone=auto'));
  assert.equal(urlF.includes('temperatureUnit='), false);
  assert.equal(urlF.includes('windSpeedUnit='), false);
  assert.equal(urlF.includes('forecastDays='), false);

  // Invalid coordinates (999, 999) -> 400
  const invalid = resolveWeatherCoords({ lat: '999', lon: '999' });
  assert.equal(invalid.available, false);
  assert.equal(invalid.status, 400);

  // Out-of-Pakistan (0, 0) -> outOfScope, no Karachi fabrication
  const outScope = resolveWeatherCoords({ lat: '0', lon: '0' });
  assert.equal(outScope.available, false);
  assert.equal(outScope.outOfScope, true);

  // Unrecognized city without explicit coordinates -> honest unavailable (NOT Pakistan geographic center!)
  const unknownCity = resolveWeatherCoords({ city: 'Daska' });
  assert.equal(unknownCity.available, false);
  assert.ok(unknownCity.reason?.includes('Daska'));

  // Known cities resolve accurately (Karachi, Lahore, Islamabad)
  const lahore = resolveWeatherCoords({ city: 'Lahore' });
  assert.equal(lahore.available, true);
  assert.equal(lahore.coords?.label, 'Lahore');
  assert.ok((lahore.coords?.lat ?? 0) > 31 && (lahore.coords?.lon ?? 0) > 74);

  // Unrecognized city WITH explicit coordinates works honestly
  const daskaPinned = resolveWeatherCoords({ lat: '32.3322', lon: '74.3512', city: 'Daska' });
  assert.equal(daskaPinned.available, true);
  assert.equal(daskaPinned.coords?.label, 'Daska');
});

test('Open-Meteo weather fetch caches results, labels CC BY 4.0 & non-official disclaimer, and degrades to stale/unavailable on errors', async () => {
  clearWeatherCacheForTests();
  let calls = 0;
  const mockOkFetch: typeof fetch = async (input) => {
    calls += 1;
    const url = String(input);
    assert.ok(url.includes('temperature_unit=celsius'));
    assert.ok(url.includes('forecast_days=1'));
    return new Response(
      JSON.stringify({
        latitude: 31.51,
        longitude: 74.34,
        timezone: 'Asia/Karachi',
        timezone_abbreviation: 'PKT',
        current_units: { temperature_2m: '°C' },
        current: {
          time: '2026-12-25T03:00',
          temperature_2m: 14.4,
          apparent_temperature: 13.8,
          relative_humidity_2m: 62,
        },
        hourly: {
          time: ['2026-12-25T00:00', '2026-12-25T14:00'],
          temperature_2m: [11.2, 22.6],
        },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  };

  const t0 = 1_800_000_000_000;
  const live = await fetchOpenMeteoWeather({
    lat: 31.5105,
    lon: 74.3441,
    locationLabel: 'Lahore',
    fetchImpl: mockOkFetch,
    nowMs: t0,
  });
  assert.equal(live.available, true);
  assert.equal(live.cached, false);
  assert.equal(live.stale, false);
  assert.equal(live.currentTemperature, 14);
  assert.equal(live.todayHigh, 23);
  assert.equal(live.todayLow, 11);
  assert.equal(live.unitSymbol, '°C');
  assert.equal(live.timezone, 'Asia/Karachi');
  assert.equal(live.license, OPEN_METEO_LICENSE_NAME);
  assert.ok(live.modelDisclaimer.toLowerCase().includes('not an official'));
  assert.equal(calls, 1);

  // Repeat call within 15 min TTL hits cache with 0 network calls
  const cached = await fetchOpenMeteoWeather({
    lat: 31.5105,
    lon: 74.3441,
    locationLabel: 'Lahore',
    fetchImpl: mockOkFetch,
    nowMs: t0 + 60_000,
  });
  assert.equal(cached.cached, true);
  assert.equal(cached.stale, false);
  assert.equal(calls, 1);

  // After TTL expires, HTTP 429 falls back to clearly labeled stale cached forecast
  const mock429Fetch: typeof fetch = async () => new Response('Rate limited', { status: 429 });
  const stale = await fetchOpenMeteoWeather({
    lat: 31.5105,
    lon: 74.3441,
    locationLabel: 'Lahore',
    fetchImpl: mock429Fetch,
    nowMs: t0 + 20 * 60 * 1000,
  });
  assert.equal(stale.available, true);
  assert.equal(stale.stale, true);
  assert.ok(stale.unavailableReason?.includes('429'));

  // Uncached city under provider failure -> honest available: false
  const uncachedFail = await fetchOpenMeteoWeather({
    lat: 33.7215,
    lon: 73.0561,
    locationLabel: 'Islamabad',
    fetchImpl: mock429Fetch,
    nowMs: t0,
  });
  assert.equal(uncachedFail.available, false);
  assert.ok(uncachedFail.unavailableReason?.includes('429'));
});

// ============================================================================
// 7. ReportModal Landmark Clearing, Draft Reopen & Emergency Entry Point Safety
// ============================================================================

test('Location-derived landmark clears on city/search switch while user-entered landmark is preserved', () => {
  // Reverse geocode auto-filled E-9
  const afterAutoFill = resolveLandmarkOnLocationChange({
    currentPlace: '',
    landmarkSource: 'empty',
    incomingLandmark: 'E-9',
  });
  assert.equal(afterAutoFill.place, 'E-9');
  assert.equal(afterAutoFill.landmarkSource, 'auto');

  // Switching form city to Karachi (no incoming landmark) clears stale E-9!
  const afterKarachiSwitch = resolveLandmarkOnLocationChange({
    currentPlace: afterAutoFill.place,
    landmarkSource: afterAutoFill.landmarkSource,
    incomingLandmark: undefined,
  });
  assert.equal(afterKarachiSwitch.place, '');
  assert.equal(afterKarachiSwitch.landmarkSource, 'empty');

  // Selecting Daska with no street landmark also clears stale auto-filled landmark
  const afterDaska = resolveLandmarkOnLocationChange({
    currentPlace: 'E-9',
    landmarkSource: 'auto',
    incomingLandmark: '',
  });
  assert.equal(afterDaska.place, '');

  // User-entered landmark is NEVER discarded on location changes
  const userTyped = resolveLandmarkOnLocationChange({
    currentPlace: 'Near Bilal Masjid Gate 2',
    landmarkSource: 'user',
    incomingLandmark: 'F-10 Markaz',
  });
  assert.equal(userTyped.place, 'Near Bilal Masjid Gate 2');
  assert.equal(userTyped.landmarkSource, 'user');
});

test('Reopening Report after Escape without user edits resets to Home, and Emergency entry never reuses a Garbage draft', () => {
  const isbHome = resolveInheritedLocation({
    homeCity: 'Islamabad',
    homeArea: 'All areas',
    homeCoords: { lat: 33.7215, lon: 73.0561, corroboratedCity: 'Islamabad' },
  });

  // Scenario 1: User only clicked map (auto E-9) and switched to Karachi, then pressed Escape
  const reopenNormal = resolveModalOpenState({
    initialType: null,
    existingDraft: {
      selectedType: 'Garbage pile',
      title: '',
      description: '',
      photoData: '',
      place: 'E-9',
      landmarkSource: 'auto',
      city: 'Karachi',
      area: 'Gulshan-e-Iqbal',
      lat: 24.921,
      lon: 67.092,
    },
    inheritedLocation: isbHome,
  });
  assert.equal(reopenNormal.selectedType, null);
  assert.equal(reopenNormal.city, 'Islamabad');
  assert.equal(reopenNormal.place, '');
  assert.equal(reopenNormal.restoredDraft, false);

  // Scenario 2: Retained user Garbage draft in Daska, then Home Islamabad -> Emergency help -> Fire brigade -> Log incident ticket
  const emergencyFromDraft = resolveModalOpenState({
    initialType: 'Fire incident',
    existingDraft: {
      selectedType: 'Garbage pile',
      title: 'Trash pile on College Road',
      description: 'Needs pickup',
      photoData: '',
      place: 'College Road Chowk',
      landmarkSource: 'user',
      city: 'Daska',
      area: 'College Road',
      lat: 32.3322,
      lon: 74.3512,
    },
    inheritedLocation: isbHome,
  });
  assert.equal(emergencyFromDraft.selectedType, 'Fire incident');
  assert.equal(emergencyFromDraft.city, 'Islamabad');
  assert.equal(emergencyFromDraft.title, '');
  assert.equal(emergencyFromDraft.place, '');
  assert.equal(emergencyFromDraft.restoredDraft, false);
});

// ============================================================================
// 8. Officer Department Scope & Gemini Photo Verify Quota/Lifecycle Safeguards
// ============================================================================

test('Officer department scope blocks Water Officer from mutating Garbage tickets and Sanitation Officer from Water tickets', async () => {
  const waterCookie = signDeskCookieValue('officer', 'Water Board · Water Officer', 'water');
  const verifiedWater = verifyDeskCookieValue(waterCookie);
  assert.equal(verifiedWater.role, 'officer');
  assert.equal(verifiedWater.department, 'water');
  assert.equal(canOfficerActOnReport('officer', 'water', 'Water leak'), true);
  assert.equal(canOfficerActOnReport('officer', 'water', 'Garbage pile'), false);
  assert.equal(canOfficerActOnReport('officer', 'sanitation', 'Water leak'), false);
  assert.equal(canOfficerActOnReport('admin', 'all', 'Garbage pile'), true);

  // Water Officer attempting to assign or request_evidence on a Garbage pile ticket -> 403!
  const beforeJpeg = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAEBAQEBAQ==';
  const wasteCreated = await mutateReport(
    {
      action: 'create',
      type: 'Garbage pile',
      city: 'Karachi',
      area: 'Gulshan-e-Iqbal',
      place: 'Block 13-D',
      title: 'Garbage pile for scope test',
      lat: 24.921,
      lon: 67.092,
      photo: beforeJpeg,
    },
    'resident-scope',
    'public'
  );
  assert.ok(wasteCreated.createdId);

  await assert.rejects(
    () =>
      mutateReport(
        { action: 'assign', id: wasteCreated.createdId, team: 'Sanitation Queue' },
        'water-officer-1',
        'officer',
        'Water Board · Water Officer',
        'water'
      ),
    (err: unknown) => err instanceof StoreError && err.status === 403
  );

  await assert.rejects(
    () =>
      mutateReport(
        { action: 'request_evidence', id: wasteCreated.createdId, note: 'Need photo' },
        'water-officer-1',
        'officer',
        'Water Board · Water Officer',
        'water'
      ),
    (err: unknown) => err instanceof StoreError && err.status === 403
  );

  // Sanitation Officer attempting to assign Water ticket MP-1043 -> 403!
  await assert.rejects(
    () =>
      mutateReport(
        { action: 'assign', id: 'MP-1043', team: 'Water Queue' },
        'sanitation-officer-1',
        'officer',
        'Gulshan Clean Team · Sanitation',
        'sanitation'
      ),
    (err: unknown) => err instanceof StoreError && err.status === 403
  );

  // Water Officer CAN assign Water ticket MP-1043
  const waterAssigned = await mutateReport(
    { action: 'assign', id: 'MP-1043', team: 'Water Queue' },
    'water-officer-1',
    'officer',
    'Water Board · Water Officer',
    'water'
  );
  assert.equal(
    waterAssigned.reports.find((r) => r.id === 'MP-1043')?.assignedTeam,
    'Water Queue'
  );
});

test('Gemini photo triage uses non-deprecated default model, header auth, SHA-256 cache, and 429 cooldown fallback', async () => {
  clearPhotoVerifyStateForTests();
  assert.notEqual(DEFAULT_GEMINI_PHOTO_MODEL, 'gemini-2.0-flash');
  assert.equal(DEFAULT_GEMINI_PHOTO_MODEL, 'gemini-3.5-flash-lite');

  const sampleImg = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAEBAQEBAQ==';
  let calls = 0;

  // Missing key -> unconfigured fallback with 0 network calls
  const noKey = await verifyCivicPhoto({
    photo: sampleImg,
    type: 'Garbage pile',
    title: 'Test pile',
    apiKey: '',
    fetchImpl: async () => {
      calls += 1;
      throw new Error('Should not fetch without key');
    },
  });
  assert.equal(noKey.providerStatus, 'unconfigured');
  assert.equal(calls, 0);

  // Mocked 200 uses x-goog-api-key header (not URL query param) & caches identical photo
  const okFetch: typeof fetch = async (input, init) => {
    calls += 1;
    const url = String(input);
    const headers = (init?.headers as Record<string, string>) || {};
    assert.ok(url.includes('gemini-3.5-flash-lite:generateContent'));
    assert.equal(url.includes('key='), false);
    assert.equal(headers['x-goog-api-key'], 'mock-test-key');
    return new Response(
      JSON.stringify({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    verdict: 'Issue visible',
                    reason: 'Mocked waste pile visible.',
                    recyclingTip: 'Separate cardboard and bottles.',
                  }),
                },
              ],
            },
          },
        ],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  };

  const first = await verifyCivicPhoto({
    photo: sampleImg,
    type: 'Garbage pile',
    title: 'Test pile',
    apiKey: 'mock-test-key',
    fetchImpl: okFetch,
    nowMs: 1_000_000,
  });
  assert.equal(first.providerStatus, 'ok');
  assert.equal(first.verdict, 'Issue visible');
  assert.equal(calls, 1);

  const second = await verifyCivicPhoto({
    photo: sampleImg,
    type: 'Garbage pile',
    title: 'Test pile',
    apiKey: 'mock-test-key',
    fetchImpl: okFetch,
    nowMs: 1_001_000,
  });
  assert.equal(second.providerStatus, 'cached');
  assert.equal(calls, 1);

  // HTTP 429 triggers graceful fallback + cooldown (0 extra calls during cooldown)
  clearPhotoVerifyStateForTests();
  let rateCalls = 0;
  const rateFetch: typeof fetch = async () => {
    rateCalls += 1;
    return new Response('Too Many Requests', { status: 429 });
  };
  const r1 = await verifyCivicPhoto({
    photo: sampleImg,
    type: 'Garbage pile',
    title: 'Another pile',
    apiKey: 'mock-test-key',
    fetchImpl: rateFetch,
    nowMs: 2_000_000,
  });
  assert.equal(r1.providerStatus, 'rate_limited');
  assert.equal(r1.verdict, 'Pending review');
  assert.equal(rateCalls, 1);

  const r2 = await verifyCivicPhoto({
    photo: sampleImg,
    type: 'Garbage pile',
    title: 'Second pile during cooldown',
    apiKey: 'mock-test-key',
    fetchImpl: rateFetch,
    nowMs: 2_010_000,
  });
  assert.equal(r2.providerStatus, 'rate_limited');
  assert.equal(rateCalls, 1);

  // Sample fixtures do not imply live verification
  const heatPanelSrc = readFileSync(
    path.join(process.cwd(), 'src/components/HeatWaterPanel.tsx'),
    'utf8'
  );
  const emergencySrc = readFileSync(
    path.join(process.cwd(), 'src/components/EmergencyModal.tsx'),
    'utf8'
  );
  assert.equal(heatPanelSrc.includes('(verified '), false);
  assert.equal(emergencySrc.includes('(Verified '), false);
});

// ============================================================================
// 9. Photo Freshness (<24h), Download/Stock Detection & AI Chat/Voice Assistant
// ============================================================================

test('Photo authenticity enforces 24-hour freshness cap and blocks suspected Google/stock downloads', () => {
  const now = new Date(2026, 11, 25, 12, 0, 0).getTime(); // 2026-12-25 12:00 local

  assert.ok(parseExifDateString('2026:12:25 10:30:00') !== null);

  // Fresh camera photo taken 2 hours ago -> ALLOWED & fresh
  const fresh = evaluatePhotoAuthenticity({
    fileName: 'IMG_20261225_100000.jpg',
    lastModifiedMs: now - 2 * 3600 * 1000,
    exif: {
      dateTimeOriginal: '2026:12:25 10:00:00',
      make: 'Samsung',
      model: 'Galaxy A55',
    },
    nowMs: now,
  });
  assert.equal(fresh.allowed, true);
  assert.equal(fresh.freshness, 'fresh');
  assert.equal(fresh.exifMissing, false);

  // Old photo (3 days old) -> BLOCKED (exceeds 24h limit)
  const oldPhoto = evaluatePhotoAuthenticity({
    fileName: 'IMG_20261222_100000.jpg',
    lastModifiedMs: now - 72 * 3600 * 1000,
    exif: { dateTimeOriginal: '2026:12:22 10:00:00' },
    nowMs: now,
  });
  assert.equal(oldPhoto.allowed, false);
  assert.equal(oldPhoto.freshness, 'too_old');

  // Suspected Google/Shutterstock download without EXIF -> BLOCKED
  const stockDownload = evaluatePhotoAuthenticity({
    fileName: 'shutterstock_garbage_download.jpg',
    lastModifiedMs: now - 3600 * 1000,
    exif: {},
    nowMs: now,
  });
  assert.equal(stockDownload.allowed, false);
  assert.equal(stockDownload.suspectedDownload, true);

  // Recent file without EXIF (e.g. stripped by mobile browser) -> allowed with Officer warning
  const strippedRecent = evaluatePhotoAuthenticity({
    fileName: 'camera-photo.jpg',
    lastModifiedMs: now - 10 * 60 * 1000,
    exif: {},
    nowMs: now,
  });
  assert.equal(strippedRecent.allowed, true);
  assert.equal(strippedRecent.freshness, 'unverified_camera');
  assert.equal(strippedRecent.exifMissing, true);
});

test('AI Report Assistant parses Roman Urdu/English locally when key absent and uses Gemini header auth when configured', async () => {
  clearAiAssistantStateForTests();

  const localWaste = parseCivicReportLocally({
    message: 'Lahore Gulberg Liberty Market ke bahar kachre ka dher hai',
    currentCity: 'Karachi',
    currentArea: 'All areas',
  });
  assert.equal(localWaste.type, 'Garbage pile');
  assert.equal(localWaste.city, 'Lahore');
  assert.equal(localWaste.isEmergency, false);

  const localFire = parseCivicReportLocally({
    message: 'Saddar mein dukan mein aag lag gayi hai',
    currentCity: 'Karachi',
    currentArea: 'Saddar',
  });
  assert.equal(localFire.type, 'Fire incident');
  assert.equal(localFire.isEmergency, true);

  // No key -> clean local_fallback with 0 network calls
  const noKeyRes = await runAiReportAssistant({
    message: 'Islamabad F-10 mein pipe phat gaya hai paani beh raha hai',
    currentCity: 'Islamabad',
    apiKey: '',
    fetchImpl: async () => {
      throw new Error('Should not call network without key');
    },
  });
  assert.equal(noKeyRes.providerStatus, 'local_fallback');
  assert.equal(noKeyRes.draft.type, 'Water leak');
  assert.equal(noKeyRes.draft.city, 'Islamabad');

  // Mocked Gemini 200 response
  const mockGemini: typeof fetch = async (input, init) => {
    const url = String(input);
    const headers = (init?.headers as Record<string, string>) || {};
    assert.ok(url.includes('gemini-3.5-flash-lite:generateContent'));
    assert.equal(headers['x-goog-api-key'], 'mock-bot-key');
    return new Response(
      JSON.stringify({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    reply: 'Draft tayyar hai — Gulshan Block 13 kachre ki report.',
                    type: 'Garbage pile',
                    city: 'Karachi',
                    area: 'Gulshan-e-Iqbal',
                    title: 'Kachre ka dher Block 13 masjid ke bahar',
                    landmark: 'Block 13 Masjid',
                    description: 'Masjid ke bahar kachra jama hai.',
                  }),
                },
              ],
            },
          },
        ],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  };

  const liveRes = await runAiReportAssistant({
    message: 'Gulshan Block 13 masjid ke bahar kachra hai',
    currentCity: 'Karachi',
    apiKey: 'mock-bot-key',
    fetchImpl: mockGemini,
  });
  assert.equal(liveRes.providerStatus, 'gemini');
  assert.equal(liveRes.draft.type, 'Garbage pile');
  assert.equal(liveRes.draft.landmark, 'Block 13 Masjid');
});
