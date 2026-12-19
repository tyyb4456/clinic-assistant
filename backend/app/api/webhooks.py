"""Clerk webhooks (delivered by Svix). Keeps the users mirror in step with memberships.

No Clerk session token here: the request is trusted only if its Svix signature checks out
against CLERK_WEBHOOK_SIGNING_SECRET. The clinic comes from the event's organization.
"""

import json
import logging

from fastapi import APIRouter, HTTPException, Request, Response, status
from svix.webhooks import Webhook, WebhookVerificationError

from app.core.config import get_settings
from app.db.session import DbSession
from app.services import members

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/webhooks", tags=["webhooks"])

MAX_BODY_BYTES = 256 * 1024


@router.post("/clerk", status_code=status.HTTP_204_NO_CONTENT)
async def clerk_webhook(request: Request, session: DbSession) -> Response:
    secret = get_settings().clerk_webhook_signing_secret
    if not secret:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Webhook is not configured")

    body = await request.body()
    if len(body) > MAX_BODY_BYTES:
        raise HTTPException(status.HTTP_413_CONTENT_TOO_LARGE, "Payload too large")
    headers = {
        name: request.headers.get(name, "")
        for name in ("svix-id", "svix-timestamp", "svix-signature")
    }
    try:
        Webhook(secret).verify(body, headers)  # returns nothing; raises if it doesn't check out
    except WebhookVerificationError as exc:
        # Bad signature, or a timestamp outside the 5-minute window (replay)
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Invalid signature") from exc

    try:
        event = json.loads(body)
    except ValueError as exc:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Not a Clerk event") from exc

    if not isinstance(event, dict) or not isinstance(event.get("type"), str):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Not a Clerk event")
    event_type = event["type"]
    try:
        outcome = await members.apply_event(session, event_type, event.get("data"))
    except members.InvalidEvent as exc:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, str(exc)) from exc
    logger.info("clerk_webhook", extra={"event": event_type, "outcome": outcome})
    # 2xx for ignored events and unknown organizations too, so Clerk does not retry them
    return Response(status_code=status.HTTP_204_NO_CONTENT)
