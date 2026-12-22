"""Visual AI Image Analysis endpoints."""

from fastapi import APIRouter, File, HTTPException, UploadFile, status

from app.schemas import VisualAnalysisSchema
from app.services.vision_service import analyze_emergency_image

router = APIRouter(tags=["Image Analysis"])


@router.post("/analyze", response_model=VisualAnalysisSchema)
async def analyze_image(file: UploadFile = File(...)):
    """Analyze an uploaded emergency photograph and generate structured indicators."""
    try:
        content = await file.read()
        return analyze_emergency_image(content, filename=file.filename or "upload.jpg")
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc
