#!/usr/bin/env python3
"""Seed a FocusSmith account with realistic focus activity (a year by default)
for demo videos and screenshots. Posts backdated logs to the live API using an account's API key
(the same ingest path the extension uses), so no DB access is needed.

Usage:
    python scripts/seed_demo_data.py [--days 365] [--skip-dates 2026-11-01:2026-11-07] [--dry-run]

It asks for the API key with a hidden prompt (or reads FOCUSSMITH_API_KEY),
so the key never appears on screen or in shell history.

Get an API key from the web app: Settings -> API Keys -> Generate key.
Days that already have focus time on the account are left alone, so running it
twice doesn't double anything. The API only shows a Free account its last 7 days,
so pass --skip-dates for older days you seeded before.
"""

from __future__ import annotations

import argparse
import getpass
import os
import json
import random
import urllib.error
import urllib.request
from datetime import date, datetime, time, timedelta, timezone

DEFAULT_BASE_URL = "https://api.focussmith.com"
DISTRACTORS = ["youtube.com", "x.com", "reddit.com", "instagram.com"]
BLOCKLIST = ["youtube.com", "x.com", "reddit.com", "instagram.com", "netflix.com"]

def _iso(dt: datetime) -> str:
    return dt.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


def _session_lengths(total: int, n: int) -> list[int]:
    """Split `total` minutes into `n` sessions of at least 15 min each."""
    lengths = []
    remaining = total
    for s in range(n):
        left = n - s
        if left == 1:
            lengths.append(max(15, remaining))
        else:
            hi = remaining - 15 * (left - 1)
            chunk = max(15, min(hi, remaining // left + random.randint(-10, 10)))
            lengths.append(chunk)
            remaining -= chunk
    return lengths


def daily_targets(today, days: int) -> list[tuple]:
    """(day, minutes) oldest -> today. Starts light and grows, with lighter
    weekends, a few days off, and an unbroken streak over the last two weeks."""
    out = []
    for i in range(days):
        day = today - timedelta(days=days - 1 - i)
        age = days - 1 - i  # 0 = today
        progress = i / max(days - 1, 1)  # 0 -> 1 over the period
        recent_streak = age < 14
        skip_chance = 0.0 if recent_streak else 0.35 - 0.25 * progress
        if day.weekday() >= 5 and not recent_streak:
            skip_chance += 0.25
        if random.random() < skip_chance:
            continue
        base = 45 + 85 * progress  # ~45 min a day a year ago, ~130 now
        if day.weekday() >= 5:
            base *= 0.55
        minutes = int(max(25, min(185, random.gauss(base, 28))))
        out.append((day, minutes))
    return out


def build_logs(now: datetime, days: int, skip: set) -> list[dict]:
    logs: list[dict] = []
    today = now.date()

    for day, target in daily_targets(today, days):
        if day in skip:
            continue
        is_today = day == today
        n = max(1, min(4, round(target / 40) + random.randint(-1, 1)))
        lengths = _session_lengths(target, n)

        for idx, length in enumerate(lengths):
            # Sessions at local working hours (09:00, 11:00, 14:00, 16:00).
            start = datetime.combine(
                day,
                time(hour=(9, 11, 14, 16, 18)[idx], minute=random.randint(0, 40)),
                tzinfo=now.tzinfo,
            )
            end = start + timedelta(minutes=length)
            # Never place today's activity in the future.
            if is_today and end > now:
                end = now - timedelta(minutes=random.randint(2, 20))
                start = end - timedelta(minutes=length)
                if start < datetime.combine(day, time.min, tzinfo=now.tzinfo):
                    continue  # session wouldn't fit before "now"; skip it

            logs.append(_marker(start, "session-start"))
            # Blocked distractions: youtube.com most often, so the coach has
            # a clear "top distraction" to talk about.
            for _ in range(random.choice((0, 1, 1, 2, 3))):
                when = start + timedelta(minutes=random.randint(1, max(1, length - 1)))
                domain = random.choices(DISTRACTORS, weights=(5, 3, 2, 1))[0]
                logs.append({
                    "timestamp": _iso(when),
                    "url": f"https://{domain}/",
                    "domain": domain,
                    "minutesActive": 0,
                    "isFocusSession": True,
                    "isDistractionAttempt": True,
                })
            logs.append({
                "timestamp": _iso(end),
                "url": "session-end",
                "domain": "system",
                "minutesActive": float(length),
                "isFocusSession": True,
                "isDistractionAttempt": False,
            })
    return logs


def _marker(dt: datetime, url: str) -> dict:
    return {
        "timestamp": _iso(dt),
        "url": url,
        "domain": "system",
        "minutesActive": 0,
        "isFocusSession": True,
        "isDistractionAttempt": False,
    }


def summarize(logs: list[dict]) -> None:
    by_day: dict[str, dict] = {}
    for log in logs:
        day = log["timestamp"][:10]
        d = by_day.setdefault(day, {"minutes": 0.0, "sessions": 0, "distractions": 0})
        d["minutes"] += log["minutesActive"] if log["isFocusSession"] else 0
        if log["url"] == "session-start":
            d["sessions"] += 1
        if log["isDistractionAttempt"]:
            d["distractions"] += 1
    days = sorted(by_day)
    total = sum(d["minutes"] for d in by_day.values())
    print(f"{len(days)} active days, {int(total // 60)}h focus, "
          f"{sum(d['sessions'] for d in by_day.values())} sessions")
    print(f"{'date':<12}{'minutes':>9}{'sessions':>10}{'distractions':>14}   (last 14 active days)")
    for day in days[-14:]:
        d = by_day[day]
        print(f"{day:<12}{int(d['minutes']):>9}{d['sessions']:>10}{d['distractions']:>14}")


def set_blocklist(base_url: str, api_key: str) -> None:
    body = json.dumps({"blocklist": BLOCKLIST, "blockingMode": "focus-only"}).encode("utf-8")
    req = urllib.request.Request(
        f"{base_url.rstrip('/')}/settings",
        data=body,
        headers={"Content-Type": "application/json", "Authorization": f"Bearer {api_key}"},
        method="PUT",
    )
    with urllib.request.urlopen(req) as resp:
        resp.read()
    print("Blocked sites set:", ", ".join(BLOCKLIST))


def _request(base_url: str, api_key: str, method: str, path: str, payload=None):
    req = urllib.request.Request(
        f"{base_url.rstrip('/')}{path}",
        data=None if payload is None else json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json", "Authorization": f"Bearer {api_key}"},
        method=method,
    )
    with urllib.request.urlopen(req) as resp:
        return json.loads(resp.read().decode("utf-8") or "null")


def days_with_activity(base_url: str, api_key: str) -> set:
    """Dates the account already has focus time on, as far back as its plan shows."""
    for span in (365, 90, 30, 7):
        try:
            data = _request(base_url, api_key, "GET", f"/dashboard/history?days={span}")
        except urllib.error.HTTPError as e:
            if e.code == 403:
                continue
            raise
        print(f"Checked the last {span} days for existing activity.")
        return {date.fromisoformat(d["date"]) for d in data["days"] if d["minutes"] > 0}
    return set()


def post_logs(base_url: str, api_key: str, logs: list[dict]) -> None:
    for i in range(0, len(logs), 1000):
        result = _request(base_url, api_key, "POST", "/logs", {"logs": logs[i:i + 1000]})
        print("Server response:", result)


def _parse_skip(spec: str | None) -> set:
    if not spec:
        return set()
    a, _, b = spec.partition(":")
    first, last = date.fromisoformat(a), date.fromisoformat(b or a)
    return {first + timedelta(days=k) for k in range((last - first).days + 1)}


def main() -> None:
    parser = argparse.ArgumentParser(description="Seed FocusSmith with demo activity.")
    parser.add_argument("--base-url", default=DEFAULT_BASE_URL)
    parser.add_argument("--days", type=int, default=365, help="How far back to seed.")
    parser.add_argument("--skip-dates", help="FROM:TO (YYYY-MM-DD) to leave alone, e.g. an older seed.")
    parser.add_argument("--dry-run", action="store_true", help="Print the plan; don't post.")
    parser.add_argument("--seed", type=int, default=7, help="RNG seed for reproducibility.")
    args = parser.parse_args()

    random.seed(args.seed)
    now = datetime.now().astimezone()  # local time zone
    skip = _parse_skip(args.skip_dates)

    if args.dry_run:
        logs = build_logs(now, args.days, skip)
        print(f"Generated {len(logs)} log entries over {args.days} days:\n")
        summarize(logs)
        print("\n(dry run: nothing posted)")
        return
    api_key = os.environ.get("FOCUSSMITH_API_KEY") or getpass.getpass("\nPaste the demo account's API key (hidden): ")
    api_key = api_key.strip()
    if not api_key.startswith(("fs_", "ff_")):
        raise SystemExit("That isn't a FocusSmith key (they start with fs_).")
    print()
    existing = days_with_activity(args.base_url, api_key)
    if existing:
        print(f"Leaving {len(existing)} days that already have activity alone.")
    logs = build_logs(now, args.days, skip | existing)
    print(f"Generated {len(logs)} log entries over {args.days} days:\n")
    summarize(logs)
    print()
    set_blocklist(args.base_url, api_key)
    post_logs(args.base_url, api_key, logs)


if __name__ == "__main__":
    main()
