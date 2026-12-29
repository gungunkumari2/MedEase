"""Keeps the portal private when it is opened to a phone on the same Wi-Fi."""

import hmac
import secrets
import time
from urllib.parse import urlsplit

from fastapi import APIRouter, Request, Response
from fastapi.responses import JSONResponse
from pydantic import BaseModel

from app.core.config import PIN
from app.core.errors import PortalError

COOKIE = "portal_session"
MAX_TRIES, LOCK_SECONDS = 5, 60
# shortcut: one session token and one try counter, enough for one patient on one laptop.
_token = secrets.token_urlsafe(32)
_failed: list[float] = []

router = APIRouter(prefix="/unlock", tags=["unlock"])


class PinIn(BaseModel):
    pin: str


@router.post("", status_code=204)
def unlock(body: PinIn, response: Response) -> None:
    now = time.monotonic()
    _failed[:] = [t for t in _failed if now - t < LOCK_SECONDS]
    if len(_failed) >= MAX_TRIES:
        raise PortalError("PIN_LOCKED", "Too many tries. Wait one minute.", 429)
    if not hmac.compare_digest(body.pin.encode(), PIN.encode()):
        _failed.append(now)
        raise PortalError("PIN_WRONG", "That PIN is not right.", 401)
    response.set_cookie(COOKIE, _token, httponly=True, samesite="strict")


def _refuse(status: int, code: str, message: str) -> JSONResponse:
    return JSONResponse({"error": {"code": code, "message": message}}, status)


async def guard(request: Request, call_next):
    """Refuse other websites, and ask for the PIN when one is set."""
    origin = request.headers.get("origin")
    if origin and urlsplit(origin).netloc != request.headers.get("host"):
        return _refuse(403, "WRONG_ORIGIN", "This request came from another site.")
    path = request.url.path
    if PIN and path.startswith("/api/") and path != "/api/v1/unlock":
        if not hmac.compare_digest(request.cookies.get(COOKIE, "").encode(), _token.encode()):
            return _refuse(401, "PIN_NEEDED", "Enter your PIN.")
    response = await call_next(request)
    if path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store"
    return response
