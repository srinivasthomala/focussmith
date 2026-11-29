"""Dodo Payments (merchant of record) over its REST API.

Docs: https://docs.dodopayments.com. Webhooks follow the Standard Webhooks
spec: HMAC-SHA256 over "{webhook-id}.{webhook-timestamp}.{body}".
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import logging
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime
from typing import Mapping

from app.billing import BillingError, BillingEvent, Interval, InvalidWebhook
from app.config import get_settings

log = logging.getLogger(__name__)

BASE_URLS = {"test": "https://test.dodopayments.com", "live": "https://live.dodopayments.com"}
WEBHOOK_TOLERANCE_SECONDS = 300
_INTERVALS = {"month": "month", "year": "year"}


def _parse_time(value) -> datetime | None:
    if not value:
        return None
    try:
        return datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    except ValueError:
        return None


def verify_signature(secret: str, headers: Mapping[str, str], body: bytes, now: float | None = None) -> None:
    """Standard Webhooks check. Raises InvalidWebhook unless one v1 signature matches."""
    h = {k.lower(): v for k, v in headers.items()}
    msg_id, ts, sigs = h.get("webhook-id"), h.get("webhook-timestamp"), h.get("webhook-signature")
    if not (msg_id and ts and sigs and secret):
        raise InvalidWebhook("missing signature headers")
    try:
        ts_int = int(ts)
    except ValueError as e:
        raise InvalidWebhook("bad timestamp") from e
    if abs((now or time.time()) - ts_int) > WEBHOOK_TOLERANCE_SECONDS:
        raise InvalidWebhook("stale timestamp")
    raw = secret[len("whsec_"):] if secret.startswith("whsec_") else secret
    try:
        key = base64.b64decode(raw)
    except ValueError as e:
        raise InvalidWebhook("bad secret") from e
    expected = base64.b64encode(
        hmac.new(key, f"{msg_id}.{ts}.".encode() + body, hashlib.sha256).digest()
    ).decode()
    for part in sigs.split():
        version, _, sig = part.partition(",")
        if version == "v1" and hmac.compare_digest(sig, expected):
            return
    raise InvalidWebhook("signature mismatch")


class DodoProvider:
    name = "dodo"

    def __init__(self) -> None:
        self.s = get_settings()

    def configured(self) -> bool:
        s = self.s
        return bool(s.dodo_api_key and s.dodo_webhook_secret and s.dodo_product_monthly and s.dodo_product_yearly)

    def _request(self, method: str, path: str, body: dict | None = None) -> dict:
        if not self.s.dodo_api_key:
            raise BillingError("Dodo is not configured")
        base = BASE_URLS.get(self.s.dodo_environment, BASE_URLS["test"])
        data = json.dumps(body).encode() if body is not None else None
        req = urllib.request.Request(
            base + path,
            data=data,
            method=method,
            headers={"Authorization": f"Bearer {self.s.dodo_api_key}", "Content-Type": "application/json"},
        )
        try:
            with urllib.request.urlopen(req, timeout=15) as resp:
                return json.loads(resp.read() or b"{}")
        except urllib.error.HTTPError as e:
            log.error("Dodo %s %s returned %s: %s", method, path, e.code, e.read()[:500])
            raise BillingError(f"Dodo returned {e.code}") from e
        except (urllib.error.URLError, TimeoutError) as e:
            raise BillingError(f"Dodo request failed: {e}") from e

    def create_checkout(self, user_id: str, email: str | None, interval: Interval) -> str:
        product = self.s.dodo_product_yearly if interval == "year" else self.s.dodo_product_monthly
        body: dict = {
            "product_cart": [{"product_id": product, "quantity": 1}],
            "return_url": self.s.web_base_url.rstrip("/") + "/settings?billing=success",
            "metadata": {"user_id": user_id},
        }
        if email:
            body["customer"] = {"email": email}
        url = self._request("POST", "/checkouts", body).get("checkout_url")
        if not url:
            raise BillingError("Dodo returned no checkout_url")
        return url

    def portal_url(self, customer_id: str) -> str:
        query = urllib.parse.urlencode({"return_url": self.s.web_base_url.rstrip("/") + "/settings"})
        path = f"/customers/{urllib.parse.quote(customer_id, safe='')}/customer-portal/session?{query}"
        link = self._request("POST", path).get("link")
        if not link:
            raise BillingError("Dodo returned no portal link")
        return link

    def parse_webhook(self, headers: Mapping[str, str], body: bytes) -> BillingEvent | None:
        verify_signature(self.s.dodo_webhook_secret, headers, body)
        event = json.loads(body)
        event_type = str(event.get("type", ""))
        data = event.get("data") or {}
        if not event_type.startswith("subscription.") or not data.get("subscription_id"):
            return None  # payments, refunds etc. don't change the plan by themselves
        customer = data.get("customer") or {}
        metadata = data.get("metadata") or {}
        freq = str(data.get("payment_frequency_interval") or "").lower()
        interval = _INTERVALS.get(freq)
        if interval is None:
            product = data.get("product_id")
            interval = "year" if product == self.s.dodo_product_yearly else (
                "month" if product == self.s.dodo_product_monthly else None
            )
        h = {k.lower(): v for k, v in headers.items()}
        return BillingEvent(
            event_id=h["webhook-id"],
            event_type=event_type,
            occurred_at=_parse_time(event.get("timestamp")),
            subscription_id=str(data["subscription_id"]),
            customer_id=customer.get("customer_id"),
            customer_email=(customer.get("email") or "").strip().lower() or None,
            user_id=metadata.get("user_id"),
            status=str(data.get("status") or "pending").lower(),
            interval=interval,
            period_end=_parse_time(data.get("next_billing_date")),
            cancel_at_period_end=bool(data.get("cancel_at_next_billing_date")),
        )
