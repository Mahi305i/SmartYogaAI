// src/utils/poseTemplateMatcher.js

import {
  LANDMARKS,
  distance,
  calculateAngle,
} from "./poseAnalysis";

/*
 * =========================================================
 * POSE TEMPLATE MATCHER
 * =========================================================
 *
 * This matcher compares:
 *
 * 1. Normalized landmark positions
 * 2. Joint angles
 * 3. Body visibility
 *
 * The goal is to make:
 *
 * Correct selected pose  -> HIGH score
 * Similar pose           -> MEDIUM score
 * Completely different   -> LOW score
 *
 * It does NOT depend directly on:
 *
 * - person's height
 * - camera distance
 * - position in camera
 * - body size
 *
 * It also supports left/right mirrored versions
 * of a pose.
 */


/*
 * =========================================================
 * IMPORTANT LANDMARKS
 * =========================================================
 */

export const TEMPLATE_LANDMARK_INDICES = [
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
];


/*
 * =========================================================
 * JOINT DEFINITIONS
 * =========================================================
 *
 * Each entry is:
 *
 * [point A, joint B, point C]
 *
 * The angle is measured at B.
 */

export const TEMPLATE_ANGLE_DEFINITIONS = [
  {
    name: "leftElbow",
    points: [
      LANDMARKS.LEFT_SHOULDER,
      LANDMARKS.LEFT_ELBOW,
      LANDMARKS.LEFT_WRIST,
    ],
  },

  {
    name: "rightElbow",
    points: [
      LANDMARKS.RIGHT_SHOULDER,
      LANDMARKS.RIGHT_ELBOW,
      LANDMARKS.RIGHT_WRIST,
    ],
  },

  {
    name: "leftShoulder",
    points: [
      LANDMARKS.LEFT_ELBOW,
      LANDMARKS.LEFT_SHOULDER,
      LANDMARKS.LEFT_HIP,
    ],
  },

  {
    name: "rightShoulder",
    points: [
      LANDMARKS.RIGHT_ELBOW,
      LANDMARKS.RIGHT_SHOULDER,
      LANDMARKS.RIGHT_HIP,
    ],
  },

  {
    name: "leftHip",
    points: [
      LANDMARKS.LEFT_SHOULDER,
      LANDMARKS.LEFT_HIP,
      LANDMARKS.LEFT_KNEE,
    ],
  },

  {
    name: "rightHip",
    points: [
      LANDMARKS.RIGHT_SHOULDER,
      LANDMARKS.RIGHT_HIP,
      LANDMARKS.RIGHT_KNEE,
    ],
  },

  {
    name: "leftKnee",
    points: [
      LANDMARKS.LEFT_HIP,
      LANDMARKS.LEFT_KNEE,
      LANDMARKS.LEFT_ANKLE,
    ],
  },

  {
    name: "rightKnee",
    points: [
      LANDMARKS.RIGHT_HIP,
      LANDMARKS.RIGHT_KNEE,
      LANDMARKS.RIGHT_ANKLE,
    ],
  },
];


/*
 * =========================================================
 * CHECK LANDMARK
 * =========================================================
 */

function isValidLandmark(point) {
  if (!point) {
    return false;
  }

  if (
    typeof point.x !== "number" ||
    typeof point.y !== "number"
  ) {
    return false;
  }

  /*
   * MediaPipe visibility.
   *
   * Some landmark objects may not contain visibility,
   * so undefined visibility is still accepted.
   */
  if (
    point.visibility !== undefined &&
    point.visibility < 0.35
  ) {
    return false;
  }

  return true;
}


/*
 * =========================================================
 * BODY CENTER
 * =========================================================
 *
 * Hip center is used because it is relatively stable.
 */

function getBodyCenter(landmarks) {
  const leftHip =
    landmarks[LANDMARKS.LEFT_HIP];

  const rightHip =
    landmarks[LANDMARKS.RIGHT_HIP];

  if (
    !isValidLandmark(leftHip) ||
    !isValidLandmark(rightHip)
  ) {
    return null;
  }

  return {
    x:
      (leftHip.x + rightHip.x) / 2,

    y:
      (leftHip.y + rightHip.y) / 2,

    z:
      ((leftHip.z || 0) +
        (rightHip.z || 0)) / 2,
  };
}


/*
 * =========================================================
 * BODY SCALE
 * =========================================================
 *
 * First preference:
 * shoulder width
 *
 * Second preference:
 * torso length
 *
 * Third preference:
 * hip width
 */

function getBodyScale(landmarks) {
  const leftShoulder =
    landmarks[LANDMARKS.LEFT_SHOULDER];

  const rightShoulder =
    landmarks[LANDMARKS.RIGHT_SHOULDER];

  /*
   * Shoulder width
   */

  if (
    isValidLandmark(leftShoulder) &&
    isValidLandmark(rightShoulder)
  ) {
    const shoulderWidth =
      distance(
        leftShoulder,
        rightShoulder
      );

    if (shoulderWidth > 0.01) {
      return shoulderWidth;
    }
  }


  /*
   * Torso length
   */

  const leftHip =
    landmarks[LANDMARKS.LEFT_HIP];

  const rightHip =
    landmarks[LANDMARKS.RIGHT_HIP];

  if (
    isValidLandmark(leftShoulder) &&
    isValidLandmark(rightShoulder) &&
    isValidLandmark(leftHip) &&
    isValidLandmark(rightHip)
  ) {
    const shoulderMid = {
      x:
        (leftShoulder.x +
          rightShoulder.x) / 2,

      y:
        (leftShoulder.y +
          rightShoulder.y) / 2,
    };

    const hipMid = {
      x:
        (leftHip.x +
          rightHip.x) / 2,

      y:
        (leftHip.y +
          rightHip.y) / 2,
    };

    const torsoLength =
      distance(
        shoulderMid,
        hipMid
      );

    if (torsoLength > 0.01) {
      return torsoLength;
    }
  }


  /*
   * Hip width
   */

  if (
    isValidLandmark(leftHip) &&
    isValidLandmark(rightHip)
  ) {
    const hipWidth =
      distance(
        leftHip,
        rightHip
      );

    if (hipWidth > 0.01) {
      return hipWidth;
    }
  }


  return 1;
}


/*
 * =========================================================
 * NORMALIZE LANDMARKS
 * =========================================================
 *
 * Translation:
 *     body center becomes 0,0
 *
 * Scale:
 *     body size becomes normalized
 */

export function normalizeLandmarks(
  landmarks
) {
  if (
    !landmarks ||
    landmarks.length < 29
  ) {
    return null;
  }

  const center =
    getBodyCenter(
      landmarks
    );

  const scale =
    getBodyScale(
      landmarks
    );

  if (
    !center ||
    scale <= 0
  ) {
    return null;
  }

  const normalized = {};

  TEMPLATE_LANDMARK_INDICES.forEach(
    (index) => {
      const point =
        landmarks[index];

      if (
        !isValidLandmark(point)
      ) {
        return;
      }

      normalized[index] = {
        x:
          (point.x -
            center.x) /
          scale,

        y:
          (point.y -
            center.y) /
          scale,

        z:
          ((point.z || 0) -
            center.z) /
          scale,

        visibility:
          point.visibility === undefined
            ? 1
            : point.visibility,
      };
    }
  );

  return normalized;
}


/*
 * =========================================================
 * MIRROR NORMALIZED LANDMARKS
 * =========================================================
 *
 * Used so:
 *
 * Left-leg Tree Pose
 *
 * and
 *
 * Right-leg Tree Pose
 *
 * can both be accepted.
 */

function mirrorNormalizedLandmarks(
  landmarks
) {
  if (!landmarks) {
    return null;
  }

  const mirrored = {};

  Object.keys(landmarks).forEach(
    (key) => {
      const point =
        landmarks[key];

      mirrored[key] = {
        ...point,
        x: -point.x,
      };
    }
  );

  return mirrored;
}


/*
 * =========================================================
 * LANDMARK POSITION DIFFERENCE
 * =========================================================
 */

function landmarkDifference(
  a,
  b
) {
  if (
    !a ||
    !b
  ) {
    return null;
  }

  const dx =
    a.x - b.x;

  const dy =
    a.y - b.y;

  return Math.sqrt(
    dx * dx +
    dy * dy
  );
}


/*
 * =========================================================
 * ANGLE FEATURES
 * =========================================================
 */

function calculateAngleFeatures(
  landmarks
) {
  if (!landmarks) {
    return {};
  }

  const result = {};

  TEMPLATE_ANGLE_DEFINITIONS.forEach(
    (definition) => {
      const [
        aIndex,
        bIndex,
        cIndex,
      ] = definition.points;

      const a =
        landmarks[aIndex];

      const b =
        landmarks[bIndex];

      const c =
        landmarks[cIndex];

      if (
        !a ||
        !b ||
        !c
      ) {
        return;
      }

      const angle =
        calculateAngle(
          a,
          b,
          c
        );

      result[
        definition.name
      ] = angle;
    }
  );

  return result;
}


/*
 * =========================================================
 * ANGLE DIFFERENCE
 * =========================================================
 */

function angleDifference(
  a,
  b
) {
  if (
    typeof a !== "number" ||
    typeof b !== "number"
  ) {
    return null;
  }

  let difference =
    Math.abs(a - b);

  /*
   * Protect against circular angle representation.
   */

  if (
    difference > 180
  ) {
    difference =
      360 - difference;
  }

  return difference;
}


/*
 * =========================================================
 * ANGLE SCORE
 * =========================================================
 *
 * 0 degree difference:
 *     100
 *
 * 10 degree difference:
 *     80
 *
 * 20 degree difference:
 *     60
 *
 * 30 degree difference:
 *     40
 *
 * 50+ degree difference:
 *     very low
 */

function getAngleScore(
  difference
) {
  if (
    difference === null
  ) {
    return null;
  }

  /*
   * Yoga poses can have small natural
   * movement, so don't make the system
   * excessively strict.
   */

  const tolerance = 5;

  if (
    difference <= tolerance
  ) {
    return 100;
  }

  const effectiveDifference =
    difference -
    tolerance;

  return Math.max(
    0,
    100 -
      effectiveDifference * 2
  );
}


/*
 * =========================================================
 * CREATE POSE TEMPLATE
 * =========================================================
 */

export function createPoseTemplate(
  landmarks
) {
  const normalized =
    normalizeLandmarks(
      landmarks
    );

  if (!normalized) {
    return null;
  }

  const angles =
    calculateAngleFeatures(
      normalized
    );

  return {
    landmarks: normalized,

    angles,

    createdAt:
      Date.now(),
  };
}


/*
 * =========================================================
 * COMPARE LANDMARKS
 * =========================================================
 */

function compareLandmarks(
  live,
  reference
) {
  let totalDifference = 0;

  let totalWeight = 0;

  let comparedPoints = 0;


  TEMPLATE_LANDMARK_INDICES.forEach(
    (index) => {
      const livePoint =
        live[index];

      const referencePoint =
        reference[index];

      const difference =
        landmarkDifference(
          livePoint,
          referencePoint
        );

      if (
        difference === null
      ) {
        return;
      }

      /*
       * Important body joints receive
       * slightly higher importance.
       */

      let weight = 1;

      if (
        index ===
          LANDMARKS.LEFT_HIP ||
        index ===
          LANDMARKS.RIGHT_HIP
      ) {
        weight = 1.3;
      }

      if (
        index ===
          LANDMARKS.LEFT_KNEE ||
        index ===
          LANDMARKS.RIGHT_KNEE
      ) {
        weight = 1.5;
      }

      if (
        index ===
          LANDMARKS.LEFT_ANKLE ||
        index ===
          LANDMARKS.RIGHT_ANKLE
      ) {
        weight = 1.4;
      }

      if (
        index ===
          LANDMARKS.LEFT_WRIST ||
        index ===
          LANDMARKS.RIGHT_WRIST
      ) {
        weight = 1.2;
      }

      totalDifference +=
        difference *
        weight;

      totalWeight +=
        weight;

      comparedPoints++;
    }
  );


  if (
    comparedPoints === 0 ||
    totalWeight === 0
  ) {
    return {
      score: 0,
      comparedPoints: 0,
      averageDifference: Infinity,
    };
  }


  const averageDifference =
    totalDifference /
    totalWeight;


  /*
   * Stronger penalty than the old
   * 100 - difference * 70 formula.
   *
   * This prevents different poses
   * from easily receiving 60–70%.
   */

  const score =
    Math.max(
      0,
      Math.min(
        100,
        100 -
          averageDifference *
            100
      )
    );


  return {
    score,
    comparedPoints,
    averageDifference,
  };
}


/*
 * =========================================================
 * COMPARE ANGLES
 * =========================================================
 */

function compareAngles(
  liveAngles,
  referenceAngles
) {
  if (
    !liveAngles ||
    !referenceAngles
  ) {
    return {
      score: 0,
      comparedAngles: 0,
    };
  }

  let totalScore = 0;

  let comparedAngles = 0;


  Object.keys(
    referenceAngles
  ).forEach(
    (name) => {
      const referenceAngle =
        referenceAngles[name];

      const liveAngle =
        liveAngles[name];

      const difference =
        angleDifference(
          liveAngle,
          referenceAngle
        );

      if (
        difference === null
      ) {
        return;
      }

      const score =
        getAngleScore(
          difference
        );

      if (
        score === null
      ) {
        return;
      }

      totalScore += score;

      comparedAngles++;
    }
  );


  if (
    comparedAngles === 0
  ) {
    return {
      score: 0,
      comparedAngles: 0,
    };
  }


  return {
    score:
      totalScore /
      comparedAngles,

    comparedAngles,
  };
}


/*
 * =========================================================
 * VISIBILITY SCORE
 * =========================================================
 */

function getTemplateVisibility(
  landmarks
) {
  if (!landmarks) {
    return 0;
  }

  let total = 0;

  let count = 0;

  TEMPLATE_LANDMARK_INDICES.forEach(
    (index) => {
      const point =
        landmarks[index];

      if (!point) {
        return;
      }

      const visibility =
        point.visibility === undefined
          ? 1
          : point.visibility;

      total += visibility;

      count++;
    }
  );

  if (
    count === 0
  ) {
    return 0;
  }

  return (
    total /
    count
  ) * 100;
}


/*
 * =========================================================
 * COMPARE LIVE POSE TO TEMPLATE
 * =========================================================
 */

export function comparePoseToTemplate(
  liveLandmarks,
  template
) {
  if (
    !liveLandmarks ||
    !template ||
    !template.landmarks
  ) {
    return {
      score: 0,
      comparedPoints: 0,
      comparedAngles: 0,
      landmarkScore: 0,
      angleScore: 0,
      visibilityScore: 0,
      isMatch: false,
    };
  }


  const live =
    normalizeLandmarks(
      liveLandmarks
    );

  if (!live) {
    return {
      score: 0,
      comparedPoints: 0,
      comparedAngles: 0,
      landmarkScore: 0,
      angleScore: 0,
      visibilityScore: 0,
      isMatch: false,
    };
  }


  /*
   * -------------------------------------------------------
   * DIRECT COMPARISON
   * -------------------------------------------------------
   */

  const directLandmarks =
    compareLandmarks(
      live,
      template.landmarks
    );


  const liveAngles =
    calculateAngleFeatures(
      live
    );


  const referenceAngles =
    template.angles ||
    calculateAngleFeatures(
      template.landmarks
    );


  const directAngles =
    compareAngles(
      liveAngles,
      referenceAngles
    );


  /*
   * -------------------------------------------------------
   * MIRRORED COMPARISON
   * -------------------------------------------------------
   *
   * This allows left/right versions of the
   * same yoga pose.
   */

  const mirroredLive =
    mirrorNormalizedLandmarks(
      live
    );


  const mirroredLandmarks =
    compareLandmarks(
      mirroredLive,
      template.landmarks
    );


  const mirroredAngles =
    calculateAngleFeatures(
      mirroredLive
    );


  const mirroredAngleResult =
    compareAngles(
      mirroredAngles,
      referenceAngles
    );


  /*
   * Choose the better orientation.
   */

  const directCombined =
    directLandmarks.score * 0.50 +
    directAngles.score * 0.50;


  const mirroredCombined =
    mirroredLandmarks.score * 0.50 +
    mirroredAngleResult.score * 0.50;


  let landmarkResult =
    directLandmarks;

  let angleResult =
    directAngles;

  if (
    mirroredCombined >
    directCombined
  ) {
    landmarkResult =
      mirroredLandmarks;

    angleResult =
      mirroredAngleResult;
  }


  /*
   * -------------------------------------------------------
   * VISIBILITY
   * -------------------------------------------------------
   */

  const visibility =
    getTemplateVisibility(
      live
    );


  /*
   * -------------------------------------------------------
   * FINAL SCORE
   * -------------------------------------------------------
   *
   * Landmark position:
   *     50%
   *
   * Joint angles:
   *     45%
   *
   * Visibility:
   *     5%
   */

  let finalScore =
    landmarkResult.score * 0.50 +
    angleResult.score * 0.45 +
    visibility * 0.05;


  /*
   * If too few landmarks are available,
   * do not allow a high score.
   */

  if (
    landmarkResult.comparedPoints <
    9
  ) {
    finalScore =
      Math.min(
        finalScore,
        45
      );
  }


  /*
   * If too few angles are available,
   * reduce confidence.
   */

  if (
    angleResult.comparedAngles <
    5
  ) {
    finalScore =
      Math.min(
        finalScore,
        60
      );
  }


  /*
   * Low visibility should also prevent
   * a misleading high score.
   */

  if (
    visibility < 50
  ) {
    finalScore =
      Math.min(
        finalScore,
        55
      );
  }


  finalScore =
    Math.round(
      Math.max(
        0,
        Math.min(
          100,
          finalScore
        )
      )
    );


  /*
   * =======================================================
   * MATCH DECISION
   * =======================================================
   *
   * 75+ = accepted as selected pose
   *
   * Below 75 = not a reliable match
   */

  const isMatch =
    finalScore >= 75;


  return {
    score: finalScore,

    comparedPoints:
      landmarkResult.comparedPoints,

    comparedAngles:
      angleResult.comparedAngles,

    landmarkScore:
      Math.round(
        landmarkResult.score
      ),

    angleScore:
      Math.round(
        angleResult.score
      ),

    visibilityScore:
      Math.round(
        visibility
      ),

    averageDifference:
      landmarkResult.averageDifference,

    isMatch,
  };
}


/*
 * =========================================================
 * POSE QUALITY MESSAGE
 * =========================================================
 */

export function getPoseMatchMessage(
  score
) {
  if (
    score >= 90
  ) {
    return "Excellent! Your pose closely matches the reference.";
  }

  if (
    score >= 80
  ) {
    return "Great posture! Keep holding the pose.";
  }

  if (
    score >= 75
  ) {
    return "Good pose match. Keep your alignment steady.";
  }

  if (
    score >= 65
  ) {
    return "Your pose is close. Make a few adjustments.";
  }

  if (
    score >= 50
  ) {
    return "Keep adjusting your body to match the reference.";
  }

  if (
    score >= 30
  ) {
    return "Your current pose is quite different from the target.";
  }

  return "This doesn't look like the selected pose.";
}