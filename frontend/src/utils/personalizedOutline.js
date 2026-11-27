// src/utils/personalizedOutline.js

import { LANDMARKS, distance } from "./poseAnalysis";


/*
 * =========================================================
 * HELPER FUNCTIONS
 * =========================================================
 */

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}


function midpoint(a, b) {
  return {
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2,
  };
}


/*
 * =========================================================
 * CALCULATE BODY PROPORTIONS
 * =========================================================
 *
 * We calculate body measurements from the detected person.
 *
 * IMPORTANT:
 *
 * We don't store camera coordinates as the outline.
 *
 * Instead, we extract the person's body proportions:
 *
 *      shoulder width
 *      hip width
 *      torso length
 *      upper arm
 *      lower arm
 *      thigh
 *      lower leg
 *
 * These measurements are normalized using torso length.
 *
 * Therefore:
 *
 * Tall person  -> larger proportions
 * Short person -> smaller proportions
 *
 * But the Tree Pose itself remains the target pose.
 */

export function calculateBodyProportions(landmarks) {
  if (!landmarks || landmarks.length < 29) {
    return null;
  }


  const leftShoulder =
    landmarks[LANDMARKS.LEFT_SHOULDER];

  const rightShoulder =
    landmarks[LANDMARKS.RIGHT_SHOULDER];

  const leftHip =
    landmarks[LANDMARKS.LEFT_HIP];

  const rightHip =
    landmarks[LANDMARKS.RIGHT_HIP];

  const leftElbow =
    landmarks[LANDMARKS.LEFT_ELBOW];

  const rightElbow =
    landmarks[LANDMARKS.RIGHT_ELBOW];

  const leftWrist =
    landmarks[LANDMARKS.LEFT_WRIST];

  const rightWrist =
    landmarks[LANDMARKS.RIGHT_WRIST];

  const leftKnee =
    landmarks[LANDMARKS.LEFT_KNEE];

  const rightKnee =
    landmarks[LANDMARKS.RIGHT_KNEE];

  const leftAnkle =
    landmarks[LANDMARKS.LEFT_ANKLE];

  const rightAnkle =
    landmarks[LANDMARKS.RIGHT_ANKLE];


  /*
   * Make sure all important landmarks exist.
   */

  const requiredPoints = [
    leftShoulder,
    rightShoulder,
    leftHip,
    rightHip,
    leftElbow,
    rightElbow,
    leftWrist,
    rightWrist,
    leftKnee,
    rightKnee,
    leftAnkle,
    rightAnkle,
  ];


  if (
    requiredPoints.some(
      (point) =>
        !point ||
        !Number.isFinite(point.x) ||
        !Number.isFinite(point.y)
    )
  ) {
    return null;
  }


  /*
   * ---------------------------------------------------------
   * BASIC BODY MEASUREMENTS
   * ---------------------------------------------------------
   */

  const shoulderWidth =
    distance(
      leftShoulder,
      rightShoulder
    );

  const hipWidth =
    distance(
      leftHip,
      rightHip
    );


  const shoulderMid =
    midpoint(
      leftShoulder,
      rightShoulder
    );

  const hipMid =
    midpoint(
      leftHip,
      rightHip
    );


  const torsoLength =
    distance(
      shoulderMid,
      hipMid
    );


  /*
   * Avoid division by zero.
   */

  const reference =
    Math.max(
      torsoLength,
      0.05
    );


  /*
   * ---------------------------------------------------------
   * ARM LENGTHS
   * ---------------------------------------------------------
   */

  const leftUpperArm =
    distance(
      leftShoulder,
      leftElbow
    );

  const rightUpperArm =
    distance(
      rightShoulder,
      rightElbow
    );


  const leftLowerArm =
    distance(
      leftElbow,
      leftWrist
    );

  const rightLowerArm =
    distance(
      rightElbow,
      rightWrist
    );


  const upperArm =
    (
      leftUpperArm +
      rightUpperArm
    ) / 2 / reference;


  const lowerArm =
    (
      leftLowerArm +
      rightLowerArm
    ) / 2 / reference;


  /*
   * ---------------------------------------------------------
   * LEG LENGTHS
   * ---------------------------------------------------------
   */

  const leftThigh =
    distance(
      leftHip,
      leftKnee
    );

  const rightThigh =
    distance(
      rightHip,
      rightKnee
    );


  const leftLowerLeg =
    distance(
      leftKnee,
      leftAnkle
    );

  const rightLowerLeg =
    distance(
      rightKnee,
      rightAnkle
    );


  const thigh =
    (
      leftThigh +
      rightThigh
    ) / 2 / reference;


  const lowerLeg =
    (
      leftLowerLeg +
      rightLowerLeg
    ) / 2 / reference;


  /*
   * ---------------------------------------------------------
   * NORMALIZED PROPORTIONS
   * ---------------------------------------------------------
   *
   * Clamp extreme values because inaccurate camera
   * detection can occasionally produce very large values.
   */

  return {
    shoulderWidth: clamp(
      shoulderWidth / reference,
      0.45,
      1.8
    ),

    hipWidth: clamp(
      hipWidth / reference,
      0.25,
      1.2
    ),

    upperArm: clamp(
      upperArm,
      0.45,
      1.3
    ),

    lowerArm: clamp(
      lowerArm,
      0.45,
      1.4
    ),

    thigh: clamp(
      thigh,
      0.8,
      2.0
    ),

    lowerLeg: clamp(
      lowerLeg,
      0.7,
      2.0
    ),

    torso: 1,

    totalArm: clamp(
      upperArm + lowerArm,
      1.0,
      2.5
    ),

    totalLeg: clamp(
      thigh + lowerLeg,
      1.7,
      4.0
    ),

    torsoLength: reference,
  };
}


/*
 * =========================================================
 * CREATE PERSONALIZED TREE POSE
 * =========================================================
 *
 * THIS IS THE IMPORTANT PART.
 *
 * We DO NOT copy the user's current pose.
 *
 * We use their body proportions and construct a
 * predefined TREE POSE target.
 *
 *
 *                  HEAD
 *                    O
 *                   /|\
 *                  / | \
 *                 /  |  \
 *                /   |   \
 *              SHOULDER
 *                 |
 *                 |
 *                HIP
 *               /   \
 *              /     \
 *       RAISED LEG   STANDING LEG
 *            \          |
 *             \         |
 *              \        |
 *               \       |
 *                \      |
 *                 FOOT  FOOT
 *
 * The raised knee moves outward.
 * The raised foot comes toward the inner standing thigh.
 *
 * The exact size is adapted to the user's proportions.
 */

export function createTreePoseOutline(
  proportions
) {
  if (!proportions) {
    return null;
  }


  /*
   * ---------------------------------------------------------
   * CANVAS / SVG COORDINATES
   * ---------------------------------------------------------
   *
   * Practice.jsx uses:
   *
   * viewBox="0 0 1 1.2"
   *
   * Therefore:
   *
   * X = 0 to 1
   * Y = 0 to 1.2
   */

  const centerX = 0.5;


  /*
   * ---------------------------------------------------------
   * GLOBAL BODY SCALE
   * ---------------------------------------------------------
   *
   * Torso is our main reference.
   *
   * We don't allow a very short or very tall outline
   * to leave the reference box.
   */

  const bodyScale = clamp(
    0.34 +
      proportions.torso * 0.04,
    0.32,
    0.42
  );


  /*
   * ---------------------------------------------------------
   * BODY WIDTH
   * ---------------------------------------------------------
   */

  const shoulderHalf =
    clamp(
      proportions.shoulderWidth *
        bodyScale *
        0.42,
      0.11,
      0.19
    );


  const hipHalf =
    clamp(
      proportions.hipWidth *
        bodyScale *
        0.40,
      0.07,
      0.14
    );


  /*
   * ---------------------------------------------------------
   * BODY HEIGHT
   * ---------------------------------------------------------
   */

  const headY = 0.095;

  const shoulderY = 0.235;

  const hipY = 0.48;


  /*
   * ---------------------------------------------------------
   * HEAD
   * ---------------------------------------------------------
   */

  const head = {
    x: centerX,
    y: headY,
    radius: clamp(
      0.035 +
        proportions.shoulderWidth * 0.004,
      0.035,
      0.050
    ),
  };


  /*
   * ---------------------------------------------------------
   * SHOULDERS
   * ---------------------------------------------------------
   */

  const leftShoulder = {
    x: centerX - shoulderHalf,
    y: shoulderY,
  };


  const rightShoulder = {
    x: centerX + shoulderHalf,
    y: shoulderY,
  };


  /*
   * ---------------------------------------------------------
   * HIPS
   * ---------------------------------------------------------
   */

  const leftHip = {
    x: centerX - hipHalf,
    y: hipY,
  };


  const rightHip = {
    x: centerX + hipHalf,
    y: hipY,
  };


  /*
   * ---------------------------------------------------------
   * ARMS
   * ---------------------------------------------------------
   *
   * Tree Pose reference:
   *
   * Arms are raised upward in a balanced position.
   *
   * We use the person's arm proportions so someone with
   * longer arms gets a longer reference.
   */

  const armScale =
    clamp(
      (
        proportions.upperArm +
        proportions.lowerArm
      ) *
        0.065,
      0.075,
      0.14
    );


  const armSpread =
    clamp(
      armScale * 0.75,
      0.06,
      0.11
    );


  const leftElbow = {
    x:
      leftShoulder.x -
      armSpread,

    y:
      shoulderY -
      armScale * 0.65,
  };


  const rightElbow = {
    x:
      rightShoulder.x +
      armSpread,

    y:
      shoulderY -
      armScale * 0.65,
  };


  const leftWrist = {
    x:
      leftElbow.x -
      armSpread * 0.55,

    y:
      leftElbow.y -
      armScale * 0.65,
  };


  const rightWrist = {
    x:
      rightElbow.x +
      armSpread * 0.55,

    y:
      rightElbow.y -
      armScale * 0.65,
  };


  /*
   * ---------------------------------------------------------
   * LEG SCALE
   * ---------------------------------------------------------
   */

  const thighScale =
    clamp(
      proportions.thigh * 0.075,
      0.075,
      0.145
    );


  const lowerLegScale =
    clamp(
      proportions.lowerLeg * 0.070,
      0.070,
      0.135
    );


  /*
   * ---------------------------------------------------------
   * STANDING LEG
   * ---------------------------------------------------------
   *
   * Right leg is the standing leg.
   *
   * It remains mostly vertical.
   */

  const standingKnee = {
    x:
      rightHip.x +
      0.005,

    y:
      hipY +
      thighScale,
  };


  const standingAnkle = {
    x:
      rightHip.x +
      0.005,

    y:
      standingKnee.y +
      lowerLegScale,
  };


  /*
   * ---------------------------------------------------------
   * STANDING FOOT
   * ---------------------------------------------------------
   *
   * A small extension so the reference looks like
   * a real standing pose instead of a single point.
   */

  const standingFoot = {
    x:
      standingAnkle.x,

    y:
      standingAnkle.y +
      0.035,
  };


  /*
   * ---------------------------------------------------------
   * RAISED LEG
   * ---------------------------------------------------------
   *
   * This is what was wrong in the previous version.
   *
   * We now explicitly construct a bent leg:
   *
   * HIP
   *   \
   *    \
   *     KNEE  ---> outward
   *       \
   *        \
   *         ANKLE ---> toward standing leg
   *
   * The raised knee is clearly visible.
   */

  const raisedKnee = {
    x:
      leftHip.x -
      clamp(
        thighScale * 0.95,
        0.10,
        0.18
      ),

    y:
      hipY +
      thighScale * 0.40,
  };


  /*
   * Raised ankle is brought toward the inside
   * of the standing leg.
   */

  const raisedAnkle = {
    x:
      standingAnkle.x -
      clamp(
        hipHalf * 0.35,
        0.025,
        0.055
      ),

    y:
      standingKnee.y -
      lowerLegScale * 0.18,
  };


  /*
   * Raised foot.
   *
   * In Tree Pose the foot rests around the
   * inner standing leg.
   */

  const raisedFoot = {
    x:
      raisedAnkle.x +
      0.025,

    y:
      raisedAnkle.y +
      0.025,
  };


  /*
   * ---------------------------------------------------------
   * RETURN COMPLETE OUTLINE
   * ---------------------------------------------------------
   */

  return {
    head,

    leftShoulder,
    rightShoulder,

    leftElbow,
    rightElbow,

    leftWrist,
    rightWrist,

    leftHip,
    rightHip,

    leftKnee: raisedKnee,
    rightKnee: standingKnee,

    leftAnkle: raisedAnkle,
    rightAnkle: standingAnkle,

    leftFoot: raisedFoot,
    rightFoot: standingFoot,

    /*
     * Metadata is useful later when we implement
     * more advanced pose matching.
     */

    pose: "tree-pose",

    proportions: {
      shoulderWidth:
        proportions.shoulderWidth,

      hipWidth:
        proportions.hipWidth,

      upperArm:
        proportions.upperArm,

      lowerArm:
        proportions.lowerArm,

      thigh:
        proportions.thigh,

      lowerLeg:
        proportions.lowerLeg,
    },
  };
}