'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { authedFetch } from '@/lib/api';
import { BILLING_ENABLED } from '@/lib/plans';

interface HistoryDay {
  date: string;
  minutes: number;
  sessions: number;
  distractions: number;
}

interface History {
  days: HistoryDay[];
  totalMinutes: number;
  totalSessions: number;
  activeDays: number;
  avgMinutesPerActiveDay: number;
  bestDay: HistoryDay | null;
  currentStreak: number;
  longestStreak: number;
  topDistractions: string[];
}

type Range = 7 | 30 | 90 | 365;

const RANGES: { days: Range; label: string }[] = [
  { days: 7, label: '7 days' },
  { days: 30, label: '30 days' },
  { days: 90, label: '90 days' },
  { days: 365, label: '1 year' },
];
const FREE_RANGE: Range = 7;

function parse(iso: string) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function iso(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function shortDate(s: string) {
  return parse(s).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function hm(total: number) {
  const h = Math.floor(total / 60);
  const m = Math.round(total % 60);
  if (h === 0) return `${m}m`;
  return m ? `${h}h ${m}m` : `${h}h`;
}

type Point = { label: string; tip: string; value: number };

// 7 and 30 days: a bar a day, in minutes. 90 days: weekly, 1 year: monthly, in hours.
function chartPoints(days: HistoryDay[], range: Range): Point[] {
  if (range <= 30) {
    return days.map((d) => ({ label: shortDate(d.date), tip: shortDate(d.date), value: d.minutes }));
  }
  const buckets: { label: string; tip: string; minutes: number }[] = [];
  if (range === 90) {
    // Weeks counted back from today, so the last bar always ends today.
    for (let end = days.length; end > 0; end -= 7) {
      const chunk = days.slice(Math.max(0, end - 7), end);
      buckets.unshift({
        label: shortDate(chunk[0].date),
        tip: `Week of ${shortDate(chunk[0].date)}`,
        minutes: chunk.reduce((s, d) => s + d.minutes, 0),
      });
    }
  } else {
    const byMonth = new Map<string, number>();
    for (const d of days) byMonth.set(d.date.slice(0, 7), (byMonth.get(d.date.slice(0, 7)) ?? 0) + d.minutes);
    for (const [month, minutes] of byMonth) {
      const date = parse(`${month}-01`);
      buckets.push({
        label: date.toLocaleDateString(undefined, { month: 'short' }),
        tip: date.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }),
        minutes,
      });
    }
  }
  return buckets.map((b) => ({ label: b.label, tip: b.tip, value: Math.round((b.minutes / 60) * 10) / 10 }));
}

// Made-up but believable history for the locked preview. Deterministic, so it
// doesn't jump around between renders.
function demoHistory(range: Range): History {
  const today = new Date();
  const days: HistoryDay[] = [];
  for (let i = range - 1; i >= 0; i--) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
    const seed = (d.getDate() * 37 + d.getMonth() * 11) % 100;
    // The last few days are always active so the sample shows a live streak.
    const active = i < 6 || (seed % 7 !== 0 && d.getDay() !== 0);
    // Focus grows toward today, so longer ranges show someone getting better.
    const growth = 0.45 + 0.55 * (1 - i / Math.max(range, 30));
    const minutes = active ? Math.round((35 + ((seed * 13) % 140)) * growth) : 0;
    days.push({ date: iso(d), minutes, sessions: active ? 1 + (seed % 5) : 0, distractions: seed % 9 });
  }
  const active = days.filter((d) => d.minutes > 0);
  const total = active.reduce((s, d) => s + d.minutes, 0);
  let longest = 0;
  let run = 0;
  for (const d of days) {
    run = d.minutes > 0 ? run + 1 : 0;
    longest = Math.max(longest, run);
  }
  let current = 0;
  for (let i = days.length - 1; i >= 0 && days[i].minutes > 0; i--) current++;
  return {
    days,
    totalMinutes: total,
    totalSessions: active.reduce((s, d) => s + d.sessions, 0),
    activeDays: active.length,
    avgMinutesPerActiveDay: active.length ? Math.round(total / active.length) : 0,
    bestDay: active.reduce<HistoryDay | null>((b, d) => (!b || d.minutes > b.minutes ? d : b), null),
    currentStreak: current,
    longestStreak: longest,
    topDistractions: ['youtube.com', 'reddit.com', 'x.com'],
  };
}

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="rounded-md border border-border p-3">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="mt-1 text-xl font-semibold">{value}</div>
      {note && <div className="text-xs text-muted-foreground">{note}</div>}
    </div>
  );
}

function HistoryBody({ data, range }: { data: History; range: Range }) {
  const points = chartPoints(data.days, range);
  const unit = range <= 30 ? 'min' : 'h';
  return (
    <>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Stat label="Total focus" value={hm(data.totalMinutes)} note={`${data.totalSessions} sessions`} />
        <Stat label="Active days" value={`${data.activeDays} of ${data.days.length}`} />
        <Stat label="Average per active day" value={hm(data.avgMinutesPerActiveDay)} />
        <Stat
          label="Current streak"
          value={`${data.currentStreak} ${data.currentStreak === 1 ? 'day' : 'days'}`}
          note={`Longest: ${data.longestStreak}`}
        />
        <Stat
          label="Best day"
          value={data.bestDay ? hm(data.bestDay.minutes) : '-'}
          note={data.bestDay ? shortDate(data.bestDay.date) : undefined}
        />
      </div>

      {data.totalMinutes === 0 ? (
        <div className="flex h-64 items-center justify-center text-sm text-muted-foreground">
          No focus sessions in this period yet.
        </div>
      ) : (
        <ResponsiveContainer width="100%" height={280}>
          <BarChart data={points} margin={{ left: 4, right: 4 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
            <XAxis dataKey="label" stroke="hsl(var(--muted-foreground))" fontSize={12} minTickGap={8} />
            <YAxis
              stroke="hsl(var(--muted-foreground))"
              fontSize={12}
              width={60}
              tickFormatter={(v) => `${v} ${unit}`}
            />
            <Tooltip
              cursor={{ fill: 'hsl(var(--secondary))' }}
              contentStyle={{
                backgroundColor: 'hsl(var(--card))',
                border: '1px solid hsl(var(--border))',
                borderRadius: '0.5rem',
                color: 'hsl(var(--foreground))',
              }}
              labelFormatter={(_, p) => (p?.[0]?.payload as Point | undefined)?.tip ?? ''}
              formatter={(v: number) => [range <= 30 ? hm(v) : `${v} h`, 'Focus']}
            />
            <Bar dataKey="value" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} maxBarSize={56} />
          </BarChart>
        </ResponsiveContainer>
      )}

      {data.topDistractions.length > 0 && (
        <p className="text-sm text-muted-foreground">
          Most blocked in this period: <span className="text-foreground">{data.topDistractions.join(', ')}</span>
        </p>
      )}
    </>
  );
}

/** The Focus history card with sample data, for the landing page. Tabs work. */
export function HistoryShowcase() {
  const [range, setRange] = useState<Range>(30);
  // Built in the browser only: the dates depend on the visitor's "today".
  const [sample, setSample] = useState<History | null>(null);
  useEffect(() => setSample(demoHistory(range)), [range]);
  return (
    <Card className="text-left">
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-4 space-y-0">
        <div>
          <CardTitle className="flex items-center gap-2">
            Focus history
            <span className="rounded-full border border-border px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
              Sample data
            </span>
          </CardTitle>
          <CardDescription className="mt-1.5">How your focus has added up over time</CardDescription>
        </div>
        <div className="flex rounded-full border border-border p-1 text-sm" role="group" aria-label="History range">
          {RANGES.map((r) => (
            <button
              key={r.days}
              type="button"
              aria-pressed={range === r.days}
              onClick={() => setRange(r.days)}
              className={`rounded-full px-3 py-1 font-medium transition-colors ${
                range === r.days ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        {sample ? <HistoryBody data={sample} range={range} /> : <div className="h-[420px]" />}
      </CardContent>
    </Card>
  );
}

/**
 * Focus history. Everyone gets the last 7 days; 30/90/365 days are Pro. Free
 * users see those tabs as a preview with demo data (only when billing is on).
 */
export function HistoryCard({ plan }: { plan: 'free' | 'pro' | null }) {
  const [range, setRange] = useState<Range>(FREE_RANGE);
  const [data, setData] = useState<History | null>(null);
  const [error, setError] = useState(false);

  const pro = plan === 'pro';
  const locked = !pro && range > FREE_RANGE;
  const showTabs = pro || (plan === 'free' && BILLING_ENABLED);

  useEffect(() => {
    if (locked) return;
    let cancelled = false;
    setError(false);
    setData(null);
    authedFetch(`/api/dashboard/history?days=${range}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((json: History) => !cancelled && setData(json))
      .catch(() => !cancelled && setError(true));
    return () => {
      cancelled = true;
    };
  }, [range, locked]);

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-4 space-y-0">
        <div>
          <CardTitle className="flex items-center gap-2">
            Focus history
            {pro && (
              <span className="rounded-full bg-primary px-2 py-0.5 text-[10px] font-semibold text-primary-foreground">
                PRO
              </span>
            )}
          </CardTitle>
          <CardDescription className="mt-1.5">
            {range === FREE_RANGE ? 'Your focus over the last 7 days' : 'How your focus has added up over time'}
          </CardDescription>
        </div>
        {showTabs && (
          <div className="flex rounded-full border border-border p-1 text-sm" role="group" aria-label="History range">
            {RANGES.map((r) => (
              <button
                key={r.days}
                type="button"
                aria-pressed={range === r.days}
                onClick={() => setRange(r.days)}
                className={`flex items-center gap-1 rounded-full px-3 py-1 font-medium transition-colors ${
                  range === r.days ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {r.label}
                {!pro && r.days > FREE_RANGE && (
                  <svg viewBox="0 0 20 20" className="h-3 w-3" aria-label="Pro">
                    <path
                      fill="currentColor"
                      d="M10 2a4 4 0 0 0-4 4v2H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V9a1 1 0 0 0-1-1h-1V6a4 4 0 0 0-4-4Zm-2 6V6a2 2 0 1 1 4 0v2H8Z"
                    />
                  </svg>
                )}
              </button>
            ))}
          </div>
        )}
      </CardHeader>
      <CardContent className="space-y-6">
        {locked ? (
          <div className="relative">
            <div className="pointer-events-none select-none space-y-6 opacity-40" aria-hidden="true">
              <HistoryBody data={demoHistory(range)} range={range} />
            </div>
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-6 text-center">
              <span className="rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-muted-foreground">
                Demo data
              </span>
              <p className="max-w-md rounded-md bg-background/80 px-4 py-3 text-sm">
                See your focus over 30 days, 90 days or a whole year, with streaks, your best day and the sites that
                pull you away most.
              </p>
              <Link
                href="/pricing"
                className="inline-flex h-9 items-center rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
              >
                Unlock with Pro
              </Link>
            </div>
          </div>
        ) : error ? (
          <p className="text-sm text-destructive">Couldn&apos;t load your history. Please try again.</p>
        ) : !data ? (
          <div className="flex h-64 items-center justify-center text-sm text-muted-foreground">Loading...</div>
        ) : (
          <HistoryBody data={data} range={range} />
        )}
      </CardContent>
    </Card>
  );
}
