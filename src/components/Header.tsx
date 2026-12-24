'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Moon, PhoneCall, Sun, User, X } from 'lucide-react';
import AccessibleModal from './AccessibleModal';

interface HeaderProps {
  onOpenEmergency: () => void;
  backendMode?: 'supabase' | 'local';
}

export default function Header({ onOpenEmergency }: HeaderProps) {
  const pathname = usePathname();
  const isDesk = pathname?.startsWith('/desk');

  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [userName, setUserName] = useState('');
  const [userPhone, setUserPhone] = useState('');
  const [profileOpen, setProfileOpen] = useState(false);

  useEffect(() => {
    try {
      const savedTheme = localStorage.getItem('masailTheme');
      const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches;
      const initial = savedTheme === 'dark' || savedTheme === 'light'
        ? savedTheme
        : prefersDark
          ? 'dark'
          : 'light';
      setTheme(initial);
      document.documentElement.setAttribute('data-theme', initial);

      const savedUser = JSON.parse(localStorage.getItem('masailUser') || '{}');
      if (savedUser.name) setUserName(savedUser.name);
      if (savedUser.phone) setUserPhone(savedUser.phone);
    } catch {
      // ignore
    }
  }, []);

  function toggleTheme() {
    const next = theme === 'light' ? 'dark' : 'light';
    setTheme(next);
    document.documentElement.setAttribute('data-theme', next);
    try {
      localStorage.setItem('masailTheme', next);
    } catch {
      // ignore
    }
  }

  function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    try {
      localStorage.setItem(
        'masailUser',
        JSON.stringify({ name: userName.trim(), phone: userPhone.trim() })
      );
    } catch {
      // ignore
    }
    setProfileOpen(false);
  }

  return (
    <>
      <header className="site-header">
        <div className="header-inner">
          <div className="header-left">
            <Link href="/" className="brand" aria-label="Masail-e-Pakistan Home">
              <img
                src="/images/logo.png"
                alt="Masail-e-Pakistan"
                width={56}
                height={56}
                className="brand-logo-img"
              />
            </Link>

            <nav className="nav-tabs" aria-label="Primary navigation">
              <Link href="/" className={`nav-tab ${!isDesk ? 'active' : ''}`}>
                Home
              </Link>
              <Link href="/desk" className={`nav-tab ${isDesk ? 'active' : ''}`}>
                Officer Desk
              </Link>
            </nav>
          </div>

          <div className="header-right">
            <button
              type="button"
              className="icon-btn"
              onClick={toggleTheme}
              aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
              title={theme === 'light' ? 'Dark mode on karein' : 'Light mode on karein'}
            >
              {theme === 'light' ? <Moon size={17} /> : <Sun size={17} />}
            </button>

            <button
              type="button"
              className="user-pill"
              onClick={() => setProfileOpen(true)}
              title="Apna Naam aur Number set karein"
            >
              <User size={15} />
              <span>{userName || 'User Profile'}</span>
            </button>

            <button
              type="button"
              className="btn-emergency-soft"
              onClick={onOpenEmergency}
            >
              <PhoneCall size={15} /> Emergency help
            </button>
          </div>
        </div>
      </header>

      <AccessibleModal
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
        labelledBy="profile-title"
        maxWidth={440}
      >
        <div className="modal-head">
          <div>
            <p className="kicker">Shehri / Volunteer Profile</p>
            <h2 id="profile-title">Aapki Maloomat</h2>
          </div>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setProfileOpen(false)}
            aria-label="Close"
          >
            <X size={16} />
          </button>
        </div>
        <p style={{ marginTop: 0, fontSize: 13.5, color: 'var(--muted)' }}>
          Ek baar apna naam aur number save kar lein — report, tasdeeq aur claim karte waqt
          khud-ba-khud fill ho jayega.
        </p>
        <form onSubmit={saveProfile}>
          <div className="field" style={{ marginTop: 0 }}>
            <label htmlFor="prof-name">Aapka Naam</label>
            <input
              id="prof-name"
              data-autofocus="true"
              required
              maxLength={60}
              placeholder="Maslan: Ahmed Ali"
              value={userName}
              onChange={(e) => setUserName(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="prof-phone">Mobile Number</label>
            <input
              id="prof-phone"
              type="tel"
              required
              maxLength={24}
              placeholder="03XX-XXXXXXX"
              value={userPhone}
              onChange={(e) => setUserPhone(e.target.value)}
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 16 }}>
            <button type="button" className="btn btn-sm" onClick={() => setProfileOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary btn-sm">
              Save Profile
            </button>
          </div>
        </form>
      </AccessibleModal>
    </>
  );
}
