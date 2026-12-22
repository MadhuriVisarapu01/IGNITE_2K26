"""RAKSHA AI 2.0 FastAPI Application Entrypoint."""

import logging
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.routers import (
    analytics,
    auth,
    health,
    image_analysis,
    incidents,
    ml_ops,
    notifications,
    optimization,
    resources,
    simulation,
    stream,
    urgency,
    voice,
    volunteers,
)
from app.services.ai_service import initialize_ai_model
from app.services.firebase_service import firebase_service

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
)


@asynccontextmanager
async def lifespan(_: FastAPI):
    initialize_ai_model()
    firebase_service.initialize()
    yield


settings = get_settings()

app = FastAPI(
    title="RAKSHA AI 2.0 API",
    description=(
        "Intelligent Emergency Command & Resource Optimization Platform. "
        "Uses Scikit-learn ML, Computer Vision, NetworkX, and Google OR-Tools "
        "with simulated emergency responders."
    ),
    version="2.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Mount 1.0 + 2.0 routes under both /api/* and root /* for full compatibility
@app.get("/", tags=["Root"])
def root():
    return {
        "app": "RAKSHA AI 2.0 API",
        "status": "running",
        "docs": "/docs",
        "health": "/api/health",
    }


app.include_router(health.router)
app.include_router(auth.router)

app.include_router(incidents.router, prefix="/api/incidents")
app.include_router(incidents.router, prefix="/incidents")

app.include_router(analytics.router, prefix="/api/analytics")
app.include_router(analytics.router, prefix="/analytics")

app.include_router(image_analysis.router, prefix="/api/image-analysis")
app.include_router(image_analysis.router, prefix="/image-analysis")

app.include_router(resources.router, prefix="/api/resources")
app.include_router(resources.router, prefix="/resources")

app.include_router(optimization.router, prefix="/api/optimization")
app.include_router(optimization.router, prefix="/optimization")

app.include_router(notifications.router, prefix="/api/notifications")
app.include_router(notifications.router, prefix="/notifications")

app.include_router(simulation.router, prefix="/api/simulation")
app.include_router(simulation.router, prefix="/simulation")

app.include_router(stream.router, prefix="/api/stream")
app.include_router(stream.router, prefix="/stream")

app.include_router(voice.router, prefix="/api/voice")
app.include_router(voice.router, prefix="/voice")

app.include_router(volunteers.router, prefix="/api/volunteers")
app.include_router(volunteers.router, prefix="/volunteers")

app.include_router(urgency.router, prefix="/api/urgency")
app.include_router(urgency.router, prefix="/urgency")

app.include_router(ml_ops.router, prefix="/api/ml")
app.include_router(ml_ops.router, prefix="/ml")
