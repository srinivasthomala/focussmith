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

const RANGES = [
  { days: 30, label: '30 days' },
  { days: 90, label: '90 days' },
  { days: 365, label: '1 year' },
] as const;

function parse(iso: string) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function shortDate(iso: string) {
  return parse(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function hm(total: number) {
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m}m`;
  return m ? `${h}h ${m}m` : `${h}h`;
}

type Point = { label: string; tip: string; value: number };

// 30 days: one bar a day, in minutes. 90 days: weekly, 1 year: monthly, in hours.
function chartPoints(days: HistoryDay[], range: number): Point[] {
  if (range === 30) {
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

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="rounded-md border border-border p-3">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="mt-1 text-xl font-semibold">{value}</div>
      {note && <div className="text-xs text-muted-foreground">{note}</div>}
    </div>
  );
}

/** Pro: focus history over 30/90/365 days. Free: a locked preview (when billing is on). */
export function HistoryCard({ plan }: { plan: 'free' | 'pro' | null }) {
  const [range, setRange] = useState<30 | 90 | 365>(30);
  const [data, setData] = useState<History | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (plan !== 'pro') return;
    let cancelled = false;
    setError(false);
    authedFetch(`/api/dashboard/history?days=${range}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((json: History) => !cancelled && setData(json))
      .catch(() => !cancelled && setError(true));
    return () => {
      cancelled = true;
    };
  }, [plan, range]);

  if (plan === 'free' && BILLING_ENABLED) return <LockedHistory />;
  if (plan !== 'pro') return null;

  const points = data ? chartPoints(data.days, range) : [];
  const unit = range === 30 ? 'min' : 'h';

  return (
    <Card className="mt-8">
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-4 space-y-0">
        <div>
          <CardTitle className="flex items-center gap-2">
            Focus history
            <span className="rounded-full bg-primary px-2 py-0.5 text-[10px] font-semibold text-primary-foreground">PRO</span>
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
        {error && <p className="text-sm text-destructive">Couldn&apos;t load your history. Please try again.</p>}
        {!data && !error && <div className="h-64 text-center text-sm text-muted-foreground">Loading...</div>}
        {data && (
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
                <BarChart data={points}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                  <XAxis dataKey="label" stroke="hsl(var(--muted-foreground))" fontSize={12} minTickGap={8} />
                  <YAxis
                    stroke="hsl(var(--muted-foreground))"
                    fontSize={12}
                    width={40}
                    tickFormatter={(v) => `${v}${unit}`}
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
                    formatter={(v: number) => [range === 30 ? hm(v) : `${v} h`, 'Focus']}
                  />
                  <Bar dataKey="value" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}

            {data.topDistractions.length > 0 && (
              <p className="text-sm text-muted-foreground">
                Most blocked in this period:{' '}
                <span className="text-foreground">{data.topDistractions.join(', ')}</span>
              </p>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

// Decorative bars behind the lock, so Free users can see what they'd get.
const PREVIEW = [3, 5, 2, 6, 4, 7, 5, 8, 4, 6, 9, 7, 5, 8, 10, 6, 7, 9, 8, 11];

function LockedHistory() {
  return (
    <Card className="mt-8">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          Focus history
          <span className="rounded-full bg-primary px-2 py-0.5 text-[10px] font-semibold text-primary-foreground">PRO</span>
        </CardTitle>
        <CardDescription>Go beyond the last 7 days</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="relative h-56 overflow-hidden rounded-md border border-border">
          <div className="absolute inset-x-6 bottom-6 top-10 flex items-end gap-2 opacity-40 blur-[2px]" aria-hidden="true">
            {PREVIEW.map((h, i) => (
              <div key={i} className="flex-1 rounded-t bg-primary" style={{ height: `${h * 9}%` }} />
            ))}
          </div>
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-background/60 px-6 text-center">
            <p className="max-w-md text-sm">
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
      </CardContent>
    </Card>
  );
}
