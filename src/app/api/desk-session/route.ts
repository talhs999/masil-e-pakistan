import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import {
  inferDepartmentFromLabel,
  signDeskCookieValue,
  verifyDeskCookieValue,
} from '@/lib/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const cookieStore = await cookies();
  const session = verifyDeskCookieValue(cookieStore.get('saaf_desk_role')?.value);
  return NextResponse.json(
    {
      role: session.role,
      label: session.label,
      department: session.department,
      passcodeRequired: Boolean(process.env.DESK_PASSCODE),
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      role?: string;
      label?: string;
      department?: string;
      passcode?: string;
    };

    if (process.env.ENABLE_DEMO_DESK === 'false' && !process.env.DESK_PASSCODE) {
      return NextResponse.json(
        { error: 'Demo Officer Desk sign-in is disabled in this environment.' },
        { status: 403 }
      );
    }

    const requiredPasscode = process.env.DESK_PASSCODE;
    if (requiredPasscode && body.passcode !== requiredPasscode) {
      return NextResponse.json(
        { error: 'Valid Officer Desk passcode is required.' },
        { status: 401 }
      );
    }

    const targetRole = body.role === 'admin' ? 'admin' : 'officer';
    const label =
      typeof body.label === 'string' && body.label.trim()
        ? body.label.trim().slice(0, 80)
        : targetRole === 'admin'
          ? 'Platform Admin'
          : 'Sanitation Officer';
    const department = inferDepartmentFromLabel(targetRole, label, body.department);

    const token = signDeskCookieValue(targetRole, label, department);
    const res = NextResponse.json({ role: targetRole, label, department });
    res.cookies.set('saaf_desk_role', token, {
      httpOnly: true,
      sameSite: 'strict',
      path: '/',
      maxAge: 60 * 60 * 8,
    });
    res.headers.set('Cache-Control', 'no-store');
    return res;
  } catch {
    return NextResponse.json({ error: 'Invalid sign-in request.' }, { status: 400 });
  }
}

export async function DELETE() {
  const res = NextResponse.json({ role: 'public', label: 'Public', department: 'all' });
  res.cookies.delete('saaf_desk_role');
  res.headers.set('Cache-Control', 'no-store');
  return res;
}
