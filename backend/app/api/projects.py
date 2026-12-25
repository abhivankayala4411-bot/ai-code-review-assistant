from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.database import get_db
from app.models import User
from app.schemas import ProjectOut
from app.services.review_service import list_projects

router = APIRouter()


@router.get("", response_model=list[ProjectOut])
def get_projects(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return list_projects(db, current_user.id)
