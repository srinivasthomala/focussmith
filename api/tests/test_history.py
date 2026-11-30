"""Pro focus history: aggregation, streaks, and the Pro-only gate."""
from datetime import date, datetime, timedelta, timezone

from app.db_models import ActivityLog, Subscription
from app.routers.dashboard import build_history
from app.timezones import UTC
from tests.conftest import TEST_USER

FIRST = date(2026, 6, 1)
LAST = date(2026, 6, 30)


def row(day: date, hour=10, url="session-end", domain="x.com", mins=0.0, focus=True, distraction=False):
    at = datetime(day.year, day.month, day.day, hour, tzinfo=timezone.utc)
    return (at, url, domain, mins, focus, distraction)


def test_empty_range_has_a_row_per_day_and_zero_stats():
    h = build_history([], FIRST, LAST, UTC)
    assert len(h.days) == 30
    assert h.totalMinutes == 0 and h.activeDays == 0 and h.bestDay is None
    assert h.currentStreak == 0 and h.longestStreak == 0


def test_totals_best_day_and_distractions():
    rows = [
        row(date(2026, 6, 10), url="session-start"),
        row(date(2026, 6, 10), mins=30),
        row(date(2026, 6, 11), mins=50),
        row(date(2026, 6, 11), domain="youtube.com", focus=False, distraction=True),
        row(date(2026, 6, 11), domain="youtube.com", focus=False, distraction=True),
        row(date(2026, 6, 12), domain="reddit.com", focus=False, distraction=True),
        row(date(2026, 5, 31), mins=999),  # outside the range
    ]
    h = build_history(rows, FIRST, LAST, UTC)
    assert h.totalMinutes == 80
    assert h.totalSessions == 1
    assert h.activeDays == 2 and h.avgMinutesPerActiveDay == 40
    assert h.bestDay.date == "2026-06-11" and h.bestDay.minutes == 50
    assert h.topDistractions == ["youtube.com", "reddit.com"]


def test_streaks_and_an_empty_today_does_not_break_the_current_one():
    days = [date(2026, 6, d) for d in (2, 3, 4, 5, 20, 27, 28, 29)]  # nothing on the 30th
    h = build_history([row(d, mins=10) for d in days], FIRST, LAST, UTC)
    assert h.longestStreak == 4
    assert h.currentStreak == 3


def _seed(db_session, pro: bool):
    now = datetime.now(timezone.utc)
    db_session.add(ActivityLog(
        user_id=TEST_USER, occurred_at=now - timedelta(days=40), url="session-end",
        domain="x.com", minutes_active=25, is_focus_session=True, is_distraction_attempt=False,
    ))
    if pro:
        db_session.add(Subscription(
            user_id=TEST_USER, provider="dodo", status="active", interval="month",
            current_period_end=now + timedelta(days=20),
        ))
    db_session.commit()


def test_free_gets_7_days_and_longer_ranges_are_pro_only(client, db_session):
    _seed(db_session, pro=False)
    r = client.get("/dashboard/history?days=7")
    assert r.status_code == 200 and len(r.json()["days"]) == 7
    assert client.get("/dashboard/history?days=30").status_code == 403
    assert client.get("/dashboard/history?days=90").status_code == 403


def test_pro_sees_older_days_and_ranges_are_validated(client, db_session):
    _seed(db_session, pro=True)
    assert client.get("/dashboard/history?days=30").json()["totalMinutes"] == 0
    h = client.get("/dashboard/history?days=90").json()
    assert len(h["days"]) == 90 and h["totalMinutes"] == 25
    assert client.get("/dashboard/history?days=14").status_code == 422
