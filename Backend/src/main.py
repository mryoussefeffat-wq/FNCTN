import logging
import os
import sys
from contextlib import asynccontextmanager

from dotenv import load_dotenv
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel

# Ensure src/ and src/Services/ are importable
src_path = os.path.abspath(os.path.dirname(__file__))
if src_path not in sys.path:
    sys.path.insert(0, src_path)

services_path = os.path.join(src_path, "Services")
if services_path not in sys.path:
    sys.path.insert(0, services_path)

load_dotenv()

from config import ALLOWED_ORIGINS, IS_PRODUCTION, PORT
from database.database import test_supabase_connection
from Authentication.Security.csrf import CSRFMiddleware
from Authentication.dependencies import PortalMismatchError

logger = logging.getLogger("fnctn.api")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    logger.info("Starting FNCTN FastAPI backend...")
    test_supabase_connection()
    yield


app = FastAPI(
    title="FNCTN API",
    description="FastAPI backend for FNCTN Egyptian Collegiate Sports Platform",
    version="2.0.0",
    lifespan=lifespan,
)

# Middleware order: Starlette runs the last-added middleware outermost.
# Add CSRFMiddleware first, then CORSMiddleware outermost so CORS headers
# are always present even on 403 CSRF rejections.
app.add_middleware(CSRFMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=[
        "Content-Type",
        "Accept",
        "X-CSRF-Token",
        "X-Requested-With",
    ],
)

# Register routers
from Services.Authentication.Routes.authRoutes import router as auth_router
from Services.Public.Routes.publicRoutes import router as public_router
from Services.Athlete.Routes.athleteRoutes import router as athlete_router
from Services.Teams.Routes.teamRoutes import router as team_router
from Services.Organizer.Routes.organizerRoutes import router as organizer_router
from Services.University.Routes.universityRoutes import router as university_router
from Services.Scouting.Routes.scoutRoutes import router as scout_router
from Services.Admin.Routes.adminRoutes import router as admin_router

app.include_router(auth_router, prefix="/api")
app.include_router(public_router, prefix="/api")
app.include_router(athlete_router, prefix="/api")
app.include_router(team_router, prefix="/api")
app.include_router(organizer_router, prefix="/api")
app.include_router(university_router, prefix="/api")
app.include_router(scout_router, prefix="/api")
app.include_router(admin_router, prefix="/api")


class HealthResponse(BaseModel):
    status: str
    message: str


@app.get("/", response_model=HealthResponse)
async def root():
    return {
        "status": "ok",
        "message": "FNCTN API is running",
    }


@app.get("/api/health", response_model=HealthResponse)
async def health_check():
    return {
        "status": "healthy",
        "message": "Backend is operational",
    }


@app.exception_handler(PortalMismatchError)
async def portal_mismatch_exception_handler(_request: Request, exc: PortalMismatchError):
    return JSONResponse(
        status_code=403,
        content={
            "detail": exc.detail,
            "code": "PORTAL_MISMATCH",
            "activePortal": exc.active_portal,
            "requiredPortal": exc.required_portal,
        },
    )


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    logger.exception("Unhandled exception on %s %s", request.method, request.url.path)
    if IS_PRODUCTION:
        return JSONResponse(
            status_code=500,
            content={"detail": "Internal server error"},
        )
    return JSONResponse(
        status_code=500,
        content={"detail": str(exc)},
    )


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("main:app", host="0.0.0.0", port=int(PORT), reload=not IS_PRODUCTION)
