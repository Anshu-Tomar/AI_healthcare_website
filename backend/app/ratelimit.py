"""Simple in-memory rate limit. Correct for one API process (see Dockerfile)."""
import time
from collections import defaultdict, deque

from fastapi import HTTPException, Request

from .config import settings

_hits: dict[tuple[str, str], deque[float]] = defaultdict(deque)
MAX_KEYS = 50_000


def client_ip(request: Request) -> str:
    hops = settings.trusted_proxy_hops
    if hops > 0:
        chain = [p.strip() for p in request.headers.get("x-forwarded-for", "").split(",") if p.strip()]
        # Only the last `hops` values were written by our own proxies. The rest can be fake.
        if len(chain) >= hops:
            return chain[-hops]
    return request.client.host if request.client else "unknown"


def limit(name: str, count: int, seconds: int):
    def check(request: Request) -> None:
        t = time.monotonic()
        if len(_hits) > MAX_KEYS:
            _hits.clear()
        hits = _hits[(name, client_ip(request))]
        while hits and hits[0] <= t - seconds:
            hits.popleft()
        if len(hits) >= count:
            raise HTTPException(429, "Too many tries. Please wait a few minutes and try again.",
                                headers={"Retry-After": str(int(hits[0] + seconds - t) + 1)})
        hits.append(t)
    return check


def reset() -> None:
    _hits.clear()
