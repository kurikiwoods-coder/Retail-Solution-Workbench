import re
import sqlite3
from collections.abc import AsyncIterator, Mapping
from contextlib import asynccontextmanager
from hashlib import sha256
from pathlib import Path, PurePosixPath
from fastapi import APIRouter, FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse
from starlette.exceptions import HTTPException
from starlette.requests import HTTPConnection
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from apps.api.config import Settings, default_data_directory
from apps.api.discovery import router as discovery_router
from apps.api.knowledge import router as knowledge_router
from apps.api.knowledge_candidates import router as knowledge_candidates_router
from apps.api.localization import request_locale
from apps.api.processes import router as processes_router
from apps.api.projects import router as projects_router
from apps.api.reports import router as reports_router
from apps.api.requirements import router as requirements_router
from apps.api.scenarios import router as scenarios_router
from apps.api.solutions import router as solutions_router
from apps.api.trace_exports import router as trace_exports_router
from apps.api.traceability import router as traceability_router
from apps.api.write_operations import router as write_operations_router
from core.database import migrate
from core.knowledge import InvalidKnowledgeInput
from core.localized_messages import localize_message
from core.projects import RecordConflict, RecordNotFound

LOOPBACK_AUTHORITY = re.compile(r"(?:127\.0\.0\.1|localhost)(?::([1-9][0-9]{0,4}))?", re.ASCII | re.IGNORECASE)
UNSAFE_METHODS = {"DELETE", "PATCH", "POST", "PUT"}
DOCUMENT_UPLOAD_PATH = re.compile(r"/api/v1/projects/[^/]+/knowledge/documents(?:/[^/]+/revisions)?")
CONTENT_SECURITY_POLICY = (
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
    "connect-src 'self'; object-src 'none'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"
)


router = APIRouter(prefix="/api/v1")
router.include_router(projects_router)
router.include_router(discovery_router)
router.include_router(knowledge_router)
router.include_router(requirements_router)
router.include_router(scenarios_router)
router.include_router(reports_router)
router.include_router(traceability_router)
router.include_router(trace_exports_router)
router.include_router(knowledge_candidates_router)
router.include_router(processes_router)
router.include_router(solutions_router)
router.include_router(write_operations_router)


def error(
    request: HTTPConnection, status_code: int, code: str, message: str,
    headers: Mapping[str, str] | None = None,
) -> JSONResponse:
    locale = request_locale(request)
    response = JSONResponse(
        {"error": {"code": code, "message": localize_message(locale, message, code=code)}},
        status_code=status_code,
        headers=headers,
    )
    response.headers["Content-Language"] = locale
    response.headers.add_vary_header("Accept-Language")
    return response


class JsonBodyLimitMiddleware:
    def __init__(self, app: ASGIApp, limit: int):
        self.app = app
        self.limit = limit

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http" or scope["method"] not in UNSAFE_METHODS or not scope["path"].startswith("/api/"):
            await self.app(scope, receive, send)
            return
        if scope["method"] == "POST" and DOCUMENT_UPLOAD_PATH.fullmatch(scope["path"]):
            await self.app(scope, receive, send)
            return

        body = bytearray()
        while True:
            message = await receive()
            if message["type"] == "http.disconnect":
                response = error(HTTPConnection(scope), 400, "incomplete_request", "The request body was incomplete")
                await response(scope, receive, send)
                return
            chunk = message.get("body", b"")
            if len(body) + len(chunk) > self.limit:
                response = error(
                    HTTPConnection(scope), 413, "request_too_large", "The JSON request body exceeds the configured limit",
                )
                await response(scope, receive, send)
                return
            body.extend(chunk)
            if not message.get("more_body", False):
                break

        buffered = bytes(body)
        body.clear()
        if HTTPConnection(scope).headers.get("write-operation-id") is not None:
            scope.setdefault("state", {})["write_body_digest"] = sha256(buffered).hexdigest()

        async def replay() -> Message:
            nonlocal buffered
            if buffered is None:
                return await receive()
            message = {"type": "http.request", "body": buffered, "more_body": False}
            buffered = None
            return message

        await self.app(scope, replay, send)


@router.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


def create_app(settings: Settings | None = None) -> FastAPI:
    if settings is None:
        settings = Settings.for_runtime(default_data_directory())

    @asynccontextmanager
    async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
        migrate(settings.database)
        yield

    app = FastAPI(
        title="Retail Solution Workbench",
        docs_url=None,
        redoc_url=None,
        openapi_url=None,
        redirect_slashes=False,
        lifespan=lifespan,
    )
    app.state.settings = settings
    app.add_middleware(JsonBodyLimitMiddleware, limit=settings.json_body_limit)

    @app.middleware("http")
    async def local_request(request: Request, call_next):
        hosts = request.headers.getlist("host")
        authority = hosts[0] if len(hosts) == 1 else ""
        parsed = LOOPBACK_AUTHORITY.fullmatch(authority)
        if parsed is None or (parsed[1] and int(parsed[1]) > 65535):
            return error(request, 400, "invalid_host", "Use a loopback address to access the Workbench")
        origins = request.headers.getlist("origin")
        if origins and origins != [f"http://{authority.lower()}"]:
            return error(request, 403, "invalid_origin", "This request must originate from the Workbench")
        if request.url.path.startswith("/api/") and request.method in UNSAFE_METHODS:
            media_types = request.headers.getlist("content-type")
            if (
                len(media_types) != 1
                or media_types[0].split(";", 1)[0].strip().lower() != "application/json"
            ):
                return error(request, 415, "unsupported_media_type", "Send this request as application/json")
        response = await call_next(request)
        response.headers["Content-Security-Policy"] = CONTENT_SECURITY_POLICY
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["Referrer-Policy"] = "no-referrer"
        if request.url.path.startswith("/api/"):
            response.headers["Cache-Control"] = "no-store"
        return response

    @app.exception_handler(RequestValidationError)
    async def validation_error(request: Request, _exception: RequestValidationError):
        return error(request, 422, "invalid_request", "One or more request fields are invalid")

    @app.exception_handler(RecordNotFound)
    async def record_not_found(request: Request, exception: RecordNotFound):
        return error(request, 404, "not_found", str(exception))

    @app.exception_handler(InvalidKnowledgeInput)
    async def invalid_knowledge_input(request: Request, exception: InvalidKnowledgeInput):
        return error(request, 422, "invalid_knowledge_input", str(exception))

    @app.exception_handler(RecordConflict)
    async def record_conflict(request: Request, exception: RecordConflict):
        return error(request, 409, exception.code, str(exception))

    @app.exception_handler(HTTPException)
    async def http_error(request: Request, exception: HTTPException):
        code = {404: "not_found", 405: "method_not_allowed"}.get(exception.status_code, "http_error")
        return error(request, exception.status_code, code, str(exception.detail), exception.headers)

    @app.exception_handler(sqlite3.Error)
    async def database_error(request: Request, exception: sqlite3.Error):
        if getattr(exception, "sqlite_errorcode", None) in {sqlite3.SQLITE_BUSY, sqlite3.SQLITE_LOCKED}:
            return error(request, 503, "database_busy", "Local storage is busy", {"Retry-After": "2"})
        return error(request, 500, "database_error", "Local storage encountered a database error")

    app.include_router(router)

    @app.get("/{route_path:path}", include_in_schema=False)
    def web_page(route_path: str, request: Request):
        if route_path == "api" or route_path.startswith("api/"):
            raise HTTPException(404, "API route not found")

        web_dir = settings.web_dir.resolve()
        candidate = (web_dir / route_path).resolve()
        if not candidate.is_relative_to(web_dir):
            raise HTTPException(404, "Page not found")
        if candidate.is_file():
            return FileResponse(candidate)
        if route_path.startswith("assets/") or PurePosixPath(route_path).suffix:
            raise HTTPException(404, "Static asset not found")
        if route_path and "text/html" not in request.headers.get("accept", ""):
            raise HTTPException(404, "Page not found")
        index = web_dir / "index.html"
        if not index.is_file():
            raise HTTPException(503, "The Workbench UI has not been built")
        return FileResponse(index, headers={"Cache-Control": "no-cache"})

    return app
