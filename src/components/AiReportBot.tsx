'use client';

import { useEffect, useRef, useState } from 'react';
import {
  Bot,
  Camera,
  CheckCircle2,
  Mic,
  MicOff,
  PhoneCall,
  Send,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import type { AiAssistantResult, AiExtractedDraft } from '@/lib/aiAssistant';
import { inspectAndCompressImageFile } from '@/lib/image';
import type { PhotoAuthenticityReport } from '@/lib/photoAuthenticity';
import AccessibleModal from './AccessibleModal';

export interface AiPrefillPayload {
  draft: AiExtractedDraft;
  photoData?: string;
  photoAuthenticity?: PhotoAuthenticityReport | null;
}

interface AiReportBotProps {
  currentCity: string;
  currentArea: string;
  onApplyDraft: (payload: AiPrefillPayload) => void;
}

interface ChatMessage {
  id: string;
  sender: 'bot' | 'user';
  text: string;
  draft?: AiExtractedDraft;
  authenticityVerdict?: AiAssistantResult['authenticityVerdict'];
  authenticityNote?: string;
  providerStatus?: AiAssistantResult['providerStatus'];
}

interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export default function AiReportBot({
  currentCity,
  currentArea,
  onApplyDraft,
}: AiReportBotProps) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceLang, setVoiceLang] = useState<'ur-PK' | 'en-PK'>('ur-PK');
  const [voiceError, setVoiceError] = useState('');

  const [photoData, setPhotoData] = useState('');
  const [photoAuth, setPhotoAuth] = useState<PhotoAuthenticityReport | null>(null);
  const [photoError, setPhotoError] = useState('');

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      sender: 'bot',
      text: 'Assalam-o-Alaikum! Main Masail-e-Pakistan AI Assistant hoon. Apna masla Roman Urdu/English mein likhein ya Mic daba kar bolein — saath camera photo lagayein (max 24 ghante purani), main report khud tayyar kar dunga.',
    },
  ]);

  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
    };
  }, []);

  function toggleVoice() {
    setVoiceError('');
    if (listening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      setListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => BrowserSpeechRecognition;
      webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
    };
    const Ctor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Ctor) {
      setVoiceError(
        'Is browser mein live voice recognition available nahi — apna masla neeche type karein.'
      );
      return;
    }

    try {
      const rec = new Ctor();
      rec.lang = voiceLang;
      rec.continuous = false;
      rec.interimResults = false;
      rec.onresult = (e) => {
        const transcript = e.results?.[0]?.[0]?.transcript || '';
        if (transcript.trim()) {
          setInput((prev) => (prev.trim() ? `${prev.trim()} ${transcript.trim()}` : transcript.trim()));
        }
      };
      rec.onerror = () => {
        setVoiceError('Mic permission band hai ya awaaz sunai nahi di — dobara koshish karein.');
        setListening(false);
      };
      rec.onend = () => {
        setListening(false);
      };
      recognitionRef.current = rec;
      setListening(true);
      rec.start();
    } catch {
      setVoiceError('Voice input start nahi ho saka — text mein type karein.');
      setListening(false);
    }
  }

  async function handlePhotoAttach(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoError('');
    try {
      const { dataUrl, authenticity } = await inspectAndCompressImageFile(file);
      setPhotoAuth(authenticity);
      if (!authenticity.allowed) {
        setPhotoData('');
        setPhotoError(authenticity.summary);
        return;
      }
      setPhotoData(dataUrl);
    } catch {
      setPhotoError('Tasveer process nahi ho saki. Doosri fresh camera photo select karein.');
    }
  }

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed && !photoData) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      sender: 'user',
      text: trimmed || 'Photo attached for AI report check',
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setBusy(true);

    try {
      const res = await fetch('/api/ai-assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          currentCity,
          currentArea,
          photo: photoData || undefined,
          authenticitySummary: photoAuth?.summary || undefined,
        }),
      });
      const data = (await res.json()) as AiAssistantResult & { error?: string };
      if (!res.ok || !data.draft) {
        throw new Error(data.error || 'AI Assistant respond nahi kar saka.');
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `b-${Date.now()}`,
          sender: 'bot',
          text: data.reply,
          draft: data.draft,
          authenticityVerdict: data.authenticityVerdict,
          authenticityNote: data.authenticityNote,
          providerStatus: data.providerStatus,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          sender: 'bot',
          text:
            err instanceof Error
              ? err.message
              : 'AI Assistant offline hai — aap seedha "Report karein" button use kar sakte hain.',
        },
      ]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        className="ai-fab"
        onClick={() => setOpen(true)}
        aria-label="Open AI Report Bot (Chat & Voice)"
      >
        <Sparkles size={17} />
        <span>AI Report Bot</span>
      </button>

      <AccessibleModal open={open} onClose={() => setOpen(false)} labelledBy="ai-bot-title">
        <div className="modal-head">
          <div>
            <p className="kicker">Gemini Civic Assistant · Chat &amp; Voice</p>
            <h2 id="ai-bot-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Bot size={20} color="var(--green)" /> AI Report Bot
            </h2>
          </div>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setOpen(false)}
            aria-label="Close AI Report Bot"
          >
            <X size={16} />
          </button>
        </div>

        <div className="ai-chat-feed" aria-live="polite">
          {messages.map((m) => (
            <div key={m.id} className={`ai-bubble ${m.sender === 'user' ? 'user' : 'bot'}`}>
              <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.45 }}>{m.text}</p>

              {m.authenticityNote && (
                <div
                  style={{
                    marginTop: 6,
                    fontSize: 12,
                    color:
                      m.authenticityVerdict === 'Suspected stock/AI/screenshot'
                        ? 'var(--red)'
                        : 'var(--muted)',
                  }}
                >
                  <strong>Photo check ({m.authenticityVerdict || 'Advisory'}):</strong>{' '}
                  {m.authenticityNote}
                </div>
              )}

              {m.draft && (
                <div className="ai-draft-card">
                  <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--green)' }}>
                    Extracted Report Draft ({m.draft.type})
                  </div>
                  <div style={{ fontSize: 13, marginTop: 4 }}>
                    <strong>{m.draft.title}</strong>
                    <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                      {m.draft.area}, {m.draft.city}
                      {m.draft.landmark ? ` · ${m.draft.landmark}` : ''}
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
                    {m.draft.isEmergency && (
                      <a
                        href={m.draft.type === 'Fire incident' ? 'tel:16' : 'tel:1122'}
                        className="btn btn-emergency btn-sm"
                        style={{ textDecoration: 'none' }}
                      >
                        <PhoneCall size={14} /> Call{' '}
                        {m.draft.type === 'Fire incident' ? '16 (Fire)' : '1122 (Ambulance)'}
                      </a>
                    )}
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => {
                        onApplyDraft({
                          draft: m.draft!,
                          photoData: photoData || undefined,
                          photoAuthenticity: photoAuth,
                        });
                        setOpen(false);
                      }}
                    >
                      <CheckCircle2 size={14} /> Form mein bharein →
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>

        {photoAuth && (
          <div
            className={`banner ${
              !photoAuth.allowed
                ? 'banner-red'
                : photoAuth.freshness === 'fresh'
                  ? 'banner-green'
                  : 'banner-amber'
            }`}
            style={{ marginTop: 10, marginBottom: 8, fontSize: 12.5 }}
          >
            {!photoAuth.allowed && (
              <ShieldAlert size={14} style={{ verticalAlign: 'text-bottom', marginRight: 5 }} />
            )}
            {photoAuth.summary}
          </div>
        )}

        {photoError && !photoAuth && (
          <div className="field-error" role="alert">
            {photoError}
          </div>
        )}

        {voiceError && (
          <div className="field-error" role="alert" style={{ marginTop: 6 }}>
            {voiceError}
          </div>
        )}

        <form onSubmit={handleSend} style={{ marginTop: 10, display: 'grid', gap: 8 }}>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              type="button"
              className={`btn btn-sm ${listening ? 'btn-emergency' : ''}`}
              onClick={toggleVoice}
            >
              {listening ? <MicOff size={14} /> : <Mic size={14} />}
              {listening ? 'Sun raha hoon... (Stop)' : 'Bol kar batayein'}
            </button>

            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setVoiceLang((l) => (l === 'ur-PK' ? 'en-PK' : 'ur-PK'))}
              title="Voice language"
            >
              {voiceLang === 'ur-PK' ? 'Urdu / Hinglish' : 'English (PK)'}
            </button>

            <label className="btn btn-sm" style={{ cursor: 'pointer' }}>
              <Camera size={14} /> {photoData ? 'Photo attached ✓' : 'Camera / Photo'}
              <input
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handlePhotoAttach}
                style={{ display: 'none' }}
              />
            </label>
          </div>

          <div style={{ display: 'flex', gap: 8 }}>
            <input
              data-autofocus="true"
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Maslan: Gulshan Block 13 masjid ke bahar kachre ka dher hai..."
              style={{
                flex: 1,
                minWidth: 0,
                padding: '10px 12px',
                borderRadius: 12,
                border: '1px solid var(--line-strong)',
                background: 'var(--surface-subtle)',
                color: 'var(--ink)',
                fontSize: 13.5,
              }}
            />
            <button type="submit" className="btn btn-primary" disabled={busy}>
              <Send size={15} /> {busy ? '...' : 'Send'}
            </button>
          </div>
        </form>
      </AccessibleModal>
    </>
  );
}
