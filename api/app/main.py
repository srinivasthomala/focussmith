from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.routers import account, agent, billing, logs, dashboard, me, summary, api_keys, settings
from app.config import get_settings
from app.database import init_db


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    yield


app = FastAPI(
    title="FocusSmith API",
    description="Backend API for FocusSmith productivity tool",
    version="0.1.0",
    lifespan=lifespan,
)

# Configure CORS (origins are env-driven — see CORS_ALLOWED_ORIGINS in config.py)
app.add_middleware(
    CORSMiddleware,
    allow_origins=get_settings().cors_origins,
    # The browser extension (Chrome and Edge both use chrome-extension://<32
    # letters a-p>) calls the API directly. Allowing that origin means the
    # extension needs no host permission. Safe because the API authenticates
    # with a bearer key in a header, never with cookies.
    allow_origin_regex=r"^chrome-extension://[a-p]{32}$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include routers
app.include_router(logs.router, tags=["logs"])
app.include_router(dashboard.router, tags=["dashboard"])
app.include_router(summary.router, tags=["summary"])
app.include_router(api_keys.router)
app.include_router(settings.router)
app.include_router(agent.router)
app.include_router(account.router)
app.include_router(me.router)
app.include_router(billing.router)


@app.get("/")
def root():
    return {
        "message": "FocusSmith API",
        "version": "0.1.0",
        "docs": "/docs",
    }


@app.get("/health")
def health():
    return {"status": "ok"}


