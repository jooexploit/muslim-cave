'use client';

import { usePathname } from 'next/navigation';
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { feedbackKinds } from '@muslim-cave/types';
import { listenerContext, offerSupport, record, reportError, sharingEnabled } from '@/services/insights';
import { useAudioPlayer } from '@/contexts/AudioPlayerContext';

export function Diagnostics() {
  const path = usePathname();
  const last = useRef('');
  useEffect(() => {
    if (last.current !== path) record('page_view');
    last.current = path;
  }, [path]);
  useEffect(() => {
    const error = (e: ErrorEvent) => {
      if (e.target instanceof HTMLImageElement) record('image_error');
      else if (e instanceof ErrorEvent) reportError('script_error', e.error);
    };
    const rejection = (e: PromiseRejectionEvent) => {
      // Aborted requests are expected during route changes and React strict-mode
      // effect cleanup; they are not actionable application errors.
      if (e.reason?.name === 'AbortError') return;
      reportError('promise_error', e.reason);
    };
    window.addEventListener('error', error, true);
    window.addEventListener('unhandledrejection', rejection);
    return () => {
      window.removeEventListener('error', error, true);
      window.removeEventListener('unhandledrejection', rejection);
    };
  }, []);
  return null;
}

const SupportContext = createContext<{ link: React.ReactNode; banner: React.ReactNode }>({
  link: null,
  banner: null,
});

export function SupportLink() {
  return useContext(SupportContext).link;
}
export function ListenerNotice() {
  return useContext(SupportContext).banner;
}

export function ListenerProvider({ children }: { children: React.ReactNode }) {
  const [url, setUrl] = useState('');
  const [offer, setOffer] = useState(false);
  const [offline, setOffline] = useState(false);
  const { isPlaying, error } = useAudioPlayer();

  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    update();
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    let active = true;
    void fetch('/api/insights/config', {
      referrerPolicy: 'no-referrer',
      credentials: 'omit',
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data?.donationUrl?.startsWith('https://')) setUrl(data.donationUrl);
      })
      .catch(() => {});
    return () => {
      active = false;
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);

  useEffect(() => {
    if (!url || offline || error) return;
    const milestone = () => {
      if (document.hidden || document.querySelector('dialog[open]')) return;
      try {
        if (offerSupport(Date.now(), localStorage, sessionStorage)) {
          setOffer(true);
        }
      } catch {
        /* Skip when the cooldown cannot be stored. */
      }
    };
    window.addEventListener('mc:milestone', milestone);
    return () => window.removeEventListener('mc:milestone', milestone);
  }, [url, offline, error]);

  const visible = offer && !isPlaying && !offline && !error;
  const shown = useRef(false);
  useEffect(() => {
    if (visible && !shown.current) {
      shown.current = true;
      record('prompt_shown');
    }
    if (shown.current && !visible) setOffer(false);
  }, [visible]);

  const donate = url && (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex min-h-11 items-center font-semibold text-amber-200 underline underline-offset-4"
      onClick={() => {
        setOffer(false);
        try {
          localStorage.setItem('mc_support_after', String(Date.now() + 30 * 86400000));
        } catch {}
        record('donate_clicked');
      }}
    >
      Donate
    </a>
  );
  const banner = offline ? (
    <div role="status" className="bg-neutral-800 text-center py-2 text-xs sm:text-sm px-3">
      You’re offline — your <a href="/library?tab=offline" className="text-brand-green underline underline-offset-2 font-semibold">Saved Offline</a> songs &amp; cached pages still work.
    </div>
  ) : (
    visible && (
      <aside className="flex items-center justify-center gap-3 bg-[#243b35] text-sm">
        <span>Support Muslim Cave</span>
        {donate}
        <button
          aria-label="Dismiss donation suggestion"
          className="size-11 text-xl"
          onClick={() => {
            setOffer(false);
            record('prompt_dismissed');
          }}
        >
          ×
        </button>
      </aside>
    )
  );
  return <SupportContext.Provider value={{ link: donate, banner }}>{children}</SupportContext.Provider>;
}

export function ListenerTools() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [sharing, setSharing] = useState(false);
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error' | 'limited'>('idle');
  const { link: donate } = useContext(SupportContext);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    if (!String(data.get('message')).trim()) return setStatus('error');
    setStatus('sending');
    try {
      const res = await fetch('/api/insights/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        referrerPolicy: 'no-referrer',
        credentials: 'omit',
        signal: AbortSignal.timeout(12000),
        body: JSON.stringify({
          ...listenerContext(),
          kind: data.get('kind'),
          message: data.get('message'),
        }),
      });
      if (res.status === 429) return setStatus('limited');
      if (!res.ok || !(await res.json()).success) throw new Error();
      form.reset();
      setStatus('sent');
    } catch {
      setStatus('error');
    }
  }

  return (
    <>
      <div className="flex items-center gap-3 text-sm">
        <button
          className="inline-flex min-h-11 min-w-11 justify-center items-center gap-1.5 text-neutral-200"
          onClick={() => {
            setSharing(sharingEnabled());
            if (status === 'sent') setStatus('idle');
            dialog.current?.showModal();
          }}
        >
          <svg
            aria-hidden="true"
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          >
            <path d="M5 4h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-9l-6 4v-4a2 2 0 0 1-1-2V6a2 2 0 0 1 2-2Z" />
            <path d="M7 9h10M7 13h6" />
          </svg>
          <span className="max-[365px]:sr-only">Feedback</span>
        </button>
      </div>

      <dialog
        ref={dialog}
        aria-labelledby="feedback-heading"
        className="m-auto w-[min(94vw,28rem)] max-h-[90dvh] rounded-2xl bg-[#191d1c] p-5 text-white backdrop:bg-black/70"
      >
        <div className="flex items-center justify-between">
          <h2 id="feedback-heading" className="text-xl font-bold">
            Send feedback
          </h2>
          <button
            className="size-11 text-2xl"
            aria-label="Close feedback"
            onClick={() => dialog.current?.close()}
          >
            ×
          </button>
        </div>
        {status === 'sent' ? (
          <p role="status" className="py-5 text-emerald-300">
            Thank you. Your feedback reached the team.
          </p>
        ) : (
          <form onSubmit={submit} className="space-y-3">
            <label className="block text-sm">
              Feedback type
              <select name="kind" className="mt-1 block w-full rounded-lg bg-black/50 p-3">
                {feedbackKinds.map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </label>
            <label className="block text-sm">
              What happened, or what would you change?
              <textarea
                dir="auto"
                name="message"
                required
                maxLength={1500}
                rows={4}
                className="mt-1 block w-full rounded-lg bg-black/50 p-3"
              />
            </label>
            <p className="text-xs text-neutral-300">
              Includes the current section and screen size category. Please leave out personal details
              and invite codes.
            </p>
            {status === 'error' && (
              <p role="alert">Couldn’t send. Check your message and connection, then retry.</p>
            )}
            {status === 'limited' && (
              <p role="alert">Please wait 10 minutes before sending more feedback.</p>
            )}
            <button
              disabled={status === 'sending'}
              className="min-h-12 w-full rounded-xl bg-brand-green font-bold text-black disabled:opacity-60"
            >
              {status === 'sending' ? 'Sending…' : 'Send feedback'}
            </button>
          </form>
        )}
        <label className="mt-4 flex gap-3 border-t border-white/10 pt-4 text-sm">
          <input
            type="checkbox"
            className="size-5 shrink-0 accent-emerald-400"
            checked={sharing}
            onChange={(e) => {
              try {
                localStorage.setItem('mc_share_stats', e.target.checked ? 'on' : 'off');
              } catch {}
              setSharing(sharingEnabled());
            }}
          />
          <span>
            Share usage counts and diagnostics
            <small className="block text-neutral-400 mt-1">
              We keep events, error codes and feedback for 30 days. Browser privacy settings take
              priority.
            </small>
          </span>
        </label>
        {donate && (
          <div className="mt-3 flex items-center justify-between text-sm">
            Support Muslim Cave {donate}
          </div>
        )}
      </dialog>
    </>
  );
}
