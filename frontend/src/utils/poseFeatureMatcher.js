import { poses } from "../data/poses";
import {
  LANDMARKS,
  bodyScale,
  calculateAngle,
  distance,
  getLandmark,
  hasRequiredLandmarks,
  midpoint,
  rangeScore,
  torsoCenters,
  torsoVerticalScore,
  visibilityScore,
} from "./poseAnalysis";

const INDEX_BY_NAME = {
  nose: LANDMARKS.NOSE,
  leftShoulder: LANDMARKS.LEFT_SHOULDER,
  rightShoulder: LANDMARKS.RIGHT_SHOULDER,
  leftElbow: LANDMARKS.LEFT_ELBOW,
  rightElbow: LANDMARKS.RIGHT_ELBOW,
  leftWrist: LANDMARKS.LEFT_WRIST,
  rightWrist: LANDMARKS.RIGHT_WRIST,
  leftHip: LANDMARKS.LEFT_HIP,
  rightHip: LANDMARKS.RIGHT_HIP,
  leftKnee: LANDMARKS.LEFT_KNEE,
  rightKnee: LANDMARKS.RIGHT_KNEE,
  leftAnkle: LANDMARKS.LEFT_ANKLE,
  rightAnkle: LANDMARKS.RIGHT_ANKLE,
};

const POSE_NAMES = {
  "tree-pose": "Tree Pose",
  "warrior-1": "Warrior I",
  "warrior-2": "Warrior II",
  "chair-pose": "Chair Pose",
  "cobra-pose": "Cobra Pose",
  "lotus-pose": "Lotus Pose",
  "triangle-pose": "Triangle Pose",
  "downward-dog": "Downward Dog",
};

function clamp(value, min = 0, max = 100) {
  return Math.max(min, Math.min(max, value));
}

function mean(values) {
  const valid = values.filter((value) => Number.isFinite(value));
  return valid.length ? valid.reduce((sum, value) => sum + value, 0) / valid.length : 0;
}

function weightedMean(values, weights) {
  const entries = Object.entries(values).filter(([, value]) => Number.isFinite(value));
  const totalWeight = entries.reduce((sum, [key]) => sum + (weights[key] ?? 0), 0);
  if (!totalWeight) return 0;
  return entries.reduce((sum, [key, value]) => sum + value * (weights[key] ?? 0), 0) / totalWeight;
}

function angle(landmarks, a, b, c) {
  const first = getLandmark(landmarks, a);
  const middle = getLandmark(landmarks, b);
  const last = getLandmark(landmarks, c);
  return first && middle && last ? calculateAngle(first, middle, last) : null;
}

function kneeAngle(landmarks, side) {
  return angle(
    landmarks,
    side === "left" ? LANDMARKS.LEFT_HIP : LANDMARKS.RIGHT_HIP,
    side === "left" ? LANDMARKS.LEFT_KNEE : LANDMARKS.RIGHT_KNEE,
    side === "left" ? LANDMARKS.LEFT_ANKLE : LANDMARKS.RIGHT_ANKLE,
  );
}

function elbowAngle(landmarks, side) {
  return angle(
    landmarks,
    side === "left" ? LANDMARKS.LEFT_SHOULDER : LANDMARKS.RIGHT_SHOULDER,
    side === "left" ? LANDMARKS.LEFT_ELBOW : LANDMARKS.RIGHT_ELBOW,
    side === "left" ? LANDMARKS.LEFT_WRIST : LANDMARKS.RIGHT_WRIST,
  );
}

function sidePoints(landmarks, side) {
  const prefix = side === "left" ? "LEFT" : "RIGHT";
  return {
    shoulder: getLandmark(landmarks, LANDMARKS[`${prefix}_SHOULDER`]),
    elbow: getLandmark(landmarks, LANDMARKS[`${prefix}_ELBOW`]),
    wrist: getLandmark(landmarks, LANDMARKS[`${prefix}_WRIST`]),
    hip: getLandmark(landmarks, LANDMARKS[`${prefix}_HIP`]),
    knee: getLandmark(landmarks, LANDMARKS[`${prefix}_KNEE`]),
    ankle: getLandmark(landmarks, LANDMARKS[`${prefix}_ANKLE`]),
  };
}

function rangeFromConfig(config, name, fallback) {
  const value = config.angles?.[name];
  if (Array.isArray(value)) return value;
  if (value && Number.isFinite(value.min) && Number.isFinite(value.max)) return [value.min, value.max];
  return fallback;
}

function requiredIndices(config, fallback) {
  const configured = config.importantLandmarks?.map((name) => INDEX_BY_NAME[name]).filter(Number.isInteger);
  return configured?.length ? configured : fallback;
}

// Return the most important corrections first instead of stopping at the
// first rule in the array. The deficit measures how far a feature is below
// the minimum acceptable score for that feature.
function feedbackFor(components, rules, success, limit = 3) {
  const failedRules = rules
    .map((rule, index) => {
      const value = components[rule.key];
      const score = Number.isFinite(value) ? clamp(value) : 0;
      const threshold = Number.isFinite(rule.threshold) ? rule.threshold : 0;

      return {
        ...rule,
        deficit: Math.max(0, threshold - score),
        index,
      };
    })
    .filter((rule) => rule.deficit > 0)
    .sort((a, b) => b.deficit - a.deficit || a.index - b.index)
    .slice(0, limit);

  return failedRules.map(({ message }) => message);
}

function finalize(poseId, landmarks, config, required, components, feedbackRules) {
  const visibility = visibilityScore(landmarks, required);
  if (!hasRequiredLandmarks(landmarks, required)) {
    return {
      poseId,
      score: 0,
      accepted: false,
      visibility,
      confidence: visibility / 100,
      features: components,
      feedback: "Move back so your full body is visible.",
      suggestions: ["Move back so your full body is visible."],
    };
  }

  const score = weightedMean(components, config.weights ?? {});
  const caps = Object.entries(config.gates ?? {}).reduce((cap, [key, threshold]) => {
    return components[key] < threshold ? Math.min(cap, threshold < 50 ? 55 : 45) : cap;
  }, 100);
  const finalScore = Math.round(clamp(Math.min(score, caps)));
  const name = POSE_NAMES[poseId] ?? "this pose";

  const suggestions = feedbackFor(components, feedbackRules);
  const successMessage = `Great ${name}! Keep holding the pose.`;

  return {
    poseId,
    score: finalScore,
    accepted: finalScore >= 75,
    visibility,
    confidence: visibility / 100,
    features: Object.fromEntries(
      Object.entries(components).map(([key, value]) => [key, Math.round(clamp(value))]),
    ),
    // Keep `feedback` as a string for existing UI consumers. The new
    // `suggestions` array is available for a multi-item feedback panel.
    feedback: suggestions[0] ?? successMessage,
    suggestions,
  };
}

function armRaisedScore(landmarks, side, scale, tolerance = 0.25) {
  const points = sidePoints(landmarks, side);
  if (!points.shoulder || !points.wrist || !scale) return 0;
  return rangeScore((points.shoulder.y - points.wrist.y) / scale, 0.18, 1.35, tolerance);
}

function armHorizontalScore(landmarks, side, tolerance = 25) {
  const points = sidePoints(landmarks, side);
  if (!points.shoulder || !points.wrist) return 0;
  const radians = Math.atan2(points.wrist.y - points.shoulder.y, points.wrist.x - points.shoulder.x);
  const degrees = Math.abs((radians * 180) / Math.PI);
  const error = Math.min(degrees, Math.abs(180 - degrees));
  return rangeScore(error, 0, tolerance, tolerance);
}

function armExtendedScore(landmarks, side, range = [145, 180]) {
  return rangeScore(elbowAngle(landmarks, side), range[0], range[1], 35);
}

function feetSeparationScore(landmarks, scale, tolerance = 0.55) {
  const left = getLandmark(landmarks, LANDMARKS.LEFT_ANKLE);
  const right = getLandmark(landmarks, LANDMARKS.RIGHT_ANKLE);
  if (!left || !right || !scale) return 0;
  return rangeScore(distance(left, right) / scale, 0.8, 2.6, tolerance);
}

function shoulderAndHipAlignment(landmarks, scale) {
  const leftShoulder = getLandmark(landmarks, LANDMARKS.LEFT_SHOULDER);
  const rightShoulder = getLandmark(landmarks, LANDMARKS.RIGHT_SHOULDER);
  const leftHip = getLandmark(landmarks, LANDMARKS.LEFT_HIP);
  const rightHip = getLandmark(landmarks, LANDMARKS.RIGHT_HIP);
  if (!leftShoulder || !rightShoulder || !leftHip || !rightHip || !scale) return 0;
  const shoulderScore = rangeScore(Math.abs(leftShoulder.y - rightShoulder.y) / scale, 0, 0.16, 0.16);
  const hipScore = rangeScore(Math.abs(leftHip.y - rightHip.y) / scale, 0, 0.16, 0.16);
  return mean([shoulderScore, hipScore]);
}

function analyzeTree(landmarks, config, poseId) {
  const required = requiredIndices(config, [
    LANDMARKS.LEFT_SHOULDER,
    LANDMARKS.RIGHT_SHOULDER,
    LANDMARKS.LEFT_HIP,
    LANDMARKS.RIGHT_HIP,
    LANDMARKS.LEFT_KNEE,
    LANDMARKS.RIGHT_KNEE,
    LANDMARKS.LEFT_ANKLE,
    LANDMARKS.RIGHT_ANKLE,
  ]);
  if (!hasRequiredLandmarks(landmarks, required)) {
    return finalize(poseId, landmarks, config, required, {}, []);
  }
  const scale = bodyScale(landmarks);
  const candidates = ["left", "right"].map((raisedSide) => {
    const standingSide = raisedSide === "left" ? "right" : "left";
    const raised = sidePoints(landmarks, raisedSide);
    const standing = sidePoints(landmarks, standingSide);
    const raisedRange = rangeFromConfig(config, "raisedKnee", [35, 125]);
    const standingRange = rangeFromConfig(config, "standingKnee", [155, 180]);
    const kneeHeight = rangeScore((standing.knee.y - raised.knee.y) / scale, 0.08, 1.2, config.tolerances?.kneeHeight ?? 0.65);
    const outwardDistance = raisedSide === "left"
      ? (standing.hip.x - raised.knee.x) / scale
      : (raised.knee.x - standing.hip.x) / scale;
    const outward = rangeScore(outwardDistance, 0.08, 1.4, config.tolerances?.outwardKnee ?? 0.3);
    const footDistance = Math.min(distance(raised.ankle, standing.knee), distance(raised.ankle, standing.ankle)) / scale;
    const footPlacement = rangeScore(footDistance, 0.15, 1.15, config.tolerances?.footDistance ?? 0.8);
    const components = {
      standingLeg: rangeScore(kneeAngle(landmarks, standingSide), standingRange[0], standingRange[1], 35),
      raisedLeg: rangeScore(kneeAngle(landmarks, raisedSide), raisedRange[0], raisedRange[1], 45),
      raisedKnee: mean([kneeHeight, outward]),
      footPlacement,
      torso: torsoVerticalScore(landmarks, 0.25),
      alignment: shoulderAndHipAlignment(landmarks, scale),
    };
    return { raisedSide, components };
  });
  const best = candidates.sort((a, b) => weightedMean(b.components, config.weights) - weightedMean(a.components, config.weights))[0];
  return finalize(poseId, landmarks, config, required, best.components, [
    { key: "standingLeg", threshold: 55, message: `Straighten your ${best.raisedSide === "left" ? "right" : "left"} standing leg.` },
    { key: "raisedLeg", threshold: 55, message: "Bend your raised leg and keep your foot supported." },
    { key: "raisedKnee", threshold: 50, message: "Lift your raised knee outward." },
    { key: "footPlacement", threshold: 55, message: "Bring your raised foot closer to your standing leg." },
    { key: "torso", threshold: 65, message: "Keep your torso upright." },
  ]);
}

function warriorCandidate(landmarks, config, frontSide, armsKey) {
  const backSide = frontSide === "left" ? "right" : "left";
  const frontRange = rangeFromConfig(config, "frontKnee", [70, 120]);
  const backRange = rangeFromConfig(config, "backKnee", [155, 180]);
  const scale = bodyScale(landmarks);
  const components = {
    frontKnee: rangeScore(
      kneeAngle(landmarks, frontSide),
      frontRange[0],
      frontRange[1],
      armsKey === "raised" ? 35 : 45,
    ),
    backLeg: rangeScore(kneeAngle(landmarks, backSide), backRange[0], backRange[1], 35),
    legSeparation: feetSeparationScore(landmarks, scale, config.tolerances?.legSeparation ?? 0.55),
    arms: armsKey === "raised"
      ? mean([armRaisedScore(landmarks, "left", scale), armRaisedScore(landmarks, "right", scale)])
      : mean([
          armHorizontalScore(landmarks, "left", 25),
          armHorizontalScore(landmarks, "right", 25),
          armExtendedScore(landmarks, "left", rangeFromConfig(config, "elbows", [145, 180])),
          armExtendedScore(landmarks, "right", rangeFromConfig(config, "elbows", [145, 180])),
        ]),
    torso: torsoVerticalScore(landmarks, config.tolerances?.torsoTilt ?? 0.25),
    alignment: shoulderAndHipAlignment(landmarks, scale),
  };
  return { frontSide, backSide, components };
}

// Keep Warrior I's front-leg choice stable between adjacent webcam frames.
// This state is deliberately limited to Warrior I; other pose evaluators are untouched.
const warriorOneTracking = {
  frontSide: null,
  score: null,
  lastUpdatedAt: 0,
};

function analyzeWarrior(landmarks, config, poseId, armsKey) {
  const required = requiredIndices(config, [
    LANDMARKS.LEFT_SHOULDER,
    LANDMARKS.RIGHT_SHOULDER,
    LANDMARKS.LEFT_ELBOW,
    LANDMARKS.RIGHT_ELBOW,
    LANDMARKS.LEFT_WRIST,
    LANDMARKS.RIGHT_WRIST,
    LANDMARKS.LEFT_HIP,
    LANDMARKS.RIGHT_HIP,
    LANDMARKS.LEFT_KNEE,
    LANDMARKS.RIGHT_KNEE,
    LANDMARKS.LEFT_ANKLE,
    LANDMARKS.RIGHT_ANKLE,
  ]);
  const isWarriorOne = armsKey === "raised";
  if (!hasRequiredLandmarks(landmarks, required)) {
    if (isWarriorOne) {
      warriorOneTracking.frontSide = null;
      warriorOneTracking.score = null;
      warriorOneTracking.lastUpdatedAt = 0;
    }
    return finalize(poseId, landmarks, config, required, {}, []);
  }

  const candidates = ["left", "right"].map((side) => warriorCandidate(landmarks, config, side, armsKey));
  const ranked = candidates
    .map((candidate) => ({
      ...candidate,
      candidateScore: weightedMean(candidate.components, config.weights),
    }))
    .sort((a, b) => b.candidateScore - a.candidateScore);

  let best = ranked[0];
  if (isWarriorOne) {
    const now = Date.now();
    // A long gap means a new practice attempt; do not carry old side/score state forward.
    if (warriorOneTracking.lastUpdatedAt && now - warriorOneTracking.lastUpdatedAt > 1500) {
      warriorOneTracking.frontSide = null;
      warriorOneTracking.score = null;
    }

    const previousCandidate = ranked.find(
      (candidate) => candidate.frontSide === warriorOneTracking.frontSide,
    );
    // Switch sides only when the alternative is meaningfully better, not due to
    // one-frame landmark jitter. The 8-point margin is applied to candidate scores.
    if (
      previousCandidate &&
      best.frontSide !== previousCandidate.frontSide &&
      best.candidateScore < previousCandidate.candidateScore + 8
    ) {
      best = previousCandidate;
    }
    warriorOneTracking.frontSide = best.frontSide;
    warriorOneTracking.lastUpdatedAt = now;
  }

  const armMessage = isWarriorOne ? "Raise both arms overhead." : "Extend both arms horizontally.";
  const result = finalize(poseId, landmarks, config, required, best.components, [
    { key: "frontKnee", threshold: 55, message: "Bend your front knee more." },
    { key: "backLeg", threshold: 55, message: "Straighten your back leg." },
    { key: "legSeparation", threshold: 45, message: "Separate your feet into a stable stance." },
    { key: "arms", threshold: 55, message: armMessage },
    { key: "torso", threshold: 65, message: "Keep your torso upright." },
  ]);

  if (!isWarriorOne || !Number.isFinite(result.score)) return result;

  // Smooth only the overall Warrior I score. Feature values and feedback remain
  // frame-specific so the user still receives timely posture corrections.
  const smoothedScore = warriorOneTracking.score === null
    ? result.score
    : warriorOneTracking.score * 0.72 + result.score * 0.28;
  warriorOneTracking.score = smoothedScore;
  return {
    ...result,
    score: Math.round(smoothedScore),
    accepted: smoothedScore >= 75,
  };
}

function analyzeChair(landmarks, config, poseId) {
  const required = requiredIndices(config, [
    LANDMARKS.LEFT_SHOULDER,
    LANDMARKS.RIGHT_SHOULDER,
    LANDMARKS.LEFT_ELBOW,
    LANDMARKS.RIGHT_ELBOW,
    LANDMARKS.LEFT_WRIST,
    LANDMARKS.RIGHT_WRIST,
    LANDMARKS.LEFT_HIP,
    LANDMARKS.RIGHT_HIP,
    LANDMARKS.LEFT_KNEE,
    LANDMARKS.RIGHT_KNEE,
    LANDMARKS.LEFT_ANKLE,
    LANDMARKS.RIGHT_ANKLE,
  ]);
  if (!hasRequiredLandmarks(landmarks, required)) {
    return finalize(poseId, landmarks, config, required, {}, []);
  }
  const scale = bodyScale(landmarks);
  const kneeRange = rangeFromConfig(config, "knees", [70, 125]);
  const { hips } = torsoCenters(landmarks);
  const left = sidePoints(landmarks, "left");
  const right = sidePoints(landmarks, "right");
  const components = {
    knees: mean([
      rangeScore(kneeAngle(landmarks, "left"), kneeRange[0], kneeRange[1], 45),
      rangeScore(kneeAngle(landmarks, "right"), kneeRange[0], kneeRange[1], 45),
    ]),
    hipDrop: hips ? rangeScore(mean([(left.knee.y - hips.y) / scale, (right.knee.y - hips.y) / scale]), 0.1, 0.95, config.tolerances?.hipDrop ?? 0.8) : 0,
    arms: mean([armRaisedScore(landmarks, "left", scale), armRaisedScore(landmarks, "right", scale)]),
    torso: torsoVerticalScore(landmarks, config.tolerances?.torsoTilt ?? 0.25),
    feet: rangeScore(distance(left.ankle, right.ankle) / scale, 0.1, 0.8, config.tolerances?.footSeparation ?? 0.65),
  };
  return finalize(poseId, landmarks, config, required, components, [
    { key: "knees", threshold: 55, message: "Bend both knees." },
    { key: "hipDrop", threshold: 50, message: "Lower your hips into Chair Pose." },
    { key: "arms", threshold: 40, message: "Raise both arms overhead." },
    { key: "torso", threshold: 65, message: "Keep your chest lifted and torso controlled." },
  ]);
}

function horizontalAxisScore(a, b, tolerance = 35) {
  if (!a || !b) return 0;
  const degrees = Math.abs((Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI);
  const fromHorizontal = Math.min(degrees, Math.abs(180 - degrees));
  return rangeScore(fromHorizontal, 0, tolerance, tolerance);
}

function analyzeCobra(landmarks, config, poseId) {
  const required = requiredIndices(config, [
    LANDMARKS.NOSE,
    LANDMARKS.LEFT_SHOULDER,
    LANDMARKS.RIGHT_SHOULDER,
    LANDMARKS.LEFT_ELBOW,
    LANDMARKS.RIGHT_ELBOW,
    LANDMARKS.LEFT_HIP,
    LANDMARKS.RIGHT_HIP,
    LANDMARKS.LEFT_KNEE,
    LANDMARKS.RIGHT_KNEE,
    LANDMARKS.LEFT_ANKLE,
    LANDMARKS.RIGHT_ANKLE,
  ]);
  if (!hasRequiredLandmarks(landmarks, required)) {
    return finalize(poseId, landmarks, config, required, {}, []);
  }
  const scale = bodyScale(landmarks);
  const { shoulders, hips } = torsoCenters(landmarks);
  const ankles = midpoint(
    getLandmark(landmarks, LANDMARKS.LEFT_ANKLE),
    getLandmark(landmarks, LANDMARKS.RIGHT_ANKLE),
  );
  const ankleY = ankles?.y;
  const kneeRange = rangeFromConfig(config, "knees", [150, 180]);
  const components = {
    floorOrientation: horizontalAxisScore(shoulders, ankles, 35),
    legs: mean([
      rangeScore(kneeAngle(landmarks, "left"), kneeRange[0], kneeRange[1], 35),
      rangeScore(kneeAngle(landmarks, "right"), kneeRange[0], kneeRange[1], 35),
    ]),
    chestLift: shoulders && hips ? rangeScore((hips.y - shoulders.y) / scale, 0.15, 1.4, 0.25) : 0,
    arms: mean([
      rangeScore(elbowAngle(landmarks, "left"), 65, 170, 45),
      rangeScore(elbowAngle(landmarks, "right"), 65, 170, 45),
    ]),
    hipsGrounded: hips && Number.isFinite(ankleY) ? rangeScore(Math.abs(ankleY - hips.y) / scale, 0, 0.75, 0.75) : 0,
  };
  return finalize(poseId, landmarks, config, required, components, [
    { key: "floorOrientation", threshold: 55, message: "Lie down with your legs extended behind you." },
    { key: "legs", threshold: 55, message: "Keep both legs extended." },
    { key: "chestLift", threshold: 55, message: "Lift your chest while keeping your hips grounded." },
    { key: "arms", threshold: 45, message: "Keep your arms supporting the lift." },
  ]);
}

function analyzeDownwardDog(landmarks, config, poseId) {
  const required = requiredIndices(config, [
    LANDMARKS.NOSE,
    LANDMARKS.LEFT_SHOULDER,
    LANDMARKS.RIGHT_SHOULDER,
    LANDMARKS.LEFT_ELBOW,
    LANDMARKS.RIGHT_ELBOW,
    LANDMARKS.LEFT_WRIST,
    LANDMARKS.RIGHT_WRIST,
    LANDMARKS.LEFT_HIP,
    LANDMARKS.RIGHT_HIP,
    LANDMARKS.LEFT_KNEE,
    LANDMARKS.RIGHT_KNEE,
    LANDMARKS.LEFT_ANKLE,
    LANDMARKS.RIGHT_ANKLE,
  ]);
  if (!hasRequiredLandmarks(landmarks, required)) {
    return finalize(poseId, landmarks, config, required, {}, []);
  }
  const scale = bodyScale(landmarks);
  const { shoulders, hips } = torsoCenters(landmarks);
  const wrists = midpoint(
    getLandmark(landmarks, LANDMARKS.LEFT_WRIST),
    getLandmark(landmarks, LANDMARKS.RIGHT_WRIST),
  );
  const ankles = midpoint(
    getLandmark(landmarks, LANDMARKS.LEFT_ANKLE),
    getLandmark(landmarks, LANDMARKS.RIGHT_ANKLE),
  );
  const kneesRange = rangeFromConfig(config, "knees", [145, 180]);
  const nose = getLandmark(landmarks, LANDMARKS.NOSE);
  const wristSpan = wrists ? Math.abs(getLandmark(landmarks, LANDMARKS.LEFT_WRIST).x - getLandmark(landmarks, LANDMARKS.RIGHT_WRIST).x) : 0;
  const headBetween = nose && wrists && wristSpan > 0
    ? (nose.x >= wrists.x - wristSpan * 0.75 && nose.x <= wrists.x + wristSpan * 0.75 ? 100 : 0)
    : 0;
  const components = {
    hipsRaised: shoulders && hips ? rangeScore((shoulders.y - hips.y) / scale, 0.18, 1.8, 0.3) : 0,
    legs: mean([
      rangeScore(kneeAngle(landmarks, "left"), kneesRange[0], kneesRange[1], 35),
      rangeScore(kneeAngle(landmarks, "right"), kneesRange[0], kneesRange[1], 35),
    ]),
    arms: mean([
      armExtendedScore(landmarks, "left", rangeFromConfig(config, "elbows", [150, 180])),
      armExtendedScore(landmarks, "right", rangeFromConfig(config, "elbows", [150, 180])),
    ]),
    invertedV: shoulders && hips ? horizontalAxisScore(shoulders, hips, 75) : 0,
    floorAlignment: wrists && ankles ? rangeScore(Math.abs(wrists.y - ankles.y) / scale, 0, 0.9, 0.8) : 0,
    headPosition: headBetween,
  };
  return finalize(poseId, landmarks, config, required, components, [
    { key: "hipsRaised", threshold: 58, message: "Lift your hips higher." },
    { key: "floorAlignment", threshold: 45, message: "Place your hands and feet firmly on the floor." },
    { key: "arms", threshold: 55, message: "Extend your arms and press through your hands." },
    { key: "legs", threshold: 55, message: "Straighten your legs as comfortably as you can." },
  ]);
}

function analyzeLotus(landmarks, config, poseId) {
  const required = requiredIndices(config, [
    LANDMARKS.NOSE,
    LANDMARKS.LEFT_SHOULDER,
    LANDMARKS.RIGHT_SHOULDER,
    LANDMARKS.LEFT_HIP,
    LANDMARKS.RIGHT_HIP,
    LANDMARKS.LEFT_KNEE,
    LANDMARKS.RIGHT_KNEE,
    LANDMARKS.LEFT_ANKLE,
    LANDMARKS.RIGHT_ANKLE,
  ]);
  const scale = bodyScale(landmarks);
  const { hips } = torsoCenters(landmarks);
  const left = sidePoints(landmarks, "left");
  const right = sidePoints(landmarks, "right");
  const kneeY = mean([left.knee.y, right.knee.y]);
  const ankleY = mean([left.ankle.y, right.ankle.y]);
  const ankleHeight = rangeScore((kneeY - ankleY) / scale, -0.15, 0.9, 0.3);
  const oppositeHipDistance = mean([
    distance(left.ankle, right.hip) / scale,
    distance(right.ankle, left.hip) / scale,
  ]);
  const feetInward = rangeScore(oppositeHipDistance, 0.1, 1.1, 0.7);
  const components = {
    crossedLegs: mean([ankleHeight, feetInward]),
    seated: hips ? rangeScore((kneeY - hips.y) / scale, 0.1, 1.5, 0.35) : 0,
    knees: mean([
      rangeScore(kneeAngle(landmarks, "left"), 35, 150, 55),
      rangeScore(kneeAngle(landmarks, "right"), 35, 150, 55),
    ]),
    torso: torsoVerticalScore(landmarks, config.tolerances?.torsoTilt ?? 0.22),
    alignment: shoulderAndHipAlignment(landmarks, scale),
  };
  return finalize(poseId, landmarks, config, required, components, [
    { key: "crossedLegs", threshold: 62, message: "Cross and fold your legs more clearly." },
    { key: "seated", threshold: 52, message: "Sit steadily with both knees lowered." },
    { key: "torso", threshold: 65, message: "Keep your spine upright." },
  ]);
}

function triangleCandidate(landmarks, config, downSide) {
  const upSide = downSide === "left" ? "right" : "left";
  const scale = bodyScale(landmarks);
  const down = sidePoints(landmarks, downSide);
  const { shoulders, hips } = torsoCenters(landmarks);
  const components = {
    legs: mean([
      rangeScore(kneeAngle(landmarks, "left"), 155, 180, 35),
      rangeScore(kneeAngle(landmarks, "right"), 155, 180, 35),
    ]),
    sideBend: shoulders && hips ? rangeScore(Math.abs(shoulders.x - hips.x) / scale, 0.3, 1.8, 0.35) : 0,
    arms: mean([
      rangeScore((down.wrist.y - down.hip.y) / scale, 0.2, 1.8, 0.4),
      rangeScore(distance(down.wrist, down.ankle) / scale, 0.1, 1.1, 0.75),
      armRaisedScore(landmarks, upSide, scale, 0.3),
      armExtendedScore(landmarks, downSide, [145, 180]),
      armExtendedScore(landmarks, upSide, [145, 180]),
    ]),
    separation: feetSeparationScore(landmarks, scale, 0.55),
    alignment: shoulderAndHipAlignment(landmarks, scale),
  };
  return { downSide, components };
}

function analyzeTriangle(landmarks, config, poseId) {
  const required = requiredIndices(config, [
    LANDMARKS.LEFT_SHOULDER,
    LANDMARKS.RIGHT_SHOULDER,
    LANDMARKS.LEFT_ELBOW,
    LANDMARKS.RIGHT_ELBOW,
    LANDMARKS.LEFT_WRIST,
    LANDMARKS.RIGHT_WRIST,
    LANDMARKS.LEFT_HIP,
    LANDMARKS.RIGHT_HIP,
    LANDMARKS.LEFT_KNEE,
    LANDMARKS.RIGHT_KNEE,
    LANDMARKS.LEFT_ANKLE,
    LANDMARKS.RIGHT_ANKLE,
  ]);
  const candidates = ["left", "right"].map((side) => triangleCandidate(landmarks, config, side));
  const best = candidates.sort((a, b) => weightedMean(b.components, config.weights) - weightedMean(a.components, config.weights))[0];
  return finalize(poseId, landmarks, config, required, best.components, [
    { key: "legs", threshold: 55, message: "Straighten your legs." },
    { key: "sideBend", threshold: 52, message: "Tilt your torso sideways." },
    { key: "arms", threshold: 50, message: "Reach one arm down and extend the other upward." },
    { key: "separation", threshold: 45, message: "Separate your feet into a wide stance." },
  ]);
}

function getPoseConfig(poseId) {
  return poses.find((pose) => pose.id === poseId)?.poseConfig ?? {};
}

function normalizePoseId(poseId) {
  return String(poseId ?? "").toLowerCase().replace(/_/g, "-");
}

export function analyzePoseFeatures(landmarks, poseId) {
  const normalizedPose = normalizePoseId(poseId);
  if (!landmarks || landmarks.length < 29) {
    return {
      poseId: normalizedPose,
      score: 0,
      accepted: false,
      visibility: 0,
      confidence: 0,
      features: {},
      feedback: "Move back so your full body is visible.",
    };
  }

  const config = getPoseConfig(normalizedPose);
  switch (normalizedPose) {
    case "tree":
    case "tree-pose":
      return analyzeTree(landmarks, config, "tree-pose");
    case "warrior-1":
    case "warrior1":
    case "warrior-i":
    case "warrior-i-pose":
      return analyzeWarrior(landmarks, config, "warrior-1", "raised");
    case "warrior-2":
    case "warrior2":
    case "warrior-ii":
    case "warrior-ii-pose":
      return analyzeWarrior(landmarks, config, "warrior-2", "horizontal");
    case "chair":
    case "chair-pose":
      return analyzeChair(landmarks, config, "chair-pose");
    case "cobra":
    case "cobra-pose":
      return analyzeCobra(landmarks, config, "cobra-pose");
    case "lotus":
    case "lotus-pose":
      return analyzeLotus(landmarks, config, "lotus-pose");
    case "triangle":
    case "triangle-pose":
      return analyzeTriangle(landmarks, config, "triangle-pose");
    case "downward-dog":
    case "downwarddog":
    case "downward-dog-pose":
      return analyzeDownwardDog(landmarks, config, "downward-dog");
    default:
      return {
        poseId: normalizedPose,
        score: 0,
        accepted: false,
        visibility: visibilityScore(landmarks),
        confidence: 0,
        features: {},
        feedback: "Pose analysis is not configured for this pose yet.",
      };
  }
}

export function getFeatureMatchMessage(score) {
  if (score >= 90) return "Excellent! Your pose closely matches the selected pose.";
  if (score >= 80) return "Great posture! Keep holding the pose.";
  if (score >= 65) return "Good pose. Make a few small adjustments.";
  if (score >= 45) return "Keep adjusting your body to match the selected pose.";
  return "This doesn't look like the selected pose.";
}
