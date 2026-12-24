import { NextResponse } from 'next/server';
import {
  explicitForwardGeocode,
  PlacesPolicyError,
  reverseGeocodeCoordinates,
} from '@/lib/places';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const q = (searchParams.get('q') || '').trim();
  const city = (searchParams.get('city') || '').trim();
  const explicit = searchParams.get('explicit') === '1';
  const hasLat = searchParams.has('lat');
  const hasLon = searchParams.has('lon');
  const googleApiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;

  try {
    if (hasLat || hasLon) {
      const rawLat = (searchParams.get('lat') || '').trim();
      const rawLon = (searchParams.get('lon') || '').trim();
      if (!rawLat || !rawLon) {
        return NextResponse.json(
          { error: 'Both lat and lon query parameters are required.' },
          { status: 400 }
        );
      }
      const lat = Number(rawLat);
      const lon = Number(rawLon);
      const result = await reverseGeocodeCoordinates({
        lat,
        lon,
        hintCity: city,
        googleApiKey,
      });
      return NextResponse.json(result);
    }

    if (!q) {
      return NextResponse.json({ source: 'none', cached: false, attribution: '', results: [] });
    }

    const result = await explicitForwardGeocode({
      query: q,
      city,
      explicit,
      googleApiKey,
    });
    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof PlacesPolicyError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json(
      { source: 'none', cached: false, attribution: '', results: [] },
      { status: 500 }
    );
  }
}
