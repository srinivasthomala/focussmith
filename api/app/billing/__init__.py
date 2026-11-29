"""Payment providers behind one small interface.

Plans, limits and routes only talk to `BillingProvider`, never to a provider
directly, so moving from Dodo to Paddle or Stripe means adding one module here
and changing BILLING_PROVIDER. Nothing else changes.
"""
from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from typing import Literal, Mapping, Protocol

Interval = Literal["month", "year"]


class BillingError(Exception):
    """The provider call failed or isn't configured."""


class InvalidWebhook(Exception):
    """Bad or missing signature, or a stale timestamp. Reply 400."""


@dataclass
class BillingEvent:
    """A subscription change, already translated from the provider's format."""

    event_id: str
    event_type: str
    occurred_at: datetime | None
    subscription_id: str
    customer_id: str | None
    customer_email: str | None
    user_id: str | None  # from checkout metadata, when the provider echoes it
    status: str  # active | past_due | on_hold | paused | cancelled | failed | expired | pending
    interval: Interval | None
    period_end: datetime | None
    cancel_at_period_end: bool


class BillingProvider(Protocol):
    name: str

    def configured(self) -> bool: ...

    def create_checkout(self, user_id: str, email: str | None, interval: Interval) -> str:
        """Return a hosted checkout URL to redirect the user to."""

    def portal_url(self, customer_id: str) -> str:
        """Return a link where the customer manages or cancels their plan."""

    def parse_webhook(self, headers: Mapping[str, str], body: bytes) -> BillingEvent | None:
        """Verify the signature (raise InvalidWebhook) and translate the event.
        Returns None for events that don't change a subscription."""


def get_provider() -> BillingProvider:
    from app.config import get_settings

    name = get_settings().billing_provider.lower()
    if name == "dodo":
        from app.billing.dodo import DodoProvider

        return DodoProvider()
    raise BillingError(f"Unknown billing provider: {name}")
