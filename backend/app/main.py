
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.routes.prediction import router as prediction_router
from app.services import prediction_service


@asynccontextmanager
async def lifespan(app: FastAPI):
    print("SmartYogaAI ML backend started.")
    yield
    prediction_service.landmarker.close()
    print("SmartYogaAI ML backend stopped.")


app = FastAPI(
    title="SmartYogaAI API",
    description="AI-powered yoga pose recognition API",
    version="1.0.0",
    lifespan=lifespan
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173"
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"]
)

app.include_router(prediction_router)


@app.get("/")
def home():
    return {
        "message": "SmartYogaAI backend is running",
        "status": "online"
    }


@app.get("/health")
def health():
    return {
        "status": "healthy",
        "model": "Random Forest",
        "classes": prediction_service.classifier.classes_.tolist()
    }
