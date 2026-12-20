"""Точка входу: запуск командою  uvicorn app.main:app --reload"""
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.config import BASE_DIR
from app.database import Base, engine
from app.routers import auth, directory, loads, reports, trips

@asynccontextmanager
async def lifespan(_app: FastAPI):
    Base.metadata.create_all(bind=engine)  # створює таблиці, якщо їх ще немає
    yield


app = FastAPI(
    lifespan=lifespan,
    title="SprinterFlow API",
    description="Веб-орієнтована автоматизована система управління транспортними перевезеннями",
    version="1.0.0",
)

app.include_router(auth.router)
app.include_router(directory.router)
app.include_router(loads.router)
app.include_router(trips.router)
app.include_router(reports.router)


STATIC = BASE_DIR / "static"
app.mount("/static", StaticFiles(directory=STATIC), name="static")


@app.get("/", include_in_schema=False)
def index():
    return FileResponse(STATIC / "index.html")
