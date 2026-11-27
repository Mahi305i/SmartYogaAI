
from pathlib import Path
from threading import Lock

import cv2
import joblib
import mediapipe as mp
import numpy as np
import pandas as pd


# Project paths
ROOT_DIR = Path(__file__).resolve().parents[3]

MODEL_PATH = ROOT_DIR / "ml" / "models" / "best_yoga_model.joblib"
LANDMARKER_PATH = ROOT_DIR / "ml" / "models" / "pose_landmarker_lite.task"

if not MODEL_PATH.exists():
    raise FileNotFoundError(f"Classifier not found: {MODEL_PATH}")

if not LANDMARKER_PATH.exists():
    raise FileNotFoundError(f"MediaPipe model not found: {LANDMARKER_PATH}")


# Load classifier once
classifier = joblib.load(MODEL_PATH)


LANDMARK_NAMES = [
    "nose",
    "left_eye_inner", "left_eye", "left_eye_outer",
    "right_eye_inner", "right_eye", "right_eye_outer",
    "left_ear", "right_ear",
    "mouth_left", "mouth_right",
    "left_shoulder", "right_shoulder",
    "left_elbow", "right_elbow",
    "left_wrist", "right_wrist",
    "left_pinky", "right_pinky",
    "left_index", "right_index",
    "left_thumb", "right_thumb",
    "left_hip", "right_hip",
    "left_knee", "right_knee",
    "left_ankle", "right_ankle",
    "left_heel", "right_heel",
    "left_foot_index", "right_foot_index"
]

ANGLE_JOINTS = {
    "left_elbow_angle": (11, 13, 15),
    "right_elbow_angle": (12, 14, 16),
    "left_shoulder_angle": (13, 11, 23),
    "right_shoulder_angle": (14, 12, 24),
    "left_hip_angle": (11, 23, 25),
    "right_hip_angle": (12, 24, 26),
    "left_knee_angle": (23, 25, 27),
    "right_knee_angle": (24, 26, 28),
    "left_ankle_angle": (25, 27, 31),
    "right_ankle_angle": (26, 28, 32),
    "left_body_angle": (11, 23, 27),
    "right_body_angle": (12, 24, 28),
}


def calculate_angle(a, b, c):
    a = np.array(a, dtype=float)
    b = np.array(b, dtype=float)
    c = np.array(c, dtype=float)

    ba = a - b
    bc = c - b

    denominator = np.linalg.norm(ba) * np.linalg.norm(bc)

    if denominator < 1e-8:
        return 0.0

    cosine = np.dot(ba, bc) / denominator
    cosine = np.clip(cosine, -1.0, 1.0)

    return float(np.degrees(np.arccos(cosine)))


# Initialize MediaPipe once and protect inference with a lock.
BaseOptions = mp.tasks.BaseOptions
PoseLandmarker = mp.tasks.vision.PoseLandmarker
PoseLandmarkerOptions = mp.tasks.vision.PoseLandmarkerOptions
VisionRunningMode = mp.tasks.vision.RunningMode

options = PoseLandmarkerOptions(
    base_options=BaseOptions(
        model_asset_path=str(LANDMARKER_PATH)
    ),
    running_mode=VisionRunningMode.IMAGE,
    num_poses=1,
    min_pose_detection_confidence=0.5,
    min_pose_presence_confidence=0.5
)

landmarker = PoseLandmarker.create_from_options(options)
inference_lock = Lock()


def extract_features(image_bytes: bytes):
    # Decode uploaded image.
    image_array = np.frombuffer(image_bytes, dtype=np.uint8)
    image = cv2.imdecode(image_array, cv2.IMREAD_COLOR)

    if image is None:
        raise ValueError("Invalid or unsupported image.")

    height, width = image.shape[:2]

    if height < 2 or width < 2:
        raise ValueError("Image dimensions are invalid.")

    image_rgb = cv2.cvtColor(image, cv2.COLOR_BGR2RGB)

    mp_image = mp.Image(
        image_format=mp.ImageFormat.SRGB,
        data=image_rgb
    )

    # Run MediaPipe inference.
    with inference_lock:
        result = landmarker.detect(mp_image)

    if not result.pose_landmarks:
        raise ValueError("No human pose detected. Keep your full body visible.")

    landmarks = result.pose_landmarks[0]

    if len(landmarks) != 33:
        raise ValueError("Could not detect all 33 body landmarks.")

    points = np.array([
        [lm.x * width, lm.y * height, lm.z * width]
        for lm in landmarks
    ], dtype=float)

    visibility = np.array([
        lm.visibility for lm in landmarks
    ], dtype=float)

    # Same normalization used during model training.
    hip_center = (points[23] + points[24]) / 2
    shoulder_center = (points[11] + points[12]) / 2

    torso_length = np.linalg.norm(
        shoulder_center[:2] - hip_center[:2]
    )

    if torso_length < 1e-6:
        raise ValueError("Invalid body landmarks. Try another image.")

    normalized = (points - hip_center) / torso_length

    features = {}

    for i, name in enumerate(LANDMARK_NAMES):
        features[f"{name}_x"] = normalized[i][0]
        features[f"{name}_y"] = normalized[i][1]
        features[f"{name}_z"] = normalized[i][2]

    for i, name in enumerate(LANDMARK_NAMES):
        features[f"{name}_visibility"] = visibility[i]

    for name, indices in ANGLE_JOINTS.items():
        a, b, c = indices
        features[name] = calculate_angle(
            normalized[a],
            normalized[b],
            normalized[c]
        )

    return features


def predict_pose(image_bytes: bytes):
    features = extract_features(image_bytes)

    # Match exact training feature names and ordering.
    input_df = pd.DataFrame([features]).reindex(
        columns=classifier.feature_names_in_
    )

    prediction = str(classifier.predict(input_df)[0])

    probabilities = classifier.predict_proba(input_df)[0]

    class_probabilities = {
        str(label): round(float(probability), 6)
        for label, probability in zip(
            classifier.classes_,
            probabilities
        )
    }

    confidence = class_probabilities[prediction]

    return {
        "success": True,
        "predicted_pose": prediction,
        "confidence": confidence,
        "confidence_percentage": round(confidence * 100, 2),
        "probabilities": class_probabilities
    }
