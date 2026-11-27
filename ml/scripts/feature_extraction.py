
from pathlib import Path
import cv2
import mediapipe as mp
import numpy as np
import pandas as pd

# --------------------------------------------------
# PATHS
# --------------------------------------------------

BASE_DIR = Path(__file__).resolve().parent.parent

DATASET_DIR = BASE_DIR / "dataset" / "raw"
OUTPUT_DIR = BASE_DIR / "dataset" / "processed"
MODEL_PATH = BASE_DIR / "models" / "pose_landmarker_lite.task"

OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

# --------------------------------------------------
# SELECTED YOGA CLASSES
# --------------------------------------------------

CLASS_MAPPING = {
    "Tree": "Tree_Pose_or_Vrksasana_",
    "Warrior_I": "Warrior_I_Pose_or_Virabhadrasana_I_",
    "Warrior_II": "Warrior_II_Pose_or_Virabhadrasana_II_",
    "Chair": "Chair_Pose_or_Utkatasana_",
    "Cobra": "Cobra_Pose_or_Bhujangasana_",
    "Downward_Dog": "Downward-Facing_Dog_pose_or_Adho_Mukha_Svanasana_",
    "Extended_Revolved_Triangle":
        "Extended_Revolved_Triangle_Pose_or_Utthita_Trikonasana_",
}

SPLITS = ["train", "valid", "test"]
IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".bmp", ".webp"}

# --------------------------------------------------
# MEDIAPIPE INITIALIZATION
# --------------------------------------------------

BaseOptions = mp.tasks.BaseOptions
PoseLandmarker = mp.tasks.vision.PoseLandmarker
PoseLandmarkerOptions = mp.tasks.vision.PoseLandmarkerOptions
VisionRunningMode = mp.tasks.vision.RunningMode

options = PoseLandmarkerOptions(
    base_options=BaseOptions(model_asset_path=str(MODEL_PATH)),
    running_mode=VisionRunningMode.IMAGE,
    num_poses=1,
    min_pose_detection_confidence=0.5,
    min_pose_presence_confidence=0.5
)

# --------------------------------------------------
# LANDMARK AND ANGLE FEATURES
# --------------------------------------------------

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
    """Calculate the angle ABC in degrees."""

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


def extract_features(image_path, landmarker):
    """Extract normalized pose landmarks and joint angles."""

    image = cv2.imread(str(image_path))

    if image is None:
        return None

    image_rgb = cv2.cvtColor(image, cv2.COLOR_BGR2RGB)

    mp_image = mp.Image(
        image_format=mp.ImageFormat.SRGB,
        data=image_rgb
    )

    result = landmarker.detect(mp_image)

    if not result.pose_landmarks:
        return None

    landmarks = result.pose_landmarks[0]

    if len(landmarks) != 33:
        return None

    width = image.shape[1]
    height = image.shape[0]

    # Convert normalized landmarks into pixel coordinates.
    points = np.array([
        [lm.x * width, lm.y * height, lm.z * width]
        for lm in landmarks
    ], dtype=float)

    visibility = np.array([
        lm.visibility for lm in landmarks
    ], dtype=float)

    # Center coordinates around the midpoint of the hips.
    hip_center = (points[23] + points[24]) / 2

    # Use shoulder-to-hip distance for scale normalization.
    shoulder_center = (points[11] + points[12]) / 2
    torso_length = np.linalg.norm(shoulder_center[:2] - hip_center[:2])

    if torso_length < 1e-6:
        return None

    normalized_points = (points - hip_center) / torso_length

    features = {}

    # 33 landmarks x 3 coordinates.
    for i, name in enumerate(LANDMARK_NAMES):
        features[f"{name}_x"] = normalized_points[i][0]
        features[f"{name}_y"] = normalized_points[i][1]
        features[f"{name}_z"] = normalized_points[i][2]

    # 33 visibility values.
    for i, name in enumerate(LANDMARK_NAMES):
        features[f"{name}_visibility"] = visibility[i]

    # Joint angles.
    for angle_name, indices in ANGLE_JOINTS.items():
        a, b, c = indices

        features[angle_name] = calculate_angle(
            normalized_points[a],
            normalized_points[b],
            normalized_points[c]
        )

    return features


# --------------------------------------------------
# PROCESS DATASET
# --------------------------------------------------

def main():

    if not MODEL_PATH.exists():
        raise FileNotFoundError(f"MediaPipe model not found: {MODEL_PATH}")

    print("Starting Yoga Pose Feature Extraction")
    print("Dataset:", DATASET_DIR)
    print("Output:", OUTPUT_DIR)

    with PoseLandmarker.create_from_options(options) as landmarker:

        for split in SPLITS:

            split_dir = DATASET_DIR / split

            if not split_dir.exists():
                print(f"Skipping missing split: {split}")
                continue

            rows = []
            total_images = 0
            detected_images = 0

            print(f"\nProcessing {split.upper()} dataset...")

            for class_label, folder_name in CLASS_MAPPING.items():

                class_dir = split_dir / folder_name

                if not class_dir.exists():
                    print(f"WARNING: Missing class folder: {folder_name}")
                    continue

                image_paths = [
                    p for p in class_dir.rglob("*")
                    if p.is_file()
                    and p.suffix.lower() in IMAGE_EXTENSIONS
                ]

                print(f"{class_label}: {len(image_paths)} images")

                for image_path in image_paths:

                    total_images += 1

                    try:
                        features = extract_features(
                            image_path,
                            landmarker
                        )

                        if features is None:
                            continue

                        features["label"] = class_label
                        features["split"] = split
                        features["image_path"] = str(image_path)

                        rows.append(features)
                        detected_images += 1

                    except Exception as error:
                        print(
                            f"Error processing {image_path.name}: {error}"
                        )

            if rows:
                dataframe = pd.DataFrame(rows)

                output_file = OUTPUT_DIR / f"{split}_features.csv"

                dataframe.to_csv(output_file, index=False)

                print(f"\nSaved: {output_file}")
                print("Successful detections:", detected_images)
                print("Total images checked:", total_images)
                print("Failed or undetected:", total_images - detected_images)
                print("CSV rows:", len(dataframe))

            else:
                print(f"No pose landmarks extracted for {split}.")

    print("\nFeature extraction finished!")


if __name__ == "__main__":
    main()
