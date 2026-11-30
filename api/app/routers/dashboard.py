from datetime import date, datetime, timedelta, tzinfo
from collections import Counter

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.activity import resolve_dashboard_date
from app.auth import get_current_user
from app.models import DashboardResponse, HistoryDay, HistoryResponse, LogEntry, WeekData
from app.plans import PRO, get_plan
from app.ai_summary import FALLBACK_MODEL, deterministic_summary_from_logs
from app.database import get_db
from app.db_models import ActivityLog, AISummary, activity_log_to_log_entry
from app.timezones import UTC, day_range_utc, get_user_timezone, local_date, local_today

router = APIRouter()


def _log_date(log: LogEntry, tz: tzinfo = UTC) -> date | None:
    """The log's calendar date in ``tz`` (timestamps are UTC; 'Z' tolerated)."""
    try:
        t = log.timestamp
        if t.endswith("Z"):
            t = t.replace("Z", "+00:00")
        return local_date(datetime.fromisoformat(t), tz)
    except (ValueError, OSError, TypeError):
        return None


def filter_today(logs: list[LogEntry], today: date, tz: tzinfo = UTC) -> list[LogEntry]:
    return [log for log in logs if _log_date(log, tz) == today]


def build_dashboard(
    stored_logs: list[LogEntry],
    today: date,
    ai_summary: str,
    is_today: bool = True,
    tz: tzinfo = UTC,
) -> DashboardResponse:
    """Pure aggregation of a week's logs into the dashboard payload. ``today`` is
    the reference day the metrics center on (see resolve_dashboard_date). Kept
    free of DB access so it can be unit-tested (see tests/test_dashboard.py)."""
    today_logs = filter_today(stored_logs, today, tz)

    today_focus_minutes = sum(
        log.minutesActive for log in today_logs if log.isFocusSession
    )
    today_sessions = sum(1 for log in today_logs if log.url == "session-start")
    distraction_attempts = sum(1 for log in today_logs if log.isDistractionAttempt)

    distracted_domains = [log.domain for log in today_logs if log.isDistractionAttempt]
    top_distractions = [
        domain for domain, _ in Counter(distracted_domains).most_common(2)
    ]

    # Weekly focus minutes, one bucket per day for the last 7 days.
    week_data = []
    for i in range(7):
        target_date = today - timedelta(days=6 - i)
        day_minutes = sum(
            log.minutesActive
            for log in stored_logs
            if log.isFocusSession and _log_date(log, tz) == target_date
        )
        week_data.append(
            WeekData(date=target_date.strftime("%Y-%m-%d"), minutes=int(day_minutes))
        )

    return DashboardResponse(
        todayFocusMinutes=int(today_focus_minutes),
        todaySessions=today_sessions,
        distractionAttempts=distraction_attempts,
        topDistractions=top_distractions,
        aiSummary=ai_summary,
        week=week_data,
        asOf=today.isoformat(),
        isToday=is_today,
    )


def get_real_dashboard_data(db: Session, user_id: str, tz: tzinfo = UTC) -> DashboardResponse:
    """Aggregate the 7-day window ending on the user's reference day (today, or
    their most recent active day if today is empty) for the dashboard. Days are
    the user's local calendar days."""
    reference, is_today = resolve_dashboard_date(db, user_id, tz)
    start, end = day_range_utc(reference - timedelta(days=6), reference, tz)

    # Limit to this user and the 7-day window the chart and metrics need.
    stmt = select(ActivityLog).where(
        ActivityLog.user_id == user_id,
        ActivityLog.occurred_at >= start,
        ActivityLog.occurred_at < end,
    )
    stored_logs = [activity_log_to_log_entry(r) for r in db.scalars(stmt).all()]

    # Live deterministic summary by default; surface a cached summary only if it
    # came from a real Claude call (fallback rows are ignored so the summary
    # always tracks the live headline stats). We never call Claude on load.
    ai_summary = deterministic_summary_from_logs(filter_today(stored_logs, reference, tz))
    cached_summary = db.scalars(
        select(AISummary).where(
            AISummary.user_id == user_id,
            AISummary.summary_date == reference,
        )
    ).first()
    if cached_summary is not None and cached_summary.model != FALLBACK_MODEL:
        ai_summary = cached_summary.summary

    return build_dashboard(stored_logs, reference, ai_summary, is_today, tz)


@router.get("/dashboard", response_model=DashboardResponse)
def get_dashboard(
    user_id: str = Depends(get_current_user),
    db: Session = Depends(get_db),
    tz: tzinfo = Depends(get_user_timezone),
):
    """
    Get dashboard data including today's metrics and weekly chart, scoped to the
    authenticated user.
    """
    return get_real_dashboard_data(db, user_id, tz)


HISTORY_RANGES = (7, 30, 90, 365)
FREE_HISTORY_DAYS = 7


def build_history(rows, first: date, last: date, tz: tzinfo = UTC) -> HistoryResponse:
    """Per-day totals and headline stats for local days ``first``..``last``.

    ``rows`` are (occurred_at, url, domain, minutes_active, is_focus_session,
    is_distraction_attempt) tuples. Pure, so it is unit-tested without a DB.
    """
    n = (last - first).days + 1
    minutes = [0.0] * n
    sessions = [0] * n
    distractions = [0] * n
    domains: Counter[str] = Counter()

    for occurred_at, url, domain, mins, focus, distraction in rows:
        i = (local_date(occurred_at, tz) - first).days
        if not 0 <= i < n:
            continue
        if focus:
            minutes[i] += mins or 0
        if url == "session-start":
            sessions[i] += 1
        if distraction:
            distractions[i] += 1
            domains[domain] += 1

    days = [
        HistoryDay(
            date=(first + timedelta(days=i)).isoformat(),
            minutes=int(minutes[i]),
            sessions=sessions[i],
            distractions=distractions[i],
        )
        for i in range(n)
    ]
    active = [d for d in days if d.minutes > 0]

    longest = run = 0
    for d in days:
        run = run + 1 if d.minutes > 0 else 0
        longest = max(longest, run)

    # Current streak counts back from today; an empty today doesn't break it yet.
    current = 0
    idx = n - 1
    if idx >= 0 and days[idx].minutes == 0:
        idx -= 1
    while idx >= 0 and days[idx].minutes > 0:
        current += 1
        idx -= 1

    total = sum(d.minutes for d in days)
    return HistoryResponse(
        days=days,
        totalMinutes=total,
        totalSessions=sum(d.sessions for d in days),
        activeDays=len(active),
        avgMinutesPerActiveDay=round(total / len(active)) if active else 0,
        bestDay=max(active, key=lambda d: d.minutes) if active else None,
        currentStreak=current,
        longestStreak=longest,
        topDistractions=[d for d, _ in domains.most_common(3)],
    )


@router.get("/dashboard/history", response_model=HistoryResponse)
def get_history(
    days: int = Query(7),
    user_id: str = Depends(get_current_user),
    db: Session = Depends(get_db),
    tz: tzinfo = Depends(get_user_timezone),
):
    """Focus history over 7, 30, 90 or 365 days. 7 days is free; longer is Pro."""
    if days not in HISTORY_RANGES:
        raise HTTPException(status_code=422, detail="days must be 7, 30, 90 or 365.")
    if days > FREE_HISTORY_DAYS and get_plan(db, user_id) != PRO:
        raise HTTPException(status_code=403, detail="Focus history is part of FocusSmith Pro.")

    last = local_today(tz)
    first = last - timedelta(days=days - 1)
    start, end = day_range_utc(first, last, tz)
    # Only the columns the aggregation needs, to keep a year's rows light.
    rows = db.execute(
        select(
            ActivityLog.occurred_at,
            ActivityLog.url,
            ActivityLog.domain,
            ActivityLog.minutes_active,
            ActivityLog.is_focus_session,
            ActivityLog.is_distraction_attempt,
        ).where(
            ActivityLog.user_id == user_id,
            ActivityLog.occurred_at >= start,
            ActivityLog.occurred_at < end,
        )
    ).all()
    return build_history(rows, first, last, tz)
