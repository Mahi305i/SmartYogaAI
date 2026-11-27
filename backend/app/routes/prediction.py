
from fastapi import APIRouter, UploadFile, File, HTTPException

from app.services.prediction_service import predict_pose

router = APIRouter(prefix="/api", tags=["Yoga Prediction"])

MAX_FILE_SIZE = 8 * 1024 * 1024


@router.post("/predict")
async def predict(file: UploadFile = File(...)):

    if file.content_type not in [
        "image/jpeg",
        "image/png",
        "image/webp"
    ]:
        raise HTTPException(
            status_code=415,
            detail="Upload a JPEG, PNG or WEBP image."
        )

    image_bytes = await file.read(MAX_FILE_SIZE + 1)

    if not image_bytes:
        raise HTTPException(
            status_code=400,
            detail="Uploaded image is empty."
        )

    if len(image_bytes) > MAX_FILE_SIZE:
        raise HTTPException(
            status_code=413,
            detail="Image must be smaller than 8 MB."
        )

    try:
        return predict_pose(image_bytes)

    except ValueError as error:
        raise HTTPException(
            status_code=422,
            detail=str(error)
        )

    except Exception as error:
        print("Prediction error:", repr(error))
        raise HTTPException(
            status_code=500,
            detail="Prediction failed. Check the backend logs."
        )
