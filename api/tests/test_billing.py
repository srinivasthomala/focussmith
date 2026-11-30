"""Plans, the Dodo webhook (signature, idempotency, ordering) and plan-based limits."""
import base64
import hashlib
import hmac
import json
import time
from datetime import datetime, timedelta, timezone

import pytest

import app.billing.dodo as dodo
import app.plans as plans
from app.auth import get_current_web_claims
from app.billing import InvalidWebhook
from app.config import Settings
from app.db_models import Subscription, UserSettings
from app.main import app
from tests.conftest import TEST_USER

SECRET = "whsec_" + base64.b64encode(b"test-secret-key-0123456789").decode()


@pytest.fixture
def billing_env(monkeypatch):
    s = Settings(
        dodo_api_key="dodo_test_x",
        dodo_webhook_secret=SECRET,
        dodo_product_monthly="prod_month",
        dodo_product_yearly="prod_year",
    )
    monkeypatch.setattr(dodo, "get_settings", lambda: s)
    monkeypatch.setattr(plans, "get_settings", lambda: s)
    return s


def _sign(body: bytes, msg_id="msg_1", ts=None, secret=SECRET):
    ts = str(int(ts if ts is not None else time.time()))
    key = base64.b64decode(secret[len("whsec_"):])
    sig = base64.b64encode(hmac.new(key, f"{msg_id}.{ts}.".encode() + body, hashlib.sha256).digest()).decode()
    return {"webhook-id": msg_id, "webhook-timestamp": ts, "webhook-signature": f"v1,{sig}"}


def _event(type_="subscription.active", status="active", when=None, user_id=TEST_USER, sub_id="sub_1", **data):
    end = (datetime.now(timezone.utc) + timedelta(days=30)).isoformat()
    payload = {
        "business_id": "biz",
        "type": type_,
        "timestamp": (when or datetime.now(timezone.utc)).isoformat(),
        "data": {
            "payload_type": "Subscription",
            "subscription_id": sub_id,
            "status": status,
            "customer": {"customer_id": "cus_1", "email": "me@example.com", "name": "Me"},
            "product_id": "prod_month",
            "payment_frequency_interval": "Month",
            "next_billing_date": end,
            "cancel_at_next_billing_date": False,
            "metadata": {"user_id": user_id} if user_id else {},
            **data,
        },
    }
    return json.dumps(payload).encode()


def _post(client, body, msg_id="msg_1", **kw):
    return client.post("/billing/webhook", content=body, headers=_sign(body, msg_id, **kw))


# -- signature -----------------------------------------------------------------
def test_signature_accepts_valid_and_rejects_tampering():
    body = b'{"a":1}'
    dodo.verify_signature(SECRET, _sign(body), body)
    with pytest.raises(InvalidWebhook):
        dodo.verify_signature(SECRET, _sign(body), b'{"a":2}')
    with pytest.raises(InvalidWebhook):
        dodo.verify_signature(SECRET, _sign(body, ts=time.time() - 3600), body)
    with pytest.raises(InvalidWebhook):
        dodo.verify_signature(SECRET, {}, body)


def test_webhook_rejects_bad_signature(client, billing_env):
    body = _event()
    headers = _sign(body)
    headers["webhook-signature"] = "v1,bad"
    assert client.post("/billing/webhook", content=body, headers=headers).status_code == 400


# -- applying events -----------------------------------------------------------
def test_activation_makes_the_user_pro(client, billing_env, db_session):
    assert client.get("/billing/plan").json()["plan"] == "free"
    r = _post(client, _event())
    assert r.status_code == 200 and r.json()["result"] == "applied"
    plan = client.get("/billing/plan").json()
    assert plan["plan"] == "pro" and plan["interval"] == "month" and plan["canManage"]
    assert plan["usage"]["coachLimit"] == billing_env.agent_daily_limit_pro
    assert plan["usage"]["summaryLimit"] == billing_env.summary_daily_limit_pro
    assert client.get("/me").json()["plan"] == "pro"


def test_duplicate_delivery_is_applied_once(client, billing_env):
    body = _event()
    assert _post(client, body).json()["result"] == "applied"
    assert _post(client, body).json()["result"] == "duplicate"


def test_older_event_cannot_undo_a_newer_one(client, billing_env):
    now = datetime.now(timezone.utc)
    _post(client, _event(when=now), msg_id="m_new")
    late = _event("subscription.on_hold", status="on_hold", when=now - timedelta(minutes=5))
    assert _post(client, late, msg_id="m_old").json()["result"] == "stale"
    assert client.get("/billing/plan").json()["plan"] == "pro"


def test_cancel_keeps_pro_until_the_period_ends(client, billing_env):
    _post(client, _event(), msg_id="m1")
    later = datetime.now(timezone.utc) + timedelta(seconds=1)
    _post(client, _event("subscription.updated", when=later, cancel_at_next_billing_date=True), msg_id="m2")
    plan = client.get("/billing/plan").json()
    assert plan["plan"] == "pro" and plan["cancelAtPeriodEnd"]
    _post(client, _event("subscription.expired", status="expired", when=later + timedelta(seconds=1)), msg_id="m3")
    assert client.get("/billing/plan").json()["plan"] == "free"


def test_event_matched_by_email_without_metadata(client, billing_env, db_session):
    db_session.add(UserSettings(user_id=TEST_USER, blocklist="[]", blocking_mode="focus-only", email="Me@Example.com"))
    db_session.commit()
    assert _post(client, _event(user_id=None)).json()["result"] == "applied"
    assert client.get("/billing/plan").json()["plan"] == "pro"


def test_unmatched_event_is_acknowledged(client, billing_env):
    assert _post(client, _event(user_id=None)).json()["result"] == "unmatched"


def test_payment_events_are_ignored(client, billing_env):
    body = json.dumps({"type": "payment.succeeded", "timestamp": "2026-11-29T00:00:00Z", "data": {}}).encode()
    assert _post(client, body).json()["result"] == "ignored"


# -- plan rules ----------------------------------------------------------------
def test_is_pro_rules():
    now = datetime.now(timezone.utc)
    sub = Subscription(user_id="u", provider="dodo", status="active", current_period_end=now + timedelta(days=1))
    assert plans.is_pro(sub, now)
    sub.current_period_end = now - timedelta(days=1)  # renewal webhook a bit late
    assert plans.is_pro(sub, now)
    sub.current_period_end = now - timedelta(days=5)
    assert not plans.is_pro(sub, now)
    sub.status, sub.current_period_end = "on_hold", now + timedelta(days=10)
    assert not plans.is_pro(sub, now)
    sub.status = "cancelled"  # cancelled but paid through a future date
    assert plans.is_pro(sub, now)
    sub.current_period_end = now - timedelta(hours=1)
    assert not plans.is_pro(sub, now)
    assert not plans.is_pro(None, now)


def test_pro_gets_more_coach_questions(client, billing_env, db_session):
    _post(client, _event())
    assert client.get("/agent/quota").json()["plan"] == "pro"


# -- checkout and account ------------------------------------------------------
@pytest.fixture
def web_claims():
    app.dependency_overrides[get_current_web_claims] = lambda: {"sub": TEST_USER, "email": "me@example.com"}
    yield
    app.dependency_overrides.pop(get_current_web_claims, None)


def test_checkout_unavailable_until_configured(client, web_claims, monkeypatch):
    s = Settings(dodo_api_key="")
    monkeypatch.setattr(dodo, "get_settings", lambda: s)
    assert client.get("/billing/plan").json()["checkoutEnabled"] is False
    assert client.post("/billing/checkout", json={"interval": "month"}).status_code == 503


def test_checkout_sends_user_and_product(client, billing_env, web_claims, monkeypatch):
    sent = {}

    def fake_request(self, method, path, body=None):
        sent.update(method=method, path=path, body=body)
        return {"session_id": "cs_1", "checkout_url": "https://checkout.example/cs_1"}

    monkeypatch.setattr(dodo.DodoProvider, "_request", fake_request)
    r = client.post("/billing/checkout", json={"interval": "year"})
    assert r.json() == {"url": "https://checkout.example/cs_1"}
    assert sent["path"] == "/checkouts"
    assert sent["body"]["product_cart"] == [{"product_id": "prod_year", "quantity": 1}]
    assert sent["body"]["metadata"] == {"user_id": TEST_USER}
    assert sent["body"]["customer"] == {"email": "me@example.com"}


def test_checkout_refused_when_already_pro(client, billing_env, web_claims):
    _post(client, _event())
    assert client.post("/billing/checkout", json={"interval": "month"}).status_code == 409


def test_account_delete_blocked_while_pro_renews(client, billing_env, monkeypatch):
    import app.routers.account as account

    monkeypatch.setattr(
        account, "get_settings", lambda: Settings(supabase_url="https://x.supabase.co", supabase_secret_key="k")
    )
    app.dependency_overrides[account.get_current_web_user] = lambda: TEST_USER
    try:
        _post(client, _event())
        r = client.delete("/account")
        assert r.status_code == 409 and "Manage billing" in r.json()["detail"]
    finally:
        app.dependency_overrides.pop(account.get_current_web_user, None)


def test_cancelled_status_keeps_pro_until_paid_period_ends(client, billing_env):
    # Dodo reports status "cancelled" right away when a customer cancels.
    _post(client, _event(), msg_id="m1")
    later = datetime.now(timezone.utc) + timedelta(seconds=1)
    _post(client, _event("subscription.cancelled", status="cancelled", when=later), msg_id="m2")
    plan = client.get("/billing/plan").json()
    assert plan["plan"] == "pro" and plan["cancelAtPeriodEnd"]
