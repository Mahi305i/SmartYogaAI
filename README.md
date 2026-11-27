# SmartYogaAI – AI-Powered Yoga Pose Detection and Correction System

## 1. Project Overview

**SmartYogaAI** is an AI-powered yoga assistance system designed to help users practice yoga poses with improved accuracy and awareness. The application uses computer vision, pose estimation, and machine learning techniques to identify yoga poses and provide feedback based on the user's body posture.

The system combines a React-based frontend, a Python FastAPI backend, MediaPipe pose landmark detection, and machine learning models to support yoga pose recognition and practice.

The main objective of SmartYogaAI is to make yoga practice more accessible through technology by helping users understand yoga poses, monitor their posture, and track their practice progress.

## 2. Objectives

- Develop an AI-based system for yoga pose recognition.
- Detect human body landmarks using computer vision.
- Identify yoga poses using machine learning.
- Provide posture-related feedback during yoga practice.
- Display yoga pose information and instructions.
- Help users monitor their yoga practice progress.
- Build an interactive and user-friendly web application.

## 3. Key Features

### 3.1 Home Dashboard
- Provides an overview of the application.
- Displays the main features of SmartYogaAI.
- Offers navigation to different sections.

### 3.2 Yoga Pose Library
- Displays a collection of yoga poses.
- Provides pose-related information and details.
- Helps users explore different yoga exercises.

### 3.3 Yoga Pose Details
- Displays individual yoga pose information.
- Provides instructions and guidance for practicing poses.

### 3.4 AI-Based Pose Detection
- Uses MediaPipe to detect human body landmarks.
- Identifies important body joints and positions.
- Extracts pose-related features for machine learning prediction.

### 3.5 Real-Time Yoga Practice
- Uses the device camera to capture the user's posture.
- Detects body landmarks during practice.
- Provides posture-related feedback.
- Displays visual guidance using pose landmarks and personalized outlines.

### 3.6 Progress Dashboard
- Displays yoga practice progress.
- Helps users monitor their practice activity.

## 4. Technology Stack

| Component | Technologies |
|---|---|
| Frontend | React.js |
| Build Tool | Vite |
| Styling | CSS |
| Routing | React Router |
| Icons | Lucide React |
| Pose Detection | MediaPipe Tasks Vision |
| Backend | Python, FastAPI |
| Machine Learning | Scikit-learn |
| Computer Vision | OpenCV |
| Numerical Processing | NumPy, Pandas |
| Model Serialization | Joblib |
| ML Dataset | Yoga-82 |

## 5. System Architecture

SmartYogaAI follows a frontend-backend-machine-learning architecture.

### Frontend Layer
The frontend is developed using React.js and provides the user interface for yoga pose exploration, camera-based practice, and progress monitoring.

### Backend Layer
The backend is developed using FastAPI. It handles prediction requests and connects the frontend with the trained machine learning model.

### Machine Learning Layer
The machine learning component processes human pose landmarks, extracts relevant features, and predicts the corresponding yoga pose.

### Processing Flow

1. The user opens the SmartYogaAI application.
2. The user selects a yoga pose or starts practice.
3. The camera captures the user's body posture.
4. MediaPipe detects body landmarks.
5. Pose-related features are extracted.
6. The machine learning model predicts the yoga pose.
7. The application displays the prediction and posture-related feedback.

## 6. Machine Learning Implementation

### Dataset

The project uses the **Yoga-82 dataset** for yoga pose recognition model development.

The dataset contains images belonging to different yoga pose categories.

### Feature Extraction

MediaPipe Pose Landmarker is used to detect 33 body landmarks.

The extracted information is processed to create machine learning features, including:

- Body landmark coordinates.
- Landmark visibility information.
- Joint and body angles.
- Normalized body position features.

The extracted features are used as input to the machine learning models.

### Machine Learning Algorithms

The project evaluates the following algorithms:

**Random Forest Classifier**
- Uses multiple decision trees for classification.
- Combines predictions from individual trees.
- Selected as the final model based on the evaluation results.

**Support Vector Machine (SVM)**
- Used as an alternative classification algorithm.
- Evaluated against the Random Forest model.

### Model Evaluation Results

The following are the recorded evaluation results from the project.

| Metric | Random Forest | SVM |
|---|---:|---:|
| Validation Accuracy | 95.60% | 94.34% |
| Validation Macro F1-Score | 95.44% | 94.10% |

### Final Test Results

| Metric | Result |
|---|---:|
| Selected Model | Random Forest |
| Test Accuracy | 97.58% |
| Test Macro F1-Score | 97.26% |
| Test Samples | 165 |
| Number of Features | 144 |

The Random Forest model was selected based on its validation performance and achieved a test accuracy of 97.58%.

**Note:** The machine learning model was trained and evaluated on seven pose classes: Chair, Cobra, Downward Dog, Extended Revolved Triangle, Tree, Warrior I, and Warrior II. The frontend pose library may display additional poses that are not included in these seven trained classification classes.

## 7. Project Folder Structure

The project is organized into frontend, backend, machine learning, and documentation components.

```text
SmartYogaAI/
│
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── assets/
│   │   ├── components/
│   │   ├── data/
│   │   ├── pages/
│   │   ├── utils/
│   │   ├── App.jsx
│   │   ├── App.css
│   │   ├── index.css
│   │   └── main.jsx
│   ├── package.json
│   └── vite.config.js
│
├── backend/
│   └── app/
│       ├── routes/
│       │   └── prediction.py
│       ├── services/
│       │   └── prediction_service.py
│       └── main.py
│
├── ml/
│   ├── models/
│   │   ├── best_yoga_model.joblib
│   │   ├── svm_model.joblib
│   │   └── pose_landmarker_lite.task
│   │
│   ├── scripts/
│   │   ├── download_dataset.py
│   │   ├── feature_extraction.py
│   │   ├── inspect_dataset.py
│   │   ├── predict_image.py
│   │   └── train_models.py
│   │
│   └── results/
│       ├── classification_report.txt
│       ├── confusion_matrix.png
│       └── model_comparison.csv
│
├── docs/
│   ├── screenshots/
│   └── ml_evaluation/
│
└── README.md
```

*The structure above represents the intended organization. Keep only folders and files that are actually present in your final submission.*

## 8. Installation and Setup

### Prerequisites

Install the following software before running the project:

- Python 3.10 or a compatible version supported by the installed dependencies.
- Node.js and npm.
- Visual Studio Code or another code editor.
- Git (optional).

### Step 1: Clone the Repository

```bash
git clone <YOUR_GITHUB_REPOSITORY_URL>
```

Navigate to the project directory:

```bash
cd SmartYogaAI
```

### Step 2: Backend Setup

Create and activate a Python virtual environment if one does not already exist:

```bash
python -m venv .venv
```

On Windows PowerShell:

```powershell
.\.venv\Scripts\Activate.ps1
```

Install the backend dependencies using the provided requirements file:

```bash
pip install -r backend/requirements.txt
```

Start the FastAPI backend:

```bash
uvicorn app.main:app --reload --app-dir backend
```

The backend will be available at:

```text
http://127.0.0.1:8000
```

FastAPI interactive API documentation:

```text
http://127.0.0.1:8000/docs
```

### Step 3: Frontend Setup

Open another terminal and navigate to the frontend directory:

```bash
cd frontend
```

Install the dependencies:

```bash
npm install
```

Start the frontend development server:

```bash
npm run dev
```

Open the local URL displayed in the terminal, usually:

```text
http://localhost:5173
```

## 9. Backend API

The backend provides API endpoints for application health checks and yoga pose prediction.

| Method | Endpoint | Description |
|---|---|---|
| GET | `/` | Backend welcome or root endpoint |
| GET | `/health` | Health check |
| POST | `/api/predict` | Predict yoga pose from an uploaded image |

### Prediction API

**Endpoint:**

```text
POST /api/predict
```

**Input:** An image uploaded as multipart form data.

**Purpose:** Processes the uploaded image, detects pose landmarks, extracts features, and returns a machine learning prediction.

The API can be tested using the FastAPI Swagger interface at `/docs`.

## 10. Model Files

The trained model files are stored in the `ml/models/` directory.

| File | Purpose |
|---|---|
| `best_yoga_model.joblib` | Selected Random Forest model |
| `svm_model.joblib` | Support Vector Machine model |
| `pose_landmarker_lite.task` | MediaPipe pose landmark model |

These files are required for the corresponding machine learning prediction functionality.

## 11. Testing and Evaluation

The machine learning models were evaluated using accuracy and macro F1-score.

The project includes evaluation outputs such as:

- Classification report.
- Confusion matrix.
- Model comparison results.

These files are available in the `ml/results/` and `docs/ml_evaluation/` directories, depending on the final project organization.

The frontend can also be checked using:

```bash
npm run build
```

This command builds the production version of the frontend.

## 12. Applications

SmartYogaAI can be useful for:

- Beginners learning basic yoga poses.
- Individuals practicing yoga at home.
- Users who need visual posture guidance.
- Yoga learners who want to monitor their practice.
- Educational demonstrations of AI and computer vision.

## 13. Future Enhancements

The project can be improved with the following features:

- Support for more yoga pose categories.
- Improved posture correction and accuracy.
- Personalized yoga recommendations.
- User registration and authentication.
- Cloud-based progress storage.
- Detailed practice history and analytics.
- Mobile application integration.
- Improved feedback based on body joint angles.

## 14. Limitations

- Pose recognition depends on the quality of the camera input.
- Poor lighting and camera positioning may affect landmark detection.
- The trained machine learning model supports only its trained pose categories.
- The frontend pose library and machine learning classification classes are not necessarily identical.
- The system is intended as a yoga practice assistance tool and should not replace professional medical or yoga instruction.

## 15. Conclusion

SmartYogaAI demonstrates how artificial intelligence, machine learning, and computer vision can be combined to support yoga practice.

By integrating MediaPipe pose landmark detection, machine learning-based yoga pose classification, and an interactive React application, the system provides an approach to yoga pose recognition and posture guidance.

The project also demonstrates the practical application of Python, FastAPI, React.js, OpenCV, and Scikit-learn in developing an AI-powered web application.

## 16. Project Information

**Project Name:** SmartYogaAI

**Project Domain:** Artificial Intelligence, Machine Learning, and Computer Vision

**Frontend:** React.js

**Backend:** Python FastAPI

**Machine Learning:** Random Forest and Support Vector Machine

**Pose Estimation:** MediaPipe

**Dataset:** Yoga-82

**Purpose:** AI-Based Yoga Pose Detection and Practice Assistance

---

*Developed as an academic project to explore the application of artificial intelligence and computer vision in yoga pose recognition and practice assistance.*
