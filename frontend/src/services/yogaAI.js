
const API_BASE_URL = "http://127.0.0.1:8000";

/**
 * Sends a webcam snapshot to the FastAPI Random Forest classifier.
 * @param {Blob} imageBlob - JPEG image captured from the webcam.
 */
export async function predictYogaPose(imageBlob) {
  if (!(imageBlob instanceof Blob) || imageBlob.size === 0) {
    throw new Error("Invalid webcam image.");
  }

  const formData = new FormData();

  formData.append("file", imageBlob, "yoga-frame.jpg");

  const response = await fetch(`${API_BASE_URL}/api/predict`, {
    method: "POST",
    body: formData,
  });

  if (!response.ok) {
    let message = `Prediction failed (${response.status}).`;

    try {
      const errorData = await response.json();
      message = errorData.detail || message;
    } catch {
      // Keep the default error message.
    }

    throw new Error(message);
  }

  const result = await response.json();

  if (!result.success || !result.predicted_pose) {
    throw new Error("The ML model did not return a valid prediction.");
  }

  return result;
}
