import { predictYogaPose } from "../services/yogaAI";
import {
  ArrowLeft,
  Camera,
  CheckCircle,
  CircleAlert,
  Lightbulb,
  Pause,
  Square,
  Sparkles,
  Timer,
  UserRound,
} from "lucide-react";

import { Link, useParams } from "react-router-dom";
import { useEffect, useRef, useState } from "react";

import {
  FilesetResolver,
  PoseLandmarker,
  DrawingUtils,
} from "@mediapipe/tasks-vision";

import { visibilityScore } from "../utils/poseAnalysis";
import { analyzePoseFeatures } from "../utils/poseFeatureMatcher";
import {
  calculateBodyProportions,
  createTreePoseOutline,
} from "../utils/personalizedOutline";

import { poses } from "../data/poses";
import { savePracticeSession } from "../utils/sessionStorage";

import "../App.css";


/*
 * Timer behavior: camera opens without starting the countdown.
 * User must press Start; after Pause the same control becomes Start/Resume.
 * ========================================
 * EMPTY ANALYSIS
 * ========================================
 */

const EMPTY_ANALYSIS = {
  match: 0,
  standingLeg: 0,
  raisedLeg: 0,
  torso: 0,
  footPlacement: 0,
  confidence: 0,
  feedback: "Start the camera to begin.",
};

const PRACTICE_DURATION = 30;


/*
 * ========================================
 * PRACTICE PAGE
 * ========================================
 */

function Practice() {
  const { poseId } = useParams();

  const pose = poses.find(
    (item) => item.id === poseId
  );


  /*
   * ========================================
   * REFERENCES
   * ========================================
   */

  const videoRef = useRef(null);
  const canvasRef = useRef(null);

  const poseLandmarkerRef = useRef(null);
  const animationFrameRef = useRef(null);

  const lastOutlineUpdateRef = useRef(0);
  const lastUiUpdateRef = useRef(0);
  const smoothingRef = useRef({ score: null });
  const poseDetectedRef = useRef(false);
  const detectionSessionRef = useRef(0);
  const poseIdRef = useRef(poseId);
  const viewModeRef = useRef("camera");

  // Practice session tracking
  const sessionStartRef = useRef(null);
  const sessionBestScoreRef = useRef(0);
  const sessionScoreSamplesRef = useRef([]);

  // Backend ML prediction throttling.
  const lastMLPredictionRef = useRef(0);
  const mlPredictionInProgressRef = useRef(false);

  // Keep a short history so one noisy frame cannot change the displayed pose.
  const mlPredictionHistoryRef = useRef([]);
  const stableMLPredictionRef = useRef(null);


  /*
   * ========================================
   * STATE
   * ========================================
   */

  const [cameraStarted, setCameraStarted] =
    useState(false);

  const [practiceStarted, setPracticeStarted] =
    useState(false);

  const [loadingCamera, setLoadingCamera] =
    useState(false);

  // Active practice display mode:
  // camera = webcam + skeleton
  // side-by-side = reference image + webcam
  // skeleton = skeleton only
  const [viewMode, setViewMode] =
    useState("camera");

  const [cameraError, setCameraError] =
    useState("");

  const [poseDetected, setPoseDetected] =
    useState(false);

  const [accuracy, setAccuracy] =
    useState(0);

  const [poseAnalysis, setPoseAnalysis] =
    useState(EMPTY_ANALYSIS);

  // Backend ML classification is separate from local posture accuracy.
  const [mlPrediction, setMlPrediction] = useState(null);
  const [mlPredictionLoading, setMlPredictionLoading] = useState(false);
  const [mlPredictionError, setMlPredictionError] = useState("");

  const [personalizedOutline, setPersonalizedOutline] =
    useState(null);

  // 30-second practice timer
  const [remainingSeconds, setRemainingSeconds] =
    useState(PRACTICE_DURATION);

  const [timerPaused, setTimerPaused] =
    useState(true);

  const [sessionCompleted, setSessionCompleted] =
    useState(false);

  useEffect(() => {
    viewModeRef.current = viewMode;
  }, [viewMode]);

  useEffect(() => {
    if (
      poseIdRef.current !== poseId &&
      (poseLandmarkerRef.current || videoRef.current?.srcObject)
    ) {
      stopCamera();
    }

    poseIdRef.current = poseId;
    smoothingRef.current.score = null;
    lastUiUpdateRef.current = 0;
    lastOutlineUpdateRef.current = 0;
    poseDetectedRef.current = false;
    setPoseDetected(false);
    setAccuracy(0);
    setPoseAnalysis(EMPTY_ANALYSIS);
    setPersonalizedOutline(null);
    lastMLPredictionRef.current = 0;
    mlPredictionHistoryRef.current = [];
    stableMLPredictionRef.current = null;
    setMlPrediction(null);
    setMlPredictionLoading(false);
    setMlPredictionError("");
    setRemainingSeconds(PRACTICE_DURATION);
    setTimerPaused(true);
    setPracticeStarted(false);
    setSessionCompleted(false);
  }, [poseId]);


  /*
   * ========================================
   * CLEANUP
   * ========================================
   */

  /*
   * ========================================
   * START CAMERA
   * ========================================
   */

  const startCamera = async () => {
    // Opening the camera must NOT start the practice timer.
    setPracticeStarted(false);
    setTimerPaused(true);
    setSessionCompleted(false);
    if (loadingCamera || videoRef.current?.srcObject) {
      return;
    }

    const session = detectionSessionRef.current + 1;
    detectionSessionRef.current = session;

    try {
      setLoadingCamera(true);
      setCameraError("");

      const stream =
        await navigator.mediaDevices.getUserMedia({
          video: {
            width: {
              ideal: 1280,
            },

            height: {
              ideal: 720,
            },

            facingMode: "user",
          },

          audio: false,
        });


      if (!videoRef.current || session !== detectionSessionRef.current) {
        stream
          .getTracks()
          .forEach((track) => track.stop());

        return;
      }


      videoRef.current.srcObject =
        stream;

      await videoRef.current.play();

      if (session !== detectionSessionRef.current) {
        stream
          .getTracks()
          .forEach((track) => track.stop());
        videoRef.current.srcObject = null;
        return;
      }

      const initialized = await initializePoseLandmarker(session);
      if (!initialized && session === detectionSessionRef.current) {
        stopCamera();
      } else if (initialized && session === detectionSessionRef.current) {
        setCameraStarted(true);

        // Camera is ready, but the practice timer/session has NOT started yet.
        sessionStartRef.current = null;
        sessionBestScoreRef.current = 0;
        sessionScoreSamplesRef.current = [];
      }

    } catch (error) {
      console.error(
        "Camera error:",
        error
      );

      if (session === detectionSessionRef.current) {
        setCameraError(
          "Unable to access the camera. Please allow camera permission and try again."
        );
        stopCamera();
      }

    } finally {
      setLoadingCamera(false);
    }
  };


  /*
   * ========================================
   * INITIALIZE MEDIAPIPE
   * ========================================
   */

  const initializePoseLandmarker = async (session) => {
    try {
      const vision = await FilesetResolver.forVisionTasks(
        "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.0.1/wasm",
      );
      const landmarker = await PoseLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath:
            "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task",
        },
        runningMode: "VIDEO",
        numPoses: 1,
        minPoseDetectionConfidence: 0.5,
        minPosePresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
      });

      if (session !== detectionSessionRef.current) {
        landmarker.close();
        return false;
      }

      poseLandmarkerRef.current = landmarker;
      startPoseDetection(session);
      return true;
    } catch (error) {
      console.error("MediaPipe initialization error:", error);
      if (session === detectionSessionRef.current) {
        setCameraError(
          "MediaPipe could not be initialized. Check your internet connection and reload the page.",
        );
      }
      return false;
    }
  };


  /*
   * ========================================
   * PERSONALIZED OUTLINE
   * ========================================
   */

  const updatePersonalizedOutline = (
    landmarks
  ) => {

    /*
     * Currently personalized Tree Pose
     * is supported.
     */

    if (
      pose?.id !== "tree-pose"
    ) {
      return;
    }


    if (
      !landmarks ||
      landmarks.length < 29
    ) {
      return;
    }


    try {

      const proportions =
        calculateBodyProportions(
          landmarks
        );


      if (!proportions) {
        return;
      }


      const outline =
        createTreePoseOutline(
          proportions
        );


      if (outline) {
        setPersonalizedOutline(
          outline
        );
      }

    } catch (error) {

      console.error(
        "Personalized outline error:",
        error
      );
    }
  };


  /*
   * ========================================
   * REAL-TIME POSE DETECTION
   * ========================================
   */

  const startPoseDetection = (session) => {

    if (session !== detectionSessionRef.current) {
      return;
    }

    const video =
      videoRef.current;

    const canvas =
      canvasRef.current;


    if (
      !video ||
      !canvas ||
      !poseLandmarkerRef.current
    ) {
      return;
    }


    const ctx =
      canvas.getContext("2d");

    if (!ctx) {
      return;
    }


    const drawingUtils = new DrawingUtils(ctx);

    /*
     * Draw a clean, centered skeleton for Skeleton View.
     * This intentionally uses a separate normalized coordinate
     * system instead of the camera's pixel dimensions. That keeps
     * the skeleton proportional even when the webcam aspect ratio
     * does not match the practice card.
     */
    const drawCleanSkeleton = (landmarks) => {
      const width = canvas.width;
      const height = canvas.height;

      /*
       * Skeleton View uses the main body joints only.
       * MediaPipe also returns many face landmarks (0-10). Drawing all
       * of those creates a small cluster around the head and makes the
       * skeleton look noisy. For a yoga trainer, the body structure is
       * more useful: nose, shoulders, elbows, wrists, hips, knees,
       * ankles and feet.
       */
      const BODY_INDICES = [
        0,
        11, 12,
        13, 14,
        15, 16,
        23, 24,
        25, 26,
        27, 28,
        29, 30,
        31, 32,
      ];

      const visible = (index) => {
        const point = landmarks[index];
        if (!point) return false;

        const visibility =
          point.visibility === undefined
            ? 1
            : point.visibility;

        return (
          Number.isFinite(point.x) &&
          Number.isFinite(point.y) &&
          visibility >= 0.35
        );
      };

      const usable = BODY_INDICES
        .filter((index) => visible(index))
        .map((index) => landmarks[index]);

      if (usable.length < 5) {
        return false;
      }

      /*
       * Build the bounding box only from body landmarks that MediaPipe
       * actually sees. This means:
       * - full body -> full-body skeleton
       * - upper body only -> clean upper-body skeleton
       * - no fake legs are drawn
       */
      let minX = Math.min(...usable.map((p) => p.x));
      let maxX = Math.max(...usable.map((p) => p.x));
      let minY = Math.min(...usable.map((p) => p.y));
      let maxY = Math.max(...usable.map((p) => p.y));

      const bodyWidth = Math.max(maxX - minX, 0.08);
      const bodyHeight = Math.max(maxY - minY, 0.12);

      /*
       * Keep the skeleton inside a clean central stage.
       * A slightly wider horizontal stage makes Tree/Warrior poses
       * easier to read.
       */
      const paddingX = width * 0.20;
      const paddingY = height * 0.14;

      const availableWidth =
        Math.max(width - paddingX * 2, 1);

      const availableHeight =
        Math.max(height - paddingY * 2, 1);

      const scale = Math.min(
        availableWidth / bodyWidth,
        availableHeight / bodyHeight
      );

      const drawWidth = bodyWidth * scale;
      const drawHeight = bodyHeight * scale;

      const offsetX =
        (width - drawWidth) / 2;

      const offsetY =
        (height - drawHeight) / 2;

      const mapPoint = (index) => {
        const point = landmarks[index];

        return {
          x:
            offsetX +
            (point.x - minX) * scale,

          y:
            offsetY +
            (point.y - minY) * scale,
        };
      };

      /*
       * Simplified human-body connections.
       * These deliberately omit the dense facial landmark network.
       */
      const CONNECTIONS = [
        [11, 12],       // shoulders
        [11, 13],       // left upper arm
        [13, 15],       // left forearm
        [12, 14],       // right upper arm
        [14, 16],       // right forearm

        [11, 23],       // left torso
        [12, 24],       // right torso
        [23, 24],       // hips

        [23, 25],       // left thigh
        [25, 27],       // left shin
        [27, 29],       // left foot
        [27, 31],       // left foot

        [24, 26],       // right thigh
        [26, 28],       // right shin
        [28, 30],       // right foot
        [28, 32],       // right foot

        [11, 12],
        [0, 11],        // nose to left shoulder
        [0, 12],        // nose to right shoulder
      ];

      ctx.save();

      /*
       * Dark central stage + subtle green glow.
       */
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.shadowColor =
        "rgba(32, 212, 107, 0.35)";
      ctx.shadowBlur = 8;

      /*
       * Draw bones only when both endpoints are actually visible.
       */
      CONNECTIONS.forEach(([startIndex, endIndex]) => {
        if (
          !visible(startIndex) ||
          !visible(endIndex)
        ) {
          return;
        }

        const a = mapPoint(startIndex);
        const b = mapPoint(endIndex);

        ctx.beginPath();
        ctx.strokeStyle = "#27e67a";
        ctx.lineWidth =
          Math.max(4, Math.min(7, width / 170));

        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      });

      /*
       * Draw joints.
       */
      BODY_INDICES.forEach((index) => {
        if (!visible(index)) return;

        const point = mapPoint(index);

        const radius =
          Math.max(5, Math.min(9, width / 105));

        ctx.beginPath();
        ctx.fillStyle = "#ffffff";
        ctx.arc(
          point.x,
          point.y,
          radius + 2,
          0,
          Math.PI * 2
        );
        ctx.fill();

        ctx.beginPath();
        ctx.fillStyle = "#159653";
        ctx.arc(
          point.x,
          point.y,
          radius,
          0,
          Math.PI * 2
        );
        ctx.fill();
      });

      ctx.restore();

      return true;
    };

    // Send an occasional clean webcam snapshot to the FastAPI classifier.
    // This runs independently from the animation-frame posture evaluator.
    const requestMLPrediction = async (currentVideo, currentSession, timestamp) => {
      const ML_PREDICTION_INTERVAL = 2200;

      if (
        currentSession !== detectionSessionRef.current ||
        mlPredictionInProgressRef.current ||
        timestamp - lastMLPredictionRef.current < ML_PREDICTION_INTERVAL ||
        !currentVideo ||
        currentVideo.readyState < 2 ||
        !currentVideo.videoWidth ||
        !currentVideo.videoHeight
      ) {
        return;
      }

      lastMLPredictionRef.current = timestamp;
      mlPredictionInProgressRef.current = true;
      setMlPredictionLoading(true);
      setMlPredictionError("");

      try {
        const snapshotCanvas = document.createElement("canvas");
        snapshotCanvas.width = currentVideo.videoWidth;
        snapshotCanvas.height = currentVideo.videoHeight;

        const snapshotContext = snapshotCanvas.getContext("2d");
        if (!snapshotContext) {
          throw new Error("Could not prepare a webcam snapshot.");
        }

        snapshotContext.drawImage(
          currentVideo,
          0,
          0,
          snapshotCanvas.width,
          snapshotCanvas.height
        );

        const imageBlob = await new Promise((resolve, reject) => {
          snapshotCanvas.toBlob(
            (blob) => {
              if (blob) {
                resolve(blob);
              } else {
                reject(new Error("Could not capture a webcam image."));
              }
            },
            "image/jpeg",
            0.82
          );
        });

        const result = await predictYogaPose(imageBlob);

        if (currentSession !== detectionSessionRef.current) {
          return;
        }

        // Normalize confidence to a percentage for consistent comparison/display.
        const rawConfidence = Number(
          result.confidence_percentage ?? result.confidence ?? 0
        );
        const confidencePercent = Number.isFinite(rawConfidence)
          ? Math.max(0, Math.min(100, rawConfidence <= 1 ? rawConfidence * 100 : rawConfidence))
          : 0;

        const currentSample = {
          pose: result.predicted_pose,
          confidence: confidencePercent,
          result,
        };

        const history = [
          ...mlPredictionHistoryRef.current,
          currentSample,
        ].slice(-5);

        mlPredictionHistoryRef.current = history;

        // Majority vote over the last five backend predictions.
        const votes = new Map();
        history.forEach((sample) => {
          if (!sample.pose) return;
          const current = votes.get(sample.pose) ?? {
            count: 0,
            confidenceTotal: 0,
            latestResult: sample.result,
          };
          current.count += 1;
          current.confidenceTotal += sample.confidence;
          current.latestResult = sample.result;
          votes.set(sample.pose, current);
        });

        const winner = [...votes.entries()].sort(
          (a, b) => b[1].count - a[1].count
        )[0];

        // Require at least 60% agreement (3 of 5 once the window is full).
        // Until then, retain the last stable result rather than flickering.
        const requiredVotes = Math.max(2, Math.ceil(history.length * 0.6));

        if (winner && winner[1].count >= requiredVotes) {
          const averageConfidence =
            winner[1].confidenceTotal / winner[1].count;

          const stableResult = {
            ...winner[1].latestResult,
            predicted_pose: winner[0],
            confidence_percentage: Math.round(averageConfidence),
          };

          stableMLPredictionRef.current = stableResult;
          setMlPrediction(stableResult);
        } else if (!stableMLPredictionRef.current && history.length < 5) {
          // Keep the panel in its initial "analyzing" state until enough
          // consistent samples have arrived.
          setMlPrediction(null);
        }
      } catch (error) {
        if (currentSession === detectionSessionRef.current) {
          console.error("Backend ML prediction error:", error);
          setMlPredictionError(
            error?.message || "ML pose classification is temporarily unavailable."
          );
        }
      } finally {
        mlPredictionInProgressRef.current = false;

        if (currentSession === detectionSessionRef.current) {
          setMlPredictionLoading(false);
        }
      }
    };

    const publish = (detected, bodyScore, analysis) => {
      const now = performance.now();
      if (now - lastUiUpdateRef.current <= 120) return;
      lastUiUpdateRef.current = now;
      if (poseDetectedRef.current !== detected) {
        poseDetectedRef.current = detected;
        setPoseDetected(detected);
      }
      // Accuracy used by the timer must be the actual selected-pose
      // match score, not MediaPipe body visibility/confidence.
      const poseMatch = Math.max(
        0,
        Math.min(100, Number(analysis?.match ?? 0))
      );

      setAccuracy(poseMatch);
      setPoseAnalysis(analysis);

      // Store pose-match samples for the current practice session.
      // bodyScore is visibility, while analysis.match is the actual
      // selected-pose match score.
      if (detected && analysis?.match > 0) {
        const score = Math.max(
          0,
          Math.min(100, Number(analysis.match))
        );

        sessionScoreSamplesRef.current.push(score);

        sessionBestScoreRef.current = Math.max(
          sessionBestScoreRef.current,
          score
        );
      }
    };

    const scheduleNextFrame = () => {
      if (session === detectionSessionRef.current) {
        animationFrameRef.current = requestAnimationFrame(detect);
      }
    };


    const detect = () => {
      if (session !== detectionSessionRef.current) {
        return;
      }

      /*
       * CHECK CAMERA
       */

      if (
        !video ||
        video.readyState < 2 ||
        !poseLandmarkerRef.current
      ) {

        scheduleNextFrame();

        return;
      }


      /*
       * MATCH CANVAS TO THE ACTIVE VIEW.
       * Skeleton View gets its own coordinate system so it is never
       * distorted by the webcam's aspect ratio.
       */
      if (viewModeRef.current === "skeleton") {
        const rect = canvas.getBoundingClientRect();
        const dpr = window.devicePixelRatio || 1;
        const targetWidth = Math.max(1, Math.round(rect.width * dpr));
        const targetHeight = Math.max(1, Math.round(rect.height * dpr));

        if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
          canvas.width = targetWidth;
          canvas.height = targetHeight;
        }
      } else if (
        canvas.width !== video.videoWidth ||
        canvas.height !== video.videoHeight
      ) {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
      }


      /*
       * DETECT POSE
       */

      const now =
        performance.now();


      let result;
      try {
        result = poseLandmarkerRef.current.detectForVideo(video, now);
      } catch (error) {
        console.error("MediaPipe frame error:", error);
        smoothingRef.current.score = null;
        publish(false, 0, {
          ...EMPTY_ANALYSIS,
          feedback: "Detection is recovering. Keep your full body visible.",
        });
        scheduleNextFrame();
        return;
      }


      /*
       * CLEAR PREVIOUS SKELETON
       */

      ctx.clearRect(
        0,
        0,
        canvas.width,
        canvas.height
      );


      /*
       * BODY DETECTED
       */

      if (
        result.landmarks &&
        result.landmarks.length > 0
      ) {

        const landmarks =
          result.landmarks[0];

        let featureResult;

        try {
          featureResult = analyzePoseFeatures(landmarks, pose.id);
        } catch (error) {
          console.error("Pose analysis error:", error);
          featureResult = {
            score: 0,
            confidence: 0,
            features: {},
            feedback: "Keep your full body visible while analysis recovers.",
          };
        }


        /*
         * DRAW MEDIAPIPE SKELETON
         *
         * Camera View / Side by Side use the native MediaPipe drawing
         * so the skeleton stays aligned with the live video.
         * Skeleton View uses a centered normalized renderer.
         */

        if (viewModeRef.current === "skeleton") {
          const skeletonDrawn = drawCleanSkeleton(landmarks);

          if (!skeletonDrawn) {
            ctx.save();
            ctx.fillStyle = "rgba(255,255,255,0.82)";
            ctx.font = "600 14px Inter, system-ui, sans-serif";
            ctx.textAlign = "center";
            ctx.fillText(
              "Move back so your full body is visible",
              canvas.width / 2,
              canvas.height / 2
            );
            ctx.restore();
          }
        } else {
          drawingUtils.drawConnectors(
            landmarks,
            PoseLandmarker.POSE_CONNECTIONS,
            {
              color: "#20d46b",
              lineWidth: 4,
            }
          );

          drawingUtils.drawLandmarks(
            landmarks,
            {
              color: "#ffffff",
              fillColor: "#159653",
              radius: 5,
            }
          );
        }


        const currentVisibility = visibilityScore(landmarks);
        const visibleEnough = currentVisibility >= 60;

        if (
          now - lastOutlineUpdateRef.current > 250
        ) {
          lastOutlineUpdateRef.current = now;
          updatePersonalizedOutline(landmarks);
        }

        if (visibleEnough && featureResult.score > 0) {
          void requestMLPrediction(video, session, now);

          const previousScore = smoothingRef.current.score;
          const smoothedScore = previousScore === null
            ? featureResult.score
            : previousScore * 0.82 + featureResult.score * 0.18;
          smoothingRef.current.score = smoothedScore;

          const features = featureResult.features ?? {};
          const nextAnalysis = {
            ...EMPTY_ANALYSIS,
            ...features,
            match: Math.round(smoothedScore),
            confidence: featureResult.confidence ?? currentVisibility / 100,
            standingLeg: features.standingLeg ?? 0,
            raisedLeg: features.raisedLeg ?? 0,
            torso: features.torso ?? 0,
            footPlacement: features.footPlacement ?? 0,
            feedback: featureResult.feedback,
          };

          publish(true, currentVisibility, nextAnalysis);
        } else {
          smoothingRef.current.score = null;
          publish(true, currentVisibility, {
            ...EMPTY_ANALYSIS,
            confidence: featureResult.confidence ?? currentVisibility / 100,
            feedback: visibleEnough
              ? featureResult.feedback
              : "Move back and keep your full body visible.",
          });
        }

      } else {

        /*
         * BODY NOT DETECTED
         */

        smoothingRef.current.score = null;
        publish(false, 0, {
          ...EMPTY_ANALYSIS,
          feedback: "Move back until your full body is visible.",
        });
      }


      /*
       * CONTINUE DETECTION
       */

      scheduleNextFrame();
    };


    detect();
  };


  /*
   * ========================================
   * PRACTICE TIMER
   * ========================================
   */

  useEffect(() => {
    if (
      !practiceStarted ||
      timerPaused ||
      remainingSeconds <= 0
    ) {
      return undefined;
    }

    const timer = window.setInterval(() => {
      setRemainingSeconds((current) => {
        if (current <= 1) {
          return 0;
        }
        return current - 1;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [practiceStarted, timerPaused, remainingSeconds]);


  // Finish the practice automatically when the 30 seconds are complete.
  useEffect(() => {
    if (
      !practiceStarted ||
      timerPaused ||
      remainingSeconds !== 0
    ) {
      return;
    }

    setPracticeStarted(false);
    setSessionCompleted(true);
    stopCamera({ resetTimer: false });
  }, [remainingSeconds, practiceStarted, timerPaused]);


  const startPracticeTimer = () => {
    if (
      !cameraStarted ||
      remainingSeconds <= 0 ||
      sessionCompleted ||
      poseAnalysis.match < 75
    ) {
      return;
    }

    if (!sessionStartRef.current) {
      sessionStartRef.current = Date.now();
    }

    setSessionCompleted(false);
    setPracticeStarted(true);
    setTimerPaused(false);
  };

  const pausePracticeTimer = () => {
    if (!practiceStarted || remainingSeconds <= 0) {
      return;
    }

    setTimerPaused(true);
  };


  // Automatically start the 30-second hold as soon as the
  // detected pose reaches the required 75% pose-match threshold.
  // Opening the camera alone does NOT start the timer.
  useEffect(() => {
    const match = Number(poseAnalysis.match ?? 0);

    if (
      cameraStarted &&
      !practiceStarted &&
      !sessionCompleted &&
      remainingSeconds > 0 &&
      match >= 75
    ) {
      if (!sessionStartRef.current) {
        sessionStartRef.current = Date.now();
      }

      setPracticeStarted(true);
      setTimerPaused(false);
    }
  }, [
    cameraStarted,
    poseAnalysis.match,
    practiceStarted,
    sessionCompleted,
    remainingSeconds,
  ]);

  // If the pose drops below 75% while the timer is running,
  // pause the hold timer. The user can Resume after returning
  // to 75% or higher.
  useEffect(() => {
    const match = Number(poseAnalysis.match ?? 0);

    if (practiceStarted && !timerPaused && match < 75) {
      setTimerPaused(true);
    }
  }, [poseAnalysis.match, practiceStarted, timerPaused]);

  /*
   * ========================================
   * STOP CAMERA
   * ========================================
   */

  const stopCamera = ({ resetTimer = true } = {}) => {
    /*
     * Save the completed practice session before resetting
     * the tracking state.
     */
    if (
      sessionStartRef.current &&
      sessionScoreSamplesRef.current.length > 0
    ) {
      const durationSeconds = Math.max(
        1,
        Math.round(
          (Date.now() - sessionStartRef.current) / 1000
        )
      );

      const scores = sessionScoreSamplesRef.current;

      const averageAccuracy = Math.round(
        scores.reduce(
          (sum, score) => sum + score,
          0
        ) / scores.length
      );

      savePracticeSession({
        poseId: pose.id,
        poseName: pose.name,
        durationSeconds,
        averageAccuracy,
        bestAccuracy: sessionBestScoreRef.current,
      });
    }

    // Reset session tracking so cleanup does not save the same
    // session a second time.
    sessionStartRef.current = null;
    sessionBestScoreRef.current = 0;
    sessionScoreSamplesRef.current = [];

    detectionSessionRef.current += 1;

    /*
     * Stop animation.
     */

    if (
      animationFrameRef.current
    ) {

      cancelAnimationFrame(
        animationFrameRef.current
      );

      animationFrameRef.current =
        null;
    }


    /*
     * Stop webcam.
     */

    if (videoRef.current) {

      const stream =
        videoRef.current.srcObject;


      if (stream) {

        stream
          .getTracks()
          .forEach(
            (track) => {
              track.stop();
            }
          );
      }


      videoRef.current.srcObject =
        null;
    }


    /*
     * Close MediaPipe.
     */

    if (
      poseLandmarkerRef.current
    ) {

      poseLandmarkerRef.current.close();

      poseLandmarkerRef.current =
        null;
    }


    /*
     * Clear canvas.
     */

    if (canvasRef.current) {

      const ctx =
        canvasRef.current.getContext(
          "2d"
        );


      ctx?.clearRect(
        0,
        0,
        canvasRef.current.width,
        canvasRef.current.height
      );
    }


    /*
     * Reset UI.
     */

    setCameraStarted(false);

    poseDetectedRef.current = false;
    smoothingRef.current.score = null;
    lastUiUpdateRef.current = 0;
    setPoseDetected(false);
    setAccuracy(0);
    setPoseAnalysis(EMPTY_ANALYSIS);
    setPersonalizedOutline(null);
    lastOutlineUpdateRef.current = 0;
    lastMLPredictionRef.current = 0;
    mlPredictionHistoryRef.current = [];
    stableMLPredictionRef.current = null;
    setMlPrediction(null);
    setMlPredictionLoading(false);
    setMlPredictionError("");

    if (resetTimer) {
      setRemainingSeconds(PRACTICE_DURATION);
      setPracticeStarted(false);
      setTimerPaused(true);
      setSessionCompleted(false);
    }
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);


  /*
   * ========================================
   * INVALID POSE
   * ========================================
   */

  if (!pose) {

    return (
      <div className="practice-error">

        <h2>
          Pose not found
        </h2>

        <Link to="/poses">
          Back to Yoga Poses
        </Link>

      </div>
    );
  }


  /*
   * ========================================
   * UI
   * ========================================
   */

  return (
    <div className="practice-page">


      {/* =====================================
          HEADER
      ====================================== */}

      <div className="practice-header">

        <Link
          to={`/poses/${pose.id}`}
          className="practice-back"
        >
          <ArrowLeft size={18} />
          Back to Pose
        </Link>


        <div className="practice-title">

          <div className="practice-title-icon">
            🪷
          </div>

          <div>

            <h1>
              {pose.name}
            </h1>

            <p>
              Follow the outline, match your posture,
              and receive real-time AI feedback.
            </p>

          </div>

        </div>


        <div className="practice-tags">

          <span>
            {pose.category}
          </span>

          <span>
            {pose.difficulty}
          </span>

          <span>
            AI Guided
          </span>

        </div>

      </div>


      {/* =====================================
          MAIN
      ====================================== */}

      <div className="practice-layout">


        {/* ===================================
            LEFT SIDE
        ==================================== */}

        <aside className="practice-left">


          {/* =================================
              REFERENCE POSE
          ================================== */}

          <div className="practice-card reference-card">

            <div className="practice-card-title">

              <UserRound size={21} />

              <div>

                <h2>
                  Reference Pose
                </h2>

                <p>
                  Personalized for your body
                </p>

              </div>

            </div>


            {/* =================================
                REAL POSE IMAGE
            ================================== */}

            <div className="reference-image-area">

              {pose.image ? (

                <>

                  <img
                    src={pose.image}
                    alt={`${pose.name} reference pose`}
                    className="reference-pose-image"
                  />


                  {/* Personalized outline */}
                  {pose.id === "tree-pose" &&
                    personalizedOutline && (

                      <div className="reference-outline-overlay">

                        <PersonalizedOutline
                          outline={
                            personalizedOutline
                          }
                        />

                      </div>

                    )}


                  <div className="reference-badge">

                    {personalizedOutline &&
                    pose.id === "tree-pose"
                      ? "Personalized for You"
                      : "Reference Pose"}

                  </div>

                </>

              ) : (

                /*
                 * If no image exists,
                 * use the original fallback.
                 */

                <div className="reference-outline-area">

                  {pose.id === "tree-pose" &&
                  personalizedOutline ? (

                    <PersonalizedOutline
                      outline={
                        personalizedOutline
                      }
                    />

                  ) : (

                    <div className="reference-outline">

                      <div className="ref-head"></div>

                      <div className="ref-neck"></div>

                      <div className="ref-torso"></div>

                      <div className="ref-arm ref-arm-left"></div>

                      <div className="ref-arm ref-arm-right"></div>

                      <div className="ref-leg ref-leg-left"></div>

                      <div className="ref-leg ref-leg-right"></div>

                    </div>

                  )}

                  <div className="reference-badge">
                    Reference Outline
                  </div>

                </div>

              )}

            </div>


            {/* =================================
                PERSONALIZATION INFORMATION
            ================================== */}

            <div className="personalization-info">

              <Sparkles size={17} />

              <span>

                {personalizedOutline &&
                pose.id === "tree-pose"

                  ? "Your outline has been adapted to your detected body proportions."

                  : pose.image

                  ? "Reference image shows the target posture. Your personalized outline will appear when supported."

                  : "Start the camera and keep your full body visible to generate your personalized outline."}

              </span>

            </div>

          </div>


          {/* =================================
              BENEFITS
          ================================== */}

          <div className="practice-card">

            <div className="practice-card-title">

              <span className="heart-icon">
                ♥
              </span>

              <h2>
                Benefits
              </h2>

            </div>


            <div className="benefit-items">

              {pose.benefits.map(
                (benefit) => (

                  <div
                    className="benefit-item"
                    key={benefit}
                  >

                    <CheckCircle size={17} />

                    <span>
                      {benefit}
                    </span>

                  </div>

                )
              )}

            </div>

          </div>

        </aside>


        {/* ===================================
            CENTER
        ==================================== */}

        <main className="practice-center">


          {/* =================================
              VIEW CONTROLS
          ================================== */}

          <div className="view-controls">

            <button
              className={`view-control ${
                viewMode === "camera" ? "active" : ""
              }`}
              type="button"
              onClick={() => setViewMode("camera")}
            >

              <Camera size={17} />

              Camera View

            </button>

          </div>


          {/* =================================
              CAMERA
          ================================== */}

          <div
            className={`camera-container view-mode-${viewMode}`}
          >

            {/* =================================================
                SIDE-BY-SIDE REFERENCE PANEL
                Shown only in Side by Side mode.
            ================================================== */}

            {viewMode === "side-by-side" && (

              <div className="practice-reference-preview">

                <div className="practice-preview-label">
                  <UserRound size={16} />
                  <span>Reference</span>
                </div>

                <div className="practice-preview-image-wrap">

                  {pose.image ? (
                    <img
                      src={pose.image}
                      alt={`${pose.name} reference pose`}
                      className="practice-preview-image"
                    />
                  ) : (
                    <div className="practice-preview-fallback">
                      <Sparkles size={28} />
                      <span>{pose.name}</span>
                    </div>
                  )}

                  {pose.id === "tree-pose" &&
                    personalizedOutline && (
                      <div className="practice-preview-outline">
                        <PersonalizedOutline
                          outline={personalizedOutline}
                        />
                      </div>
                  )}

                </div>

                <div className="practice-preview-caption">
                  Match your posture with the reference.
                </div>

              </div>

            )}


            {/* =================================================
                LIVE CAMERA PANEL
                The video/canvas refs remain the same so the
                existing MediaPipe detection continues to work.
            ================================================== */}

            <div className="practice-live-preview">

              <div className="camera-status live-camera-status">

                <span
                  style={{
                    background:
                      cameraStarted
                        ? "#23d66a"
                        : "#e6a500",
                  }}
                ></span>

                {cameraStarted
                  ? "Camera Active"
                  : "Camera Off"}

              </div>

              {viewMode === "side-by-side" && (
                <div className="practice-preview-label live-label">
                  <Camera size={16} />
                  <span>Live Camera</span>
                </div>
              )}


              {/* Actual camera */}

              <video
                ref={videoRef}
                className="camera-video"
                autoPlay
                muted
                playsInline
              />


              {/* MediaPipe skeleton overlay */}

              <canvas
                ref={canvasRef}
                className="pose-canvas"
              />


              {/* Camera start screen */}

              {!cameraStarted && (

                <div className="camera-placeholder">

                  <div className="camera-person">
                    🧘
                  </div>


                  <div className="camera-message">

                    <Camera size={22} />

                    <strong>
                      Start your camera
                    </strong>

                    <span>
                      Your webcam will be used to
                      detect your yoga posture.
                    </span>


                    <button
                      className="camera-start-button"
                      onClick={startCamera}
                      disabled={loadingCamera}
                      type="button"
                    >

                      <Camera size={17} />

                      {loadingCamera
                        ? "Starting Camera..."
                        : "Start Camera"}

                    </button>


                    {cameraError && (

                      <div className="camera-error">
                        {cameraError}
                      </div>

                    )}

                  </div>

                </div>

              )}


              {/* =================================================
                  SKELETON VIEW OVERLAY
                  Video is visually hidden through CSS while the
                  MediaPipe canvas remains visible.
              ================================================== */}

              {viewMode === "skeleton" && (

                <div className="skeleton-view-label">
                  <Sparkles size={18} />
                  <span>AI Skeleton View</span>
                </div>

              )}


              {/* Pose status */}

              {cameraStarted && (

                <div className="pose-detection-status">

                  <span
                    className={
                      poseDetected
                        ? "status-dot detected"
                        : "status-dot"
                    }
                  ></span>

                  {poseDetected
                    ? "Body detected"
                    : "Looking for your body..."}

                </div>

              )}

            </div>


            {/* =================================================
                ACCURACY
            ================================================== */}

            <div className="accuracy-panel">

              <span>
                Pose Match
              </span>


              <div className="accuracy-circle">

                <strong>
                  {poseDetected
                    ? poseAnalysis.match
                    : 0}
                  %
                </strong>

              </div>


              <small>
                {!poseDetected
                  ? "Waiting"
                  : poseAnalysis.match >= 80
                    ? "Great match"
                    : poseAnalysis.match >= 60
                      ? "Keep adjusting"
                      : "Different pose"}
              </small>

            </div>

          </div>


          {/* =================================
              TIMER
          ================================== */}

          <div className="timer-card">

            <div className="timer-info">

              <Timer size={25} />

              <div>

                <strong>
                  00:{String(remainingSeconds).padStart(2, "0")}
                </strong>

                <span>
                  {!practiceStarted
                    ? Number(poseAnalysis.match ?? 0) >= 75
                      ? "Starting hold timer..."
                      : "Reach 75% accuracy to start"
                    : timerPaused
                      ? "Timer paused — correct your pose"
                      : remainingSeconds === 0
                        ? "Practice complete"
                        : "Hold the pose for 30 seconds"}
                </span>

              </div>

            </div>


            <div className="timer-progress">

              <div
                style={{
                  width: `${((PRACTICE_DURATION - remainingSeconds) / PRACTICE_DURATION) * 100}%`,
                }}
              ></div>

            </div>


            <button
              className="pause-button"
              disabled={
                !cameraStarted ||
                remainingSeconds <= 0 ||
                sessionCompleted ||
                (!practiceStarted && Number(poseAnalysis.match ?? 0) < 75)
              }
              onClick={
                practiceStarted && !timerPaused
                  ? pausePracticeTimer
                  : startPracticeTimer
              }
              type="button"
            >

              <Pause size={17} />

              {!practiceStarted
                ? "Start"
                : timerPaused
                  ? "Resume"
                  : "Pause"}

            </button>


            <button
              className="stop-button"
              onClick={stopCamera}
              type="button"
            >

              <Square size={15} />

              Stop

            </button>

          </div>


          {/* =================================
              INSTRUCTIONS
          ================================== */}

          <div className="instruction-card">

            <div className="instruction-icon">

              <Lightbulb size={22} />

            </div>


            <div>

              <strong>
                How to perform
              </strong>

              <p>

                Follow the reference image and
                keep your body aligned with the
                target pose. Maintain steady
                breathing and hold the position
                comfortably.

              </p>

            </div>

          </div>

        </main>


        {/* ===================================
            RIGHT SIDE
        ==================================== */}

        <aside className="practice-right">


          {/* =================================
              AI FEEDBACK
          ================================== */}

          <div className="practice-card feedback-panel">

            <div className="right-card-heading">

              <Sparkles size={20} />

              <h2>
                AI Feedback
              </h2>

            </div>


            <div className="feedback-success">

              <CheckCircle size={22} />

              <div>

                <strong>

                  {!poseDetected
                    ? "Ready to practice"
                    : poseAnalysis.match >= 80
                      ? "Great posture!"
                      : poseAnalysis.match >= 60
                        ? "Keep adjusting your pose."
                        : "This doesn't match the selected pose."}

                </strong>


                <p>

                  {poseDetected
                    ? poseAnalysis.feedback
                    : "Start the camera to begin detection."}

                </p>

              </div>

            </div>


            <h3>
              Suggestions
            </h3>


            <div className="suggestions">


              {/* Full body detection */}

              <div
                className={
                  poseAnalysis.match >= 75
                    ? "suggestion success"
                    : "suggestion warning"
                }
              >

                {poseAnalysis.match >= 75
                  ? <CheckCircle size={18} />
                  : <CircleAlert size={18} />}

                <div>

                  <strong>
                    Full body detection
                  </strong>

                  <span>

                    {poseAnalysis.match >= 75
                      ? "Your body is clearly visible."
                      : "Move back and keep your entire body visible."}

                  </span>

                </div>

              </div>


              {/* Personalized outline */}

              {pose.id === "tree-pose" &&
                poseDetected && (

                  <div
                    className={
                      personalizedOutline
                        ? "suggestion success"
                        : "suggestion warning"
                    }
                  >

                    {personalizedOutline
                      ? <CheckCircle size={18} />
                      : <CircleAlert size={18} />}

                    <div>

                      <strong>
                        Personalized outline
                      </strong>

                      <span>

                        {personalizedOutline
                          ? "Reference adapted to your body proportions."
                          : "Calculating your body proportions..."}

                      </span>

                    </div>

                  </div>

                )}


              {/* Standing leg */}

              {pose.id === "tree-pose" &&
                poseDetected && (

                  <div
                    className={
                      poseAnalysis.standingLeg >= 75
                        ? "suggestion success"
                        : "suggestion warning"
                    }
                  >

                    {poseAnalysis.standingLeg >= 75
                      ? <CheckCircle size={18} />
                      : <CircleAlert size={18} />}

                    <div>

                      <strong>
                        Standing leg
                      </strong>

                      <span>

                        {poseAnalysis.standingLeg >= 75
                          ? "Good standing leg alignment."
                          : "Try to straighten your standing leg."}

                      </span>

                    </div>

                  </div>

                )}


              {/* Upper body */}

              {pose.id === "tree-pose" &&
                poseDetected && (

                  <div
                    className={
                      poseAnalysis.torso >= 75
                        ? "suggestion success"
                        : "suggestion warning"
                    }
                  >

                    {poseAnalysis.torso >= 75
                      ? <CheckCircle size={18} />
                      : <CircleAlert size={18} />}

                    <div>

                      <strong>
                        Upper body
                      </strong>

                      <span>

                        {poseAnalysis.torso >= 75
                          ? "Good torso alignment."
                          : "Keep your upper body more upright."}

                      </span>

                    </div>

                  </div>

                )}


              {/* Lighting */}

              <div className="suggestion warning">

                <CircleAlert size={18} />

                <div>

                  <strong>
                    Good lighting
                  </strong>

                  <span>
                    Practice in a well-lit area.
                  </span>

                </div>

              </div>

            </div>

          </div>


          {/* =================================
              BACKEND ML CLASSIFICATION
          ================================== */}

          <div className="practice-card analysis-panel">
            <div className="right-card-heading">
              <Sparkles size={20} />
              <h2>ML Pose Detection</h2>
            </div>

            {!cameraStarted ? (
              <p>Start the camera to classify your pose with the trained ML model.</p>
            ) : mlPredictionLoading && !mlPrediction ? (
              <p>Classifying your current pose...</p>
            ) : mlPredictionError && !mlPrediction ? (
              <p role="status">{mlPredictionError}</p>
            ) : mlPrediction ? (
              <>
                <div className="analysis-row">
                  <div className="analysis-label">
                    <span>Predicted pose</span>
                    <strong>
                      {String(mlPrediction.predicted_pose).replaceAll("_", " ")}
                    </strong>
                  </div>
                </div>

                {Number.isFinite(
                  Number(
                    mlPrediction.confidence_percentage ??
                    mlPrediction.confidence
                  )
                ) && (
                  <AnalysisRow
                    label="Model confidence"
                    score={
                      Number(mlPrediction.confidence_percentage) ||
                      (Number(mlPrediction.confidence) <= 1
                        ? Number(mlPrediction.confidence) * 100
                        : Number(mlPrediction.confidence))
                    }
                  />
                )}

                {mlPrediction.predicted_pose === "Extended_Revolved_Triangle" ? (
                  <p>
                    The model recognizes Extended Revolved Triangle. This is not
                    the same as the standard Triangle Pose in this app.
                  </p>
                ) : (
                  <p>
                    {({
                      Tree: "Tree Pose",
                      Warrior_I: "Warrior I",
                      Warrior_II: "Warrior II",
                      Chair: "Chair Pose",
                      Cobra: "Cobra Pose",
                      Downward_Dog: "Downward-Facing Dog",
                    })[mlPrediction.predicted_pose] || "The model returned a pose label."}
                  </p>
                )}
                <p>
                  {mlPredictionLoading
                    ? "Updating classification..."
                    : "Classification updates periodically while your body is visible."}
                </p>
              </>
            ) : (
              <p>Analyzing pose... hold your position while the model checks several frames.</p>
            )}

            {mlPredictionError && mlPrediction && (
              <p role="status">{mlPredictionError}</p>
            )}
          </div>


          {/* =================================
              POSE ANALYSIS
          ================================== */}

          <div className="practice-card analysis-panel">

            <div className="right-card-heading">

              <span className="analysis-icon">
                ▮▮▮
              </span>

              <h2>
                Pose Analysis
              </h2>

            </div>


            <AnalysisRow
              label="Body Detection"
              score={accuracy}
            />

            <AnalysisRow
              label="Analysis Confidence"
              score={(poseAnalysis.confidence ?? 0) * 100}
            />

            <AnalysisRow
              label="Pose Match"
              score={poseAnalysis.match}
            />

            {pose.id === "tree-pose" && (
              <>
                <AnalysisRow
                  label="Standing Leg"
                  score={poseAnalysis.standingLeg}
                />

                <AnalysisRow
                  label="Raised Leg"
                  score={poseAnalysis.raisedLeg}
                />

                <AnalysisRow
                  label="Torso Alignment"
                  score={poseAnalysis.torso}
                />

                <AnalysisRow
                  label="Foot Placement"
                  score={poseAnalysis.footPlacement}
                />
              </>
            )}

          </div>

        </aside>

      </div>

    </div>
  );
}


/*
 * ========================================
 * PERSONALIZED OUTLINE
 * ========================================
 */

function PersonalizedOutline({
  outline,
}) {

  if (!outline) {

    return (
      <div className="outline-loading">
        Detecting your body...
      </div>
    );
  }


  const points = [

    ["head", outline.head],

    ["leftShoulder", outline.leftShoulder],
    ["rightShoulder", outline.rightShoulder],

    ["leftElbow", outline.leftElbow],
    ["rightElbow", outline.rightElbow],

    ["leftWrist", outline.leftWrist],
    ["rightWrist", outline.rightWrist],

    ["leftHip", outline.leftHip],
    ["rightHip", outline.rightHip],

    ["leftKnee", outline.leftKnee],
    ["rightKnee", outline.rightKnee],

    ["leftAnkle", outline.leftAnkle],
    ["rightAnkle", outline.rightAnkle],

    ["leftFoot", outline.leftFoot],
    ["rightFoot", outline.rightFoot],

  ];


  const lines = [

    /*
     * Shoulders
     */

    ["leftShoulder", "rightShoulder"],


    /*
     * Left arm
     */

    ["leftShoulder", "leftElbow"],
    ["leftElbow", "leftWrist"],


    /*
     * Right arm
     */

    ["rightShoulder", "rightElbow"],
    ["rightElbow", "rightWrist"],


    /*
     * Torso
     */

    ["leftShoulder", "leftHip"],
    ["rightShoulder", "rightHip"],
    ["leftHip", "rightHip"],


    /*
     * Standing leg
     */

    ["rightHip", "rightKnee"],
    ["rightKnee", "rightAnkle"],
    ["rightAnkle", "rightFoot"],


    /*
     * Raised leg
     */

    ["leftHip", "leftKnee"],
    ["leftKnee", "leftAnkle"],
    ["leftAnkle", "leftFoot"],

  ];


  return (

    <svg
      viewBox="0 0 1 1.2"
      className="personalized-outline"
      preserveAspectRatio="xMidYMid meet"
    >

      {/* Skeleton lines */}

      {lines.map(
        ([from, to]) => {

          const a =
            outline[from];

          const b =
            outline[to];


          if (!a || !b) {
            return null;
          }


          return (

            <line
              key={`${from}-${to}`}
              x1={a.x}
              y1={a.y}
              x2={b.x}
              y2={b.y}
              className="outline-line"
            />

          );
        }
      )}


      {/* Body joints */}

      {points.map(
        ([name, point]) => {

          if (!point) {
            return null;
          }


          /*
           * Head
           */

          if (
            name === "head"
          ) {

            return (

              <circle
                key={name}
                cx={point.x}
                cy={point.y}
                r={point.radius}
                className="outline-head"
              />

            );
          }


          /*
           * Other joints
           */

          return (

            <circle
              key={name}
              cx={point.x}
              cy={point.y}
              r="0.012"
              className="outline-joint"
            />

          );
        }
      )}

    </svg>
  );
}


/*
 * ========================================
 * ANALYSIS ROW
 * ========================================
 */

function AnalysisRow({
  label,
  score,
  pending = false,
}) {

  const safeScore =
    Number.isFinite(score)
      ? Math.max(
          0,
          Math.min(
            100,
            Math.round(score)
          )
        )
      : 0;


  return (

    <div className="analysis-row">

      <div className="analysis-label">

        <span>
          {label}
        </span>

        <strong>

          {pending
            ? "--"
            : `${safeScore}%`}

        </strong>

      </div>


      <div className="analysis-bar">

        <div
          style={{
            width: `${safeScore}%`,
          }}
        ></div>

      </div>

    </div>

  );
}


export default Practice;