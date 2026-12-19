import logging
from contextlib import asynccontextmanager
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from . import models  # noqa: F401
from .config import CORS_ORIGINS
from .database import Base, engine
from .routes.api import router
from .services import ml_service

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
log = logging.getLogger("technova")


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(engine)
    ml_service.load()  # trains automatically if model.pkl is missing
    log.info("TECHNOVA ready (demonstration mode - synthetic data only)")
    yield


app = FastAPI(title="TECHNOVA API", version="1.0.0", lifespan=lifespan,
              description="Decision-support DEMONSTRATION. Not a medical device. All data is simulated.")
app.add_middleware(CORSMiddleware, allow_origins=CORS_ORIGINS, allow_methods=["*"], allow_headers=["*"])
app.include_router(router)


@app.exception_handler(Exception)
async def safe_errors(request: Request, exc: Exception):
    log.exception("unhandled error on %s", request.url.path)  # stack trace stays server-side
    return JSONResponse(status_code=500, content={"detail": "Internal error. See server logs."})
