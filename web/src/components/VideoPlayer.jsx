import React, { useEffect, useRef, useState } from "react";
import { Film, Volume2, VolumeX, Play, Pause } from "lucide-react";
import { resolveMediaUrl } from "../api";
import { extractYouTubeEmbedUrl, getConceptGradient } from "../utils/cosmicArt";

export default function VideoPlayer({
  url,
  title = "Video",
  description = "",
  conceptName = "Space",
  variant = "feed", // "short" | "feed" | "theater"
  isActive = true,
  muted = true,
  onToggleMute
}) {
  const videoRef = useRef(null);
  const [paused, setPaused] = useState(false);

  const resolvedUrl = resolveMediaUrl(url);
  const ytEmbed = extractYouTubeEmbedUrl(resolvedUrl);
  const isPlayableFile = Boolean(
    resolvedUrl &&
    !ytEmbed &&
    !resolvedUrl.startsWith("cosmic-reel://") &&
    !resolvedUrl.startsWith("lore://")
  );

  useEffect(() => {
    if (variant !== "short" || !videoRef.current) return;
    const vid = videoRef.current;
    if (isActive) {
      vid.play().then(() => setPaused(false)).catch(() => setPaused(true));
    } else {
      vid.pause();
    }
  }, [isActive, variant, resolvedUrl]);

  const togglePlay = () => {
    const vid = videoRef.current;
    if (!vid) return;
    if (vid.paused) {
      vid.play().then(() => setPaused(false)).catch(() => {});
    } else {
      vid.pause();
      setPaused(true);
    }
  };

  if (ytEmbed) {
    return (
      <iframe
        src={ytEmbed}
        title={title}
        style={{
          width: "100%",
          height: variant === "short" ? 280 : "100%",
          aspectRatio: variant === "short" ? undefined : "16 / 9",
          borderRadius: 12,
          border: "none",
          background: "#000"
        }}
        allowFullScreen
      />
    );
  }

  if (!isPlayableFile) {
    return (
      <div
        className="card"
        style={{
          background: getConceptGradient(conceptName).background,
          borderColor: "rgba(56,189,248,0.4)",
          textAlign: "center",
          padding: variant === "theater" ? "2.5rem 1.5rem" : "1.3rem",
          marginBottom: 0,
          width: "100%",
          height: variant === "theater" ? "100%" : undefined,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center"
        }}
      >
        <Film size={34} color="var(--cyan)" />
        <div style={{ fontWeight: 700, marginTop: "0.45rem" }}>{title} — Cosmic Reel</div>
        {description && (
          <div style={{ fontSize: "0.84rem", color: "var(--text-muted)", marginTop: "0.25rem", maxWidth: 440 }}>
            {description}
          </div>
        )}
      </div>
    );
  }

  if (variant === "short") {
    return (
      <div className="short-video-wrapper" onClick={togglePlay}>
        <video
          ref={videoRef}
          src={resolvedUrl}
          playsInline
          loop
          muted={muted}
          preload="metadata"
          className="short-video-el"
        />
        {paused && (
          <div className="short-play-indicator">
            <Play size={30} color="#fff" />
          </div>
        )}
        {typeof onToggleMute === "function" && (
          <button
            type="button"
            className="mute-pill"
            onClick={(e) => { e.stopPropagation(); onToggleMute(); }}
            title={muted ? "Unmute" : "Mute"}
          >
            {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
          </button>
        )}
      </div>
    );
  }

  return (
    <video
      controls
      playsInline
      preload="metadata"
      autoPlay={variant === "theater"}
      src={resolvedUrl}
      style={{
        width: "100%",
        maxHeight: variant === "feed" ? "75vh" : "100%",
        height: variant === "theater" ? "100%" : "auto",
        objectFit: "contain",
        borderRadius: 12,
        background: "#000",
        display: "block"
      }}
    />
  );
}
