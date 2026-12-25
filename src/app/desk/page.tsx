'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  Camera,
  Check,
  ChevronRight,
  ClipboardCheck,
  Columns2,
  Droplets,
  AlertTriangle,
  LogOut,
  Send,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import Header from '@/components/Header';
import EmergencyModal from '@/components/EmergencyModal';
import { canOfficerActOnReport, type OfficerDepartment } from '@/lib/roles';
import { inspectAndCompressImageFile } from '@/lib/image';
import {
  distanceMeters,
  getAreasForCity,
  KARACHI_AREAS,
  PAKISTAN_CITIES,
  WATER_TYPES,
} from '@/lib/karachi';
import type { ClientReport, OrganizationRecord } from '@/lib/types';

type ReviewFilter = 'All' | 'Open' | 'In progress' | 'Under review' | 'Resolved' | 'Reuse flagged';

function statusClass(stage: ClientReport['stage']) {
  if (stage === 'Resolved') return 'status-resolved';
  if (stage === 'Under review') return 'status-review';
  if (stage === 'In progress') return 'status-progress';
  return 'status-open';
}

export default function OfficerDeskPage() {
  const [reports, setReports] = useState<ClientReport[]>([]);
  const [orgs, setOrgs] = useState<OrganizationRecord[]>([]);
  const [backendMode, setBackendMode] = useState<'supabase' | 'local'>('local');
  const [viewerRole, setViewerRole] = useState<'public' | 'officer' | 'admin'>('public');
  const [officerDepartment, setOfficerDepartment] = useState<OfficerDepartment>('all');
  const [passcodeRequired, setPasscodeRequired] = useState(true);
  const [deskPasscode, setDeskPasscode] = useState('');
  const [role, setRole] = useState<string>('');
  const [showRolePicker, setShowRolePicker] = useState(true);
  const [showRegister, setShowRegister] = useState(false);
  const [emergencyOpen, setEmergencyOpen] = useState(false);
  const [stackedPhotos, setStackedPhotos] = useState(false);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [stageFilter, setStageFilter] = useState<ReviewFilter>('All');
  const [cityFilter, setCityFilter] = useState<string>('All cities');
  const [areaFilter, setAreaFilter] = useState<string>('All areas');
  const [teamFilter, setTeamFilter] = useState<string>('All teams');

  const [afterPhoto, setAfterPhoto] = useState('');
  const [reviewNote, setReviewNote] = useState('');
  const [deleteProofs, setDeleteProofs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const [orgName, setOrgName] = useState('');
  const [orgService, setOrgService] = useState<'Sanitation' | 'Water' | 'Emergency support'>('Sanitation');
  const [orgArea, setOrgArea] = useState('Gulshan-e-Iqbal');
  const [orgContact, setOrgContact] = useState('');

  const loadAll = useCallback(async () => {
    try {
      let activeRole: 'public' | 'officer' | 'admin' = 'public';
      let activeDept: OfficerDepartment = 'all';
      const sessRes = await fetch('/api/desk-session', { cache: 'no-store' });
      if (sessRes.ok) {
        const sess = await sessRes.json();
        setPasscodeRequired(Boolean(sess.passcodeRequired));
        if (sess.role === 'officer' || sess.role === 'admin') {
          activeRole = sess.role;
          activeDept = (sess.department as OfficerDepartment) || 'all';
          setViewerRole(activeRole);
          setOfficerDepartment(activeDept);
          setRole(sess.label);
          setShowRolePicker(false);
        } else {
          setViewerRole('public');
          setOfficerDepartment('all');
          setRole('');
        }
      }
      const [repRes, orgRes] = await Promise.all([
        fetch('/api/reports', { cache: 'no-store' }),
        fetch('/api/orgs', { cache: 'no-store' }),
      ]);
      if (repRes.ok) {
        const repData = await repRes.json();
        const loaded: ClientReport[] = repData.reports || [];
        setReports(loaded);
        if (repData.backend) setBackendMode(repData.backend);
        setSelectedId((prev) => {
          if (prev && loaded.some((r) => r.id === prev)) {
            const current = loaded.find((r) => r.id === prev);
            if (
              current &&
              (activeRole !== 'officer' ||
                canOfficerActOnReport(activeRole, activeDept, current.type))
            ) {
              return prev;
            }
          }
          const inScope = loaded.find((r) =>
            canOfficerActOnReport(activeRole, activeDept, r.type)
          );
          return inScope?.id ?? loaded[0]?.id ?? null;
        });
      }
      if (orgRes.ok) {
        const orgData = await orgRes.json();
        setOrgs(orgData.orgs || []);
      }
    } catch {
      // Handled gracefully
    }
  }, []);

  async function signInDeskRole(
    targetRole: 'officer' | 'admin',
    label: string,
    department?: OfficerDepartment
  ) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const res = await fetch('/api/desk-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          role: targetRole,
          label,
          department,
          passcode: deskPasscode || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not enter workspace.');
      setViewerRole(data.role);
      setOfficerDepartment((data.department as OfficerDepartment) || 'all');
      setRole(data.label);
      setSelectedId(null);
      setShowRolePicker(false);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setBusy(false);
    }
  }

  async function signOutDeskRole() {
    await fetch('/api/desk-session', { method: 'DELETE' });
    setViewerRole('public');
    setOfficerDepartment('all');
    setRole('');
    setSelectedId(null);
    setShowRolePicker(true);
    setMessage('Signed out of Officer Desk workspace.');
    await loadAll();
  }

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const isAdmin = viewerRole === 'admin';
  const availableDeskAreas =
    cityFilter === 'All cities' ? KARACHI_AREAS : getAreasForCity(cityFilter);
  const filteredReports = reports.filter((r) => {
    if (cityFilter !== 'All cities' && (r.city || 'Karachi') !== cityFilter) return false;
    if (areaFilter !== 'All areas' && r.area !== areaFilter) return false;
    if (teamFilter !== 'All teams' && (r.assignedTeam || 'Unassigned') !== teamFilter) return false;
    if (stageFilter === 'All') return true;
    if (stageFilter === 'Reuse flagged') return r.reuseFlagged;
    return r.stage === stageFilter;
  });

  const selected = reports.find((r) => r.id === selectedId) || filteredReports[0] || null;
  const canActOnSelected = selected
    ? canOfficerActOnReport(viewerRole, officerDepartment, selected.type)
    : false;
  const nearbyLinked = selected
    ? reports.find(
        (other) =>
          other.id !== selected.id &&
          other.type !== selected.type &&
          distanceMeters(selected.lat, selected.lon, other.lat, other.lon) <= 120
      )
    : null;

  async function runReportAction(payload: Record<string, unknown>, successText: string) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const res = await fetch('/api/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...payload,
          demoOfficer: true,
          officerName: role || 'Officer',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        await loadAll();
        throw new Error(data.error || 'Action failed.');
      }
      setReports(data.reports || []);
      setAfterPhoto('');
      setReviewNote('');
      setMessage(successText);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRegisterOrg(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const res = await fetch('/api/orgs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'register',
          name: orgName,
          service: orgService,
          area: orgArea,
          contact: orgContact,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not submit application.');
      setOrgs(data.orgs || []);
      setOrgName('');
      setOrgContact('');
      setShowRegister(false);
      setMessage('Organization application submitted! Awaiting Platform Admin review.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not register organization.');
    } finally {
      setBusy(false);
    }
  }

  async function handleOrgDecision(id: string, action: 'approve' | 'reject') {
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/orgs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not update application.');
      setOrgs(data.orgs || []);
      setMessage(action === 'approve' ? 'Organization approved.' : 'Organization rejected.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleOfficerFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    try {
      const { dataUrl, authenticity } = await inspectAndCompressImageFile(file);
      if (!authenticity.allowed) {
        setAfterPhoto('');
        setError(authenticity.summary);
        return;
      }
      setAfterPhoto(dataUrl);
      if (authenticity.warnings.length > 0) {
        setMessage(authenticity.summary);
      }
    } catch {
      setError('Could not process completion image.');
    }
  }

  return (
    <>
      <Header onOpenEmergency={() => setEmergencyOpen(true)} backendMode={backendMode} />

      <main className="page-shell">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12, marginBottom: 18 }}>
          <div>
            {viewerRole !== 'public' && (
              <button
                type="button"
                className="text-link"
                onClick={() => setShowRolePicker((s) => !s)}
                style={{ marginBottom: 4 }}
              >
                <ArrowLeft size={15} />{' '}
                {showRolePicker ? 'Back to workspace' : 'Switch role or register org'}
              </button>
            )}
            <h1 style={{ margin: '2px 0 4px', fontSize: 30, fontWeight: 800, letterSpacing: '-0.7px' }}>
              {viewerRole === 'public' || showRolePicker
                ? 'Officer Desk access'
                : isAdmin
                  ? 'Admin moderation & approvals'
                  : 'Ticket review'}
            </h1>
            <p style={{ margin: 0, fontSize: 14, color: 'var(--muted)' }}>
              {role || 'Sign in with a demo officer/admin session or register your organization'}
            </p>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                setShowRolePicker(true);
                setShowRegister(true);
              }}
            >
              <Building2 size={14} /> Register organization
            </button>
            {viewerRole !== 'public' && (
              <>
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={busy}
                  onClick={() =>
                    isAdmin
                      ? setShowRolePicker(true)
                      : setShowRolePicker(true)
                  }
                >
                  <ShieldCheck size={14} /> {isAdmin ? 'Officer review view' : 'Admin approvals'}
                </button>
                <button type="button" className="btn btn-sm" onClick={signOutDeskRole}>
                  <LogOut size={14} /> Sign out
                </button>
              </>
            )}
          </div>
        </div>

        {message && (
          <div className="banner banner-green" role="status">
            {message}
          </div>
        )}
        {error && (
          <div className="banner banner-red" role="alert">
            {error}
          </div>
        )}

        {viewerRole === 'public' || showRolePicker ? (
          <div className="home-grid">
            <section className="white-card">
              <h2 style={{ marginTop: 0, fontSize: 19 }}>Officer and admin sign-in</h2>
              <p style={{ color: 'var(--muted)', fontSize: 14 }}>
                Issues a server-signed <code>HttpOnly</code> role session cookie for local judging.
                Unauthenticated API calls to officer/admin endpoints are rejected with{' '}
                <code>403</code>.
              </p>
              {passcodeRequired && (
                <div className="field" style={{ marginTop: 0, marginBottom: 12 }}>
                  <label htmlFor="desk-passcode">Officer / Admin Passcode</label>
                  <input
                    id="desk-passcode"
                    type="password"
                    placeholder="Enter your role passcode"
                    value={deskPasscode}
                    onChange={(e) => setDeskPasscode(e.target.value)}
                  />
                </div>
              )}
              {!passcodeRequired && (
                <p style={{ fontSize: 12.5, color: 'var(--green)', fontWeight: 600, marginTop: 0 }}>
                  Local demo mode: No passcode required — click any role below to enter directly.
                </p>
              )}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 10 }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={busy}
                  onClick={() => signInDeskRole('officer', 'Gulshan Clean Team · Sanitation', 'sanitation')}
                >
                  <ClipboardCheck size={16} /> Sanitation Officer
                </button>
                <button
                  type="button"
                  className="btn btn-water"
                  disabled={busy}
                  onClick={() => signInDeskRole('officer', 'Water Board · Water Officer', 'water')}
                >
                  <ClipboardCheck size={16} /> Water Officer
                </button>
                <button
                  type="button"
                  className="btn"
                  disabled={busy}
                  onClick={() => signInDeskRole('admin', 'Platform Admin', 'all')}
                >
                  <ShieldCheck size={16} /> Platform Admin
                </button>
                {orgs
                  .filter((o) => o.status === 'Approved')
                  .map((o) => (
                    <button
                      key={o.id}
                      type="button"
                      className="btn"
                      disabled={busy}
                      onClick={() =>
                        signInDeskRole(
                          'officer',
                          `${o.name} · ${o.service}`,
                          o.service === 'Water'
                            ? 'water'
                            : o.service === 'Emergency support'
                              ? 'emergency'
                              : 'sanitation'
                        )
                      }
                    >
                      <Building2 size={15} /> {o.name}
                    </button>
                  ))}
              </div>
            </section>

            <section className="white-card">
              <h2 style={{ marginTop: 0, fontSize: 19 }}>Register organization</h2>
              {!showRegister ? (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => setShowRegister(true)}
                >
                  <Building2 size={15} /> Start application
                </button>
              ) : (
                <form onSubmit={handleRegisterOrg}>
                  <div className="field" style={{ marginTop: 0 }}>
                    <label htmlFor="org-name">Organization name</label>
                    <input
                      id="org-name"
                      required
                      maxLength={100}
                      value={orgName}
                      onChange={(e) => setOrgName(e.target.value)}
                      placeholder="e.g. Gulshan Clean Team"
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="org-service">Service type</label>
                    <select
                      id="org-service"
                      value={orgService}
                      onChange={(e) =>
                        setOrgService(e.target.value as 'Sanitation' | 'Water' | 'Emergency support')
                      }
                    >
                      <option value="Sanitation">Sanitation</option>
                      <option value="Water">Water</option>
                      <option value="Emergency support">Emergency support</option>
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="org-area">Coverage area</label>
                    <select id="org-area" value={orgArea} onChange={(e) => setOrgArea(e.target.value)}>
                      {KARACHI_AREAS.map((a) => (
                        <option key={a.name} value={a.name}>
                          {a.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="org-contact">Contact email</label>
                    <input
                      id="org-contact"
                      type="email"
                      required
                      value={orgContact}
                      onChange={(e) => setOrgContact(e.target.value)}
                      placeholder="team@organization.org"
                    />
                  </div>
                  <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
                    <button type="submit" className="btn btn-primary" disabled={busy}>
                      <Send size={14} /> Submit application
                    </button>
                    <button type="button" className="btn" onClick={() => setShowRegister(false)}>
                      Cancel
                    </button>
                  </div>
                </form>
              )}
            </section>
          </div>
        ) : isAdmin ? (
          <div style={{ display: 'grid', gap: 20 }}>
            <section className="white-card">
              <h2 style={{ marginTop: 0, fontSize: 19 }}>
                Platform overview</h2><p style={{ margin: '0 0 14px', fontSize: 14, color: '#4b5563' }}>{reports.length} total reports · {reports.filter((r) => r.stage === 'Open').length} Open · {reports.filter((r) => r.stage === 'In progress').length} In progress · {orgs.length} organizations ({orgs.filter((o) => o.status === 'Approved').length} Approved, {orgs.filter((o) => o.status === 'Pending').length} Pending)</p><h2 style={{ marginTop: 0, fontSize: 19 }}>Report Moderation &amp; Admin Delete (Proof Required)
              </h2>
              <p style={{ margin: '0 0 14px', fontSize: 13.5, color: '#64786f' }}>
                Fake ya spam reports sirf <strong>Platform Admin</strong> delete kar sakta hai.
                Delete karne se pehle proof / wajah likhna lazmi hai.
              </p>

              {reports.length === 0 ? (
                <p style={{ color: '#64786f', fontSize: 14 }}>No reports on the board.</p>
              ) : (
                [...reports]
                  .sort((a, b) => (b.fakeFlags || 0) - (a.fakeFlags || 0))
                  .map((r) => (
                    <div
                      key={r.id}
                      style={{
                        padding: '14px 0',
                        borderBottom: '1px solid #e4ebe6',
                        display: 'grid',
                        gap: 8,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                        <div>
                          <strong style={{ fontSize: 15 }}>{r.title}</strong>{' '}
                          <span style={{ fontSize: 12.5, color: '#64786f' }}>
                            ({r.type} · {r.place})
                          </span>
                          {(r.fakeFlags || 0) > 0 && (
                            <span className="status-pill status-flag" style={{ marginLeft: 8 }}>
                              {r.fakeFlags} Fake flag
                            </span>
                          )}
                          {r.reuseFlagged && (
                            <span className="status-pill status-flag" style={{ marginLeft: 6 }}>
                              Reuse flag
                            </span>
                          )}
                        </div>
                        <span className={`status-pill ${statusClass(r.stage)}`}>{r.stage}</span>
                      </div>

                      {r.fakeReasons && r.fakeReasons.length > 0 && (
                        <div style={{ fontSize: 12.5, color: 'var(--red)', background: 'var(--red-soft)', padding: '6px 10px', borderRadius: 8 }}>
                          <strong>Flag reasons:</strong> {r.fakeReasons.join(' | ')}
                        </div>
                      )}

                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                        <input
                          type="text"
                          placeholder="Admin delete proof / wajah (lazmi, e.g. Duplicate fake photo verified)"
                          value={deleteProofs[r.id] || ''}
                          onChange={(e) =>
                            setDeleteProofs((prev) => ({ ...prev, [r.id]: e.target.value }))
                          }
                          style={{
                            flex: 1,
                            minWidth: 220,
                            padding: '8px 11px',
                            borderRadius: 10,
                            border: '1px solid var(--line-strong)',
                            background: 'var(--surface-subtle)',
                            color: 'var(--ink)',
                            fontSize: 13,
                          }}
                        />
                        <button
                          type="button"
                          className="btn btn-emergency btn-sm"
                          disabled={busy || (deleteProofs[r.id] || '').trim().length < 5}
                          onClick={() =>
                            runReportAction(
                              {
                                action: 'admin_delete',
                                id: r.id,
                                demoAdmin: true,
                                proofReason: (deleteProofs[r.id] || '').trim(),
                              },
                              `Report "${r.title}" Admin proof ke saath delete ho gayi.`
                            )
                          }
                        >
                          <Trash2 size={14} /> Delete (Admin Proof)
                        </button>
                      </div>
                    </div>
                  ))
              )}
            </section>

            <section className="white-card">
              <h2 style={{ marginTop: 0, fontSize: 19 }}>Pending &amp; approved organizations</h2>
              {orgs.map((o) => (
                <div
                  key={o.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 12,
                    padding: '12px 0',
                    borderBottom: '1px solid #e4ebe6',
                    flexWrap: 'wrap',
                  }}
                >
                  <div>
                    <strong style={{ display: 'block', fontSize: 15 }}>{o.name}</strong>
                    <span style={{ fontSize: 12.5, color: '#64786f' }}>
                      {o.service} · {o.area} · {o.contact}
                    </span>
                  </div>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <span
                      className={`status-pill ${
                        o.status === 'Approved'
                          ? 'status-resolved'
                          : o.status === 'Rejected'
                            ? 'status-flag'
                            : 'status-open'
                      }`}
                    >
                      {o.status}
                    </span>
                    {o.status === 'Pending' && (
                      <>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          disabled={busy}
                          onClick={() => handleOrgDecision(o.id, 'approve')}
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm"
                          disabled={busy}
                          onClick={() => handleOrgDecision(o.id, 'reject')}
                        >
                          Reject
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </section>
          </div>
        ) : (
          /* Matches 25-Review.png Split Layout */
          <div className="desk-grid">
            {/* Left column: Filters + Inbox cards */}
            <div>
              <div className="desk-filters">
                <select
                  className="desk-select"
                  aria-label="Filter by city"
                  value={cityFilter}
                  onChange={(e) => {
                    setCityFilter(e.target.value);
                    setAreaFilter('All areas');
                  }}
                >
                  <option value="All cities">All cities</option>
                  {PAKISTAN_CITIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>

                <select
                  className="desk-select"
                  aria-label="Filter by area"
                  value={areaFilter}
                  onChange={(e) => setAreaFilter(e.target.value)}
                >
                  <option value="All areas">All areas</option>
                  {availableDeskAreas.map((a) => (
                    <option key={`${a.city}-${a.name}`} value={a.name}>
                      {cityFilter === 'All cities' ? `${a.city} — ${a.name}` : a.name}
                    </option>
                  ))}
                </select>

                <select
                  className="desk-select"
                  aria-label="Filter by team"
                  value={teamFilter}
                  onChange={(e) => setTeamFilter(e.target.value)}
                >
                  <option value="All teams">Team</option>
                  <option value="Sanitation Queue">Sanitation</option>
                  <option value="Water Queue">Water</option>
                  <option value="Emergency Desk">Emergency</option>
                </select>

                <select
                  className="desk-select"
                  aria-label="Filter by status"
                  value={stageFilter}
                  onChange={(e) => setStageFilter(e.target.value as ReviewFilter)}
                >
                  <option value="All">Status</option>
                  <option value="Open">Open</option>
                  <option value="In progress">In progress</option>
                  <option value="Under review">Review</option>
                  <option value="Reuse flagged">Reuse flagged</option>
                  <option value="Resolved">Resolved</option>
                </select>
              </div>

              <div className="report-stack">
                {filteredReports.length === 0 ? (
                  <div className="white-card" style={{ color: '#64786f', fontSize: 14 }}>
                    No tickets match these filters.
                  </div>
                ) : (
                  filteredReports.map((r) => {
                    const isWater = WATER_TYPES.includes(r.type);
                    const timeStr = new Date(r.created).toLocaleTimeString([], {
                      hour: 'numeric',
                      minute: '2-digit',
                    });

                    return (
                      <button
                        key={r.id}
                        type="button"
                        className={`ticket-card ${selected?.id === r.id ? 'selected' : ''}`}
                        onClick={() => {
                          setSelectedId(r.id);
                          setError('');
                          setMessage('');
                        }}
                      >
                        <div className="thumb-wrap" style={{ width: 88, height: 68 }}>
                          {r.before ? (
                            <img src={r.before} alt={r.title} />
                          ) : (
                            <div className="thumb-placeholder">
                              {isWater ? <Droplets size={20} color="#156594" /> : <Trash2 size={20} color="#056046" />}
                            </div>
                          )}
                          {r.sample && <span className="thumb-tag">Sample</span>}
                        </div>

                        <div className="ticket-main">
                          <div className="ticket-top">
                            <span className={`ticket-cat ${isWater ? 'water' : ''}`}>
                              {isWater ? 'Water' : 'Waste'}
                            </span>
                            <span className={`status-pill ${statusClass(r.stage)}`}>
                              {r.stage === 'Under review' ? 'Review' : r.stage}
                            </span>
                          </div>
                          <span className="ticket-title" style={{ fontSize: 14.5 }}>
                            {r.title}
                          </span>
                          <div className="ticket-meta">
                            {r.city || 'Karachi'} · {r.place} · {timeStr}
                          </div>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* Right column: Evidence & Closure Review Card (Matches 25-Review.png) */}
            <section className="white-card" style={{ padding: 24 }}>
              {!selected ? (
                <p style={{ color: '#64786f' }}>Select a ticket from the inbox to review.</p>
              ) : (
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <span className="kicker">
                      {selected.id.slice(0, 8).toUpperCase()} ·{' '}
                      {WATER_TYPES.includes(selected.type) ? 'Water' : 'Waste'}
                    </span>
                    <span className={`status-pill ${statusClass(selected.stage)}`}>
                      {selected.stage === 'Under review' ? 'Pending review' : selected.stage}
                    </span>
                  </div>

                  <h2 style={{ margin: '10px 0 4px', fontSize: 23, fontWeight: 800 }}>
                    {selected.title}
                  </h2>
                  <p style={{ margin: '0 0 16px', fontSize: 13.5, color: 'var(--muted)' }}>
                    {selected.place} · {selected.area}, {selected.city || 'Karachi'}
                  </p>

                  {selected.reuseFlagged && (
                    <div className="banner banner-red">
                      <AlertTriangle size={15} style={{ verticalAlign: 'text-bottom', marginRight: 6 }} />
                      <strong>Photo Reuse Flagged:</strong> {selected.reuseReason}
                    </div>
                  )}

                  {/* Side-by-side Before / After photos (side-by-side even at 320px, with optional stacked toggle) */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                    <span style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--muted)' }}>
                      Before vs After Evidence
                    </span>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => setStackedPhotos((s) => !s)}
                    >
                      <Columns2 size={14} />{' '}
                      {stackedPhotos ? 'Side-by-side compare' : 'Expand stacked'}
                    </button>
                  </div>
                  <div className={`photo-compare ${stackedPhotos ? 'stacked' : ''}`}>
                    <div className="photo-frame">
                      {selected.before ? (
                        <img src={selected.before} alt="Before site photo" />
                      ) : (
                        <div style={{ height: 210, display: 'grid', placeItems: 'center', color: '#64786f', fontSize: 13 }}>
                          No before photo
                        </div>
                      )}
                      <span className="thumb-tag" style={{ bottom: 42 }}>
                        Before{selected.sample ? ' · Sample' : ''}
                      </span>
                      <div className="photo-caption">
                        Resident ·{' '}
                        {new Date(selected.created).toLocaleTimeString([], {
                          hour: 'numeric',
                          minute: '2-digit',
                        })}
                      </div>
                    </div>

                    <div className="photo-frame">
                      {afterPhoto || selected.after ? (
                        <img src={afterPhoto || selected.after} alt="After completion photo" />
                      ) : (
                        <div style={{ height: 210, display: 'grid', placeItems: 'center', color: '#64786f', fontSize: 13 }}>
                          Upload after photo below
                        </div>
                      )}
                      {(afterPhoto || selected.after) && (
                        <span className="thumb-tag" style={{ bottom: 42 }}>
                          After{selected.sample && !afterPhoto ? ' · Sample' : ''}
                        </span>
                      )}
                      <div className="photo-caption">
                        {afterPhoto
                          ? 'Fresh upload ready'
                          : selected.afterUploadedBy
                            ? `${selected.afterUploadedBy} · ${
                                selected.afterUploadedAt
                                  ? new Date(selected.afterUploadedAt).toLocaleTimeString([], {
                                      hour: 'numeric',
                                      minute: '2-digit',
                                    })
                                  : ''
                              }`
                            : 'Awaiting completion photo'}
                      </div>
                    </div>
                  </div>

                  {/* Soft Mint Photo Check Banner (Matches 25-Review.png) */}
                  <div className="banner banner-green">
                    {selected.aiReason ||
                      'Photo check passed. Verify the gate, landmark and cleared street before closing.'}
                  </div>

                  {selected.stage !== 'Resolved' && !canActOnSelected && (
                    <div className="banner banner-amber" style={{ marginTop: 14 }}>
                      <strong>Read-only (other department):</strong> Signed in with{' '}
                      <strong>{officerDepartment}</strong> department scope. You can inspect this{' '}
                      {selected.type.toLowerCase()} ticket, but only its responsible department or
                      Platform Admin can modify, route, or close it.
                    </div>
                  )}

                  {selected.stage !== 'Resolved' && canActOnSelected && (
                    <>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 14 }}>
                        <button
                          type="button"
                          className="btn btn-primary"
                          disabled={busy || (!afterPhoto && !selected.after)}
                          onClick={() =>
                            runReportAction(
                              {
                                action: 'resolve',
                                id: selected.id,
                                photo: afterPhoto || undefined,
                                note: reviewNote,
                              },
                              'Resolution confirmed. Linked water tickets remain open independently.'
                            )
                          }
                        >
                          <Check size={16} /> Confirm resolution
                        </button>

                        <button
                          type="button"
                          className="btn"
                          disabled={busy}
                          onClick={() =>
                            runReportAction(
                              {
                                action: 'request_evidence',
                                id: selected.id,
                                note:
                                  reviewNote ||
                                  'Please upload a fresh, clearer photo showing the cleaned landmark.',
                              },
                              'Requested new photo. Ticket remains open.'
                            )
                          }
                        >
                          <Camera size={15} /> Request new photo
                        </button>
                      </div>

                      {/* Upload & Team Routing controls */}
                      <div
                        style={{
                          marginTop: 16,
                          paddingTop: 16,
                          borderTop: '1px solid #e4ebe6',
                          display: 'grid',
                          gap: 10,
                        }}
                      >
                        <div className="field" style={{ marginTop: 0 }}>
                          <label htmlFor="officer-after-file">Upload fresh completion photo</label>
                          <input
                            id="officer-after-file"
                            type="file"
                            accept="image/*"
                            onChange={handleOfficerFile}
                          />
                        </div>

                        <div className="field" style={{ marginTop: 0 }}>
                          <label htmlFor="officer-note">Review note (optional)</label>
                          <input
                            id="officer-note"
                            maxLength={240}
                            value={reviewNote}
                            onChange={(e) => setReviewNote(e.target.value)}
                            placeholder="Add note for resident or team..."
                          />
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <span style={{ fontSize: 12.5, fontWeight: 700, color: '#64786f' }}>
                            Route team:
                          </span>
                          {(officerDepartment === 'water'
                            ? ['Water Queue']
                            : officerDepartment === 'sanitation'
                              ? ['Sanitation Queue']
                              : ['Sanitation Queue', 'Water Queue']
                          ).map((team) => (
                            <button
                              key={team}
                              type="button"
                              className={`btn btn-sm ${selected.assignedTeam === team ? 'btn-water' : ''}`}
                              disabled={busy}
                              onClick={() =>
                                runReportAction(
                                  { action: 'assign', id: selected.id, team },
                                  `Ticket routed to ${team}.`
                                )
                              }
                            >
                              {team}
                            </button>
                          ))}
                        </div>
                      </div>
                    </>
                  )}

                  {/* Linked Nearby Water Ticket Footer (Matches 25-Review.png!) */}
                  {nearbyLinked && (
                    <div
                      style={{
                        marginTop: 18,
                        paddingTop: 16,
                        borderTop: '1px solid #e4ebe6',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 12,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                        <span className="soft-icon-box water">
                          <Droplets size={19} />
                        </span>
                        <div>
                          <strong style={{ display: 'block', fontSize: 15 }}>
                            {nearbyLinked.id.slice(0, 8).toUpperCase()} · {nearbyLinked.stage}
                          </strong>
                          <span style={{ fontSize: 12.5, color: '#64786f' }}>
                            Nearby {nearbyLinked.type.toLowerCase()} ·{' '}
                            {nearbyLinked.assignedTeam || 'Water team'}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        className="text-link"
                        onClick={() => setSelectedId(nearbyLinked.id)}
                      >
                        Inspect <ChevronRight size={15} />
                      </button>
                    </div>
                  )}
                </div>
              )}
            </section>
          </div>
        )}
      </main>

      <EmergencyModal open={emergencyOpen} onClose={() => setEmergencyOpen(false)} />
    </>
  );
}
