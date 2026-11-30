"""Plans and payments: what plan you're on, upgrading, managing, and the
provider webhook that keeps subscriptions in sync.

The provider (Dodo today) is only reached through app.billing.get_provider(),
so switching to Paddle or Stripe doesn't change anything in this file.
"""
from __future__ import annotations

import logging
from datetime import datetime, timezone, tzinfo
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.auth import get_current_user, get_current_web_claims
from app.billing import BillingError, BillingEvent, InvalidWebhook, get_provider
from app.database import get_db
from app.db_models import BillingWebhookEvent, Subscription, UserSettings
from app.plans import PRO, get_plan, is_pro, limits_for
from app.routers.agent import remaining_questions
from app.routers.summary import summaries_used_today
from app.timezones import get_user_timezone

router = APIRouter(prefix="/billing", tags=["billing"])
log = logging.getLogger(__name__)


class Usage(BaseModel):
    coachLimit: int
    coachRemainingToday: int
    coachMonthlyLimit: int | None
    summaryLimit: int
    summariesUsedToday: int


class PlanResponse(BaseModel):
    plan: Literal["free", "pro"]
    status: str | None
    interval: str | None
    renewsAt: str | None
    cancelAtPeriodEnd: bool
    canManage: bool
    checkoutEnabled: bool
    usage: Usage


class CheckoutRequest(BaseModel):
    interval: Literal["month", "year"] = "month"


class UrlResponse(BaseModel):
    url: str


def _iso(dt: datetime | None) -> str | None:
    if dt is None:
        return None
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


def _checkout_enabled() -> bool:
    try:
        return get_provider().configured()
    except BillingError:
        return False


@router.get("/plan", response_model=PlanResponse)
def get_plan_info(
    user_id: str = Depends(get_current_user),
    db: Session = Depends(get_db),
    tz: tzinfo = Depends(get_user_timezone),
) -> PlanResponse:
    sub = db.get(Subscription, user_id)
    plan = PRO if is_pro(sub) else "free"
    lim = limits_for(plan)
    coach_limit, coach_left = remaining_questions(db, user_id, tz, plan)
    return PlanResponse(
        plan=plan,
        status=sub.status if sub else None,
        interval=sub.interval if sub else None,
        renewsAt=_iso(sub.current_period_end) if sub and plan == PRO else None,
        cancelAtPeriodEnd=bool(sub and plan == PRO and (sub.cancel_at_period_end or sub.status == "cancelled")),
        canManage=bool(sub and sub.provider_customer_id),
        checkoutEnabled=_checkout_enabled(),
        usage=Usage(
            coachLimit=coach_limit,
            coachRemainingToday=coach_left,
            coachMonthlyLimit=lim.coach_monthly,
            summaryLimit=lim.summary_daily,
            summariesUsedToday=summaries_used_today(db, user_id, tz),
        ),
    )


@router.post("/checkout", response_model=UrlResponse)
def start_checkout(
    req: CheckoutRequest,
    claims: dict = Depends(get_current_web_claims),
    db: Session = Depends(get_db),
) -> UrlResponse:
    user_id = claims["sub"]
    if get_plan(db, user_id) == PRO:
        raise HTTPException(status_code=409, detail="You're already on FocusSmith Pro.")
    provider = get_provider()
    if not provider.configured():
        raise HTTPException(status_code=503, detail="Upgrading isn't available yet. Please check back soon.")
    email = (claims.get("email") or "").strip() or None
    try:
        return UrlResponse(url=provider.create_checkout(user_id, email, req.interval))
    except BillingError:
        log.exception("checkout failed for user=%s", user_id)
        raise HTTPException(status_code=502, detail="Couldn't start checkout. Please try again.")


@router.post("/portal", response_model=UrlResponse)
def open_portal(claims: dict = Depends(get_current_web_claims), db: Session = Depends(get_db)) -> UrlResponse:
    sub = db.get(Subscription, claims["sub"])
    if sub is None or not sub.provider_customer_id:
        raise HTTPException(status_code=404, detail="No subscription to manage.")
    try:
        return UrlResponse(url=get_provider().portal_url(sub.provider_customer_id))
    except BillingError:
        log.exception("portal link failed for user=%s", claims["sub"])
        raise HTTPException(status_code=502, detail="Couldn't open billing. Please try again.")


def _find_user(db: Session, ev: BillingEvent) -> tuple[str | None, Subscription | None]:
    """Match an event to a user: known subscription id first, then the
    checkout metadata, then the customer id, then the sign-in email."""
    sub = db.scalars(
        select(Subscription).where(Subscription.provider_subscription_id == ev.subscription_id)
    ).first()
    if sub is not None:
        return sub.user_id, sub
    user_id = ev.user_id
    if not user_id and ev.customer_id:
        row = db.scalars(
            select(Subscription).where(Subscription.provider_customer_id == ev.customer_id)
        ).first()
        user_id = row.user_id if row else None
    if not user_id and ev.customer_email:
        row = db.scalars(
            select(UserSettings).where(func.lower(UserSettings.email) == ev.customer_email)
        ).first()
        user_id = row.user_id if row else None
    if not user_id:
        return None, None
    return user_id, db.get(Subscription, user_id)


def apply_event(db: Session, ev: BillingEvent, provider: str) -> str:
    """Apply one verified event. Returns what happened (for logs and tests)."""
    if db.get(BillingWebhookEvent, ev.event_id) is not None:
        return "duplicate"
    db.add(BillingWebhookEvent(id=ev.event_id, provider=provider, event_type=ev.event_type))

    user_id, sub = _find_user(db, ev)
    if user_id is None:
        log.error("billing event %s (%s) matched no user; subscription=%s", ev.event_id, ev.event_type, ev.subscription_id)
        db.commit()
        return "unmatched"

    if sub is not None and sub.last_event_at and ev.occurred_at:
        last = sub.last_event_at if sub.last_event_at.tzinfo else sub.last_event_at.replace(tzinfo=timezone.utc)
        if ev.occurred_at < last and sub.provider_subscription_id == ev.subscription_id:
            db.commit()
            return "stale"

    if sub is None:
        sub = Subscription(user_id=user_id, provider=provider, status=ev.status)
        db.add(sub)
    sub.provider = provider
    sub.provider_subscription_id = ev.subscription_id
    if ev.customer_id:
        sub.provider_customer_id = ev.customer_id
    sub.status = ev.status
    sub.interval = ev.interval or sub.interval
    sub.current_period_end = ev.period_end
    sub.cancel_at_period_end = ev.cancel_at_period_end
    sub.last_event_at = ev.occurred_at or datetime.now(timezone.utc)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()  # a concurrent delivery of the same event got there first
        return "duplicate"
    log.info("billing %s user=%s status=%s", ev.event_type, user_id, ev.status)
    return "applied"


async def _raw_body(request: Request) -> bytes:
    # The signature covers the exact bytes, so read them before any parsing.
    return await request.body()


@router.post("/webhook", include_in_schema=False)
def billing_webhook(
    request: Request, body: bytes = Depends(_raw_body), db: Session = Depends(get_db)
) -> dict:
    provider = get_provider()
    try:
        ev = provider.parse_webhook(request.headers, body)
    except InvalidWebhook as e:
        log.warning("rejected billing webhook: %s", e)
        raise HTTPException(status_code=400, detail="Invalid signature")
    if ev is None:
        return {"ok": True, "result": "ignored"}
    return {"ok": True, "result": apply_event(db, ev, provider.name)}
