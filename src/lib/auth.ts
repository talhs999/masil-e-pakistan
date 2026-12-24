import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import {
  canOfficerActOnReport,
  inferDepartmentFromLabel,
  type OfficerDepartment,
  type ViewerRole,
} from './roles';

export {
  canOfficerActOnReport,
  inferDepartmentFromLabel,
  type OfficerDepartment,
  type ViewerRole,
};

export interface VerifiedDeskSession {
  role: ViewerRole;
  label: string;
  department: OfficerDepartment;
}

// Per-process cryptographic fallback secret when DESK_SESSION_SECRET is unset; prevents any client forging cookies
const EPHEMERAL_SECRET = randomBytes(32).toString('hex');

function getSigningSecret(): string {
  return process.env.DESK_SESSION_SECRET || EPHEMERAL_SECRET;
}

export function signDeskCookieValue(
  role: 'officer' | 'admin',
  label: string,
  department?: OfficerDepartment
): string {
  const exp = Date.now() + 1000 * 60 * 60 * 8; // 8 hours
  const resolvedDept = inferDepartmentFromLabel(role, label, department);
  const payload = Buffer.from(
    JSON.stringify({
      role,
      label: label.slice(0, 80),
      department: resolvedDept,
      exp,
    })
  ).toString('base64url');
  const sig = createHmac('sha256', getSigningSecret()).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyDeskCookieValue(raw?: string | null): VerifiedDeskSession {
  if (!raw || !raw.includes('.')) {
    return { role: 'public', label: 'Public', department: 'all' };
  }
  const [payload, sig] = raw.split('.');
  if (!payload || !sig) {
    return { role: 'public', label: 'Public', department: 'all' };
  }

  const expected = createHmac('sha256', getSigningSecret()).update(payload).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return { role: 'public', label: 'Public', department: 'all' };
  }

  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      role?: string;
      label?: string;
      department?: string;
      exp?: number;
    };
    if (!parsed.exp || parsed.exp < Date.now()) {
      return { role: 'public', label: 'Public', department: 'all' };
    }
    if (parsed.role === 'admin') {
      return {
        role: 'admin',
        label: parsed.label || 'Platform Admin',
        department: 'all',
      };
    }
    if (parsed.role === 'officer') {
      const label = parsed.label || 'Officer';
      return {
        role: 'officer',
        label,
        department: inferDepartmentFromLabel('officer', label, parsed.department),
      };
    }
  } catch {
    // invalid payload
  }

  return { role: 'public', label: 'Public', department: 'all' };
}
