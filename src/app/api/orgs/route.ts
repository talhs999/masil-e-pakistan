import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { verifyDeskCookieValue } from '@/lib/auth';
import { listOrgs, mutateOrg, StoreError } from '@/lib/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const cookieStore = await cookies();
    const desk = verifyDeskCookieValue(cookieStore.get('saaf_desk_role')?.value);
    const orgs = await listOrgs(desk.role);
    return NextResponse.json({ orgs }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    const status = err instanceof StoreError ? err.status : 500;
    const message = err instanceof StoreError ? err.message : 'Could not load organizations.';
    return NextResponse.json({ error: message }, { status });
  }
}

export async function POST(req: Request) {
  try {
    const cookieStore = await cookies();
    const desk = verifyDeskCookieValue(cookieStore.get('saaf_desk_role')?.value);
    const body = (await req.json()) as Record<string, unknown>;
    const orgs = await mutateOrg(body, desk.role);
    return NextResponse.json({ orgs }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    const status = err instanceof StoreError ? err.status : 500;
    const message = err instanceof StoreError ? err.message : 'Could not update organization.';
    return NextResponse.json({ error: message }, { status });
  }
}
