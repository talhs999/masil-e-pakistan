'use client';

import { useEffect, useState } from 'react';

export default function SplashIntro() {
  const [phase, setPhase] = useState<'hidden' | 'playing' | 'exiting'>('hidden');

  useEffect(() => {
    try {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        return;
      }
    } catch {
      // ignore
    }

    setPhase('playing');
    const exitTimer = setTimeout(() => setPhase('exiting'), 1550);
    const doneTimer = setTimeout(() => setPhase('hidden'), 2000);

    return () => {
      clearTimeout(exitTimer);
      clearTimeout(doneTimer);
    };
  }, []);

  if (phase === 'hidden') return null;

  return (
    <div
      className={`splash-overlay ${phase === 'exiting' ? 'exiting' : ''}`}
      role="presentation"
      aria-hidden={phase === 'exiting'}
    >
      <div className="splash-stage">
        <div className="splash-ring" />
        <div className="splash-logo-assembly">
          <img
            src="/images/logo.png"
            alt=""
            className="splash-slice slice-tl"
            width={156}
            height={156}
          />
          <img
            src="/images/logo.png"
            alt=""
            className="splash-slice slice-tr"
            width={156}
            height={156}
          />
          <img
            src="/images/logo.png"
            alt=""
            className="splash-slice slice-br"
            width={156}
            height={156}
          />
          <img
            src="/images/logo.png"
            alt=""
            className="splash-slice slice-bl"
            width={156}
            height={156}
          />
        </div>
        <div className="splash-wordmark">
          <strong>Masail-e-Pakistan</strong>
          <span>Apna Pakistan saaf rakhein</span>
        </div>
      </div>

      <button
        type="button"
        className="splash-skip"
        onClick={() => setPhase('hidden')}
      >
        Skip
      </button>
    </div>
  );
}
