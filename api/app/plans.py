"""Free and Pro plans: who is on which, and what each plan allows.

Every limit lives here, read from settings, so the routers never hard-code a
number and changing a limit is an env var, not a deploy.
"""
from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

from sqlalchemy.orm import Session

from app.config import get_settings
from app.db_models import Subscription

FREE = "free"
PRO = "pro"

# Statuses that keep Pro on. past_due is the provider still retrying a failed
# renewal, so the user keeps access while that runs.
_ACTIVE_STATUSES = ("active", "past_due")
# A renewal webhook can land a little after the period ends; don't drop the
# user to Free in that gap.
RENEWAL_GRACE = timedelta(days=2)


@dataclass(frozen=True)
class PlanLimits:
    coach_daily: int
    coach_monthly: int | None  # None means no monthly cap
    summary_daily: int


def limits_for(plan: str) -> PlanLimits:
    s = get_settings()
    if plan == PRO:
        return PlanLimits(
            coach_daily=s.agent_daily_limit_pro,
            coach_monthly=s.agent_monthly_limit_pro,
            summary_daily=s.summary_daily_limit_pro,
        )
    return PlanLimits(
        coach_daily=s.agent_daily_limit_per_user,
        coach_monthly=None,
        summary_daily=s.summary_daily_limit_free,
    )


def _aware(dt: datetime | None) -> datetime | None:
    if dt is not None and dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)  # SQLite returns naive datetimes
    return dt


def is_pro(sub: Subscription | None, now: datetime | None = None) -> bool:
    if sub is None:
        return False
    now = now or datetime.now(timezone.utc)
    end = _aware(sub.current_period_end)
    if sub.status in _ACTIVE_STATUSES:
        return end is None or now < end + RENEWAL_GRACE
    if sub.status == "cancelled":
        # Some providers (Dodo included) mark a subscription "cancelled" the
        # moment the customer cancels. The Terms promise Pro until the end of
        # the period already paid for, so honour that date.
        return end is not None and now < end
    return False


def get_plan(db: Session, user_id: str) -> str:
    return PRO if is_pro(db.get(Subscription, user_id)) else FREE
