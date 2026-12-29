import React, { useEffect, useRef, useState } from "react";
import { Film, Volume2, VolumeX, Play, Pause, RotateCcw, AlertCircle } from "lucide-react";
import { resolveMediaUrl } from "../api";
import { extractYouTubeEmbedUrl, getConceptGradient } from "../utils/cosmicArt";
import { claimActiveVideo, releaseActiveVideo, useInViewport } from "../utils/useInViewport";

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
  const { ref: containerRef, inView } = useInViewport({ rootMargin: "120px", threshold: 0.2 });
  const [paused, setPaused] = useState(true);
  const [loading, setLoading] = useState(false);
  const [hasActivated, setHasActivated] = useState(variant === "theater");
  const [errorMsg, setErrorMsg] = useState(null);
  const [retryKey, setRetryKey] = useState(0);

  const resolvedUrl = resolveMediaUrl(url);
  const ytEmbed = extractYouTubeEmbedUrl(resolvedUrl);
  const isPlayableFile = Boolean(
    resolvedUrl &&
    !ytEmbed &&
    !resolvedUrl.startsWith("cosmic-reel://") &&
    !resolvedUrl.startsWith("lore://")
  );
  const shouldLoadMedia = hasActivated;

  useEffect(() => {
    setErrorMsg(null);
    setLoading(false);
  }, [resolvedUrl, retryKey, isPlayableFile]);

  // Defer media requests until the player is visible, except in theater mode.
  useEffect(() => {
    if (inView || variant === "theater") {
      setHasActivated(true);
    }
  }, [inView, variant]);

  // Pause automatically when scrolled out of viewport so multiple videos never play simultaneously
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;
    if (!inView && variant !== "theater") {
      if (!vid.paused) vid.pause();
      releaseActiveVideo(vid);
    }
  }, [inView, variant]);

  useEffect(() => {
    if (variant !== "short" || !videoRef.current) return;
    const vid = videoRef.current;
    if (isActive && inView && hasActivated) {
      claimActiveVideo(vid);
      vid.play().then(() => setPaused(false)).catch(() => setPaused(true));
    } else {
      vid.pause();
      releaseActiveVideo(vid);
    }
  }, [isActive, inView, variant, resolvedUrl, hasActivated]);

  useEffect(() => {
    return () => {
      if (videoRef.current) releaseActiveVideo(videoRef.current);
    };
  }, []);

  const handlePlay = () => {
    if (videoRef.current) claimActiveVideo(videoRef.current);
    setLoading(false);
    setPaused(false);
  };

  const togglePlay = () => {
    const vid = videoRef.current;
    if (!vid) return;
    if (vid.paused) {
      claimActiveVideo(vid);
      vid.play().then(() => setPaused(false)).catch(() => setPaused(true));
    } else {
      vid.pause();
      releaseActiveVideo(vid);
      setPaused(true);
    }
  };

  if (ytEmbed) {
    return (
      <div ref={containerRef} style={{ width: "100%", height: variant === "short" ? 280 : undefined }}>
        {hasActivated ? (
          <iframe
            src={ytEmbed}
            title={title}
            loading="lazy"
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
        ) : (
          <div style={{ width: "100%", aspectRatio: "16 / 9", borderRadius: 12, background: "#090b14", display: "grid", placeItems: "center", color: "var(--text-muted)", fontSize: "0.82rem" }}>
            Loading preview…
          </div>
        )}
      </div>
    );
  }

  if (!isPlayableFile) {
    return (
      <div
        ref={containerRef}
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

  if (errorMsg) {
    return (
      <div
        ref={containerRef}
        className="card"
        style={{
          background: "#090b14",
          borderColor: "rgba(251,113,133,0.45)",
          textAlign: "center",
          padding: variant === "theater" ? "2.5rem 1.5rem" : "1.2rem",
          marginBottom: 0,
          width: "100%",
          height: variant === "theater" ? "100%" : undefined,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: "0.5rem"
        }}
      >
        <AlertCircle size={30} color="var(--rose)" />
        <div style={{ fontWeight: 700, color: "#fff" }}>Unable to play video</div>
        <div style={{ fontSize: "0.82rem", color: "var(--text-muted)", maxWidth: 380 }}>{errorMsg}</div>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => {
            setErrorMsg(null);
            setRetryKey((k) => k + 1);
          }}
        >
          <RotateCcw size={14} /> Retry Playback
        </button>
      </div>
    );
  }

  if (variant === "short") {
    return (
      <div ref={containerRef} className="short-video-wrapper">
        <video
          key={retryKey}
          ref={videoRef}
          src={shouldLoadMedia ? resolvedUrl || undefined : undefined}
          controls
          playsInline
          loop
          muted={muted}
          preload={inView ? "metadata" : "none"}
          className="short-video-el"
          onLoadStart={() => { if (isActive) setLoading(true); }}
          onCanPlay={() => setLoading(false)}
          onPlaying={handlePlay}
          onWaiting={() => setLoading(true)}
          onPause={() => {
            if (videoRef.current) releaseActiveVideo(videoRef.current);
            setPaused(true);
          }}
          onError={() => { setLoading(false); setErrorMsg("This video file is unavailable, unsupported, or could not be streamed."); }}
        />
        {loading && (
          <div className="short-play-indicator" style={{ pointerEvents: "none" }}>
            <span style={{ fontSize: "0.78rem", color: "#fff" }}>Loading…</span>
          </div>
        )}
        {!loading && paused && (
          <div className="short-play-indicator">
            <Play size={30} color="#fff" />
          </div>
        )}
        <button
          type="button"
          className="short-play-toggle"
          onClick={togglePlay}
          aria-label={paused ? "Play video" : "Pause video"}
          title={paused ? "Play video" : "Pause video"}
        >
          {paused ? <Play size={16} /> : <Pause size={16} />}
        </button>
        {typeof onToggleMute === "function" && (
          <button
            type="button"
            className="mute-pill"
            onClick={(e) => { e.stopPropagation(); onToggleMute(); }}
            title={muted ? "Unmute" : "Mute"}
            aria-label={muted ? "Unmute video" : "Mute video"}
          >
            {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
          </button>
        )}
      </div>
    );
  }

  return (
    <div ref={containerRef} style={{ position: "relative", width: "100%", height: variant === "theater" ? "100%" : "auto", background: "#000", borderRadius: 12, overflow: "hidden" }}>
      <video
        key={retryKey}
        ref={videoRef}
        controls
        playsInline
        muted={muted}
        preload={inView ? "metadata" : "none"}
        autoPlay={variant === "theater"}
        src={shouldLoadMedia ? resolvedUrl || undefined : undefined}
        onLoadStart={() => setLoading(true)}
        onCanPlay={() => setLoading(false)}
        onPlaying={handlePlay}
        onWaiting={() => setLoading(true)}
        onPause={() => { if (videoRef.current) releaseActiveVideo(videoRef.current); }}
        onError={() => { setLoading(false); setErrorMsg("This video file is unavailable, unsupported, or could not be streamed."); }}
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
      {loading && (
        <div style={{ position: "absolute", top: 10, left: 10, background: "rgba(0,0,0,0.68)", color: "#fff", padding: "0.2rem 0.55rem", borderRadius: 999, fontSize: "0.74rem", pointerEvents: "none" }}>
          Buffering…
        </div>
      )}
      {typeof onToggleMute === "function" && (
        <button
          type="button"
          className="mute-pill"
          onClick={onToggleMute}
          title={muted ? "Unmute" : "Mute"}
          aria-label={muted ? "Unmute video" : "Mute video"}
        >
          {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
        </button>
      )}
    </div>
  );
}
