'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { computeFocusWrapIndex, shouldCloseDialogOnKey } from '@/lib/dialog';

interface AccessibleModalProps {
  open: boolean;
  onClose: () => void;
  labelledBy: string;
  maxWidth?: number;
  children: React.ReactNode;
}

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

export default function AccessibleModal({
  open,
  onClose,
  labelledBy,
  maxWidth = 650,
  children,
}: AccessibleModalProps) {
  const [mounted, setMounted] = useState(false);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open || !mounted) return;

    openerRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const appShell = document.getElementById('app-shell');
    if (appShell) {
      appShell.setAttribute('aria-hidden', 'true');
      (appShell as HTMLElement & { inert?: boolean }).inert = true;
    }

    const focusTimer = requestAnimationFrame(() => {
      const box = boxRef.current;
      if (!box) return;
      const focusables = Array.from(
        box.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
      ).filter((el) => el.getClientRects().length > 0);
      const preferred =
        focusables.find((el) => el.getAttribute('data-autofocus') === 'true') ||
        focusables[0] ||
        box;
      preferred.focus();
    });

    function handleKeyDown(e: KeyboardEvent) {
      if (shouldCloseDialogOnKey(e.key)) {
        e.preventDefault();
        e.stopPropagation();
        onCloseRef.current();
        return;
      }

      if (e.key === 'Tab') {
        const box = boxRef.current;
        if (!box) return;
        const focusables = Array.from(
          box.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
        ).filter((el) => el.getClientRects().length > 0);

        if (focusables.length === 0) {
          e.preventDefault();
          box.focus();
          return;
        }

        const active = document.activeElement as HTMLElement | null;
        const idx = active ? focusables.indexOf(active) : -1;
        const wrapIdx = computeFocusWrapIndex(focusables.length, idx, e.shiftKey);
        if (wrapIdx !== null) {
          e.preventDefault();
          focusables[wrapIdx]?.focus();
        }
      }
    }

    document.addEventListener('keydown', handleKeyDown, true);

    return () => {
      cancelAnimationFrame(focusTimer);
      document.removeEventListener('keydown', handleKeyDown, true);
      document.body.style.overflow = prevOverflow;
      if (appShell) {
        appShell.removeAttribute('aria-hidden');
        (appShell as HTMLElement & { inert?: boolean }).inert = false;
      }
      const prevOpener = openerRef.current;
      if (prevOpener && document.contains(prevOpener)) {
        requestAnimationFrame(() => prevOpener.focus());
      }
    };
  }, [open, mounted]);

  if (!open || !mounted) return null;

  return createPortal(
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        ref={boxRef}
        className="modal-box"
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        tabIndex={-1}
        style={{ width: `min(${maxWidth}px, 100%)` }}
      >
        {children}
      </div>
    </div>,
    document.body
  );
}
