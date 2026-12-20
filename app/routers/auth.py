from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import City, User
from app.schemas import CityOut, LoginIn, TokenOut, UserOut
from app.security import create_token, get_current_user, verify_password

router = APIRouter(prefix="/api", tags=["Автентифікація і довідники"])


@router.post("/auth/login", response_model=TokenOut, summary="Вхід у систему")
def login(data: LoginIn, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == data.email.strip().lower()))
    if user is None or not user.is_active or not verify_password(data.password, user.password_hash):
        raise HTTPException(401, "Невірний email або пароль")
    return TokenOut(access_token=create_token(user), user=UserOut.model_validate(user))


@router.get("/auth/me", response_model=UserOut, summary="Поточний користувач")
def me(user: User = Depends(get_current_user)):
    return user


@router.get("/cities", response_model=list[CityOut], summary="Довідник міст")
def cities(q: str = "", db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    stmt = select(City).order_by(City.state, City.name)
    if q:
        stmt = stmt.where(City.name.ilike(f"%{q}%"))
    return db.scalars(stmt).all()
