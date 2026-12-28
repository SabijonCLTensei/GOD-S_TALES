import React from "react";
import { resolveMediaUrl } from "../api";
import { getConceptGradient, getInitials } from "../utils/cosmicArt";
import { useLiveStatus } from "../utils/liveStatusContext";

export default function LiveBadgeAvatar({
  godId,
  godname = "God",
  avatarUrl = "",
  conceptName = "Time",
  size = 40,
  isOnline = false,
  fallbackLiveStatus = "",
  fallbackStreamId = null,
  onClick,
  style = {}
}) {
  const { liveGodMap, onWatchLive } = useLiveStatus();
  const resolvedStreamId = (godId && liveGodMap[String(godId)]) || (fallbackLiveStatus === "LIVE" ? fallbackStreamId : null);
  const isLive = Boolean(resolvedStreamId);
  const src = resolveMediaUrl(avatarUrl);

  const handleClick = (e) => {
    if (isLive && onWatchLive) {
      e.stopPropagation();
      onWatchLive(resolvedStreamId, { god_id: godId, godname, avatar_url: avatarUrl });
      return;
    }
    if (onClick) onClick(e);
  };

  return (
    <div
      onClick={handleClick}
      title={isLive ? `${godname} is LIVE — tap to watch!` : godname}
      style={{
        position: "relative",
        width: size,
        height: size,
        flexShrink: 0,
        cursor: isLive || onClick ? "pointer" : "default",
        ...style
      }}
    >
      <div
        className="avatar-orb"
        style={{
          width: size,
          height: size,
          background: getConceptGradient(conceptName).background,
          border: isLive ? "2.5px solid #fe2c55" : isOnline ? "2px solid #22c55e" : "1.5px solid var(--border-subtle)",
          boxShadow: isLive ? "0 0 10px rgba(254,44,85,0.65)" : "none"
        }}
      >
        {src ? (
          <img src={src} alt={godname} loading="lazy" decoding="async" className="avatar-img" />
        ) : (
          getInitials(godname)
        )}
      </div>
      {isLive ? (
        <span
          style={{
            position: "absolute",
            bottom: -4,
            left: "50%",
            transform: "translateX(-50%)",
            background: "#fe2c55",
            color: "#fff",
            fontSize: Math.max(8, Math.round(size * 0.2)),
            fontWeight: 900,
            padding: "1px 4px",
            borderRadius: 4,
            letterSpacing: "0.03em",
            lineHeight: 1.15,
            border: "1px solid #090b14",
            whiteSpace: "nowrap"
          }}
        >
          LIVE
        </span>
      ) : isOnline ? (
        <span
          style={{
            position: "absolute",
            right: 0,
            bottom: 0,
            width: Math.max(8, Math.round(size * 0.24)),
            height: Math.max(8, Math.round(size * 0.24)),
            borderRadius: "999px",
            background: "#22c55e",
            border: "2px solid #090b14"
          }}
        />
      ) : null}
    </div>
  );
}
