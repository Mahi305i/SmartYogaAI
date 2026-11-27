
from pathlib import Path
import sys
import joblib
import cv2
import mediapipe as mp
import numpy as np
import pandas as pd

BASE_DIR = Path(__file__).resolve().parent.parent
MODEL_PATH = BASE_DIR / "models" / "best_yoga_model.joblib"
LANDMARKER_PATH = BASE_DIR / "models" / "pose_landmarker_lite.task"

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
    a, b, c = map(lambda p: np.array(p, dtype=float), (a, b, c))
    ba = a - b
    bc = c - b
    denominator = np.linalg.norm(ba) * np.linalg.norm(bc)

    if denominator < 1e-8:
        return 0.0

    cosine = np.dot(ba, bc) / denominator
    return float(np.degrees(np.arccos(np.clip(cosine, -1, 1))))


def extract_features(image_path, landmarker):
    image = cv2.imread(str(image_path))

    if image is None:
        raise ValueError("Could not read image.")

    rgb = cv2.cvtColor(image, cv2.COLOR_BGR2RGB)

    mp_image = mp.Image(
        image_format=mp.ImageFormat.SRGB,
        data=rgb
    )

    result = landmarker.detect(mp_image)

    if not result.pose_landmarks:
        raise ValueError("No human pose detected in this image.")

    landmarks = result.pose_landmarks[0]

    width, height = image.shape[1], image.shape[0]

    points = np.array([
        [lm.x * width, lm.y * height, lm.z * width]
        for lm in landmarks
    ], dtype=float)

    visibility = np.array([
        lm.visibility for lm in landmarks
    ], dtype=float)

    hip_center = (points[23] + points[24]) / 2
    shoulder_center = (points[11] + points[12]) / 2

    torso_length = np.linalg.norm(
        shoulder_center[:2] - hip_center[:2]
    )

    if torso_length < 1e-6:
        raise ValueError("Invalid body landmarks.")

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
            normalized[a], normalized[b], normalized[c]
        )

    return features


def main():
    if len(sys.argv) < 2:
        print('Usage: python scripts/predict_image.py "path_to_image"')
        return

    image_path = Path(sys.argv[1])

    if not image_path.exists():
        print("Image not found:", image_path)
        return

    model = joblib.load(MODEL_PATH)

    options = mp.tasks.vision.PoseLandmarkerOptions(
        base_options=mp.tasks.BaseOptions(
            model_asset_path=str(LANDMARKER_PATH)
        ),
        running_mode=mp.tasks.vision.RunningMode.IMAGE,
        num_poses=1,
        min_pose_detection_confidence=0.5,
        min_pose_presence_confidence=0.5
    )

    with mp.tasks.vision.PoseLandmarker.create_from_options(options) as landmarker:
        features = extract_features(image_path, landmarker)

    # Preserve the exact feature order used during training.
    input_df = pd.DataFrame([features]).reindex(
        columns=model.feature_names_in_
    )

    prediction = model.predict(input_df)[0]

    print("\nPredicted yoga pose:", prediction)

    if hasattr(model, "predict_proba"):
        probabilities = model.predict_proba(input_df)[0]

        print("\nClass probabilities:")

        for label, probability in sorted(
            zip(model.classes_, probabilities),
            key=lambda item: item[1],
            reverse=True
        ):
            print(f"{label}: {probability * 100:.2f}%")


if __name__ == "__main__":
    main()
