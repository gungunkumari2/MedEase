from contextlib import asynccontextmanager

from fastapi import APIRouter, FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlmodel import Session
from starlette.middleware.trustedhost import TrustedHostMiddleware

from app.ask.routes import router as ask
from app.checkin.routes import router as checkin
from app.core import security
from app.core.config import ALLOWED_HOSTS, FRONTEND_DIST
from app.core.db import create_tables, engine
from app.core.errors import PortalError
from app.documents.routes import router as documents
from app.documents.service import load_supplied_documents
from app.history.routes import router as history
from app.medicines.routes import router as medicines
from app.profile.routes import router as profile
from app.results.routes import router as results
from app.story.routes import router as story
from app.visit.routes import router as visit
from app.voice.routes import router as voice


@asynccontextmanager
async def lifespan(_app: FastAPI):
    create_tables()
    with Session(engine) as session:
        load_supplied_documents(session)
    yield


# The default docs page loads files from the internet, so it is switched off.
app = FastAPI(title="MedEase", lifespan=lifespan, docs_url=None, redoc_url=None)
app.middleware("http")(security.guard)
app.add_middleware(TrustedHostMiddleware, allowed_hosts=ALLOWED_HOSTS)


@app.exception_handler(PortalError)
def portal_error(_request: Request, error: PortalError) -> JSONResponse:
    return JSONResponse({"error": {"code": error.code, "message": error.message}}, error.status)


@app.exception_handler(RequestValidationError)
def invalid_input(_request: Request, _error: RequestValidationError) -> JSONResponse:
    message = "Please check what you typed and try again."
    return JSONResponse({"error": {"code": "INVALID", "message": message}}, 422)


api = APIRouter(prefix="/api/v1")
records = (medicines, history, documents, visit, results, story, checkin, profile)
for router in (security.router, ask, voice, *records):
    api.include_router(router)


@api.get("/{path:path}")
def unknown(path: str) -> None:
    raise PortalError("NOT_FOUND", "There is nothing here.", 404)


app.include_router(api)

if FRONTEND_DIST.exists():
    app.mount("/assets", StaticFiles(directory=FRONTEND_DIST / "assets"), name="assets")

    @app.get("/{path:path}")
    def page(path: str) -> FileResponse:
        """Every other address is a screen inside the React app."""
        # Ask each time, or a browser keeps showing an old version of the app.
        return FileResponse(FRONTEND_DIST / "index.html", headers={"Cache-Control": "no-cache"})
