import React, { useEffect, useState } from "react";
import { X, ChevronLeft, ChevronRight, ZoomIn, ZoomOut, ExternalLink } from "lucide-react";
import { resolveMediaUrl } from "../api";
import VideoPlayer from "./VideoPlayer";
import LiveBadgeAvatar from "./LiveBadgeAvatar";

/**
 * Mode-specific dedicated Image/Video viewer.
 * Shares low-level playback infrastructure while preserving independent mode chrome & navigation.
 */
export default function MediaViewerModal({
  item, // { mediaType: 'VIDEO'|'IMAGE', url, urls?: [], title, caption, authorGodId, authorName, authorAvatar }
  mode = "CLASSIC", // "CLASSIC" | "GRAM" | "PANTHEON"
  onClose,
  onOpenCreator
}) {
  const [idx, setIdx] = useState(0);
  const [zoomed, setZoomed] = useState(false);

  const mediaList = Array.isArray(item?.urls) && item.urls.length > 0
    ? item.urls.map((u) => resolveMediaUrl(u)).filter(Boolean)
    : [resolveMediaUrl(item?.url)].filter(Boolean);
  const currentUrl = mediaList[idx] || mediaList[0] || "";
  const isVideo = String(item?.mediaType || "").toUpperCase() === "VIDEO" ||
    /\.(mp4|webm|mov|m4v|ogv)(\?|$)/i.test(currentUrl);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onClose?.();
      if (e.key === "ArrowRight" && mediaList.length > 1) setIdx((i) => (i + 1) % mediaList.length);
      if (e.key === "ArrowLeft" && mediaList.length > 1) setIdx((i) => (i - 1 + mediaList.length) % mediaList.length);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mediaList.length, onClose]);

  if (!item || !currentUrl) return null;

  const accent = mode === "GRAM" ? "#e1306c" : mode === "PANTHEON" ? "#3b82f6" : "#face15";
  const label = mode === "GRAM" ? "GRAM Viewer" : mode === "PANTHEON" ? "Pantheon Viewer" : "Classic Viewer";

  return (
    <div
      className="media-viewer-backdrop"
      onClick={onClose}
      style={{ zIndex: 3600 }}
    >
      <div
        className={`media-viewer-dialog${isVideo ? " is-video" : ""}`}
        onClick={(e) => e.stopPropagation()}
        style={{
          borderColor: accent
        }}
      >
        {/* Mode-specific Header */}
        <div className="media-viewer-header">
          <div style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
            <LiveBadgeAvatar
              godId={item.authorGodId}
              godname={item.authorName || "Creator"}
              avatarUrl={item.authorAvatar || ""}
              size={32}
              onClick={() => {
                if (item.authorGodId && onOpenCreator) {
                  onClose?.();
                  onOpenCreator(item.authorGodId);
                }
              }}
            />
            <div>
              <div style={{ fontWeight: 700, fontSize: "0.9rem" }}>{item.authorName || "Creator"}</div>
              <div style={{ fontSize: "0.68rem", color: accent, fontWeight: 700 }}>{label}</div>
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
            {!isVideo && (
              <button className="btn btn-pill" onClick={() => setZoomed((z) => !z)} title={zoomed ? "Zoom out" : "Zoom in"}>
                {zoomed ? <ZoomOut size={15} /> : <ZoomIn size={15} />}
              </button>
            )}
            {item.authorGodId && onOpenCreator && (
              <button
                className="btn btn-pill"
                onClick={() => {
                  onClose?.();
                  onOpenCreator(item.authorGodId);
                }}
              >
                <ExternalLink size={14} /> Profile
              </button>
            )}
            <button className="btn btn-pill" onClick={onClose} aria-label="Close">
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Media Stage */}
        <div
          className={`media-viewer-stage${zoomed ? " is-zoomed" : ""}`}
        >
          {isVideo ? (
            <div className="media-viewer-video">
              <VideoPlayer
                url={currentUrl}
                title={item.title || "Video"}
                description={item.caption || ""}
                variant="theater"
                muted={false}
              />
            </div>
          ) : (
            <img
              src={currentUrl}
              alt={item.title || item.caption || "Media"}
              className={`media-viewer-image${zoomed ? " is-zoomed" : ""}`}
              onClick={() => setZoomed((z) => !z)}
            />
          )}

          {mediaList.length > 1 && (
            <>
              <button
                type="button"
                className="btn btn-pill"
                onClick={() => setIdx((i) => (i - 1 + mediaList.length) % mediaList.length)}
                style={{ position: "absolute", left: 10, background: "rgba(0,0,0,0.65)" }}
              >
                <ChevronLeft size={18} />
              </button>
              <button
                type="button"
                className="btn btn-pill"
                onClick={() => setIdx((i) => (i + 1) % mediaList.length)}
                style={{ position: "absolute", right: 10, background: "rgba(0,0,0,0.65)" }}
              >
                <ChevronRight size={18} />
              </button>
              <span
                style={{
                  position: "absolute",
                  bottom: 10,
                  right: 12,
                  background: "rgba(0,0,0,0.7)",
                  padding: "2px 8px",
                  borderRadius: 999,
                  fontSize: "0.72rem"
                }}
              >
                {idx + 1} / {mediaList.length}
              </span>
            </>
          )}
        </div>

        {(item.title || item.caption) && (
          <div className="media-viewer-caption">
            {item.title && <strong style={{ display: "block", marginBottom: "0.2rem" }}>{item.title}</strong>}
            {item.caption && <p style={{ margin: 0, fontSize: "0.86rem", color: "var(--text-secondary)", lineHeight: 1.5 }}>{item.caption}</p>}
          </div>
        )}
      </div>
    </div>
  );
}
