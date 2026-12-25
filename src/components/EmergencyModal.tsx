'use client';

import { useState } from 'react';
import { Flame, Cross, PhoneCall, X } from 'lucide-react';
import { EMERGENCY_CONTACTS } from '@/lib/karachi';
import type { EmergencyContact, IssueType } from '@/lib/types';
import AccessibleModal from './AccessibleModal';

interface EmergencyModalProps {
  open: boolean;
  onClose: () => void;
  onLogIncident?: (type: IssueType) => void;
}

export default function EmergencyModal({ open, onClose, onLogIncident }: EmergencyModalProps) {
  const [selectedContact, setSelectedContact] = useState<EmergencyContact | null>(null);

  return (
    <AccessibleModal open={open} onClose={onClose} labelledBy="em-title">
      <div className="modal-head">
        <div>
          <h2 id="em-title">Emergency help</h2>
          <p style={{ margin: '4px 0 0', fontSize: 14, color: 'var(--muted)' }}>
            Tap Call to open your phone dialler immediately. No sign-in or photo required.<br />Police 15 · Rescue 1122 · Fire 16 · Ambulance 115 · Edhi 1020 · Chhipa 1021
          </p>
        </div>
        <button type="button" className="btn btn-sm" onClick={onClose} aria-label="Close">
          <X size={16} />
        </button>
      </div>

      <div className="emergency-grid">
        {EMERGENCY_CONTACTS.map((c, idx) => {
          const isFire = c.serviceType === 'Fire brigade';
          return (
            <div className="emergency-card" key={c.id}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <span className="soft-icon-box red">
                  {isFire ? <Flame size={20} /> : <Cross size={20} />}
                </span>
                <div>
                  <strong style={{ display: 'block', fontSize: 16 }}>{c.title}</strong>
                  <span style={{ fontSize: 12.5, color: 'var(--muted)' }}>
                    {isFire ? 'Fire or smoke' : 'Medical emergency'}
                  </span>
                </div>
              </div>

              <a
                href={c.telUri}
                data-autofocus={idx === 0 ? 'true' : undefined}
                className="btn-emergency-soft"
                style={{ width: '100%', justifyContent: 'center', textDecoration: 'none' }}
                onClick={() => setSelectedContact(c)}
              >
                <PhoneCall size={15} /> Call {c.number} (Mobile dialler)
              </a>

              {c.secondaryNumber && c.secondaryTelUri && (
                <a
                  href={c.secondaryTelUri}
                  className="btn btn-sm"
                  style={{ width: '100%', justifyContent: 'center', textDecoration: 'none' }}
                  onClick={() => setSelectedContact(c)}
                >
                  <PhoneCall size={14} /> Alternate: Call {c.secondaryNumber}
                </a>
              )}

              {onLogIncident && (
                <button
                  type="button"
                  className="btn btn-sm"
                  style={{ width: '100%' }}
                  onClick={() => {
                    onClose();
                    onLogIncident(isFire ? 'Fire incident' : 'Ambulance request');
                  }}
                >
                  Optional: Log incident ticket
                </button>
              )}
            </div>
          );
        })}
      </div>

      {selectedContact && (
        <div className="banner banner-red" style={{ marginTop: 14, marginBottom: 0 }}>
          <strong>
            Dialling {selectedContact.title} ({selectedContact.number}
            {selectedContact.secondaryNumber ? ` / ${selectedContact.secondaryNumber}` : ''}):
          </strong>{' '}
          {selectedContact.coverageArea}. Directory reference: {selectedContact.officialSource}{' '}
          (Sample fixture date: {selectedContact.verifiedDate}). {selectedContact.demoPreviewNote}
        </div>
      )}

      <p style={{ margin: '14px 0 0', fontSize: 12.5, color: 'var(--muted)' }}>
        Mobile dialler opens via <code>tel:</code> link. Web incident tickets do not automatically
        dispatch fire or ambulance vehicles.
      </p>
    </AccessibleModal>
  );
}
