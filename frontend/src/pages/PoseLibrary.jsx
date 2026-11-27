import { useState } from "react";
import {
  Search,
  ArrowRight,
  Sparkles,
  CheckCircle2,
} from "lucide-react";
import { Link } from "react-router-dom";
import { poses } from "../data/poses";

function PoseLibrary() {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");

  const categories = [
    "All",
    "Balance",
    "Strength",
    "Flexibility",
    "Meditation",
  ];

  const filteredPoses = poses.filter((pose) => {
    const searchText = search.toLowerCase().trim();

    const matchesSearch =
      pose.name.toLowerCase().includes(searchText) ||
      pose.sanskrit.toLowerCase().includes(searchText) ||
      pose.category.toLowerCase().includes(searchText);

    const matchesCategory =
      category === "All" || pose.category === category;

    return matchesSearch && matchesCategory;
  });

  return (
    <div className="library-page">

      {/* =====================================================
          HERO
          ===================================================== */}

      <section className="library-hero">

        <div className="library-badge">
          <Sparkles size={16} />
          Personalized Yoga Library
        </div>

        <h1>Find Your Yoga Pose</h1>

        <p>
          Explore yoga poses with personalized reference images,
          benefits, and AI-guided practice.
        </p>

        <div className="library-search">

          <Search size={20} />

          <input
            type="text"
            placeholder="Search yoga poses..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />

        </div>

      </section>


      {/* =====================================================
          LIBRARY CONTENT
          ===================================================== */}

      <section className="library-content">

        {/* Categories */}

        <div className="library-categories">

          {categories.map((item) => (
            <button
              key={item}
              type="button"
              className={
                category === item
                  ? "library-category active"
                  : "library-category"
              }
              onClick={() => setCategory(item)}
            >
              {item}
            </button>
          ))}

        </div>


        {/* Result Count */}

        <div className="library-count">
          {filteredPoses.length}{" "}
          {filteredPoses.length === 1
            ? "yoga pose"
            : "yoga poses"}{" "}
          available
        </div>


        {/* =================================================
            POSE GRID
            ================================================= */}

        {filteredPoses.length > 0 && (

          <div className="library-grid">

            {filteredPoses.map((pose) => (

              <article
                className="library-card"
                key={pose.id}
              >

                {/* =========================================
                    CARD CONTENT
                    ========================================= */}

                <div className="library-card-content">

                  {/* Category */}

                  <span className="library-category-label">
                    {pose.category}
                  </span>


                  {/* Pose Name */}

                  <h2>{pose.name}</h2>


                  {/* Sanskrit */}

                  <p className="sanskrit">
                    {pose.sanskrit}
                  </p>


                  {/* Personalized Reference */}

                  <div className="reference-section">

                    <div className="reference-heading">

                      <h3>
                        Reference Pose (Personalized)
                      </h3>

                      <p>
                        Scaled to your body proportions
                      </p>

                    </div>


                    {/* =====================================
                        REAL POSE IMAGE
                        ===================================== */}

                    <div className="outline-preview">

                      {pose.image ? (

                        <img
                          src={pose.image}
                          alt={`${pose.name} reference pose`}
                          loading="lazy"
                        />

                      ) : (

                        <div className="outline-placeholder">

                          <div className="outline-head"></div>

                          <div className="outline-body"></div>

                          <div className="outline-arms"></div>

                          <div className="outline-legs"></div>

                        </div>

                      )}

                      <span className="outline-label">
                        Personalized
                      </span>

                    </div>

                  </div>


                  {/* =====================================
                      PERSONALIZED MESSAGE
                      ===================================== */}

                  <div className="personalized-info">

                    <Sparkles size={16} />

                    <p>
                      This outline adapts to your body size
                      and proportions.
                    </p>

                  </div>


                  {/* =====================================
                      DESCRIPTION
                      ===================================== */}

                  <p className="pose-description">
                    {pose.description}
                  </p>


                  {/* =====================================
                      BENEFITS
                      ===================================== */}

                  <div className="pose-benefits">

                    <div className="benefits-title">

                      <span className="benefits-heart">
                        ♥
                      </span>

                      <h3>Benefits</h3>

                    </div>

                    <ul>

                      {pose.benefits.map(
                        (benefit, index) => (

                          <li
                            key={`${pose.id}-benefit-${index}`}
                          >

                            <CheckCircle2
                              size={16}
                            />

                            <span>
                              {benefit}
                            </span>

                          </li>

                        )
                      )}

                    </ul>

                  </div>


                  {/* =====================================
                      CARD FOOTER
                      ===================================== */}

                  <div className="pose-card-bottom">

                    <div className="pose-meta">

                      <span className="difficulty-label">
                        {pose.difficulty}
                      </span>

                    </div>


                    <Link
                      to={`/poses/${pose.id}`}
                      className="learn-button"
                    >
                      View Pose
                      <ArrowRight size={16} />
                    </Link>

                  </div>

                </div>

              </article>

            ))}

          </div>

        )}


        {/* =================================================
            EMPTY STATE
            ================================================= */}

        {filteredPoses.length === 0 && (

          <div className="empty-library">

            <Search size={40} />

            <h2>
              No pose found
            </h2>

            <p>
              Try another yoga pose, Sanskrit name,
              or category.
            </p>

            <button
              type="button"
              onClick={() => {
                setSearch("");
                setCategory("All");
              }}
              className="library-category active"
            >
              Show All Poses
            </button>

          </div>

        )}

      </section>

    </div>
  );
}

export default PoseLibrary;