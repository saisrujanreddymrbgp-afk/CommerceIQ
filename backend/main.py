"""
CommerceIQ - FastAPI Application Entry Point
"""

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import router
from app.services.workspace_service import workspace_manager


@asynccontextmanager
async def lifespan(app: FastAPI):
    workspace_manager.initialize()
    yield


app = FastAPI(
    title="CommerceIQ API",
    description="Turn E-Commerce Data Into Intelligent Business Decisions.",
    version="3.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(router)


@app.get("/")
def root():
    return {"name": "CommerceIQ API", "version": "3.0.0", "docs": "/docs"}
