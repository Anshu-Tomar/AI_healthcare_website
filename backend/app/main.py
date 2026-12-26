from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from . import routes_admin, routes_public
from .config import settings

docs = not settings.is_production
app = FastAPI(title="AI healthcare workshops API",
              docs_url="/api/docs" if docs else None, redoc_url=None,
              openapi_url="/api/openapi.json" if docs else None)
app.include_router(routes_public.router)
app.include_router(routes_admin.public)
app.include_router(routes_admin.router)


@app.exception_handler(RequestValidationError)
def validation_error(_: Request, exc: RequestValidationError):
    """Short errors for the form. FastAPI's default also sends back what the person typed."""
    return JSONResponse({"detail": {
        "code": "invalid", "message": "Please check the form.",
        "errors": [{"field": ".".join(str(p) for p in e["loc"][1:]),
                    "message": e["msg"].removeprefix("Value error, ")} for e in exc.errors()],
    }}, status_code=422)


@app.middleware("http")
async def headers(request: Request, call_next):
    response = await call_next(request)
    # Only the link pictures have their own rule, because they have no data about people.
    response.headers.setdefault("Cache-Control", "no-store")
    response.headers["X-Content-Type-Options"] = "nosniff"
    if response.headers.get("Content-Type") != "image/png":
        response.headers["X-Robots-Tag"] = "noindex"  # Google should show our pages, not this data
    return response
