import { randomUUID } from 'node:crypto';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { verifyDeskCookieValue } from '@/lib/auth';
import { listReports, mutateReport, StoreError } from '@/lib/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function getSessionContext() {
  const cookieStore = await cookies();
  const existing = cookieStore.get('saaf')?.value;
  const userId =
    existing && /^[a-f0-9-]{36}$/i.test(existing) ? existing : randomUUID();
  const desk = verifyDeskCookieValue(cookieStore.get('saaf_desk_role')?.value);
  return {
    userId,
    viewerRole: desk.role,
    officerLabel: desk.label,
    officerDepartment: desk.department,
  };
}

function attachSessionCookie(res: NextResponse, userId: string) {
  res.cookies.set('saaf', userId, {
    httpOnly: true,
    sameSite: 'strict',
    path: '/',
    maxAge: 60 * 60 * 24 * 30,
  });
  res.headers.set('Cache-Control', 'no-store');
  return res;
}

export async function GET() {
  try {
    const { userId, viewerRole } = await getSessionContext();
    const result = await listReports(userId, viewerRole);
    return attachSessionCookie(NextResponse.json(result), userId);
  } catch (err) {
    const status = err instanceof StoreError ? err.status : 500;
    const message = err instanceof StoreError ? err.message : 'Could not load reports.';
    return NextResponse.json({ error: message }, { status });
  }
}

export async function POST(req: Request) {
  try {
    const { userId, viewerRole, officerLabel, officerDepartment } = await getSessionContext();
    let body: Record<string, unknown>;
    try {
      body = (await req.json()) as Record<string, unknown>;
    } catch {
      return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
    }
    const result = await mutateReport(
      body,
      userId,
      viewerRole,
      officerLabel,
      officerDepartment
    );
    return attachSessionCookie(NextResponse.json(result), userId);
  } catch (err) {
    const status = err instanceof StoreError ? err.status : 500;
    const message = err instanceof StoreError ? err.message : 'Could not update report.';
    return NextResponse.json({ error: message }, { status });
  }
}
