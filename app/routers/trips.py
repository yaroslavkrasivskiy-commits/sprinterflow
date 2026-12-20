"""Рейси: перегляд, зміна статусів, документи."""
import uuid
from pathlib import Path

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import ALLOWED_EXTENSIONS, MAX_UPLOAD_MB, UPLOAD_DIR
from app.database import get_db
from app.models import DOC_TYPES, Document, Trip, User
from app.schemas import DocumentOut, StatusIn, TripOut
from app.security import get_current_user
from app.services import trip_status

router = APIRouter(prefix="/api/trips", tags=["Рейси"])

ACTIVE = ("booked", "dispatched", "at_pickup", "loaded", "in_transit", "delivered", "pod_received")


def trip_out(trip: Trip) -> TripOut:
    out = TripOut.model_validate(trip)
    out.next_statuses = sorted(trip_status.TRANSITIONS[trip.status],
                               key=lambda s: list(trip_status.TRANSITIONS).index(s))
    return out


def _trip(db: Session, trip_id: int, user: User) -> Trip:
    trip = db.get(Trip, trip_id)
    if trip is None:
        raise HTTPException(404, "Рейс не знайдено")
    if user.role == "driver" and trip.driver_id != user.driver_id:
        raise HTTPException(403, "Недостатньо прав доступу")
    return trip


@router.get("", response_model=list[TripOut])
def list_trips(status: str | None = None, active: bool = False,
               db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    stmt = select(Trip).order_by(Trip.booked_at.desc())
    if user.role == "driver":
        stmt = stmt.where(Trip.driver_id == user.driver_id)
    if status:
        stmt = stmt.where(Trip.status == status)
    if active:
        stmt = stmt.where(Trip.status.in_(ACTIVE))
    return [trip_out(t) for t in db.scalars(stmt).all()]


@router.get("/{trip_id}", response_model=TripOut)
def get_trip(trip_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return trip_out(_trip(db, trip_id, user))


@router.post("/{trip_id}/status", response_model=TripOut, summary="Змінити статус рейсу")
def set_status(trip_id: int, data: StatusIn, db: Session = Depends(get_db),
               user: User = Depends(get_current_user)):
    trip = _trip(db, trip_id, user)
    trip_status.change_status(trip, data.status, user, data.comment)
    db.commit()
    db.refresh(trip)
    return trip_out(trip)


@router.post("/{trip_id}/documents", response_model=DocumentOut, status_code=201,
             summary="Завантажити документ рейсу")
async def upload_document(trip_id: int, doc_type: str = Form(...), file: UploadFile = File(...),
                          db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    trip = _trip(db, trip_id, user)
    if doc_type not in DOC_TYPES:
        raise HTTPException(422, f"Тип документа має бути одним із: {', '.join(DOC_TYPES)}")
    ext = Path(file.filename or "").suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(422, "Дозволені формати: PDF, JPG, PNG")
    content = await file.read()
    if len(content) > MAX_UPLOAD_MB * 1024 * 1024:
        raise HTTPException(413, f"Файл більший за {MAX_UPLOAD_MB} МБ")
    if not content:
        raise HTTPException(422, "Файл порожній")

    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    stored = f"{trip.id}_{uuid.uuid4().hex}{ext}"
    (UPLOAD_DIR / stored).write_bytes(content)
    doc = Document(trip_id=trip.id, doc_type=doc_type, filename=Path(file.filename).name,
                   stored_path=stored, size_bytes=len(content), uploaded_by_id=user.id)
    db.add(doc)
    db.commit()
    db.refresh(doc)
    return doc


@router.get("/documents/{doc_id}", summary="Завантажити файл документа")
def download_document(doc_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    doc = db.get(Document, doc_id)
    if doc is None:
        raise HTTPException(404, "Документ не знайдено")
    _trip(db, doc.trip_id, user)
    path = UPLOAD_DIR / doc.stored_path
    if not path.exists():
        raise HTTPException(404, "Файл відсутній на сервері")
    return FileResponse(path, filename=doc.filename)
