'use client';

import { useEffect, useState } from 'react';
import type { ListenerSummary } from '@muslim-cave/types';

const control =
  'rounded-lg border border-white/20 bg-neutral-900 px-3 min-h-11 text-sm disabled:opacity-50 hover:border-white/40';

async function patch(path: string, body: object) {
  const res = await fetch('/api/admin/insights/' + path, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.message || 'Could not save changes.');
  return json;
}

function Breakdown({ title, counts }: { title: string; counts: Record<string, number> }) {
  const rows = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  return (
    <section className="space-y-3">
      <h2 className="font-semibold">{title}</h2>
      {!rows.length && <p className="text-neutral-400">No activity yet.</p>}
      {rows.map(([label, count]) => (
        <div key={label}>
          <div className="flex justify-between text-sm capitalize">
            <span>{label.replaceAll('_', ' ')}</span>
            <span>{count}</span>
          </div>
          <div className="mt-1 h-1 bg-white/10">
            <div className="h-full bg-emerald-400" style={{ width: (count / rows[0][1]) * 100 + '%' }} />
          </div>
        </div>
      ))}
    </section>
  );
}

function DonationSettings({ initial }: { initial: string }) {
  const [url, setUrl] = useState(initial);
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  return (
    <form
      className="space-y-2 border-t border-white/15 pt-5"
      onSubmit={async (e) => {
        e.preventDefault();
        setSaving(true);
        try {
          const result = await patch('donation', { donationUrl: url.trim() });
          setUrl(result.donationUrl);
          setNotice(result.donationUrl ? 'Donation link saved.' : 'Donations disabled.');
        } catch (err) {
          setNotice(err instanceof Error ? err.message : 'Save failed.');
        } finally {
          setSaving(false);
        }
      }}
    >
      <label htmlFor="donation" className="font-semibold">
        Donation page
      </label>
      <p className="text-sm text-neutral-400">
        Use your payment provider’s public HTTPS link. Clear and save to hide donations. Clicks count
        visits to the link, not payments.
      </p>
      <div className="flex flex-wrap gap-2">
        <input
          type="url"
          id="donation"
          placeholder="https://"
          dir="ltr"
          maxLength={1024}
          disabled={saving}
          value={url}
          onChange={(e) => {
            setUrl(e.target.value);
            setNotice('');
          }}
          className={control + ' min-w-0 flex-1'}
        />
        <button className={control} disabled={saving}>
          {saving ? 'Saving…' : 'Save link'}
        </button>
      </div>
      <p role="status" className="text-sm text-amber-200">
        {notice}
      </p>
    </form>
  );
}

export default function ListenerInsights() {
  const [data, setData] = useState<ListenerSummary>();
  const [days, setDays] = useState('7');
  const [status, setStatus] = useState('all');
  const [offset, setOffset] = useState(0);
  const [revision, refresh] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    setBusy(true);
    setError('');
    fetch('/api/admin/insights?' + new URLSearchParams({ days, status, offset: String(offset) }), {
      cache: 'no-store',
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) throw new Error();
        const next: ListenerSummary = await res.json();
        if (!controller.signal.aborted) {
          if (offset && !next.reports.length) setOffset(Math.max(0, offset - 15));
          else setData(next);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setError('Could not refresh insights. Please try again.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setBusy(false);
      });
    return () => controller.abort();
  }, [days, status, offset, revision]);

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-12">
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="me-auto text-2xl font-bold">Listener insights</h1>
        <select
          className={control}
          aria-label="Time range"
          value={days}
          onChange={(e) => {
            setDays(e.target.value);
            setOffset(0);
          }}
        >
          <option value="1">Last 24 hours</option>
          <option value="7">Last 7 days</option>
          <option value="30">Last 30 days</option>
        </select>
        <button className={control} disabled={busy} onClick={() => refresh((v) => v + 1)}>
          {busy ? 'Loading…' : 'Refresh'}
        </button>
      </header>
      {error && (
        <p role="alert" className="text-red-300">
          {error}
        </p>
      )}
      {data && (
        <>
          <section>
            <div className="flex items-center justify-between gap-2 border-b border-white/15 pb-3">
              <h2 className="font-semibold">Feedback ({data.reportCount})</h2>
              <select
                className={control}
                aria-label="Feedback status"
                value={status}
                onChange={(e) => {
                  setOffset(0);
                  setStatus(e.target.value);
                }}
              >
                <option value="all">All reports</option>
                <option value="open">Open</option>
                <option value="resolved">Resolved</option>
              </select>
            </div>
            {!data.reportCount && <p className="py-4 text-neutral-400">No feedback in this view.</p>}
            {data.reports.map((item) => (
              <article key={item.id} className="flex items-start gap-3 border-b border-white/10 py-4">
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-neutral-400">
                    <strong className="text-emerald-300">{item.kind}</strong> · {item.page} ·{' '}
                    {item.device} · {new Date(item.createdAt).toLocaleString()}
                  </p>
                  <p dir="auto" className="mt-2 whitespace-pre-wrap break-words">
                    {item.message}
                  </p>
                </div>
                <button
                  className={control}
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      await patch('feedback/' + item.id, { resolved: !item.resolved });
                      refresh((v) => v + 1);
                    } catch {
                      setBusy(false);
                      setError('Could not change the report status.');
                    }
                  }}
                >
                  {item.resolved ? 'Reopen' : 'Resolve'}
                </button>
              </article>
            ))}
            {data.reportCount > 15 && (
              <div className="mt-3 flex justify-between">
                <button
                  className={control}
                  disabled={!offset || busy}
                  onClick={() => setOffset(offset - 15)}
                >
                  Previous
                </button>
                <button
                  className={control}
                  disabled={offset + 15 >= data.reportCount || busy}
                  onClick={() => setOffset(offset + 15)}
                >
                  Next
                </button>
              </div>
            )}
          </section>
          <section className="space-y-2">
            <h2 className="font-semibold">Diagnostics</h2>
            <p className="text-sm text-neutral-400">
              Up to 50 recent groups. Repeats within one minute are suppressed on each device.
            </p>
            {!data.errors.length && <p>No errors reported.</p>}
            {data.errors.map((row) => (
              <div
                key={JSON.stringify(row)}
                className="flex gap-3 border-b border-white/10 py-2 text-sm"
              >
                <strong className="text-amber-300">{row.count}×</strong>
                <div className="min-w-0 break-words">
                  {row.event.replaceAll('_', ' ')} · {row.page} · {row.device}
                  <div className="font-mono text-xs text-neutral-300">{row.detail}</div>
                  <span className="text-xs text-neutral-400">
                    {new Date(row.lastSeen).toLocaleString()}
                  </span>
                </div>
              </div>
            ))}
          </section>
          <p className="text-sm text-neutral-400">
            Counts reflect reported events. A listener can contribute several views. Reports and events
            are removed after 30 days.
          </p>
          <div className="grid gap-7 md:grid-cols-3">
            <Breakdown title="Activity" counts={data.totals} />
            <Breakdown title="Views by section" counts={data.views} />
            <Breakdown title="Views by screen size" counts={data.devices} />
          </div>
          <DonationSettings initial={data.donationUrl} />
        </>
      )}
    </div>
  );
}
