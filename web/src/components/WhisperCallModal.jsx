import React, { useEffect, useRef, useState } from "react";
import {
  Phone, PhoneOff, Mic, MicOff, Video, VideoOff, Maximize2, Minimize2,
  Signal, Volume2, VolumeX, RefreshCw
} from "lucide-react";
import { api, resolveMediaUrl } from "../api";
import { callClient } from "../utils/callClient";
import { getConceptGradient, getInitials } from "../utils/cosmicArt";

const FALLBACK_ICE = [{ urls: "stun:stun.l.google.com:19302" }, { urls: "stun:stun1.l.google.com:19302" }];

function formatDuration(sec) {
  const s = Math.max(0, Math.floor(sec || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}

export default function WhisperCallModal({
  callSession, // { call, direction: 'OUTGOING'|'INCOMING' }
  activeGod,
  onClose,
  notify
}) {
  const { call, direction } = callSession;
  const callId = call.call_id;
  const isOutgoing = direction === "OUTGOING";
  const isVideoCall = String(call.call_type || "VIDEO").toUpperCase() !== "AUDIO";

  const peer = isOutgoing
    ? {
      god_id: call.recipient_god_id,
      godname: call.recipient_godname || "Recipient",
      avatar_url: call.recipient_avatar_url || ""
    }
    : {
      god_id: call.caller_god_id,
      godname: call.caller_godname || "Caller",
      avatar_url: call.caller_avatar_url || ""
    };

  const [uiState, setUiState] = useState(
    call.status === "BUSY" ? "BUSY" : isOutgoing ? "OUTGOING" : "INCOMING"
  );
  const [statusNote, setStatusNote] = useState(
    call.status === "BUSY"
      ? `${peer.godname} is busy on another call.`
      : isOutgoing
        ? "Ringing…"
        : `Incoming ${isVideoCall ? "Video" : "Voice"} Call`
  );
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(isVideoCall);
  const [peerCamOn, setPeerCamOn] = useState(isVideoCall);
  const [speakerMuted, setSpeakerMuted] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [isSwapped, setIsSwapped] = useState(false);
  const [layoutMode, setLayoutMode] = useState("PIP"); // PIP | SPLIT | FULL
  const [durationSec, setDurationSec] = useState(0);
  const [quality, setQuality] = useState("UNKNOWN"); // GOOD | FAIR | POOR | UNKNOWN
  const [errorMsg, setErrorMsg] = useState("");

  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const localStreamRef = useRef(null);
  const remoteStreamRef = useRef(null);
  const pcRef = useRef(null);
  const pendingIceRef = useRef([]);
  const durationTimerRef = useRef(null);
  const statsTimerRef = useRef(null);
  const endedRef = useRef(false);
  const offerCreatedRef = useRef(false);

  // Always default to FIT ("contain") so faces/frames are never unexpectedly cropped
  const [remoteVideoFit, setRemoteVideoFit] = useState("contain");
  const [localVideoFit, setLocalVideoFit] = useState("contain");

  const toggleRemoteVideoFit = () => {
    setRemoteVideoFit((current) => (current === "contain" ? "cover" : "contain"));
  };

  const toggleLocalVideoFit = () => {
    setLocalVideoFit((current) => (current === "contain" ? "cover" : "contain"));
  };

  const cleanupMedia = () => {
    if (durationTimerRef.current) {
      clearInterval(durationTimerRef.current);
      durationTimerRef.current = null;
    }
    if (statsTimerRef.current) {
      clearInterval(statsTimerRef.current);
      statsTimerRef.current = null;
    }
    if (pcRef.current) {
      try { pcRef.current.close(); } catch { }
      pcRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    remoteStreamRef.current = null;
  };

  const finishCall = async (finalState, label, persistStatus = finalState) => {
    if (endedRef.current) return;
    endedRef.current = true;
    cleanupMedia();
    setUiState(finalState);
    setStatusNote(label);
    try {
      callClient.send({ type: finalState === "DECLINED" ? "CALL_DECLINE" : "CALL_END", callId });
      await api.updateCallStatus(callId, { status: persistStatus, end_reason: finalState });
    } catch { }
    setTimeout(() => onClose(), 1800);
  };

  const acquireMedia = async () => {
    if (localStreamRef.current) return localStreamRef.current;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: isVideoCall ? { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: "user" } : false
      });
      localStreamRef.current = stream;
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
        localVideoRef.current.play().catch(() => { });
      }
      return stream;
    } catch (err) {
      if (isVideoCall) {
        // Fallback to audio-only if camera permission denied or unavailable
        try {
          const audioOnly = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
          localStreamRef.current = audioOnly;
          setCamOn(false);
          setStatusNote("Camera unavailable — using audio only");
          return audioOnly;
        } catch (audioErr) {
          setErrorMsg(audioErr.message || "Camera and microphone permissions are required.");
          throw audioErr;
        }
      }
      setErrorMsg(err.message || "Microphone permission is required.");
      throw err;
    }
  };

  const startTimers = () => {
    if (!durationTimerRef.current) {
      const startTs = Date.now();
      durationTimerRef.current = setInterval(() => {
        setDurationSec(Math.floor((Date.now() - startTs) / 1000));
      }, 1000);
    }
    if (!statsTimerRef.current) {
      statsTimerRef.current = setInterval(async () => {
        const pc = pcRef.current;
        if (!pc) return;
        try {
          const stats = await pc.getStats();
          let rtt = null;
          let lost = 0;
          let recv = 0;
          stats.forEach((report) => {
            if (report.type === "candidate-pair" && report.state === "succeeded" && report.currentRoundTripTime !== undefined) {
              rtt = report.currentRoundTripTime * 1000;
            }
            if (report.type === "inbound-rtp" && report.kind === "video") {
              lost += Number(report.packetsLost || 0);
              recv += Number(report.packetsReceived || 0);
            }
          });
          const lossPct = recv + lost > 0 ? (lost / (recv + lost)) * 100 : 0;
          if (rtt !== null && rtt < 120 && lossPct < 2) setQuality("GOOD");
          else if (rtt !== null && rtt < 300 && lossPct < 8) setQuality("FAIR");
          else if (rtt !== null) setQuality("POOR");
        } catch { }
      }, 2500);
    }
  };

  const ensurePeerConnection = async () => {
    if (pcRef.current) return pcRef.current;
    let iceServers = FALLBACK_ICE;
    try {
      const cfg = await api.getIceConfig();
      if (Array.isArray(cfg.iceServers) && cfg.iceServers.length > 0) {
        iceServers = cfg.iceServers;
      }
    } catch { }

    const pc = new RTCPeerConnection({ iceServers });
    pcRef.current = pc;

    const local = await acquireMedia();
    local.getTracks().forEach((track) => pc.addTrack(track, local));

    const remoteStream = new MediaStream();
    remoteStreamRef.current = remoteStream;
    if (remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = remoteStream;
    }

    pc.ontrack = (evt) => {
      evt.streams[0]?.getTracks().forEach((t) => remoteStream.addTrack(t));
      if (remoteVideoRef.current) {
        remoteVideoRef.current.srcObject = remoteStream;
        remoteVideoRef.current.play().catch(() => { });
      }
    };

    pc.onicecandidate = (evt) => {
      if (evt.candidate) {
        callClient.send({ type: "CALL_ICE", callId, candidate: evt.candidate });
      }
    };

    pc.onconnectionstatechange = () => {
      const st = pc.connectionState;
      if (st === "connected") {
        setUiState("ACTIVE");
        setStatusNote("Connected");
        startTimers();
        api.updateCallStatus(callId, { status: "ACTIVE" }).catch(() => { });
      } else if (st === "disconnected") {
        setUiState("RECONNECTING");
        setStatusNote("Connection unstable — reconnecting…");
        if (isOutgoing && typeof pc.restartIce === "function") {
          try { pc.restartIce(); } catch { }
        }
      } else if (st === "failed") {
        finishCall("FAILED", "Connection failed.", "FAILED");
      }
    };

    return pc;
  };

  const flushPendingIce = async (pc) => {
    const queue = pendingIceRef.current.splice(0);
    for (const cand of queue) {
      try { await pc.addIceCandidate(new RTCIceCandidate(cand)); } catch { }
    }
  };

  // Continuously sync stream references to video elements across layout swaps and state changes
  useEffect(() => {
    if (localVideoRef.current && localStreamRef.current) {
      if (localVideoRef.current.srcObject !== localStreamRef.current) {
        localVideoRef.current.srcObject = localStreamRef.current;
      }
      localVideoRef.current.play().catch(() => {});
    }
  }, [camOn, isSwapped, layoutMode, uiState]);

  useEffect(() => {
    if (remoteVideoRef.current && remoteStreamRef.current) {
      if (remoteVideoRef.current.srcObject !== remoteStreamRef.current) {
        remoteVideoRef.current.srcObject = remoteStreamRef.current;
      }
      remoteVideoRef.current.play().catch(() => {});
    }
  }, [peerCamOn, isSwapped, layoutMode, uiState]);

  // Start outgoing camera preview immediately
  useEffect(() => {
    if (call.status === "BUSY") {
      setTimeout(() => onClose(), 2200);
      return undefined;
    }
    if (isOutgoing) {
      acquireMedia().catch(() => {
        finishCall("FAILED", "Permission denied.", "FAILED");
      });
    }
    return () => {
      cleanupMedia();
    };
  }, []);

  // Subscribe to signaling events for this specific callId
  useEffect(() => {
    const unsub = callClient.subscribe(async (msg) => {
      if (!msg || msg.callId !== callId || endedRef.current) return;

      if (msg.type === "CALL_ACCEPT" && isOutgoing && !offerCreatedRef.current) {
        offerCreatedRef.current = true;
        setUiState("CONNECTING");
        setStatusNote("Connecting…");
        try {
          const pc = await ensurePeerConnection();
          const offer = await pc.createOffer({ offerToReceiveAudio: true, offerToReceiveVideo: isVideoCall });
          await pc.setLocalDescription(offer);
          callClient.send({ type: "CALL_OFFER", callId, sdp: offer });
        } catch (err) {
          finishCall("FAILED", err.message || "Failed to create offer.", "FAILED");
        }
        return;
      }

      if (msg.type === "CALL_OFFER" && msg.sdp) {
        setUiState("CONNECTING");
        setStatusNote("Establishing secure link…");
        try {
          const pc = await ensurePeerConnection();
          await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
          await flushPendingIce(pc);
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          callClient.send({ type: "CALL_ANSWER", callId, sdp: answer });
        } catch (err) {
          finishCall("FAILED", err.message || "Failed to answer call.", "FAILED");
        }
        return;
      }

      if (msg.type === "CALL_ANSWER" && msg.sdp && pcRef.current) {
        try {
          await pcRef.current.setRemoteDescription(new RTCSessionDescription(msg.sdp));
          await flushPendingIce(pcRef.current);
        } catch { }
        return;
      }

      if (msg.type === "CALL_ICE" && msg.candidate) {
        if (pcRef.current && pcRef.current.remoteDescription) {
          try { await pcRef.current.addIceCandidate(new RTCIceCandidate(msg.candidate)); } catch { }
        } else {
          pendingIceRef.current.push(msg.candidate);
        }
        return;
      }

      if (msg.type === "CALL_MEDIA_STATE") {
        if (typeof msg.camOn === "boolean") setPeerCamOn(msg.camOn);
        return;
      }

      if (msg.type === "CALL_DECLINE") {
        endedRef.current = true;
        cleanupMedia();
        setUiState("DECLINED");
        setStatusNote(`${peer.godname} declined the call.`);
        setTimeout(() => onClose(), 1800);
      } else if (msg.type === "CALL_MISSED") {
        endedRef.current = true;
        cleanupMedia();
        setUiState("MISSED");
        setStatusNote("No answer — call missed.");
        setTimeout(() => onClose(), 1800);
      } else if (msg.type === "CALL_BUSY") {
        endedRef.current = true;
        cleanupMedia();
        setUiState("BUSY");
        setStatusNote(`${peer.godname} is busy.`);
        setTimeout(() => onClose(), 1800);
      } else if (msg.type === "CALL_END") {
        endedRef.current = true;
        cleanupMedia();
        setUiState("ENDED");
        setStatusNote("Call ended.");
        setTimeout(() => onClose(), 1600);
      }
    });
    return unsub;
  }, [callId, isOutgoing]);

  const handleAccept = async () => {
    setUiState("CONNECTING");
    setStatusNote("Connecting…");
    try {
      await ensurePeerConnection();
      await api.updateCallStatus(callId, { status: "CONNECTING" });
      callClient.send({ type: "CALL_ACCEPT", callId });
    } catch (err) {
      finishCall("FAILED", err.message || "Could not join call.", "FAILED");
    }
  };

  const toggleMic = () => {
    const next = !micOn;
    setMicOn(next);
    localStreamRef.current?.getAudioTracks().forEach((t) => { t.enabled = next; });
    callClient.send({ type: "CALL_MEDIA_STATE", callId, micOn: next, camOn });
  };

  const toggleCam = () => {
    const next = !camOn;
    setCamOn(next);
    localStreamRef.current?.getVideoTracks().forEach((t) => { t.enabled = next; });
    callClient.send({ type: "CALL_MEDIA_STATE", callId, micOn, camOn: next });
  };

  const peerAvatar = resolveMediaUrl(peer.avatar_url);
  const myAvatar = resolveMediaUrl(activeGod?.avatar_url);

  const qualityColor = quality === "GOOD" ? "#22c55e" : quality === "FAIR" ? "#f59e0b" : quality === "POOR" ? "#ef4444" : "var(--text-muted)";

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 3500,
        background: "rgba(5, 7, 16, 0.96)",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: fullscreen ? 0 : "1rem"
      }}
    >
      {/* Top Bar */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: fullscreen ? "0.9rem 1.2rem" : "0.25rem 0.5rem", zIndex: 10 }}>
        <div style={{ display: "flex", alignItems: "center", gap: "0.65rem" }}>
          <div className="avatar-orb" style={{ width: 38, height: 38, background: getConceptGradient("Time").background }}>
            {peerAvatar ? <img src={peerAvatar} alt="" className="avatar-img" /> : getInitials(peer.godname)}
          </div>
          <div>
            <strong style={{ fontSize: "1rem" }}>{peer.godname}</strong>
            <div style={{ fontSize: "0.78rem", color: "var(--text-muted)", display: "flex", alignItems: "center", gap: "0.45rem" }}>
              <span>{uiState === "ACTIVE" ? formatDuration(durationSec) : statusNote}</span>
              {uiState === "ACTIVE" && (
                <span style={{ display: "inline-flex", alignItems: "center", gap: 3, color: qualityColor }}>
                  <Signal size={12} /> {quality}
                </span>
              )}
              {uiState === "RECONNECTING" && <RefreshCw size={12} color="#f59e0b" />}
            </div>
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "0.4rem", flexWrap: "wrap", justifyContent: "flex-end" }}>
          {isVideoCall && (
            <>
              <div
                style={{
                  display: "inline-flex",
                  background: "rgba(255,255,255,0.08)",
                  borderRadius: 999,
                  padding: 2,
                  border: "1px solid rgba(255,255,255,0.14)"
                }}
                role="group"
                aria-label="Call layout"
              >
                {[
                  { id: "PIP", label: "PiP" },
                  { id: "SPLIT", label: "Split" },
                  { id: "FULL", label: "Full" }
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setLayoutMode(opt.id)}
                    title={`Switch layout to ${opt.label}`}
                    style={{
                      border: "none",
                      borderRadius: 999,
                      padding: "0.24rem 0.55rem",
                      fontSize: "0.7rem",
                      fontWeight: 700,
                      cursor: "pointer",
                      background: layoutMode === opt.id ? "#face15" : "transparent",
                      color: layoutMode === opt.id ? "#090b14" : "#e2e8f0"
                    }}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <button
                className="btn btn-pill"
                onClick={toggleRemoteVideoFit}
                title="Change remote video display"
                style={{ fontSize: "0.72rem", padding: "0.28rem 0.55rem" }}
              >
                Remote: {remoteVideoFit === "contain" ? "FIT" : "FILL"}
              </button>
              <button
                className="btn btn-pill"
                onClick={toggleLocalVideoFit}
                title="Change your video display"
                style={{ fontSize: "0.72rem", padding: "0.28rem 0.55rem" }}
              >
                Mine: {localVideoFit === "contain" ? "FIT" : "FILL"}
              </button>
              {layoutMode !== "SPLIT" && (
                <button
                  className="btn btn-pill"
                  onClick={() => setIsSwapped((current) => !current)}
                  title={isSwapped ? "Show peer as main video" : "Show my camera as main video"}
                  style={{ fontSize: "0.72rem", padding: "0.28rem 0.55rem" }}
                >
                  {isSwapped ? "Main: You" : "Main: Peer"}
                </button>
              )}
            </>
          )}
          <button
            className="btn btn-pill"
            onClick={() => setFullscreen((f) => !f)}
            title="Toggle Fullscreen"
          >
            {fullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
          </button>
        </div>
      </div>

      {/* Main Video Stage */}
      {(() => {
        const isSplit = layoutMode === "SPLIT";
        const isFull = layoutMode === "FULL";
        const remoteHidden = isFull && isSwapped;
        const localHidden = isFull && !isSwapped;
        const remoteIsFloating = !isSplit && !isFull && isSwapped;
        const localIsFloating = !isSplit && !isFull && !isSwapped;

        const remoteBoxStyle = isSplit
          ? { position: "relative", flex: 1, width: "100%", height: "100%", borderRadius: 14, border: "1px solid rgba(255,255,255,0.14)", overflow: "hidden", background: "#0f172a" }
          : remoteIsFloating
            ? { position: "absolute", right: 14, bottom: 14, width: 132, height: 176, borderRadius: 14, border: "2px solid rgba(250,206,21,0.75)", boxShadow: "0 10px 28px rgba(0,0,0,0.55)", overflow: "hidden", background: "#0f172a", zIndex: 4, cursor: "pointer" }
            : { position: "absolute", inset: 0, width: "100%", height: "100%", borderRadius: fullscreen ? 0 : 18, overflow: "hidden", background: "#0b0e1a", zIndex: 1 };

        const localBoxStyle = isSplit
          ? { position: "relative", flex: 1, width: "100%", height: "100%", borderRadius: 14, border: "1px solid rgba(255,255,255,0.14)", overflow: "hidden", background: "#111827" }
          : localIsFloating
            ? { position: "absolute", right: 14, bottom: 14, width: 132, height: 176, borderRadius: 14, border: "2px solid rgba(250,206,21,0.75)", boxShadow: "0 10px 28px rgba(0,0,0,0.55)", overflow: "hidden", background: "#111827", zIndex: 4, cursor: "pointer" }
            : { position: "absolute", inset: 0, width: "100%", height: "100%", borderRadius: fullscreen ? 0 : 18, overflow: "hidden", background: "#111827", zIndex: 1 };

        return (
          <div
            style={{
              position: "relative",
              flex: 1,
              minHeight: 0,
              borderRadius: fullscreen ? 0 : 18,
              overflow: "hidden",
              background: "#0b0e1a",
              display: isSplit ? "flex" : "block",
              gap: isSplit ? "0.6rem" : 0,
              padding: isSplit ? "0.5rem" : 0,
              margin: fullscreen ? 0 : "0.75rem 0"
            }}
          >
            {/* Remote Participant Tile */}
            <div
              onClick={() => { if (remoteIsFloating) setIsSwapped(false); }}
              title={remoteIsFloating ? "Tap to switch to main view" : peer.godname}
              style={{ ...remoteBoxStyle, display: remoteHidden ? "none" : "block" }}
            >
              <video
                ref={remoteVideoRef}
                autoPlay
                playsInline
                muted={speakerMuted}
                style={{
                  width: "100%",
                  height: "100%",
                  objectFit: remoteVideoFit,
                  background: "#050710",
                  display: uiState === "ACTIVE" && peerCamOn && isVideoCall ? "block" : "none"
                }}
              />
              {!(uiState === "ACTIVE" && peerCamOn && isVideoCall) && (
                <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", flexDirection: "column", gap: 8, padding: 12, textAlign: "center" }}>
                  <div className="avatar-orb" style={{ width: remoteIsFloating ? 48 : 88, height: remoteIsFloating ? 48 : 88, fontSize: remoteIsFloating ? "1rem" : "1.8rem", background: getConceptGradient("Time").background }}>
                    {peerAvatar ? <img src={peerAvatar} alt={peer.godname} className="avatar-img" /> : getInitials(peer.godname)}
                  </div>
                  <strong style={{ fontSize: remoteIsFloating ? "0.75rem" : "1rem", color: "#fff" }}>{peer.godname}</strong>
                  <span style={{ fontSize: "0.72rem", color: "var(--text-muted)" }}>
                    {!isVideoCall ? "Voice Call" : uiState === "ACTIVE" ? "Camera Off" : statusNote}
                  </span>
                </div>
              )}
              {remoteIsFloating && (
                <div style={{ position: "absolute", top: 6, left: 6, background: "rgba(0,0,0,0.65)", color: "#face15", fontSize: "0.62rem", fontWeight: 700, padding: "2px 6px", borderRadius: 999 }}>
                  Tap to swap
                </div>
              )}
            </div>

            {/* Local Participant Tile */}
            <div
              onClick={() => { if (localIsFloating) setIsSwapped(true); }}
              title={localIsFloating ? "Tap to switch to main view" : "You"}
              style={{ ...localBoxStyle, display: localHidden ? "none" : "block" }}
            >
              <video
                ref={localVideoRef}
                autoPlay
                playsInline
                muted
                style={{
                  width: "100%",
                  height: "100%",
                  objectFit: localVideoFit,
                  background: "#050710",
                  transform: "scaleX(-1)",
                  display: camOn && isVideoCall ? "block" : "none"
                }}
              />
              {(!camOn || !isVideoCall) && (
                <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", flexDirection: "column", gap: 6, padding: 10 }}>
                  <div className="avatar-orb" style={{ width: localIsFloating ? 44 : 80, height: localIsFloating ? 44 : 80 }}>
                    {myAvatar ? <img src={myAvatar} alt="You" className="avatar-img" /> : getInitials(activeGod?.godname)}
                  </div>
                  <span style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>You • Cam Off</span>
                </div>
              )}
              {localIsFloating && (
                <div style={{ position: "absolute", top: 6, left: 6, background: "rgba(0,0,0,0.65)", color: "#face15", fontSize: "0.62rem", fontWeight: 700, padding: "2px 6px", borderRadius: 999 }}>
                  You • Swap
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* Bottom Controls */}
      <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: "0.9rem", padding: fullscreen ? "1rem" : "0.25rem 0 0.5rem" }}>
        {uiState === "INCOMING" ? (
          <>
            <button
              className="btn btn-pill"
              onClick={() => finishCall("DECLINED", "Call declined.", "DECLINED")}
              style={{ width: 58, height: 58, borderRadius: "999px", background: "#ef4444", color: "#fff", border: "none", display: "grid", placeItems: "center" }}
              title="Decline"
            >
              <PhoneOff size={22} />
            </button>
            <button
              className="btn btn-pill"
              onClick={handleAccept}
              style={{ width: 58, height: 58, borderRadius: "999px", background: "#22c55e", color: "#fff", border: "none", display: "grid", placeItems: "center" }}
              title="Accept"
            >
              <Phone size={22} />
            </button>
          </>
        ) : (
          <>
            <button className="btn btn-pill" onClick={toggleMic} style={{ width: 48, height: 48, borderRadius: "999px", display: "grid", placeItems: "center", background: micOn ? "rgba(255,255,255,0.12)" : "#ef4444", color: "#fff" }} title={micOn ? "Mute Mic" : "Unmute Mic"}>
              {micOn ? <Mic size={20} /> : <MicOff size={20} />}
            </button>
            {isVideoCall && (
              <button className="btn btn-pill" onClick={toggleCam} style={{ width: 48, height: 48, borderRadius: "999px", display: "grid", placeItems: "center", background: camOn ? "rgba(255,255,255,0.12)" : "#ef4444", color: "#fff" }} title={camOn ? "Turn Camera Off" : "Turn Camera On"}>
                {camOn ? <Video size={20} /> : <VideoOff size={20} />}
              </button>
            )}
            <button className="btn btn-pill" onClick={() => setSpeakerMuted((m) => !m)} style={{ width: 48, height: 48, borderRadius: "999px", display: "grid", placeItems: "center", background: speakerMuted ? "#f59e0b" : "rgba(255,255,255,0.12)", color: "#fff" }} title={speakerMuted ? "Unmute Speaker" : "Mute Speaker"}>
              {speakerMuted ? <VolumeX size={20} /> : <Volume2 size={20} />}
            </button>
            <button
              className="btn btn-pill"
              onClick={() => finishCall("ENDED", "Call ended.", "ENDED")}
              style={{ width: 58, height: 52, borderRadius: "999px", background: "#ef4444", color: "#fff", border: "none", display: "grid", placeItems: "center" }}
              title="End Call"
            >
              <PhoneOff size={22} />
            </button>
          </>
        )}
      </div>
    </div>
  );
}
