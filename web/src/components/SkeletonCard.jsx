import React, { useEffect, useState } from "react";

/**
 * Shimmer skeleton matching real card geometry so layout doesn't jump.
 * After 3s, displays "Loading stories from Dinagat server...".
 */
export default function SkeletonCard({ variant = "list", count = 3 }) {
  const [slowLoad, setSlowLoad] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setSlowLoad(true), 3000);
    return () => clearTimeout(timer);
  }, []);

  if (variant === "profile") {
    return (
      <div className="feed-skeleton" aria-busy="true" aria-label="Loading profile">
        <div className="feed-skeleton-card skeleton-profile-card">
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div className="feed-skeleton-media skeleton-avatar-circle" />
            <div style={{ flex: 1 }}>
              <div className="feed-skeleton-line short" style={{ height: 14 }} />
              <div className="feed-skeleton-line medium" style={{ height: 22, marginTop: 8 }} />
              <div className="feed-skeleton-line" style={{ width: "55%", height: 14, marginTop: 8 }} />
            </div>
          </div>
          <div className="feed-skeleton-media skeleton-cover-box" style={{ marginTop: 16 }} />
        </div>
        {slowLoad && <p className="skeleton-slow-msg">Loading stories from Dinagat server...</p>}
      </div>
    );
  }

  if (variant === "detail") {
    return (
      <div className="feed-skeleton" aria-busy="true" aria-label="Loading story">
        <div className="feed-skeleton-card">
          <div className="feed-skeleton-media skeleton-cover-box" />
          <div className="feed-skeleton-line medium" style={{ height: 24, marginTop: 16 }} />
          <div className="feed-skeleton-line short" style={{ marginTop: 8 }} />
          <div className="feed-skeleton-line" style={{ marginTop: 12 }} />
          <div className="feed-skeleton-line" style={{ width: "85%", marginTop: 8 }} />
        </div>
        {slowLoad && <p className="skeleton-slow-msg">Loading stories from Dinagat server...</p>}
      </div>
    );
  }

  return (
    <div className="feed-skeleton" aria-busy="true" aria-label="Loading stories">
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="feed-skeleton-card">
          <div className="feed-skeleton-media skeleton-cover-box" />
          <div className="feed-skeleton-line medium" style={{ height: 20, marginTop: 12 }} />
          <div className="feed-skeleton-line short" style={{ marginTop: 4 }} />
          <div className="feed-skeleton-line" style={{ marginTop: 8 }} />
        </div>
      ))}
      {slowLoad && <p className="skeleton-slow-msg">Loading stories from Dinagat server...</p>}
    </div>
  );
}
