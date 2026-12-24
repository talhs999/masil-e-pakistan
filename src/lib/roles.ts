import { EMERGENCY_TYPES, WATER_TYPES } from './karachi';
import type { IssueType } from './types';

export type ViewerRole = 'public' | 'officer' | 'admin';
export type OfficerDepartment = 'all' | 'sanitation' | 'water' | 'emergency';

export function inferDepartmentFromLabel(
  role: ViewerRole,
  label: string,
  explicitDepartment?: string
): OfficerDepartment {
  if (role === 'admin') return 'all';
  if (role !== 'officer') return 'all';

  const exp = (explicitDepartment || '').trim().toLowerCase();
  if (exp === 'water' || exp === 'sanitation' || exp === 'emergency' || exp === 'all') {
    return exp;
  }

  const lower = (label || '').toLowerCase();
  if (lower.includes('water')) return 'water';
  if (lower.includes('emergency') || lower.includes('fire') || lower.includes('ambulance')) {
    return 'emergency';
  }
  return 'sanitation';
}

export function canOfficerActOnReport(
  viewerRole: ViewerRole,
  department: OfficerDepartment,
  reportType: IssueType
): boolean {
  if (viewerRole === 'admin') return true;
  if (viewerRole !== 'officer') return false;
  if (department === 'all') return true;
  if (department === 'water') return WATER_TYPES.includes(reportType);
  if (department === 'emergency') return EMERGENCY_TYPES.includes(reportType);
  return reportType === 'Garbage pile';
}
