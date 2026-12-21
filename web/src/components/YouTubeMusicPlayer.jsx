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
    <div className="tux-music-dock">
      {isOpen ? (
        <div className="card" style={{ width: 290, padding: "0.85rem", marginBottom: 0, borderColor: "var(--border-control)", background: "rgba(11, 11, 15, 0.96)", backdropFilter: "blur(14px)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.55rem" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "0.4rem", color: "var(--gold)", fontWeight: 700, fontSize: "0.82rem" }}>
              <Radio size={15} /> Celestial Soundtrack
            </div>
            <button className="btn btn-ghost btn-pill" onClick={() => setIsOpen(false)} style={{ padding: "0.2rem 0.55rem", fontSize: "0.72rem" }}>Hide</button>
          </div>

          <div style={{ fontSize: "0.82rem", color: "var(--text-main)", fontWeight: 600, marginBottom: "0.45rem", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
            {track.title}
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
              {isPlaying ? <Pause size={13} /> : <Play size={13} />} {isPlaying ? "Pause" : "Play"}
            </button>
            <button className="btn btn-ghost btn-pill" onClick={handleNext} title="Next Track">
              <SkipForward size={13} /> Next
            </button>
            <button className="btn btn-ghost btn-pill" onClick={() => setIsMuted(!isMuted)} title={isMuted ? "Unmute" : "Mute"}>
              {isMuted ? <VolumeX size={13} /> : <Volume2 size={13} />}
            </button>
          </div>
        </div>
      ) : (
        <button
          className="btn"
          onClick={() => {
            setIsOpen(true);
            setIsPlaying(true);
            notify(`Celestial Soundtrack active: ${track.title}`);
          }}
          style={{ borderRadius: "999px", padding: "0.52rem 0.9rem", background: "rgba(22, 24, 35, 0.94)", borderColor: "var(--border-control)", backdropFilter: "blur(10px)", boxShadow: "0 8px 24px rgba(0,0,0,0.45)" }}
        >
          <Music size={15} color="#face15" /> <span style={{ fontSize: "0.78rem" }}>Sound</span>
        </button>
      )}
    </div>
  );
}
