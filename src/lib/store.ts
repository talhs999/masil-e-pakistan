import { createHash, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  canOfficerActOnReport,
  type OfficerDepartment,
  type ViewerRole,
} from './auth';
import { EMERGENCY_TYPES, ISSUE_TYPES } from './karachi';
import type { ClientReport, IssueType, OrganizationRecord, ReportRecord } from './types';

const dataDir =
  process.env.SAAF_DATA ||
  (process.env.VERCEL
    ? path.join(os.tmpdir(), 'masail-saaf-data')
    : path.join(process.cwd(), '.saaf-data'));
const reportsFile = path.join(dataDir, 'reports.json');
const orgsFile = path.join(dataDir, 'orgs.json');

function ensureDir() {
  if (process.env.VERCEL === '1') {
    throw new StoreError('Persistent storage unavailable for this operation. Check Supabase configuration.', 503);
  }
  mkdirSync(dataDir, { recursive: true });
}

export function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.SAAF_FORCE_LOCAL !== '1' &&
      process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.SUPABASE_SERVICE_ROLE_KEY
  );
}

function getSupabaseServer(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  return createClient(url, key, { auth: { persistSession: false } });
}

function hashPhoto(dataUrl: string): string {
  if (!dataUrl) return '';
  return createHash('sha256').update(dataUrl).digest('hex').slice(0, 24);
}

function sanitizeRoleLabel(rawRole: string): string {
  if (/admin/i.test(rawRole)) return 'Platform Admin';
  if (/water/i.test(rawRole)) return 'Water Officer';
  if (/sanitation|officer/i.test(rawRole)) return 'Sanitation Officer';
  if (/volunteer/i.test(rawRole)) return 'Volunteer';
  if (/sample/i.test(rawRole)) return 'Resident (Sample)';
  return 'Resident';
}

function seedReports(): ReportRecord[] {
  const now = Date.now();
  return [
    {
      id: 'MP-1043',
      type: 'Water leak',
      title: 'Leaking roadside pipe',
      description: 'Water gushing from roadside pipe beside the blue shutter.',
      city: 'Karachi',
      area: 'Gulshan-e-Iqbal',
      place: 'Block 13-D · Blue shutter',
      lat: 24.9212,
      lon: 67.0921,
      stage: 'Open',
      assignedTeam: 'Water Queue',
      reporter: 'sample-resident',
      owner: null,
      seen: ['sample-resident'],
      before: '/images/sample-water-leak.jpg',
      beforeHash: 'sample-water-leak',
      after: '',
      afterHash: '',
      afterUploadedBy: null,
      afterUploadedAt: null,
      reviewNote: '',
      reuseFlagged: false,
      reuseReason: '',
      fakeFlags: 0,
      fakeReasons: [],
      aiVerdict: 'Issue visible',
      aiReason: 'Active water leak visible beside roadside shutter.',
      recyclingTip: '',
      history: [
        {
          stage: 'Open',
          actorRole: 'Resident (Sample)',
          note: 'Leaking roadside pipe reported at Block 13-D · Blue shutter.',
          at: now - 1000 * 60 * 50,
        },
      ],
      sample: true,
      created: now - 1000 * 60 * 50,
    },
    {
      id: 'MP-1042',
      type: 'Garbage pile',
      title: 'Waste beside the neem tree',
      description: 'Bags are blocking the footpath next to the green gate.',
      city: 'Karachi',
      area: 'Gulshan-e-Iqbal',
      place: 'Block 13-D · Green gate',
      lat: 24.921,
      lon: 67.092,
      stage: 'Under review',
      assignedTeam: 'Sanitation Queue',
      reporter: 'sample-resident-2',
      owner: 'sample-volunteer',
      seen: ['sample-resident-2', 'sample-resident-3'],
      before: '/images/sample-waste-before.jpg',
      beforeHash: 'sample-waste-before',
      after: '/images/sample-waste-after.jpg',
      afterHash: 'sample-waste-after',
      afterUploadedBy: 'Sanitation Officer',
      afterUploadedAt: now - 1000 * 60 * 8,
      reviewNote: '',
      reuseFlagged: false,
      reuseReason: '',
      fakeFlags: 0,
      fakeReasons: [],
      aiVerdict: 'Photo check passed',
      aiReason: 'Photo check passed. Verify the gate, tree and cleared footpath before closing.',
      recyclingTip: 'Separate dry plastic bags and cardboard before municipal pickup.',
      history: [
        {
          stage: 'Open',
          actorRole: 'Resident (Sample)',
          note: 'Waste pile reported at Block 13-D · Green gate.',
          at: now - 1000 * 60 * 67,
        },
        {
          stage: 'Under review',
          actorRole: 'Sanitation Officer',
          note: 'Completion photo uploaded for before/after verification.',
          at: now - 1000 * 60 * 8,
        },
      ],
      sample: true,
      created: now - 1000 * 60 * 67,
    },
  ];
}

function seedOrgs(): OrganizationRecord[] {
  return [
    {
      id: 'org-demo-1',
      name: 'Gulshan Clean Street Collective',
      service: 'Sanitation',
      area: 'Gulshan-e-Iqbal',
      contact: 'desk@gulshanclean.demo',
      status: 'Approved',
      created: Date.now() - 1000 * 60 * 120,
    },
    {
      id: 'org-demo-2',
      name: 'Karachi Water Watch Volunteers',
      service: 'Water',
      area: 'Civic Centre',
      contact: 'ops@waterwatch.demo',
      status: 'Pending',
      created: Date.now() - 1000 * 60 * 45,
    },
  ];
}

function readLocalReports(): ReportRecord[] {
  ensureDir();
  if (!existsSync(reportsFile)) {
    const initial = seedReports();
    writeLocalReports(initial);
    return initial;
  }
  try {
    const raw = JSON.parse(readFileSync(reportsFile, 'utf8'));
    if (Array.isArray(raw)) {
      return raw.map((r) => ({
        description: '',
        city: 'Karachi',
        area: 'Gulshan-e-Iqbal',
        assignedTeam: null,
        beforeHash: r.before ? hashPhoto(r.before) : '',
        afterHash: r.after ? hashPhoto(r.after) : '',
        afterUploadedBy: null,
        afterUploadedAt: null,
        reviewNote: '',
        reuseFlagged: false,
        reuseReason: '',
        fakeFlags: 0,
        fakeReasons: [],
        aiVerdict: r.sample ? 'Sample ticket' : 'Pending review',
        aiReason: '',
        recyclingTip: '',
        history: [],
        ...r,
      }));
    }
  } catch {
    // Re-seed if corrupted
  }
  const initial = seedReports();
  writeLocalReports(initial);
  return initial;
}

function writeLocalReports(items: ReportRecord[]) {
  ensureDir();
  const tmp = `${reportsFile}.${randomUUID()}.tmp`;
  writeFileSync(tmp, JSON.stringify(items, null, 2));
  renameSync(tmp, reportsFile);
}

function readLocalOrgs(): OrganizationRecord[] {
  ensureDir();
  if (!existsSync(orgsFile)) {
    const initial = seedOrgs();
    writeLocalOrgs(initial);
    return initial;
  }
  try {
    const raw = JSON.parse(readFileSync(orgsFile, 'utf8'));
    if (Array.isArray(raw)) return raw;
  } catch {
    // Re-seed
  }
  const initial = seedOrgs();
  writeLocalOrgs(initial);
  return initial;
}

function writeLocalOrgs(items: OrganizationRecord[]) {
  ensureDir();
  const tmp = `${orgsFile}.${randomUUID()}.tmp`;
  writeFileSync(tmp, JSON.stringify(items, null, 2));
  renameSync(tmp, orgsFile);
}

/**
 * Role-scoped projection:
 * - 'public' (anonymous / resident / volunteer): strips ALL private contact PII (phones, names,
 *   hashes, raw flag reasons) and sanitizes history actorRole labels so no phone/email ever leaks!
 * - 'officer' | 'admin': includes operational contact & moderation fields.
 */
export function sanitizeForClient(
  items: ReportRecord[],
  userId: string,
  viewerRole: ViewerRole = 'public'
): ClientReport[] {
  const isPrivileged = viewerRole === 'officer' || viewerRole === 'admin';

  return items.map(
    ({
      seen,
      owner,
      reporter,
      beforeHash: _bh,
      afterHash: _ah,
      reporterName,
      reporterPhone,
      claimantName,
      claimantPhone,
      fakeReasons,
      history,
      ...rest
    }) => {
      void _bh;
      void _ah;
      const safeHistory = (history || []).map((h) => ({
        ...h,
        actorRole: sanitizeRoleLabel(h.actorRole),
      }));

      if (!isPrivileged) {
        return {
          ...rest,
          history: safeHistory,
          confirmations: seen.length,
          confirmed: seen.includes(userId),
          mine: owner === userId,
          reportedByMe: reporter === userId,
        };
      }

      return {
        ...rest,
        reporterName,
        reporterPhone,
        claimantName,
        claimantPhone,
        fakeReasons,
        history: safeHistory,
        confirmations: seen.length,
        confirmed: seen.includes(userId),
        mine: owner === userId,
        reportedByMe: reporter === userId,
      };
    }
  );
}

export class StoreError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

function validatePhoto(value: unknown): string {
  if (
    typeof value !== 'string' ||
    !/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(value)
  ) {
    throw new StoreError('Please attach a valid site photo (JPEG, PNG or WebP).', 400);
  }
  if (value.length > 2_600_000) {
    throw new StoreError('Photo is too large. Please use a smaller image.', 413);
  }
  return value;
}

function validateText(value: unknown, label: string, maxLen: number): string {
  if (typeof value !== 'string' || !value.trim()) {
    throw new StoreError(`Please provide ${label}.`, 400);
  }
  const trimmed = value.trim();
  if (trimmed.length > maxLen) {
    throw new StoreError(`${label} must be under ${maxLen} characters.`, 400);
  }
  return trimmed;
}

async function uploadPhotoToSupabase(
  supabase: SupabaseClient,
  dataUrl: string,
  prefix: string
): Promise<string> {
  const match = dataUrl.match(/^data:(image\/[a-z]+);base64,(.+)$/);
  if (!match) return dataUrl;
  const contentType = match[1];
  const ext = contentType.split('/')[1] || 'jpg';
  const buffer = Buffer.from(match[2], 'base64');
  const filePath = `${prefix}/${randomUUID()}.${ext}`;
  const { error } = await supabase.storage
    .from('report-photos')
    .upload(filePath, buffer, { contentType, upsert: false });
  if (error) {
    return dataUrl;
  }
  const { data: signed } = await supabase.storage
    .from('report-photos')
    .createSignedUrl(filePath, 60 * 60 * 24 * 7);
  if (signed?.signedUrl) return signed.signedUrl;
  const { data } = supabase.storage.from('report-photos').getPublicUrl(filePath);
  return data.publicUrl;
}

function requireOfficer(viewerRole: ViewerRole) {
  if (viewerRole !== 'officer' && viewerRole !== 'admin') {
    throw new StoreError(
      'Officer Desk sign-in authorization is required for this action.',
      403
    );
  }
}

function requireAdmin(viewerRole: ViewerRole) {
  if (viewerRole !== 'admin') {
    throw new StoreError(
      'Platform Admin authorization is required for this action.',
      403
    );
  }
}

export async function listReports(
  userId: string,
  viewerRole: ViewerRole = 'public'
): Promise<{ reports: ClientReport[]; backend: 'supabase' | 'local' }> {
  const supabase = getSupabaseServer();
  if (supabase) {
    const { data, error } = await supabase
      .from('reports')
      .select('*, report_confirmations(session_id), report_status_history(stage, actor_role, note, created_at)')
      .order('created_at', { ascending: false });

    if (!error && data) {
      const mapped: ReportRecord[] = data.map((row: Record<string, unknown>) => {
        const confs = Array.isArray(row.report_confirmations)
          ? (row.report_confirmations as { session_id: string }[]).map((c) => c.session_id)
          : [];
        const hist = Array.isArray(row.report_status_history)
          ? (row.report_status_history as { stage: string; actor_role: string; note: string; created_at: string }[]).map(
              (h) => ({
                stage: h.stage,
                actorRole: sanitizeRoleLabel(h.actor_role),
                note: h.note,
                at: new Date(h.created_at).getTime(),
              })
            )
          : [];
        return {
          id: String(row.id),
          type: row.type as IssueType,
          title: String(row.title),
          description: String(row.description || ''),
          city: String(row.city || 'Karachi'),
          area: String(row.area || 'Gulshan-e-Iqbal'),
          place: String(row.place),
          lat: Number(row.lat),
          lon: Number(row.lon),
          stage: row.stage as ReportRecord['stage'],
          assignedTeam: (row.assigned_team as string | null) ?? null,
          reporter: String(row.reporter_id),
          reporterName: String(row.reporter_name || ''),
          reporterPhone: String(row.reporter_phone || ''),
          owner: (row.claimant_id as string | null) ?? null,
          claimantName: String(row.claimant_name || ''),
          claimantPhone: String(row.claimant_phone || ''),
          seen: confs.length ? confs : [String(row.reporter_id)],
          before: String(row.before_photo || ''),
          beforeHash: String(row.before_hash || ''),
          after: String(row.after_photo || ''),
          afterHash: String(row.after_hash || ''),
          afterUploadedBy: (row.after_uploaded_by as string | null) ?? null,
          afterUploadedAt: row.after_uploaded_at ? new Date(String(row.after_uploaded_at)).getTime() : null,
          reviewNote: String(row.review_note || ''),
          reuseFlagged: Boolean(row.reuse_flagged),
          reuseReason: row.reuse_flagged ? 'Matching photo hash detected across records.' : '',
          fakeFlags: Number(row.fake_flags || 0),
          fakeReasons: Array.isArray(row.fake_reasons) ? (row.fake_reasons as string[]) : [],
          aiVerdict: String(row.ai_verdict || 'Pending review'),
          aiReason: String(row.ai_reason || ''),
          recyclingTip: String(row.recycling_tip || ''),
          history: hist.sort((a, b) => a.at - b.at),
          sample: Boolean(row.sample),
          created: new Date(String(row.created_at)).getTime(),
        };
      });
      return { reports: sanitizeForClient(mapped, userId, viewerRole), backend: 'supabase' };
    }
  }

  const items = readLocalReports();
  return { reports: sanitizeForClient(items, userId, viewerRole), backend: 'local' };
}

export async function mutateReport(
  body: Record<string, unknown>,
  userId: string,
  viewerRole: ViewerRole = 'public',
  officerLabel = 'Officer',
  officerDepartment: OfficerDepartment = 'all'
): Promise<{ reports: ClientReport[]; backend: 'supabase' | 'local'; createdId?: string }> {
  const action = String(body.action || '');
  const roleTitle = sanitizeRoleLabel(officerLabel);

  // Enforce role gates BEFORE touching any storage backend
  if (action === 'assign' || action === 'request_evidence' || action === 'resolve') {
    requireOfficer(viewerRole);
  } else if (action === 'admin_delete') {
    requireAdmin(viewerRole);
  }

  const supabase = getSupabaseServer();
  if (supabase) {
    if (action === 'create') {
      const type = body.type as IssueType;
      if (!ISSUE_TYPES.includes(type)) throw new StoreError('Choose a valid issue type.', 400);
      const lat = Number(body.lat);
      const lon = Number(body.lon);
      if (!Number.isFinite(lat) || Math.abs(lat) > 90 || !Number.isFinite(lon) || Math.abs(lon) > 180) {
        throw new StoreError('Choose a valid location on the map or area selector.', 400);
      }
      const title = validateText(body.title, 'a short description', 120);
      const city = validateText(body.city || 'Karachi', 'city', 60);
      const area = validateText(body.area || city, 'area', 80);
      const place = validateText(body.place, 'nearest landmark', 140);
      const description = typeof body.description === 'string' ? body.description.trim().slice(0, 400) : '';
      const reporterName = typeof body.reporterName === 'string' ? body.reporterName.trim().slice(0, 60) : '';
      const reporterPhone = typeof body.reporterPhone === 'string' ? body.reporterPhone.trim().slice(0, 24) : '';
      const isEmergency = EMERGENCY_TYPES.includes(type);
      const rawPhoto = isEmergency && !body.photo ? '' : validatePhoto(body.photo);
      const beforeHash = hashPhoto(rawPhoto);
      const photoUrl = rawPhoto ? await uploadPhotoToSupabase(supabase, rawPhoto, 'before') : '';

      let reuseFlagged = false;
      if (beforeHash) {
        const { data: dupes } = await supabase
          .from('reports')
          .select('id')
          .or(`before_hash.eq.${beforeHash},after_hash.eq.${beforeHash}`)
          .limit(1);
        reuseFlagged = Boolean(dupes && dupes.length > 0);
      }

      const { data: inserted, error } = await supabase
        .from('reports')
        .insert({
          type,
          title,
          description,
          city,
          area,
          place,
          lat,
          lon,
          reporter_id: userId,
          reporter_name: reporterName,
          reporter_phone: reporterPhone,
          before_photo: photoUrl,
          before_hash: beforeHash,
          reuse_flagged: reuseFlagged,
          ai_verdict: isEmergency ? 'Emergency logged' : String(body.aiVerdict || 'Pending review'),
          ai_reason: String(body.aiReason || ''),
          recycling_tip: String(body.recyclingTip || ''),
        })
        .select('id')
        .single();

      if (!error && inserted) {
        await supabase.from('report_confirmations').insert({ report_id: inserted.id, session_id: userId });
        await supabase.from('report_status_history').insert({
          report_id: inserted.id,
          stage: 'Open',
          actor_role: 'Resident',
          note: body.source === 'chatbot' ? `Report submitted via AI Chatbot for ${area}, ${city}. Source: AI Chatbot se` : `Report submitted for ${area}, ${city}. Source: Direct form se`,
        });
        const res = await listReports(userId, viewerRole);
        return { ...res, createdId: inserted.id };
      }
    }
  }

  if (supabase && action !== 'create') {     const id = String(body.id || ''); const { data: row, error: rowErr } = await supabase.from('reports').select('*').eq('id', id).maybeSingle();     if (rowErr) throw rowErr;     if (!row) throw new StoreError('Report not found.', 404);     const hist = async (stage: string, actorRole: string, note: string) => { await supabase.from('report_status_history').insert({ report_id: id, stage, actor_role: actorRole, note }); };     const upd = async (patch: Record<string, unknown>) => { const { error } = await supabase.from('reports').update(patch).eq('id', id); if (error) throw error; };     if (action === 'confirm') {       if (row.stage === 'Resolved') throw new StoreError('Report is already resolved.', 409);       const { data: ex } = await supabase.from('report_confirmations').select('id').eq('report_id', id).eq('session_id', userId).maybeSingle();       if (!ex) { const { error } = await supabase.from('report_confirmations').insert({ report_id: id, session_id: userId }); if (error) throw error; await hist(row.stage, 'Resident', 'Tasdeeq by ' + validateText(body.actorName, 'name', 60)); }     } else if (action === 'claim') {       if (row.type !== 'Garbage pile') throw new StoreError('Only garbage reports can be claimed.', 400);       if (row.claimant_id && row.claimant_id !== userId) throw new StoreError('Already claimed by another volunteer.', 409);       const name = validateText(body.actorName, 'name', 60); const phone = validateText(body.actorPhone, 'mobile number', 20);       await upd({ claimant_id: userId, claimant_name: name, claimant_phone: phone, stage: row.stage === 'Open' ? 'In progress' : row.stage });       await hist('In progress', 'Volunteer', 'Safai claim by ' + name);     } else if (action === 'mark_fake') {       const reason = validateText(body.reason, 'reason', 240);       await upd({ fake_flags: (row.fake_flags || 0) + 1, fake_reasons: [...(Array.isArray(row.fake_reasons) ? row.fake_reasons : []), reason] });       await hist(row.stage, 'Resident', 'Fake report flag: ' + reason);     } else if (action === 'assign') {       const team = validateText(body.team, 'team', 80);       await upd({ assigned_team: team, stage: row.stage === 'Open' ? 'In progress' : row.stage });       await hist('In progress', roleTitle, 'Assigned to ' + team);     } else if (action === 'request_evidence') {       const note = validateText(body.note || 'Please upload a clearer, fresh photo of the cleaned site.', 'review note', 240);       await upd({ stage: 'In progress', review_note: note });       await hist('In progress', roleTitle, 'Requested clearer evidence: ' + note);     } else if (action === 'submit_evidence' || action === 'resolve') {       if (row.stage === 'Resolved') throw new StoreError('Report is already resolved.', 409);       if (body.photo) {         const afterPhoto = validatePhoto(body.photo); const afterHash = hashPhoto(afterPhoto);         const stored = await uploadPhotoToSupabase(supabase, afterPhoto, 'after');         const stage = action === 'resolve' ? 'Resolved' : 'Under review';         await upd({ after_photo: stored, after_hash: afterHash, after_uploaded_by: roleTitle, after_uploaded_at: new Date().toISOString(), stage, reuse_flagged: Boolean(row.before_hash && afterHash === row.before_hash) });         await hist(stage, roleTitle, action === 'resolve' ? 'Officer verified before/after photos and confirmed resolution.' : 'Completion evidence uploaded for officer review.');       } else if (action === 'resolve' && row.after_photo) {         await upd({ stage: 'Resolved' }); await hist('Resolved', roleTitle, 'Officer verified before/after photos and confirmed resolution.');       } else throw new StoreError('Attach a completion photo first.', 400); } else if (action === 'admin_update') { if (viewerRole !== 'admin') throw new StoreError('Only Platform Admin can update reports.', 403); const patch: Record<string, unknown> = {}; if (body.stage) patch.stage = validateText(body.stage, 'stage', 40); if (body.team) patch.assigned_team = validateText(body.team, 'team', 80); if (body.photo) { const p = validatePhoto(body.photo); patch.before_photo = await uploadPhotoToSupabase(supabase, p, 'before'); patch.before_hash = hashPhoto(p); } if (Object.keys(patch).length) await upd(patch); await hist(String(patch.stage || row.stage), 'Platform Admin', body.source === 'chatbot' ? 'Admin update · Source: AI Chatbot se' : body.source === 'direct' ? 'Admin update · Source: Direct form se' : 'Admin update: status/team/photo updated by Platform Admin.'); } else if (action === 'admin_delete') {       validateText(body.proofReason, 'proof reason', 240);       const { error } = await supabase.from('reports').delete().eq('id', id); if (error) throw error;     } else if (action === 'admin_update') { if (viewerRole !== 'admin') throw new StoreError('Only Platform Admin can update reports.', 403); const patch: Record<string, unknown> = {}; if (body.stage) patch.stage = validateText(body.stage, 'stage', 40); if (body.team) patch.assigned_team = validateText(body.team, 'team', 80); if (body.photo) { const p = validatePhoto(body.photo); patch.before_photo = await uploadPhotoToSupabase(supabase, p, 'before'); patch.before_hash = hashPhoto(p); } if (Object.keys(patch).length) await upd(patch); await hist(String(patch.stage || row.stage), 'Platform Admin', body.source === 'chatbot' ? 'Admin update · Source: AI Chatbot se' : body.source === 'direct' ? 'Admin update · Source: Direct form se' : 'Admin update: status/team/photo updated by Platform Admin.'); } else throw new StoreError('Unknown report action.', 400);     return await listReports(userId, viewerRole);   }   // Local store (default active store while remote schema awaits approval)
  const items = readLocalReports();

  if (action === 'create') {
    const type = body.type as IssueType;
    if (!ISSUE_TYPES.includes(type)) throw new StoreError('Choose a valid issue type.', 400);
    const lat = Number(body.lat);
    const lon = Number(body.lon);
    if (!Number.isFinite(lat) || Math.abs(lat) > 90 || !Number.isFinite(lon) || Math.abs(lon) > 180) {
      throw new StoreError('Choose a valid location.', 400);
    }
    const title = validateText(body.title, 'a short description', 120);
    const city = validateText(body.city || 'Karachi', 'city', 60);
    const area = validateText(body.area || city, 'area', 80);
    const place = validateText(body.place, 'nearest landmark', 140);
    const description = typeof body.description === 'string' ? body.description.trim().slice(0, 400) : '';
    const isEmergency = EMERGENCY_TYPES.includes(type);
    const photoStr = isEmergency && !body.photo ? '' : validatePhoto(body.photo);
    const beforeHash = hashPhoto(photoStr);

    const reusedElsewhere = beforeHash
      ? items.find((r) => r.beforeHash === beforeHash || r.afterHash === beforeHash)
      : undefined;

    const id = randomUUID();
    const now = Date.now();
    const reporterName = typeof body.reporterName === 'string' ? body.reporterName.trim().slice(0, 60) : '';
    const reporterPhone = typeof body.reporterPhone === 'string' ? body.reporterPhone.trim().slice(0, 24) : '';
    const record: ReportRecord = {
      id,
      type,
      title,
      description,
      city,
      area,
      place,
      lat,
      lon,
      stage: 'Open',
      assignedTeam: null,
      reporter: userId,
      reporterName: reporterName || 'Resident',
      reporterPhone,
      owner: null,
      seen: [userId],
      before: photoStr,
      beforeHash,
      after: '',
      afterHash: '',
      afterUploadedBy: null,
      afterUploadedAt: null,
      reviewNote: '',
      reuseFlagged: Boolean(reusedElsewhere),
      reuseReason: reusedElsewhere
        ? `Same image also appears on ticket "${reusedElsewhere.title}" (${reusedElsewhere.area}). Officer review recommended.`
        : '',
      fakeFlags: 0,
      fakeReasons: [],
      aiVerdict: isEmergency ? 'Emergency logged' : String(body.aiVerdict || 'Pending review'),
      aiReason: String(body.aiReason || ''),
      recyclingTip: String(body.recyclingTip || ''),
      history: [
        {
          stage: 'Open',
          actorRole: 'Resident',
          note: `Report jama hui: ${area}, ${city} (${place}).`,
          at: now,
        },
      ],
      sample: false,
      created: now,
    };

    items.unshift(record);
    writeLocalReports(items);
    return { reports: sanitizeForClient(items, userId, viewerRole), backend: 'local', createdId: id };
  }

  const report = items.find((r) => r.id === body.id); if (action === 'admin_update') { requireAdmin(viewerRole); if (!report) throw new StoreError('Report not found.', 404); if (body.stage) report.stage = validateText(body.stage, 'stage', 40) as ReportRecord['stage']; if (body.team) report.assignedTeam = validateText(body.team, 'team', 80); if (body.photo) { const p = validatePhoto(body.photo); report.before = p; report.beforeHash = hashPhoto(p); } report.history.push({ stage: report.stage, actorRole: 'Platform Admin', note: body.source === 'chatbot' ? 'Admin update · Source: AI Chatbot se' : body.source === 'direct' ? 'Admin update · Source: Direct form se' : 'Admin update by Platform Admin.', at: Date.now() }); writeLocalReports(items); return { reports: sanitizeForClient(items, userId, viewerRole), backend: 'local' }; }
  if (!report) throw new StoreError('Report not found.', 404);

  // Enforce department scope for officer mutations (Platform Admin has 'all' scope)
  if (
    viewerRole === 'officer' &&
    (action === 'assign' || action === 'request_evidence' || action === 'resolve') &&
    !canOfficerActOnReport(viewerRole, officerDepartment, report.type)
  ) {
    throw new StoreError(
      `Department scope mismatch: ${roleTitle} (${officerDepartment}) cannot modify "${report.type}" tickets.`,
      403
    );
  }

  if (action === 'admin_delete') {
    const proofReason = validateText(body.proofReason, 'deletion proof / reason', 240);
    if (proofReason.length < 5) {
      throw new StoreError('Delete karne ke liye kam az kam 5 harf ka proof/wajah likhein.', 400);
    }
    const remaining = items.filter((r) => r.id !== body.id);
    writeLocalReports(remaining);
    return { reports: sanitizeForClient(remaining, userId, viewerRole), backend: 'local' };
  }

  if (action === 'mark_fake') {
    const reason = validateText(body.reason, 'fake report ki wajah', 200);
    report.fakeFlags = (report.fakeFlags || 0) + 1;
    report.fakeReasons = [...(report.fakeReasons || []), reason];
    report.history.push({
      stage: report.stage,
      actorRole: 'Resident',
      note: 'Report flagged for moderator verification.',
      at: Date.now(),
    });
    writeLocalReports(items);
    return { reports: sanitizeForClient(items, userId, viewerRole), backend: 'local' };
  }

  if (action === 'confirm') {
    if (report.stage === 'Resolved') throw new StoreError('Ye report pehle hi hal ho chuki hai.', 409);
    if (!report.seen.includes(userId)) {
      report.seen.push(userId);
      report.history.push({
        stage: report.stage,
        actorRole: 'Resident',
        note: `Tasdeeq ki gayi (kul ${report.seen.length} tasdeeq).`,
        at: Date.now(),
      });
    }
  } else if (action === 'claim') {
    if (report.stage === 'Resolved') throw new StoreError('Ye report pehle hi hal ho chuki hai.', 409);
    if (report.type !== 'Garbage pile') {
      throw new StoreError(
        'Water and emergency tickets are handled by municipal/emergency queues and cannot be claimed as volunteer street cleanups.',
        400
      );
    }
    if (report.owner && report.owner !== userId) {
      throw new StoreError('Kisi aur volunteer ne ye kaam pehle hi claim kar liya hai.', 409);
    }
    const actorName = typeof body.actorName === 'string' ? body.actorName.trim().slice(0, 60) : '';
    const actorPhone = typeof body.actorPhone === 'string' ? body.actorPhone.trim().slice(0, 24) : '';
    if (!actorName || !actorPhone) {
      throw new StoreError('Claim karne ke liye apna naam aur mobile number darj karein.', 400);
    }
    report.owner = userId;
    report.claimantName = actorName;
    report.claimantPhone = actorPhone;
    report.stage = 'In progress';
    report.history.push({
      stage: 'In progress',
      actorRole: 'Volunteer',
      note: 'Volunteer ne safai ka kaam claim kar liya.',
      at: Date.now(),
    });
  } else if (action === 'assign') {
    if (report.stage === 'Resolved') throw new StoreError('Cannot reassign a resolved report.', 409);
    const team = validateText(body.team, 'team name', 60);
    report.assignedTeam = team;
    if (report.stage === 'Open') report.stage = 'In progress';
    report.history.push({
      stage: report.stage,
      actorRole: roleTitle,
      note: `Assigned to ${team}.`,
      at: Date.now(),
    });
  } else if (action === 'submit_evidence') {
    if (report.stage === 'Resolved') throw new StoreError('This report is already resolved.', 409);
    const isOfficer = viewerRole === 'officer' || viewerRole === 'admin';
    if (isOfficer && !canOfficerActOnReport(viewerRole, officerDepartment, report.type)) {
      throw new StoreError(
        `Department scope mismatch: ${roleTitle} (${officerDepartment}) cannot submit completion evidence for "${report.type}" tickets.`,
        403
      );
    }
    if (!isOfficer && report.owner !== userId) {
      throw new StoreError('Only the assigned volunteer or an authorized officer can upload completion evidence.', 403);
    }
    const afterPhoto = validatePhoto(body.photo);
    const afterHash = hashPhoto(afterPhoto);
    const sameAsBefore = Boolean(report.beforeHash && afterHash === report.beforeHash);
    const reusedOther = items.find(
      (r) => r.id !== report.id && (r.beforeHash === afterHash || r.afterHash === afterHash)
    );

    report.after = afterPhoto;
    report.afterHash = afterHash;
    report.afterUploadedBy = isOfficer ? roleTitle : 'Volunteer';
    report.afterUploadedAt = Date.now();
    report.stage = 'Under review';
    report.reuseFlagged = sameAsBefore || Boolean(reusedOther);
    report.reuseReason = sameAsBefore
      ? 'Completion photo matches the original before-photo. Request a fresh after-photo before closing.'
      : reusedOther
        ? `Completion photo matches an image already used on "${reusedOther.title}".`
        : '';
    report.reviewNote = '';
    report.history.push({
      stage: 'Under review',
      actorRole: report.afterUploadedBy,
      note: report.reuseFlagged
        ? 'Completion photo uploaded (flagged for photo reuse review).'
        : 'Completion evidence uploaded for officer review.',
      at: Date.now(),
    });
  } else if (action === 'request_evidence') {
    if (report.stage === 'Resolved') throw new StoreError('Report is already resolved.', 409);
    const note = validateText(
      body.note || 'Please upload a clearer, fresh photo of the cleaned site.',
      'review note',
      240
    );
    report.stage = 'In progress';
    report.reviewNote = note;
    report.history.push({
      stage: 'In progress',
      actorRole: roleTitle,
      note: `Requested clearer evidence: ${note}`,
      at: Date.now(),
    });
  } else if (action === 'resolve') {
    if (report.stage === 'Resolved') throw new StoreError('Report is already resolved.', 409);

    if (body.photo) {
      const afterPhoto = validatePhoto(body.photo);
      const afterHash = hashPhoto(afterPhoto);
      const sameAsBefore = Boolean(report.beforeHash && afterHash === report.beforeHash);
      if (sameAsBefore && body.allowReuse !== true) {
        report.after = afterPhoto;
        report.afterHash = afterHash;
        report.afterUploadedBy = roleTitle;
        report.afterUploadedAt = Date.now();
        report.stage = 'Under review';
        report.reuseFlagged = true;
        report.reuseReason =
          'Uploaded completion photo is identical to the original before-photo. Ticket kept open for fresh evidence.';
        report.history.push({
          stage: 'Under review',
          actorRole: roleTitle,
          note: 'Blocked closure: completion photo matches original before-photo.',
          at: Date.now(),
        });
        writeLocalReports(items);
        throw new StoreError(
          'This photo matches the original before-photo. Ticket kept open — please upload a fresh completion photo or request new evidence.',
          409
        );
      }
      report.after = afterPhoto;
      report.afterHash = afterHash;
      report.afterUploadedBy = roleTitle;
      report.afterUploadedAt = Date.now();
      report.reuseFlagged = false;
      report.reuseReason = '';
    } else if (!report.after) {
      throw new StoreError('Attach or review a completion photo before confirming resolution.', 400);
    } else if (report.reuseFlagged && body.allowReuse !== true) {
      throw new StoreError(
        'Completion photo is flagged as reused. Request a fresh photo instead of closing.',
        409
      );
    }

    report.stage = 'Resolved';
    report.reviewNote = typeof body.note === 'string' ? body.note.trim().slice(0, 240) : '';
    report.history.push({
      stage: 'Resolved',
      actorRole: roleTitle,
      note: report.reviewNote || 'Officer verified before/after photos and confirmed resolution.',
      at: Date.now(),
    });
  } else {
    throw new StoreError('Unknown report action.', 400);
  }

  writeLocalReports(items);
  return { reports: sanitizeForClient(items, userId, viewerRole), backend: 'local' };
}

function sanitizeOrgsForRole(
  orgs: OrganizationRecord[],
  viewerRole: ViewerRole
): OrganizationRecord[] {
  if (viewerRole === 'admin') {
    return orgs;
  }
  if (viewerRole === 'officer') {
    return orgs.map((o) => ({ ...o, contact: '' }));
  }
  // Public viewer: only approved orgs, and contact PII stripped
  return orgs
    .filter((o) => o.status === 'Approved')
    .map((o) => ({ ...o, contact: '' }));
}

export async function listOrgs(viewerRole: ViewerRole = 'public'): Promise<OrganizationRecord[]> {
  const supabase = getSupabaseServer();
  if (supabase) {
    const { data, error } = await supabase
      .from('organizations')
      .select('*')
      .order('created_at', { ascending: false });
    if (!error && data) {
      const mapped = data.map((row: Record<string, unknown>) => ({
        id: String(row.id),
        name: String(row.name),
        service: row.service as OrganizationRecord['service'],
        area: String(row.area),
        contact: String(row.contact),
        status: row.status as OrganizationRecord['status'],
        created: new Date(String(row.created_at)).getTime(),
      }));
      return sanitizeOrgsForRole(mapped, viewerRole);
    }
  }
  return sanitizeOrgsForRole(readLocalOrgs(), viewerRole);
}

export async function mutateOrg(
  body: Record<string, unknown>,
  viewerRole: ViewerRole = 'public'
): Promise<OrganizationRecord[]> {
  const action = String(body.action || '');

  if (action === 'register') {
    const name = validateText(body.name, 'organization name', 100);
    const service = String(body.service || '');
    if (!['Sanitation', 'Water', 'Emergency support'].includes(service)) {
      throw new StoreError('Choose a valid service type.', 400);
    }
    const area = validateText(body.area, 'coverage area', 80);
    const contact = validateText(body.contact, 'contact email', 120);

    const supabase = getSupabaseServer();
    if (supabase) {
      const { error } = await supabase
        .from('organizations')
        .insert({ name, service, area, contact, status: 'Pending' });
      if (!error) return listOrgs(viewerRole);
    }

    const orgs = readLocalOrgs();
    orgs.unshift({
      id: randomUUID(),
      name,
      service: service as OrganizationRecord['service'],
      area,
      contact,
      status: 'Pending',
      created: Date.now(),
    });
    writeLocalOrgs(orgs);
    return sanitizeOrgsForRole(orgs, viewerRole);
  }

  if (action === 'approve' || action === 'reject' || action === 'pending' || action === 'approved' || action === 'rejected' || action === 'delete') {
    requireAdmin(viewerRole);
    const id = String(body.id || '');
    const status = action === 'approve' || action === 'approved' ? 'Approved' : action === 'pending' ? 'Pending' : 'Rejected';
    const supabase = getSupabaseServer();
    if (supabase) {
      const { error } = action === 'delete' ? await supabase.from('organizations').delete().eq('id', id) : await supabase.from('organizations').update({ status }).eq('id', id);
      if (!error) return listOrgs(viewerRole);
    }
    const orgs = readLocalOrgs();
    const target = orgs.find((o) => o.id === id);
    if (!target) throw new StoreError('Organization application not found.', 404);
    if (action === 'delete') { const remaining = orgs.filter((o) => o.id !== id); writeLocalOrgs(remaining); return sanitizeOrgsForRole(remaining, viewerRole); } target.status = status;
    writeLocalOrgs(orgs);
    return sanitizeOrgsForRole(orgs, viewerRole);
  }

  throw new StoreError('Unknown organization action.', 400);
}
