import { NextResponse } from 'next/server';
import { runAiReportAssistant } from '@/lib/aiAssistant';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      message?: string;
      currentCity?: string;
      currentArea?: string;
      photo?: string;
      authenticitySummary?: string;
    };

    const message = (body.message || '').trim();
    if (!message && !body.photo) {
      return NextResponse.json(
        { error: 'Apna masla likhein, bolein, ya photo attach karein.' },
        { status: 400 }
      );
    }

    const result = await runAiReportAssistant({
      message: message || 'Attached civic photo for report triage.',
      currentCity: body.currentCity,
      currentArea: body.currentArea,
      photo: body.photo,
      authenticitySummary: body.authenticitySummary,
    });

    return NextResponse.json(result, {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch {
    return NextResponse.json(
      { error: 'AI Assistant is temporarily unavailable. Please use the standard report form.' },
      { status: 500 }
    );
  }
}
