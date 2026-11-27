import {
  ArrowLeft,
  CheckCircle,
  Play,
  Heart,
  Sparkles,
} from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { poses } from "../data/poses";

function PoseDetails() {
  const { poseId } = useParams();

  const pose = poses.find((item) => item.id === poseId);

  if (!pose) {
    return (
      <div className="empty-library">
        <h2>Pose not found</h2>

        <Link to="/poses" className="learn-button">
          Back to Yoga Library
        </Link>
      </div>
    );
  }

  return (
    <div className="pose-details-page">

      <div className="details-container">

        {/* Back */}
        <Link to="/poses" className="back-button">
          <ArrowLeft size={17} />
          Back to Yoga Library
        </Link>

        <div className="details-layout">

          {/* =========================
              LEFT - REFERENCE IMAGE
          ========================= */}
          <div className="details-reference-card">

            <div className="details-reference-header">
              <div>
                <span className="reference-small-label">
                  REFERENCE POSE
                </span>

                <h2>Personalized Reference</h2>

                <p>
                  Adapted to your body proportions
                </p>
              </div>

              <Sparkles size={20} />
            </div>

            <div className="details-image-container">

              <img
                src={pose.image}
                alt={`${pose.name} reference pose`}
                className="details-pose-image"
              />

              <div className="details-image-badge">
                Personalized
              </div>

            </div>

            <div className="details-image-info">
              <Sparkles size={17} />

              <span>
                This reference image helps you understand the
                target posture before starting AI-guided practice.
              </span>
            </div>

          </div>

          {/* =========================
              RIGHT - INFORMATION
          ========================= */}
          <div className="details-information">

            <span className="details-category">
              {pose.category}
            </span>

            <h1>{pose.name}</h1>

            <p className="details-sanskrit">
              {pose.sanskrit}
            </p>

            {/* Tags */}
            <div className="details-tags">
              <span>{pose.difficulty}</span>
              <span>AI Guided</span>
              <span>Personalized</span>
            </div>

            {/* Description */}
            <p className="details-description">
              {pose.description}
            </p>

            {/* Benefits */}
            <div className="details-benefits-card">

              <div className="details-benefits-title">
                <Heart size={21} />
                <h3>Benefits</h3>
              </div>

              <div className="details-benefits-list">

                {pose.benefits.map((benefit) => (
                  <div
                    className="details-benefit-item"
                    key={benefit}
                  >
                    <CheckCircle size={17} />
                    <span>{benefit}</span>
                  </div>
                ))}

              </div>

            </div>

            {/* Personalized */}
            <div className="details-personalized-card">

              <div className="details-personalized-icon">
                <Sparkles size={18} />
              </div>

              <div>
                <strong>Personalized for you</strong>

                <p>
                  Our AI adapts the reference pose according
                  to your body size and proportions before
                  evaluating your posture.
                </p>
              </div>

            </div>

            {/* Start Practice */}
            <Link
              to={`/practice/${pose.id}`}
              className="start-practice-button"
            >
              <Play size={18} />
              Start AI Practice
            </Link>

          </div>

        </div>
      </div>

    </div>
  );
}

export default PoseDetails;