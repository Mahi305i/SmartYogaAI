import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  BarChart3,
  CalendarDays,
  Target,
  Clock3,
  TrendingUp,
  Award,
  Play,
  ArrowRight,
  Activity,
} from "lucide-react";

import { getPracticeSessions } from "../utils/sessionStorage";
import "../App.css";

function formatDuration(totalSeconds) {
  const seconds = Math.max(0, Number(totalSeconds) || 0);

  if (seconds < 60) {
    return `${seconds}s`;
  }

  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;

  if (remainingSeconds === 0) {
    return `${minutes}m`;
  }

  return `${minutes}m ${remainingSeconds}s`;
}

function formatSessionDate(dateValue) {
  if (!dateValue) {
    return "Unknown date";
  }

  const date = new Date(dateValue);

  if (Number.isNaN(date.getTime())) {
    return "Unknown date";
  }

  return date.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function formatSessionTime(dateValue) {
  if (!dateValue) {
    return "";
  }

  const date = new Date(dateValue);

  if (Number.isNaN(date.getTime())) {
    return "";
  }

  return date.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
}

function Progress() {
  const [sessions, setSessions] = useState([]);

  useEffect(() => {
    const loadSessions = () => {
      setSessions(getPracticeSessions());
    };

    loadSessions();

    // Refresh when another tab/window changes localStorage.
    const handleStorage = (event) => {
      if (event.key === "smartYogaAI_sessions") {
        loadSessions();
      }
    };

    window.addEventListener("storage", handleStorage);

    // Also refresh when returning to this page in the same tab.
    const handleVisibility = () => {
      if (!document.hidden) {
        loadSessions();
      }
    };

    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      window.removeEventListener("storage", handleStorage);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, []);

  const stats = useMemo(() => {
    if (sessions.length === 0) {
      return {
        sessions: 0,
        averageAccuracy: 0,
        practiceSeconds: 0,
        bestAccuracy: 0,
      };
    }

    const validAccuracySessions = sessions.filter(
      (session) =>
        Number.isFinite(Number(session.averageAccuracy))
    );

    const accuracyTotal = validAccuracySessions.reduce(
      (sum, session) =>
        sum + Number(session.averageAccuracy || 0),
      0
    );

    const averageAccuracy =
      validAccuracySessions.length > 0
        ? Math.round(
            accuracyTotal / validAccuracySessions.length
          )
        : 0;

    const practiceSeconds = sessions.reduce(
      (sum, session) =>
        sum + Math.max(0, Number(session.durationSeconds) || 0),
      0
    );

    const bestAccuracy = sessions.reduce(
      (best, session) =>
        Math.max(
          best,
          Number(session.bestAccuracy) || 0
        ),
      0
    );

    return {
      sessions: sessions.length,
      averageAccuracy,
      practiceSeconds,
      bestAccuracy: Math.round(bestAccuracy),
    };
  }, [sessions]);

  const recentSessions = sessions.slice(0, 6);

  /*
   * Build a compact activity overview from the latest
   * seven practice sessions. The newest session appears
   * on the right.
   */
  const overview = useMemo(() => {
    const latest = sessions.slice(0, 7).reverse();

    return latest.map((session) => ({
      id: session.id,
      label: formatSessionDate(session.createdAt).split(" ")[0],
      accuracy: Math.max(
        0,
        Math.min(
          100,
          Math.round(Number(session.averageAccuracy) || 0)
        )
      ),
    }));
  }, [sessions]);

  const latestAccuracy =
    sessions.length > 0
      ? Math.round(Number(sessions[0].averageAccuracy) || 0)
      : 0;

  const previousAccuracy =
    sessions.length > 1
      ? Math.round(Number(sessions[1].averageAccuracy) || 0)
      : null;

  const improvement =
    previousAccuracy !== null
      ? latestAccuracy - previousAccuracy
      : null;

  return (
    <main className="progress-page">

      {/* =========================
          HEADER
      ========================= */}

      <section className="progress-hero">

        <div className="progress-header">

          <span className="section-label">
            YOUR PROGRESS
          </span>

          <h1>
            Track Your Yoga Journey
          </h1>

          <p>
            Monitor your practice sessions, accuracy, and improvement
            across every yoga pose.
          </p>

        </div>

      </section>


      {/* =========================
          DASHBOARD
      ========================= */}

      <section className="progress-content">

        {/* STAT CARDS */}

        <div className="progress-stats">

          <div className="progress-stat-card">

            <div className="progress-stat-icon">
              <Activity size={20} />
            </div>

            <div>
              <span>Total Sessions</span>
              <strong>{stats.sessions}</strong>
            </div>

          </div>


          <div className="progress-stat-card">

            <div className="progress-stat-icon">
              <Target size={20} />
            </div>

            <div>
              <span>Average Accuracy</span>
              <strong>
                {stats.sessions > 0
                  ? `${stats.averageAccuracy}%`
                  : "--"}
              </strong>
            </div>

          </div>


          <div className="progress-stat-card">

            <div className="progress-stat-icon">
              <Clock3 size={20} />
            </div>

            <div>
              <span>Practice Time</span>
              <strong>
                {stats.sessions > 0
                  ? formatDuration(stats.practiceSeconds)
                  : "--"}
              </strong>
            </div>

          </div>


          <div className="progress-stat-card">

            <div className="progress-stat-icon">
              <Award size={20} />
            </div>

            <div>
              <span>Best Accuracy</span>
              <strong>
                {stats.sessions > 0
                  ? `${stats.bestAccuracy}%`
                  : "--"}
              </strong>
            </div>

          </div>

        </div>


        {/* =========================
            MAIN GRID
        ========================= */}

        <div className="progress-grid">

          {/* PRACTICE OVERVIEW */}

          <div className="progress-card">

            <div className="progress-card-heading">

              <div>
                <h2>Practice Overview</h2>

                <p>
                  {sessions.length > 0
                    ? "Accuracy across your latest sessions."
                    : "Your practice activity will appear here."}
                </p>
              </div>

              <BarChart3 size={20} />

            </div>


            {sessions.length === 0 ? (

              <div className="progress-empty">

                <div className="progress-empty-icon">
                  <TrendingUp size={25} />
                </div>

                <h3>
                  No practice data yet
                </h3>

                <p>
                  Complete your first AI yoga session to start
                  tracking your progress.
                </p>

                <Link
                  to="/poses"
                  className="progress-primary-button"
                >
                  <Play size={16} />
                  Start Practicing
                </Link>

              </div>

            ) : (

              <div className="progress-overview">

                <div className="progress-overview-summary">

                  <div>
                    <span>Latest Accuracy</span>
                    <strong>{latestAccuracy}%</strong>
                  </div>

                  {improvement !== null && (
                    <div className={
                      improvement >= 0
                        ? "progress-change positive"
                        : "progress-change negative"
                    }>
                      <TrendingUp size={14} />
                      {improvement >= 0 ? "+" : ""}
                      {improvement}%
                    </div>
                  )}

                </div>

                <div className="progress-chart">

                  {overview.map((item) => (

                    <div
                      className="progress-chart-column"
                      key={item.id}
                    >

                      <div className="progress-chart-value">
                        {item.accuracy}%
                      </div>

                      <div className="progress-chart-track">

                        <div
                          className="progress-chart-bar"
                          style={{
                            height: `${Math.max(
                              5,
                              item.accuracy
                            )}%`,
                          }}
                        ></div>

                      </div>

                      <span>
                        {item.label}
                      </span>

                    </div>

                  ))}

                </div>

              </div>

            )}

          </div>


          {/* RECENT SESSIONS */}

          <div className="progress-card">

            <div className="progress-card-heading">

              <div>
                <h2>Recent Sessions</h2>

                <p>
                  Your latest practice sessions.
                </p>
              </div>

              <CalendarDays size={20} />

            </div>


            {recentSessions.length === 0 ? (

              <div className="sessions-empty">

                <div className="sessions-empty-icon">
                  <CalendarDays size={22} />
                </div>

                <strong>
                  No sessions yet
                </strong>

                <span>
                  Your completed sessions will appear here.
                </span>

              </div>

            ) : (

              <div className="session-list">

                {recentSessions.map((session) => {

                  const score = Math.round(
                    Number(session.averageAccuracy) || 0
                  );

                  return (
                    <div
                      className="session-item"
                      key={session.id}
                    >

                      <div className="session-icon">
                        <Activity size={17} />
                      </div>

                      <div className="session-info">

                        <strong>
                          {session.poseName || "Yoga Practice"}
                        </strong>

                        <span>
                          {formatSessionDate(session.createdAt)}
                          {" • "}
                          {formatSessionTime(session.createdAt)}
                          {" • "}
                          {formatDuration(session.durationSeconds)}
                        </span>

                      </div>

                      <strong className="session-score">
                        {score}%
                      </strong>

                    </div>
                  );
                })}

              </div>

            )}

          </div>

        </div>


        {/* =========================
            START PRACTICE CARD
        ========================= */}

        <div className="progress-start-card">

          <div>

            <span className="section-label">
              KEEP GOING
            </span>

            <h2>
              Build a Consistent Practice
            </h2>

            <p>
              Practice regularly and watch your posture accuracy
              improve over time.
            </p>

          </div>

          <Link
            to="/poses"
            className="progress-primary-button"
          >
            Explore Yoga Poses
            <ArrowRight size={17} />
          </Link>

        </div>

      </section>

    </main>
  );
}

export default Progress;
