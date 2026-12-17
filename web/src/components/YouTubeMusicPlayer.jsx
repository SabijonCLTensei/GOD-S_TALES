import React, { useState } from "react";
import { Music, Play, Pause, SkipForward, Volume2, VolumeX, Radio } from "lucide-react";

const MYTHOLOGICAL_SOUNDTRACKS = [
  { title: "Celestial Pantheon Ambient", videoId: "5qap5aO4i9A" }, // Lofi / Epic Fantasy Ambient
  { title: "Realm of the Gods (Cinematic)", videoId: "jfKfPfyJRdk" }, // Peaceful Piano & Strings
  { title: "Valhalla & Olympus Echoes", videoId: "2Oel4VHzgZU" } // Epic Orchestral Fantasy
];

export default function YouTubeMusicPlayer({ notify }) {
  const [isOpen, setIsOpen] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTrackIdx, setCurrentTrackIdx] = useState(0);
  const [volume, setVolume] = useState(50);
  const [isMuted, setIsMuted] = useState(false);

  const track = MYTHOLOGICAL_SOUNDTRACKS[currentTrackIdx];

  const handleNext = () => {
    setCurrentTrackIdx((prev) => (prev + 1) % MYTHOLOGICAL_SOUNDTRACKS.length);
    setIsPlaying(true);
    notify(`Now playing: ${MYTHOLOGICAL_SOUNDTRACKS[(currentTrackIdx + 1) % MYTHOLOGICAL_SOUNDTRACKS.length].title}`);
  };

  return (
    <div style={{ position: "fixed", bottom: "1.25rem", left: "1.25rem", zIndex: 1100 }}>
      {isOpen ? (
        <div className="card" style={{ width: 310, padding: "1rem", marginBottom: 0, border: "1px solid rgba(245, 196, 81, 0.45)", background: "rgba(9, 13, 26, 0.95)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.6rem" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "0.45rem", color: "var(--gold)", fontWeight: 700, fontSize: "0.88rem" }}>
              <Radio size={16} className={isPlaying ? "animate-icon-pulse" : ""} /> Celestial Soundtrack
            </div>
            <button className="btn btn-ghost btn-pill" onClick={() => setIsOpen(false)} style={{ padding: "0.2rem 0.5rem", fontSize: "0.75rem" }}>Minimize</button>
          </div>

          <div style={{ fontSize: "0.82rem", color: "var(--text-main)", fontWeight: 600, marginBottom: "0.4rem", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
            🎵 {track.title}
          </div>

          {/* Hidden or visible YouTube iframe stream */}
          <div style={{ display: isPlaying ? "block" : "none", width: "100%", height: 80, borderRadius: 8, overflow: "hidden", marginBottom: "0.6rem" }}>
            <iframe
              width="100%"
              height="80"
              src={`https://www.youtube.com/embed/${track.videoId}?autoplay=${isPlaying ? 1 : 0}&enablejsapi=1`}
              title={track.title}
              allow="autoplay"
              style={{ border: "none" }}
            />
          </div>

          <div style={{ display: "flex", gap: "0.4rem", alignItems: "center", justifyContent: "space-between" }}>
            <button
              className="btn btn-primary btn-pill"
              onClick={() => {
                setIsPlaying(!isPlaying);
                notify(isPlaying ? "Soundtrack paused." : `Playing: ${track.title}`);
              }}
            >
              {isPlaying ? <Pause size={14} /> : <Play size={14} />} {isPlaying ? "Pause" : "Play"}
            </button>
            <button className="btn btn-ghost btn-pill" onClick={handleNext} title="Next Track">
              <SkipForward size={14} /> Next
            </button>
            <button className="btn btn-ghost btn-pill" onClick={() => setIsMuted(!isMuted)} title={isMuted ? "Unmute" : "Mute"}>
              {isMuted ? <VolumeX size={14} /> : <Volume2 size={14} />}
            </button>
          </div>
        </div>
      ) : (
        <button
          className="btn btn-primary"
          onClick={() => {
            setIsOpen(true);
            setIsPlaying(true);
            notify(`Celestial Soundtrack active: ${track.title}`);
          }}
          style={{ borderRadius: "999px", padding: "0.6rem 1.1rem", display: "flex", alignItems: "center", gap: "0.5rem", boxShadow: "0 8px 24px rgba(245,196,81,0.3)" }}
        >
          <Music size={16} /> 🎵 Soundtrack
        </button>
      )}
    </div>
  );
}
