
from pathlib import Path
import joblib
import numpy as np
import pandas as pd
import matplotlib.pyplot as plt

from sklearn.ensemble import RandomForestClassifier
from sklearn.svm import SVC
from sklearn.pipeline import Pipeline
from sklearn.impute import SimpleImputer
from sklearn.preprocessing import StandardScaler
from sklearn.metrics import (
    accuracy_score,
    f1_score,
    classification_report,
    confusion_matrix,
    ConfusionMatrixDisplay
)

# --------------------------------------------------
# PATHS
# --------------------------------------------------

BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = BASE_DIR / "dataset" / "processed"
MODEL_DIR = BASE_DIR / "models"
RESULT_DIR = BASE_DIR / "results"

MODEL_DIR.mkdir(parents=True, exist_ok=True)
RESULT_DIR.mkdir(parents=True, exist_ok=True)

# --------------------------------------------------
# LOAD DATA
# --------------------------------------------------

train_df = pd.read_csv(DATA_DIR / "train_features.csv")
valid_df = pd.read_csv(DATA_DIR / "valid_features.csv")
test_df = pd.read_csv(DATA_DIR / "test_features.csv")

TARGET = "label"

# Metadata columns must not be used as model inputs.
METADATA_COLUMNS = ["label", "split", "image_path"]

feature_columns = [
    col for col in train_df.columns
    if col not in METADATA_COLUMNS
]

X_train = train_df[feature_columns].replace(
    [np.inf, -np.inf], np.nan
)
y_train = train_df[TARGET]

X_valid = valid_df[feature_columns].reindex(
    columns=feature_columns
).replace([np.inf, -np.inf], np.nan)
y_valid = valid_df[TARGET]

X_test = test_df[feature_columns].reindex(
    columns=feature_columns
).replace([np.inf, -np.inf], np.nan)
y_test = test_df[TARGET]

print("Training samples:", len(X_train))
print("Validation samples:", len(X_valid))
print("Testing samples:", len(X_test))
print("Number of features:", len(feature_columns))

print("\nTraining class distribution:")
print(y_train.value_counts())

# --------------------------------------------------
# DEFINE MODELS
# --------------------------------------------------

models = {
    "RandomForest": Pipeline([
        ("imputer", SimpleImputer(strategy="median")),
        ("classifier", RandomForestClassifier(
            n_estimators=400,
            max_depth=None,
            min_samples_split=2,
            class_weight="balanced",
            random_state=42,
            n_jobs=-1
        ))
    ]),

    "SVM": Pipeline([
        ("imputer", SimpleImputer(strategy="median")),
        ("scaler", StandardScaler()),
        ("classifier", SVC(
            kernel="rbf",
            C=10,
            gamma="scale",
            class_weight="balanced",
            probability=True,
            random_state=42
        ))
    ])
}

# --------------------------------------------------
# TRAIN AND VALIDATE
# --------------------------------------------------

validation_results = {}
trained_models = {}

for name, model in models.items():

    print(f"\nTraining {name}...")

    model.fit(X_train, y_train)

    predictions = model.predict(X_valid)

    accuracy = accuracy_score(y_valid, predictions)
    macro_f1 = f1_score(
        y_valid,
        predictions,
        average="macro",
        zero_division=0
    )

    validation_results[name] = {
        "accuracy": accuracy,
        "macro_f1": macro_f1
    }

    trained_models[name] = model

    print(f"{name} validation accuracy: {accuracy:.4f}")
    print(f"{name} validation macro F1: {macro_f1:.4f}")

    model_path = MODEL_DIR / f"{name.lower()}_model.joblib"
    joblib.dump(model, model_path)

    print("Saved:", model_path)

# --------------------------------------------------
# SELECT BEST MODEL USING VALIDATION MACRO F1
# --------------------------------------------------

best_name = max(
    validation_results,
    key=lambda name: validation_results[name]["macro_f1"]
)

best_model = trained_models[best_name]

print("\nSelected model:", best_name)

# --------------------------------------------------
# FINAL TEST EVALUATION
# --------------------------------------------------

test_predictions = best_model.predict(X_test)

test_accuracy = accuracy_score(y_test, test_predictions)
test_macro_f1 = f1_score(
    y_test,
    test_predictions,
    average="macro",
    zero_division=0
)

print("\n========== FINAL TEST RESULTS ==========")
print("Model:", best_name)
print(f"Test accuracy: {test_accuracy:.4f}")
print(f"Test macro F1: {test_macro_f1:.4f}")

labels = sorted(y_train.unique())

report = classification_report(
    y_test,
    test_predictions,
    labels=labels,
    zero_division=0
)

print("\nClassification Report:")
print(report)

# --------------------------------------------------
# SAVE FINAL MODEL AND RESULTS
# --------------------------------------------------

joblib.dump(
    best_model,
    MODEL_DIR / "best_yoga_model.joblib"
)

with open(RESULT_DIR / "classification_report.txt", "w") as file:
    file.write(f"Selected model: {best_name}\n")
    file.write(f"Test accuracy: {test_accuracy:.4f}\n")
    file.write(f"Test macro F1: {test_macro_f1:.4f}\n\n")
    file.write(report)

# Save model comparison.
comparison = pd.DataFrame(validation_results).T
comparison.to_csv(RESULT_DIR / "model_comparison.csv")

# Save confusion matrix.
cm = confusion_matrix(
    y_test,
    test_predictions,
    labels=labels
)

display = ConfusionMatrixDisplay(
    confusion_matrix=cm,
    display_labels=labels
)

fig, ax = plt.subplots(figsize=(12, 10))
display.plot(
    ax=ax,
    xticks_rotation=45,
    cmap="Blues",
    colorbar=False
)
plt.title(f"{best_name} - Test Confusion Matrix")
plt.tight_layout()
plt.savefig(
    RESULT_DIR / "confusion_matrix.png",
    dpi=300
)
plt.close()

print("\nTraining and evaluation completed!")
print("Best model:", MODEL_DIR / "best_yoga_model.joblib")
print("Results folder:", RESULT_DIR)
