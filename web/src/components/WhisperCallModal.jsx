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

  const [remoteVideoFit, setRemoteVideoFit] = useState(
    () => localStorage.getItem("whisper_remote_video_fit") || "contain"
  );

  const [localVideoFit, setLocalVideoFit] = useState(
    () => localStorage.getItem("whisper_local_video_fit") || "contain"
  );

  const toggleRemoteVideoFit = () => {
    setRemoteVideoFit((current) => {
      const next = current === "contain" ? "cover" : "contain";
      localStorage.setItem("whisper_remote_video_fit", next);
      return next;
    });
  };

  const toggleLocalVideoFit = () => {
    setLocalVideoFit((current) => {
      const next = current === "contain" ? "cover" : "contain";
      localStorage.setItem("whisper_local_video_fit", next);
      return next;
    });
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
        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
          <button
            className="btn btn-pill"
            onClick={toggleRemoteVideoFit}
            title="Change remote video display"
          >
            Remote: {remoteVideoFit === "contain" ? "FIT" : "FILL"}
          </button>

          <button
            className="btn btn-pill"
            onClick={toggleLocalVideoFit}
            title="Change your video display"
          >
            Mine: {localVideoFit === "contain" ? "FIT" : "FILL"}
          </button>

          <button
            className="btn btn-pill"
            onClick={() => setIsSwapped((current) => !current)}
            title="Swap main video and picture-in-picture"
          >
            Swap
          </button>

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
      <div style={{ position: "relative", flex: 1, borderRadius: fullscreen ? 0 : 18, overflow: "hidden", background: "#0b0e1a", display: "flex", alignItems: "center", justifyContent: "center", margin: fullscreen ? 0 : "0.75rem 0" }}>
        <video
          ref={remoteVideoRef}
          autoPlay
          playsInline
          muted={speakerMuted}
          onClick={() => {
            if (isSwapped) setIsSwapped(false);
          }}
          style={{
            position: "absolute",
            ...(isSwapped
              ? {
                right: 14,
                bottom: 14,
                width: 132,
                height: 176,
                borderRadius: 14,
                border: "2px solid rgba(250,206,21,0.55)",
                boxShadow: "0 10px 28px rgba(0,0,0,0.5)",
              }
              : {
                inset: 0,
                width: "100%",
                height: "100%",
                borderRadius: fullscreen ? 0 : 18,
              }),
            objectFit: remoteVideoFit,
            display: uiState === "ACTIVE" && peerCamOn ? "block" : "none",
            zIndex: isSwapped ? 3 : 1,
            cursor: isSwapped ? "pointer" : "default",
          }}
        />

        {/* Self Preview PiP */}
        <div
          onClick={() => {
            if (!isSwapped) setIsSwapped(true);
          }}
          style={{
            position: "absolute",
            ...(isSwapped
              ? {
                inset: 0,
                width: "100%",
                height: "100%",
                borderRadius: fullscreen ? 0 : 18,
                border: "none",
                boxShadow: "none",
              }
              : {
                right: 14,
                bottom: 14,
                width: 132,
                height: 176,
                borderRadius: 14,
                border: "2px solid rgba(250,206,21,0.55)",
                boxShadow: "0 10px 28px rgba(0,0,0,0.5)",
              }),
            overflow: "hidden",
            background: "#111827",
            zIndex: isSwapped ? 1 : 3,
            cursor: !isSwapped ? "pointer" : "default",
          }}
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
              transform: "scaleX(-1)",
              display: camOn ? "block" : "none",
            }}
          />

          {!camOn && (
            <div
              style={{
                width: "100%",
                height: "100%",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexDirection: "column",
                gap: 6,
              }}
            >
              <div className="avatar-orb">
                {myAvatar
                  ? <img src={myAvatar} alt="" className="avatar-img" />
                  : getInitials(activeGod?.godname)}
              </div>
              <span style={{ fontSize: "0.68rem", color: "var(--text-muted)" }}>
                Cam Off
              </span>
            </div>
          )}
        </div>
      </div>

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
