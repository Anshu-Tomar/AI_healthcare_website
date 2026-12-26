"""Simple in-memory rate limit. Correct for one API process (see Dockerfile)."""
import math
import threading
import time
from collections import deque

from fastapi import HTTPException, Request

from .config import settings

# For each visitor: the times when their tries stop counting, oldest first.
_tries: dict[tuple[str, str], deque[float]] = {}
_next_cleaning = 0.0
_lock = threading.Lock()
MAX_KEYS = 50_000


def client_ip(request: Request) -> str:
    hops = settings.trusted_proxy_hops
    if hops > 0:
        chain = [p.strip() for p in request.headers.get("x-forwarded-for", "").split(",") if p.strip()]
        # Only the last `hops` values were written by our own proxies. The rest can be fake.
        if len(chain) >= hops:
            return chain[-hops]
    return request.client.host if request.client else "unknown"


def hit(name: str, who: str, count: int, seconds: int) -> None:
    """Counts one try, and refuses it after `count` tries in the last `seconds`."""
    t = time.monotonic()
    with _lock:
        forget_old(t)
        tries = _tries.setdefault((name, who), deque())
        while tries and tries[0] <= t:
            tries.popleft()
        if len(tries) >= count:
            wait = math.ceil(tries[0] - t)
            raise HTTPException(429, f"Too many tries. Please try again in {math.ceil(wait / 60)} min.",
                                headers={"Retry-After": str(wait)})
        tries.append(t + seconds)


def forget_old(t: float) -> None:
    """Once a minute. IP addresses and phone numbers stay here only as long as we need them."""
    global _next_cleaning
    if len(_tries) > MAX_KEYS:
        _tries.clear()
    if t >= _next_cleaning:
        _next_cleaning = t + 60
        for key in [key for key, tries in _tries.items() if tries[-1] <= t]:
            del _tries[key]


def limit(name: str, count: int, seconds: int):
    """A limit for each visitor, as a FastAPI dependency."""
    def check(request: Request) -> None:
        hit(name, client_ip(request), count, seconds)
    return check


def reset() -> None:
    global _next_cleaning
    _next_cleaning = 0.0
    _tries.clear()
