import { NextResponse } from 'next/server';
import { verifyCivicPhoto } from '@/lib/photoVerify';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  try {
    const { photo, type, title, authenticitySummary } = (await req.json()) as {
      photo?: string;
      type?: string;
      title?: string;
      authenticitySummary?: string;
    };

    const result = await verifyCivicPhoto({ photo, type, title, authenticitySummary });
    return NextResponse.json(result, {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch {
    return NextResponse.json(
      {
        verdict: 'Pending review',
        reason: 'Could not run AI check — ticket saved for manual officer review.',
        recyclingTip: '',
        authenticityVerdict: 'Needs officer check',
        authenticityNote: 'Could not run AI authenticity check.',
        providerStatus: 'unavailable',
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
