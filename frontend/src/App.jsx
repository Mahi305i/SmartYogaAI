import { BrowserRouter, Routes, Route, Link } from "react-router-dom";
import { Sparkles, Play, ArrowRight } from "lucide-react";

import PoseLibrary from "./pages/PoseLibrary";
import PoseDetails from "./pages/PoseDetails";
import Practice from "./pages/Practice";
import Progress from "./pages/Progress";

import "./App.css";

function Navbar() {
  return (
    <nav className="navbar">

      <Link to="/" className="logo">
        <div className="logo-icon">
          🧘
        </div>

        <div>
          <h2>YogaSense AI</h2>
          <span>Personalized Yoga Trainer</span>
        </div>
      </Link>

      <div className="nav-links">
        <Link to="/">Home</Link>
        <Link to="/poses">Yoga Poses</Link>
        <a href="/#how-it-works">How It Works</a>
        <Link to="/progress">Progress</Link>
      </div>

      <Link
        to="/poses"
        className="nav-button"
      >
        Start Practice
      </Link>

    </nav>
  );
}

function Home() {
  return (
    <div>

      {/* =========================
          HERO SECTION
      ========================= */}

      <section className="hero">

        <div className="hero-content">

          <div className="badge">
            <Sparkles size={16} />
            AI-Powered Yoga Training
          </div>

          <h1>
            Practice Yoga.
            <br />
            <span>Perfect Your Pose.</span>
          </h1>

          <p>
            Find your favorite yoga pose, follow a personalized
            body outline, and receive real-time AI feedback to
            improve your posture.
          </p>

          <div className="hero-actions">

            <Link
              to="/poses"
              className="primary-button"
            >
              <Play size={18} />
              Start AI Practice
            </Link>

            <Link
              to="/poses"
              className="secondary-button"
            >
              Explore Poses
              <ArrowRight size={18} />
            </Link>

          </div>

        </div>

        {/* Hero Visual */}

        <div className="hero-visual">

          <div className="pose-circle">

            <div className="pose-person">
              🧘
            </div>

            <div className="accuracy-card">

              <div className="accuracy-icon">
                🎯
              </div>

              <div>
                <small>Pose Accuracy</small>
                <strong>94%</strong>
              </div>

            </div>

            <div className="feedback-card">

              <span className="green-dot"></span>

              <div>
                <small>AI Feedback</small>
                <strong>Great posture!</strong>
              </div>

            </div>

          </div>

        </div>

      </section>

      {/* =========================
          FEATURES
      ========================= */}

      <section className="features">

        <div className="feature-card">

          <div className="feature-icon">
            🎯
          </div>

          <h3>
            Personalized Outline
          </h3>

          <p>
            Reference poses adapt to your height and
            individual body proportions.
          </p>

        </div>

        <div className="feature-card">

          <div className="feature-icon">
            ⚡
          </div>

          <h3>
            Real-Time Correction
          </h3>

          <p>
            AI analyzes your body position and provides
            instant posture feedback.
          </p>

        </div>

        <div className="feature-card">

          <div className="feature-icon">
            📊
          </div>

          <h3>
            Track Progress
          </h3>

          <p>
            Monitor your accuracy and improvement across
            every yoga session.
          </p>

        </div>

      </section>

      {/* =========================
          HOW IT WORKS
      ========================= */}

      <section
        className="how-section"
        id="how-it-works"
      >

        <div className="section-header centered">

          <span className="section-label">
            HOW IT WORKS
          </span>

          <h2>
            Your AI Yoga Journey
          </h2>

          <p>
            Select a pose, fit your body into the personalized
            outline, and receive real-time AI guidance.
          </p>

        </div>

        <div className="steps">

          <div className="step">

            <div className="step-number">
              01
            </div>

            <h3>
              Choose a Pose
            </h3>

            <p>
              Search our yoga library and select your pose.
            </p>

          </div>

          <div className="step">

            <div className="step-number">
              02
            </div>

            <h3>
              Get Your Outline
            </h3>

            <p>
              The reference adapts to your body proportions.
            </p>

          </div>

          <div className="step">

            <div className="step-number">
              03
            </div>

            <h3>
              Practice With AI
            </h3>

            <p>
              Your camera detects and evaluates your posture.
            </p>

          </div>

          <div className="step">

            <div className="step-number">
              04
            </div>

            <h3>
              Track Progress
            </h3>

            <p>
              Monitor your pose accuracy and improvement.
            </p>

          </div>

        </div>

      </section>

      {/* =========================
          CALL TO ACTION
      ========================= */}

      <section className="cta">

        <div>

          <span className="section-label">
            READY TO START?
          </span>

          <h2>
            Your Personal AI Yoga Trainer
          </h2>

          <p>
            Practice at your own pace with intelligent
            posture guidance.
          </p>

        </div>

        <Link
          to="/poses"
          className="primary-button"
        >
          <Play size={18} />
          Start Your Practice
        </Link>

      </section>

    </div>
  );
}

function App() {
  return (
    <BrowserRouter>

      <Navbar />

      <Routes>

        {/* Home */}
        <Route
          path="/"
          element={<Home />}
        />

        {/* Yoga Pose Library */}
        <Route
          path="/poses"
          element={<PoseLibrary />}
        />

        {/* Individual Pose Details */}
        <Route
          path="/poses/:poseId"
          element={<PoseDetails />}
        />

        {/* AI Practice */}
        <Route
          path="/practice/:poseId"
          element={<Practice />}
        />

        <Route
          path="/progress"
          element={<Progress />}
        />

      </Routes>

    </BrowserRouter>
  );
}

export default App;