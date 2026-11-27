export const LANDMARKS = {
  NOSE: 0,
  LEFT_SHOULDER: 11,
  RIGHT_SHOULDER: 12,
  LEFT_ELBOW: 13,
  RIGHT_ELBOW: 14,
  LEFT_WRIST: 15,
  RIGHT_WRIST: 16,
  LEFT_HIP: 23,
  RIGHT_HIP: 24,
  LEFT_KNEE: 25,
  RIGHT_KNEE: 26,
  LEFT_ANKLE: 27,
  RIGHT_ANKLE: 28,
  LEFT_HEEL: 29,
  RIGHT_HEEL: 30,
  LEFT_FOOT_INDEX: 31,
  RIGHT_FOOT_INDEX: 32,
};

export const DEFAULT_VISIBILITY_LANDMARKS = [
  LANDMARKS.LEFT_SHOULDER,
  LANDMARKS.RIGHT_SHOULDER,
  LANDMARKS.LEFT_HIP,
  LANDMARKS.RIGHT_HIP,
  LANDMARKS.LEFT_KNEE,
  LANDMARKS.RIGHT_KNEE,
  LANDMARKS.LEFT_ANKLE,
  LANDMARKS.RIGHT_ANKLE,
];

export function getLandmark(landmarks, index) {
  const point = landmarks?.[index];
  return point && Number.isFinite(point.x) && Number.isFinite(point.y)
    ? point
    : null;
}

export function checkVisibility(point, threshold = 0.45) {
  if (!point) return false;
  return point.visibility === undefined || point.visibility >= threshold;
}

export function visibleLandmarks(landmarks, indices, threshold = 0.45) {
  return indices.filter((index) => checkVisibility(getLandmark(landmarks, index), threshold));
}

export function hasRequiredLandmarks(landmarks, indices, threshold = 0.45) {
  return indices.every((index) => checkVisibility(getLandmark(landmarks, index), threshold));
}

export function distance(a, b) {
  if (!a || !b) return null;
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function calculateAngle(a, b, c) {
  if (!a || !b || !c) return 0;

  const radians =
    Math.atan2(c.y - b.y, c.x - b.x) -
    Math.atan2(a.y - b.y, a.x - b.x);
  const angle = Math.abs((radians * 180) / Math.PI);
  return angle > 180 ? 360 - angle : angle;
}

export function rangeScore(value, min, max, tolerance = 20) {
  if (!Number.isFinite(value)) return 0;
  if (value >= min && value <= max) return 100;
  const difference = value < min ? min - value : value - max;
  return Math.max(0, Math.min(100, 100 - (difference / tolerance) * 100));
}

export function similarityScore(value, target, tolerance) {
  if (!Number.isFinite(value) || !Number.isFinite(target) || tolerance <= 0) return 0;
  return Math.max(0, Math.min(100, 100 - (Math.abs(value - target) / tolerance) * 100));
}

export function midpoint(a, b) {
  if (!a || !b) return null;
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

export function bodyScale(landmarks) {
  const shoulders = midpoint(
    getLandmark(landmarks, LANDMARKS.LEFT_SHOULDER),
    getLandmark(landmarks, LANDMARKS.RIGHT_SHOULDER),
  );
  const hips = midpoint(
    getLandmark(landmarks, LANDMARKS.LEFT_HIP),
    getLandmark(landmarks, LANDMARKS.RIGHT_HIP),
  );
  const torso = distance(shoulders, hips);
  if (torso && torso > 0.01) return torso;

  const shoulderWidth = distance(
    getLandmark(landmarks, LANDMARKS.LEFT_SHOULDER),
    getLandmark(landmarks, LANDMARKS.RIGHT_SHOULDER),
  );
  return shoulderWidth && shoulderWidth > 0.01 ? shoulderWidth : 1;
}

export function torsoCenters(landmarks) {
  return {
    shoulders: midpoint(
      getLandmark(landmarks, LANDMARKS.LEFT_SHOULDER),
      getLandmark(landmarks, LANDMARKS.RIGHT_SHOULDER),
    ),
    hips: midpoint(
      getLandmark(landmarks, LANDMARKS.LEFT_HIP),
      getLandmark(landmarks, LANDMARKS.RIGHT_HIP),
    ),
  };
}

export function visibilityScore(landmarks, indices = DEFAULT_VISIBILITY_LANDMARKS) {
  if (!landmarks || indices.length === 0) return 0;
  const total = indices.reduce((sum, index) => {
    const point = getLandmark(landmarks, index);
    return sum + (point ? point.visibility ?? 1 : 0);
  }, 0);
  return Math.round((total / indices.length) * 100);
}

export function alignmentScore(a, b, scale = 1, tolerance = 0.18) {
  if (!a || !b || scale <= 0) return 0;
  return rangeScore(Math.abs(a.y - b.y) / scale, 0, tolerance, tolerance);
}

export function torsoVerticalScore(landmarks, tolerance = 0.22) {
  const { shoulders, hips } = torsoCenters(landmarks);
  const scale = bodyScale(landmarks);
  if (!shoulders || !hips) return 0;
  return rangeScore(Math.abs(shoulders.x - hips.x) / scale, 0, tolerance, tolerance);
}

export function jointAngle(landmarks, a, b, c) {
  const first = getLandmark(landmarks, a);
  const middle = getLandmark(landmarks, b);
  const last = getLandmark(landmarks, c);
  if (!first || !middle || !last) return null;
  return calculateAngle(first, middle, last);
}

export function analyzeTreePose(landmarks, poseConfig = {}) {
  const required = [
    LANDMARKS.LEFT_HIP,
    LANDMARKS.RIGHT_HIP,
    LANDMARKS.LEFT_KNEE,
    LANDMARKS.RIGHT_KNEE,
    LANDMARKS.LEFT_ANKLE,
    LANDMARKS.RIGHT_ANKLE,
  ];
  const visibility = visibilityScore(landmarks, required);
  if (!hasRequiredLandmarks(landmarks, required)) {
    return {
      match: 0,
      standingLeg: 0,
      raisedLeg: 0,
      torso: 0,
      footPlacement: 0,
      visibility,
      feedback: "Move back so your full body is visible.",
    };
  }

  const leftKnee = jointAngle(
    landmarks,
    LANDMARKS.LEFT_HIP,
    LANDMARKS.LEFT_KNEE,
    LANDMARKS.LEFT_ANKLE,
  );
  const rightKnee = jointAngle(
    landmarks,
    LANDMARKS.RIGHT_HIP,
    LANDMARKS.RIGHT_KNEE,
    LANDMARKS.RIGHT_ANKLE,
  );
  const standing = leftKnee >= rightKnee ? "left" : "right";
  const standingKnee = standing === "left" ? leftKnee : rightKnee;
  const raisedKnee = standing === "left" ? rightKnee : leftKnee;
  const standingAnkle = getLandmark(
    landmarks,
    standing === "left" ? LANDMARKS.LEFT_ANKLE : LANDMARKS.RIGHT_ANKLE,
  );
  const raisedAnkle = getLandmark(
    landmarks,
    standing === "left" ? LANDMARKS.RIGHT_ANKLE : LANDMARKS.LEFT_ANKLE,
  );
  const scale = bodyScale(landmarks);
  const footDistance = distance(raisedAnkle, standingAnkle) / scale;
  const standingLeg = rangeScore(
    standingKnee,
    poseConfig.angles?.standingKnee?.min ?? 155,
    poseConfig.angles?.standingKnee?.max ?? 180,
    35,
  );
  const raisedLeg = rangeScore(
    raisedKnee,
    poseConfig.angles?.raisedKnee?.min ?? 40,
    poseConfig.angles?.raisedKnee?.max ?? 125,
    45,
  );
  const footPlacement = rangeScore(footDistance, 0.15, 1.1, 0.8);
  const torso = torsoVerticalScore(landmarks);
  const match = Math.round(
    standingLeg * 0.35 + raisedLeg * 0.35 + footPlacement * 0.15 + torso * 0.15,
  );

  return {
    match,
    standingLeg: Math.round(standingLeg),
    raisedLeg: Math.round(raisedLeg),
    torso: Math.round(torso),
    footPlacement: Math.round(footPlacement),
    standingSide: standing,
    visibility,
    feedback: match >= 70 ? "Great posture! Keep holding the pose." : "Adjust your legs and keep your torso upright.",
  };
}
