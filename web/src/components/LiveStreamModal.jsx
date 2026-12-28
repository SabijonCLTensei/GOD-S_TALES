import React, { useEffect, useRef, useState } from "react";
import { Radio, Users, Heart, Gift, Send, X, Video, VideoOff, Mic, MicOff, Minimize2, Volume2, VolumeX, MoreHorizontal, SwitchCamera } from "lucide-react";
import { api, getApiOrigin } from "../api";

const RTC_CONFIG = {
  iceServers: [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" }
  ]
};

function getLiveWsUrl() {
  try {
    const u = new URL(getApiOrigin());
    const proto = u.protocol === "https:" ? "wss:" : "ws:";
    return `${proto}//${u.host}/ws/live`;
  } catch {
    const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
    return `${proto}//${window.location.host}/ws/live`;
  }
}

function preferCompatibleVideoCodecs(pc, isHost, codecMode = "vp8") {
  try {
    const capSource = isHost
      ? (typeof RTCRtpSender !== "undefined" && RTCRtpSender.getCapabilities ? RTCRtpSender : RTCRtpReceiver)
      : (typeof RTCRtpReceiver !== "undefined" && RTCRtpReceiver.getCapabilities ? RTCRtpReceiver : RTCRtpSender);
    if (!capSource || typeof capSource.getCapabilities !== "function") return;
    const caps = capSource.getCapabilities("video");
    if (!caps?.codecs?.length) return;
    const vp9 = caps.codecs.filter((c) => c.mimeType.toLowerCase() === "video/vp9");
    const vp8 = caps.codecs.filter((c) => c.mimeType.toLowerCase() === "video/vp8");
    const h264 = caps.codecs.filter((c) => c.mimeType.toLowerCase() === "video/h264");
    const rest = caps.codecs.filter((c) => !["video/h264", "video/vp8", "video/vp9", "video/av1"].includes(c.mimeType.toLowerCase()));
    let preferred;
    if (codecMode === "vp9") {
      preferred = [...vp9, ...h264, ...vp8, ...rest];
    } else if (codecMode === "h264") {
      preferred = [...h264, ...vp9, ...vp8, ...rest];
    } else if (codecMode === "vp8") {
      preferred = [...vp8, ...vp9, ...h264, ...rest];
    } else {
      preferred = [...vp8, ...vp9, ...h264, ...rest];
    }
    if (!preferred.length) return;
    pc.getTransceivers().forEach((tr) => {
      const kind = tr.sender?.track?.kind || tr.receiver?.track?.kind;
      if (kind === "video" && typeof tr.setCodecPreferences === "function") {
        tr.setCodecPreferences(preferred);
      }
    });
  } catch (err) {
    console.warn("preferCompatibleVideoCodecs failed:", err);
  }
}

async function fetchIceServers() {
  try {
    const data = await api.getIceConfig();
    if (Array.isArray(data?.iceServers) && data.iceServers.length > 0) {
      return { iceServers: data.iceServers };
    }
  } catch (_) {}
  return RTC_CONFIG;
}

async function acquireLocalMedia() {
  const attempts = [
    { video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 }, facingMode: "user" }, audio: true },
    { video: true, audio: true },
    { audio: true }
  ];
  let lastErr = null;
  for (const constraints of attempts) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      return { stream, hasVideo: stream.getVideoTracks().length > 0 };
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error("Unable to access camera/microphone.");
}

export default function LiveStreamModal({
  streamId,
  mode = "HOST", // HOST | VIEWER
  streamTitle = "",
  hostGod,
  currentGod,
  onClose,
  notify
}) {
  const isHost = mode === "HOST";
  const videoRef = useRef(null);
  const wsRef = useRef(null);
  const localStreamRef = useRef(null);
  const remoteStreamRef = useRef(null);
  const peersRef = useRef(new Map());

  const [connStatus, setConnStatus] = useState(isHost ? "Starting camera…" : "Connecting to host…");
  const [diagText, setDiagText] = useState("");
  const [codecMode, setCodecMode] = useState("vp8"); // vp8 | h264 | auto
  const [videoReady, setVideoReady] = useState(isHost);
  const [videoPaused, setVideoPaused] = useState(false);
  const [overlayMsg, setOverlayMsg] = useState(isHost ? "" : "Connecting to host…");
  const [camActive, setCamActive] = useState(true);
  const [micActive, setMicActive] = useState(true);
  const [viewerMuted, setViewerMuted] = useState(!isHost);
  const [cameraError, setCameraError] = useState(null);
  const [showDetails, setShowDetails] = useState(false);
  const [fitCover, setFitCover] = useState(false);
  const [cameraMirror, setCameraMirror] = useState(true);
  const [availableCameras, setAvailableCameras] = useState(0);
  const [switchingCamera, setSwitchingCamera] = useState(false);
  const codecModeRef = useRef(codecMode);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, []);
  const lastErrRef = useRef("");
  const rtcConfigRef = useRef(RTC_CONFIG);

  useEffect(() => {
    codecModeRef.current = codecMode;
  }, [codecMode]);

  const [messages, setMessages] = useState([]);
  const [inputText, setInputText] = useState("");
  const [viewerCount, setViewerCount] = useState(0);
  const [likes, setLikes] = useState(0);
  const [followed, setFollowed] = useState(false);
  const [showGiftTray, setShowGiftTray] = useState(false);
  const [isPiP, setIsPiP] = useState(false);
  const [showObsModal, setShowObsModal] = useState(false);
  const [obsData, setObsData] = useState(null);

  const handleOpenObs = async () => {
    try {
      const res = await api.getStreamKey();
      setObsData(res);
      setShowObsModal(true);
    } catch (err) {
      notify(err.message);
    }
  };

  // Load initial stream metadata, register real viewer session, and fetch comments
  useEffect(() => {
    if (!streamId) return undefined;
    let joined = false;
    api.getLiveStream(streamId)
      .then((res) => {
        if (res.stream) {
          setLikes(Number(res.stream.likes_count || 0));
          setViewerCount(Number(res.stream.viewer_count || 0));
        }
      })
      .catch(() => {});

    if (!isHost) {
      api.joinLiveStream(streamId)
        .then((res) => {
          joined = true;
          if (typeof res.viewer_count === "number") setViewerCount(res.viewer_count);
        })
        .catch(() => {});
    }

    api.getLiveComments(streamId)
      .then((res) => {
        if (res.comments) {
          setMessages(res.comments.map((c) => ({ id: c.comment_id, user: c.author_label, text: c.body })));
        }
      })
      .catch(() => {});
    return () => {
      if (!isHost && joined) {
        api.leaveLiveStream(streamId).catch(() => {});
      }
    };
  }, [streamId, isHost]);

  // Real cross-platform WebRTC signaling over Node WS relay
  useEffect(() => {
    if (!streamId) return undefined;
    let cancelled = false;
    const peers = peersRef.current;
    const pendingIce = new Map();
    let framePumpTimer = null;
    let hostFrameCanvas = null;
    let reconnectTimer = null;

    function stopHostFramePump() {
      if (framePumpTimer) {
        clearInterval(framePumpTimer);
        framePumpTimer = null;
      }
    }

    function startHostFramePump() {
      if (!isHost || framePumpTimer) return;
      framePumpTimer = setInterval(() => {
        const ws = wsRef.current;
        const el = videoRef.current;
        if (cancelled || !ws || ws.readyState !== WebSocket.OPEN || !el) return;
        if (ws.bufferedAmount > 256000) return;
        const vw = el.videoWidth || 0;
        const vh = el.videoHeight || 0;
        if (vw === 0 || vh === 0 || el.readyState < 2) return;
        try {
          const targetW = Math.min(640, vw);
          const targetH = Math.max(1, Math.round((vh * targetW) / vw));
          if (!hostFrameCanvas) hostFrameCanvas = document.createElement("canvas");
          if (hostFrameCanvas.width !== targetW || hostFrameCanvas.height !== targetH) {
            hostFrameCanvas.width = targetW;
            hostFrameCanvas.height = targetH;
          }
          const ctx = hostFrameCanvas.getContext("2d");
          if (!ctx) return;
          ctx.drawImage(el, 0, 0, targetW, targetH);
          let dataUrl = hostFrameCanvas.toDataURL("image/webp", 0.62);
          if (!dataUrl.startsWith("data:image/webp;base64,")) {
            dataUrl = hostFrameCanvas.toDataURL("image/jpeg", 0.62);
          }
          if (dataUrl.length <= 220000) {
            ws.send(JSON.stringify({ type: "LIVE_FRAME", streamId, dataUrl }));
          }
        } catch (_) {}
      }, 85);
    }

    async function flushIce(peerId, pc) {
      const queue = pendingIce.get(peerId);
      if (!queue?.length) return;
      pendingIce.delete(peerId);
      for (const cand of queue) {
        try {
          await pc.addIceCandidate(new RTCIceCandidate(cand));
        } catch (err) {
          console.warn("addIceCandidate failed:", err);
        }
      }
    }

    const tryPlayVideo = (el) => {
      if (!el) return;
      el.playsInline = true;
      el.setAttribute("webkit-playsinline", "true");
      el.play().catch(() => {
        if (!isHost) {
          setViewerMuted(true);
          el.muted = true;
          el.play().catch(() => {});
        }
      });
    };

    const statsTimer = setInterval(async () => {
      const firstPc = peers.values().next().value;
      const el = videoRef.current;
      const activeStream = isHost ? localStreamRef.current : remoteStreamRef.current;
      const vTracks = activeStream?.getVideoTracks() || [];
      const aTracks = activeStream?.getAudioTracks() || [];
      const vCount = vTracks.length;
      const aCount = aTracks.length;
      const vTrackState = vTracks[0]?.readyState || "none";
      const vTrackMuted = Boolean(vTracks[0]?.muted);
      const videoWidth = el?.videoWidth || 0;
      const videoHeight = el?.videoHeight || 0;
      const paused = Boolean(el?.paused);
      const muted = Boolean(el?.muted);
      const readyState = el?.readyState ?? 0;
      const videoError = el?.error ? `${el.error.code}:${el.error.message || ""}` : "";

      if (!isHost && el) {
        setVideoReady(videoWidth > 0 && readyState >= 2);
        setVideoPaused(paused);
      }

      const sendTelemetry = (payload) => {
        if (wsRef.current?.readyState === WebSocket.OPEN) {
          try {
            wsRef.current.send(JSON.stringify({ type: "TELEMETRY", streamId, payload }));
          } catch (_) {}
        }
      };

      if (!firstPc) {
        const text = isHost ? `V:${vCount} A:${aCount} local` : `V:${vCount} A:${aCount} no-peer`;
        setDiagText(text);
        if (!isHost) setOverlayMsg("Waiting for host broadcast…");
        sendTelemetry({
          vTracks: vCount,
          aTracks: aCount,
          vTrackState,
          vTrackMuted,
          videoWidth,
          videoHeight,
          paused,
          muted,
          readyState,
          codecMode: codecModeRef.current,
          err: videoError || lastErrRef.current,
          ua: (navigator.userAgent || "").slice(0, 80)
        });
        return;
      }
      try {
        const stats = await firstPc.getStats();
        let w = 0;
        let h = 0;
        let fps = 0;
        let frames = 0;
        let keyFrames = 0;
        let vBytes = 0;
        let vPackets = 0;
        let aBytes = 0;
        let aPackets = 0;
        let codec = "";
        let pair = "";
        const codecMap = new Map();
        const candMap = new Map();
        stats.forEach((s) => {
          if (s.type === "codec" && s.mimeType) codecMap.set(s.id, s.mimeType.replace(/^(video|audio)\//, ""));
          if (s.type === "local-candidate" || s.type === "remote-candidate") {
            candMap.set(s.id, s.candidateType || "?");
          }
        });
        stats.forEach((s) => {
          if (s.type === "candidate-pair" && (s.selected || s.nominated) && s.state === "succeeded") {
            pair = `${candMap.get(s.localCandidateId) || "?"}->${candMap.get(s.remoteCandidateId) || "?"}`;
          }
          if ((s.type === "inbound-rtp" || s.type === "outbound-rtp") && s.kind === "video") {
            if (isHost && s.type !== "outbound-rtp") return;
            if (!isHost && s.type !== "inbound-rtp") return;
            w = s.frameWidth || w;
            h = s.frameHeight || h;
            fps = Math.round(s.framesPerSecond || 0);
            frames = s.framesDecoded ?? s.framesEncoded ?? 0;
            keyFrames = s.keyFramesDecoded ?? s.keyFramesEncoded ?? 0;
            vBytes = s.bytesReceived ?? s.bytesSent ?? vBytes;
            vPackets = s.packetsReceived ?? s.packetsSent ?? vPackets;
            codec = codecMap.get(s.codecId) || codec;
          }
          if ((s.type === "inbound-rtp" || s.type === "outbound-rtp") && s.kind === "audio") {
            if (isHost && s.type !== "outbound-rtp") return;
            if (!isHost && s.type !== "inbound-rtp") return;
            aBytes = s.bytesReceived ?? s.bytesSent ?? aBytes;
            aPackets = s.packetsReceived ?? s.packetsSent ?? aPackets;
          }
        });
        const vKB = Math.round(vBytes / 1024);
        const aKB = Math.round(aBytes / 1024);
        const iceState = firstPc.iceConnectionState || "";
        const connState = firstPc.connectionState || "";
        setDiagText(`V:${vCount} A:${aCount} ${w}x${h} ${fps}fps ${frames}f ${vKB}KB ${codec} ${iceState}`.replace(/\s+/g, " ").trim());

        if (!isHost) {
          if (iceState === "checking" || iceState === "new") {
            setOverlayMsg(`Connecting ICE (${iceState})…`);
          } else if (iceState === "failed" || iceState === "disconnected") {
            setOverlayMsg(`Connection ${iceState} — Wi-Fi/NAT may block P2P without TURN relay.`);
          } else if (vCount === 0 && aCount > 0) {
            setOverlayMsg(`Audio connected, video missing (${aKB}KB) — host sent 0 video tracks.`);
          } else if (vKB === 0 && aKB > 0) {
            setOverlayMsg(`Audio flowing (${aKB}KB), waiting for video packets…`);
          } else if (vKB > 0 && frames === 0) {
            setOverlayMsg(`Video track received (${codec || "video"} ${vKB}KB), no frames rendered yet. Try switching codec.`);
          } else if (frames > 0 && videoWidth === 0) {
            setOverlayMsg(`Decoded ${frames} frames (${codec}) — waiting for video paint…`);
          } else if (paused && videoWidth > 0) {
            setOverlayMsg("Video paused — tap to play.");
          } else if (videoWidth > 0 && !paused) {
            setOverlayMsg("");
          }
        }

        sendTelemetry({
          ice: iceState,
          conn: connState,
          pair,
          vTracks: vCount,
          aTracks: aCount,
          vTrackState,
          vTrackMuted,
          codec,
          codecMode: codecModeRef.current,
          w,
          h,
          fps,
          frames,
          keyFrames,
          vKB,
          vPackets,
          aKB,
          aPackets,
          videoWidth,
          videoHeight,
          paused,
          muted,
          readyState,
          err: videoError || lastErrRef.current,
          ua: (navigator.userAgent || "").slice(0, 80)
        });
      } catch (err) {
        lastErrRef.current = err?.message || String(err);
      }
    }, 2000);

    async function createPeer(peerId, isOfferer, preferredCodec = codecModeRef.current) {
      const existing = peers.get(peerId);
      if (existing) existing.close();
      pendingIce.delete(peerId);
      const pc = new RTCPeerConnection(rtcConfigRef.current);
      peers.set(peerId, pc);

      pc.onicecandidate = (evt) => {
        if (evt.candidate && wsRef.current?.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({
            type: "ICE",
            streamId,
            targetClientId: peerId,
            candidate: evt.candidate
          }));
        }
      };

      pc.ontrack = (evt) => {
        if (isHost || cancelled) return;
        if (!remoteStreamRef.current) {
          remoteStreamRef.current = new MediaStream();
        }
        const rs = remoteStreamRef.current;
        rs.getTracks()
          .filter((t) => t.kind === evt.track.kind && t.id !== evt.track.id)
          .forEach((old) => rs.removeTrack(old));
        if (!rs.getTracks().some((t) => t.id === evt.track.id)) {
          rs.addTrack(evt.track);
        }
        evt.track.onended = () => {
          rs.removeTrack(evt.track);
        };
        if (videoRef.current) {
          if (videoRef.current.srcObject !== rs) {
            videoRef.current.srcObject = rs;
          }
          videoRef.current.onloadedmetadata = () => tryPlayVideo(videoRef.current);
          evt.track.onunmute = () => tryPlayVideo(videoRef.current);
          tryPlayVideo(videoRef.current);
        }
        setConnStatus("LIVE");
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === "connected") {
          setConnStatus(isHost ? "BROADCASTING" : "LIVE");
        } else if (pc.connectionState === "failed" || pc.connectionState === "closed") {
          peers.delete(peerId);
          pendingIce.delete(peerId);
          if (!isHost && remoteStreamRef.current && peers.size === 0) {
            remoteStreamRef.current.getTracks().forEach((t) => {
              if (t.readyState === "ended") remoteStreamRef.current.removeTrack(t);
            });
          }
        }
      };

      if (isHost && localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((track) => pc.addTrack(track, localStreamRef.current));
        preferCompatibleVideoCodecs(pc, true, preferredCodec);
      }

      if (isOfferer) {
        const offer = await pc.createOffer({ offerToReceiveAudio: false, offerToReceiveVideo: false });
        await pc.setLocalDescription(offer);
        wsRef.current?.send(JSON.stringify({
          type: "OFFER",
          streamId,
          targetClientId: peerId,
          sdp: pc.localDescription
        }));
      }
      return pc;
    }

    async function start() {
      rtcConfigRef.current = await fetchIceServers();
      if (cancelled) return;
      let whipPc = null;
      if (isHost) {
        try {
          const { stream: mediaStream, hasVideo } = await acquireLocalMedia();
          if (cancelled) {
            mediaStream.getTracks().forEach((t) => t.stop());
            return;
          }
          localStreamRef.current = mediaStream;
          if (!hasVideo) {
            setCameraError("Camera unavailable — broadcasting audio only.");
          }
          if (videoRef.current) {
            videoRef.current.srcObject = mediaStream;
            videoRef.current.muted = true;
            tryPlayVideo(videoRef.current);
          }
          setConnStatus("BROADCASTING");

          // If backend reports a live MediaMTX WHIP endpoint, publish directly via WHIP too
          try {
            const detail = await api.getLiveStream(streamId);
            const whipUrl = detail?.stream?.whip_url;
            if (whipUrl && detail?.streaming_status?.webrtc_whip_whep_available) {
              whipPc = new RTCPeerConnection(rtcConfigRef.current);
              peers.set("__mediamtx_whip__", whipPc);
              mediaStream.getTracks().forEach((track) => whipPc.addTrack(track, mediaStream));
              preferCompatibleVideoCodecs(whipPc, true, codecModeRef.current);
              const offer = await whipPc.createOffer();
              await whipPc.setLocalDescription(offer);
              const whipRes = await fetch(whipUrl, {
                method: "POST",
                headers: { "Content-Type": "application/sdp" },
                body: whipPc.localDescription.sdp
              });
              if (whipRes.ok) {
                const answerSdp = await whipRes.text();
                await whipPc.setRemoteDescription({ type: "answer", sdp: answerSdp });
              } else {
                whipPc.close();
                peers.delete("__mediamtx_whip__");
              }
            }
          } catch (whipErr) {
            if (whipPc) {
              whipPc.close();
              peers.delete("__mediamtx_whip__");
            }
            console.warn("MediaMTX WHIP publish skipped/unavailable:", whipErr?.message || whipErr);
          }
        } catch (err) {
          setCameraError(`Camera/Mic unavailable (${err.message}). Use HTTPS or localhost to broadcast.`);
          setConnStatus("Preview Only");
        }
      }

      if (cancelled) return;
      function connectWs() {
        if (cancelled) return;
        const ws = new WebSocket(getLiveWsUrl());
        wsRef.current = ws;

        ws.onopen = () => {
          if (cancelled) {
            ws.close();
            return;
          }
          ws.send(JSON.stringify({
            type: "JOIN_STREAM",
            streamId,
            role: isHost ? "HOST" : "VIEWER",
            godname: currentGod?.godname || hostGod?.godname || "God",
            preferredCodec: codecModeRef.current
          }));
        };

        ws.onmessage = async (event) => {
          if (cancelled) return;
          let data;
          try {
            data = JSON.parse(event.data);
          } catch {
            return;
          }

          try {
            if (data.type === "FRAME_MODE_DEMAND" && isHost) {
              if (data.active) startHostFramePump();
              else stopHostFramePump();
              return;
            }
            if (data.type === "ROOM_STATE") {
              setViewerCount(Number(data.viewerCount || 0));
              if (isHost && Array.isArray(data.viewerIds)) {
                const vcMap = data.viewerCodecs || {};
                for (const vid of data.viewerIds) await createPeer(vid, true, vcMap[vid] || codecModeRef.current);
              } else if (!isHost && !data.hostClientId) {
                setConnStatus("Waiting for Host…");
              }
            } else if (data.type === "VIEWER_JOINED" && isHost) {
              setViewerCount(Number(data.viewerCount || 0));
              const pref = ["vp8", "h264", "vp9", "auto"].includes(data.preferredCodec) ? data.preferredCodec : codecModeRef.current;
              await createPeer(data.clientId, true, pref);
            } else if (data.type === "VIEWER_LEFT") {
              const pc = peers.get(data.clientId);
              if (pc) {
                pc.close();
                peers.delete(data.clientId);
              }
              pendingIce.delete(data.clientId);
              setViewerCount(Number(data.viewerCount || 0));
            } else if (data.type === "OFFER" && !isHost) {
              const pc = await createPeer(data.fromClientId, false, codecModeRef.current);
              await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
              preferCompatibleVideoCodecs(pc, false, codecModeRef.current);
              await flushIce(data.fromClientId, pc);
              const answer = await pc.createAnswer();
              await pc.setLocalDescription(answer);
              ws.send(JSON.stringify({ type: "ANSWER", streamId, targetClientId: data.fromClientId, sdp: pc.localDescription }));
            } else if (data.type === "REQUEST_OFFER" && isHost && data.fromClientId) {
              const pref = ["vp8", "h264", "vp9", "auto"].includes(data.preferredCodec) ? data.preferredCodec : codecModeRef.current;
              await createPeer(data.fromClientId, true, pref);
            } else if (data.type === "ANSWER" && isHost) {
              const pc = peers.get(data.fromClientId);
              if (pc) {
                await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
                await flushIce(data.fromClientId, pc);
              }
            } else if (data.type === "ICE") {
              const pc = peers.get(data.fromClientId);
              if (pc && data.candidate) {
                if (!pc.remoteDescription) {
                  const list = pendingIce.get(data.fromClientId) || [];
                  list.push(data.candidate);
                  pendingIce.set(data.fromClientId, list);
                } else {
                  try { await pc.addIceCandidate(new RTCIceCandidate(data.candidate)); } catch (err) { console.warn("ICE error:", err); }
                }
              } else if (!pc && data.candidate && data.fromClientId) {
                const list = pendingIce.get(data.fromClientId) || [];
                list.push(data.candidate);
                pendingIce.set(data.fromClientId, list);
              }
            } else if (data.type === "CHAT") {
              setMessages((prev) => [...prev, { id: data.id || Date.now(), user: data.user, text: data.text }]);
            } else if (data.type === "INTERACT" && data.action === "LIKE") {
              setLikes((l) => (typeof data.likes_count === "number" ? data.likes_count : l + 1));
            } else if (data.type === "INTERACT" && data.action === "GIFT") {
              if (typeof data.likes_count === "number") setLikes(data.likes_count);
              setMessages((prev) => [...prev, { id: Date.now(), user: "✨ Blessing", text: `${data.sender || "A God"} gifted ${data.amount} DP (+${data.recipient_credit || data.amount * 10} DP)!` }]);
            } else if (data.type === "STREAM_ENDED" && !isHost) {
              cancelled = true;
              setConnStatus("Stream Ended");
              setOverlayMsg("Host disconnected — broadcast ended.");
              notify("The host ended this live broadcast.");
            }
          } catch (err) {
            lastErrRef.current = err?.message || String(err);
            console.warn("Live signaling error:", err);
          }
        };

        ws.onerror = () => setConnStatus("Signaling offline");
        ws.onclose = () => {
          stopHostFramePump();
          if (cancelled) return;
          setConnStatus("Reconnecting…");
          if (reconnectTimer) clearTimeout(reconnectTimer);
          reconnectTimer = setTimeout(connectWs, 2500);
        };
      }

      connectWs();
    }

    start();

    return () => {
      cancelled = true;
      if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null; }
      stopHostFramePump();
      clearInterval(statsTimer);
      pendingIce.clear();
      peers.forEach((pc) => pc.close());
      peers.clear();
      remoteStreamRef.current = null;
      if (wsRef.current) {
        if (isHost && wsRef.current.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: "END_STREAM", streamId }));
        }
        wsRef.current.close();
      }
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
        localStreamRef.current = null;
      }
    };
  }, [streamId, isHost]);

  // Host heartbeat (15s) + reliable tab-close/unload cleanup so stale LIVE rows never persist
  useEffect(() => {
    if (!streamId || !isHost) return undefined;
    api.heartbeatLiveStream(streamId, "LIVE").catch(() => {});
    const hb = setInterval(() => {
      api.heartbeatLiveStream(streamId, "LIVE").catch(() => {});
    }, 15_000);
    const sendEndBeacon = () => {
      try {
        const blob = new Blob([JSON.stringify({ reason: "PAGE_UNLOAD" })], { type: "application/json" });
        navigator.sendBeacon?.(`${getApiOrigin()}/api/live/${streamId}/end`, blob);
      } catch {}
    };
    window.addEventListener("pagehide", sendEndBeacon);
    window.addEventListener("beforeunload", sendEndBeacon);
    return () => {
      clearInterval(hb);
      window.removeEventListener("pagehide", sendEndBeacon);
      window.removeEventListener("beforeunload", sendEndBeacon);
      api.endLiveStream(streamId).catch(() => {});
    };
  }, [streamId, isHost]);

  // Re-attach active MediaStream whenever PiP mode remounts the <video> element
  useEffect(() => {
    const el = videoRef.current;
    const stream = isHost ? localStreamRef.current : remoteStreamRef.current;
    if (!el || !stream) return;
    if (el.srcObject !== stream) {
      el.srcObject = stream;
    }
    el.muted = isHost || viewerMuted;
    el.playsInline = true;
    el.setAttribute("webkit-playsinline", "true");
    el.play().catch(() => {});
  }, [isPiP, isHost, viewerMuted]);

  const cycleCodec = () => {
    const order = ["vp8", "h264", "vp9", "auto"];
    const next = order[(order.indexOf(codecMode) + 1) % order.length];
    setCodecMode(next);
    codecModeRef.current = next;
    notify(`Switching video codec preference to ${next.toUpperCase()}…`);
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      if (!isHost) {
        wsRef.current.send(JSON.stringify({ type: "REQUEST_OFFER", streamId, preferredCodec: next }));
      }
    }
  };

  const handleTapPlay = () => {
    const el = videoRef.current;
    if (!el) return;
    el.muted = isHost ? true : false;
    setViewerMuted(el.muted);
    el.play().then(() => {
      setVideoPaused(false);
      if (el.videoWidth > 0) setOverlayMsg("");
    }).catch(() => {
      el.muted = true;
      setViewerMuted(true);
      el.play().catch(() => {});
    });
  };

  const handleClose = async () => {
    if (isHost && streamId) {
      await api.endLiveStream(streamId).catch(() => {});
    }
    onClose();
  };

  const toggleCamera = () => {
    if (!localStreamRef.current) return;
    const next = !camActive;
    localStreamRef.current.getVideoTracks().forEach((t) => { t.enabled = next; });
    setCamActive(next);
  };

  const switchCameraTrack = async () => {
    if (!isHost || switchingCamera) return;
    setSwitchingCamera(true);
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const videoInputs = devices.filter((d) => d.kind === "videoinput");
      setAvailableCameras(videoInputs.length);
      if (videoInputs.length < 2) {
        notify("Only 1 camera device detected on this browser.");
        return;
      }
      const currentTrack = localStreamRef.current?.getVideoTracks()[0];
      const currentId = currentTrack?.getSettings()?.deviceId;
      const currentIdx = videoInputs.findIndex((d) => d.deviceId === currentId);
      const nextIdx = (currentIdx + 1) % videoInputs.length;
      const nextDevice = videoInputs[nextIdx];

      const newStream = await navigator.mediaDevices.getUserMedia({
        video: { deviceId: { exact: nextDevice.deviceId } },
        audio: false
      });
      const newVideoTrack = newStream.getVideoTracks()[0];
      if (!newVideoTrack) return;

      const facing = newVideoTrack.getSettings()?.facingMode;
      const shouldMirror = facing === "user" || (!facing && /front|user/i.test(nextDevice.label || ""));
      setCameraMirror(shouldMirror);

      if (localStreamRef.current) {
        newVideoTrack.enabled = camActive;
        const oldTrack = localStreamRef.current.getVideoTracks()[0];
        if (oldTrack) {
          localStreamRef.current.removeTrack(oldTrack);
          oldTrack.stop();
        }
        localStreamRef.current.addTrack(newVideoTrack);
      }

      if (videoRef.current) {
        videoRef.current.srcObject = localStreamRef.current;
        videoRef.current.play().catch(() => {});
      }

      for (const pc of peersRef.current.values()) {
        const sender = pc.getSenders().find((s) => s.track && s.track.kind === "video");
        if (sender) {
          await sender.replaceTrack(newVideoTrack);
        }
      }

      notify(`Switched camera to ${nextDevice.label || `Camera ${nextIdx + 1}`}`);
    } catch (err) {
      console.error("switchCameraTrack failed:", err);
      notify(`Could not switch camera: ${err?.message || "Device unavailable"}`);
    } finally {
      setSwitchingCamera(false);
    }
  };

  const toggleMic = () => {
    if (!localStreamRef.current) return;
    const next = !micActive;
    localStreamRef.current.getAudioTracks().forEach((t) => { t.enabled = next; });
    setMicActive(next);
  };

  const handleFollowHost = async () => {
    const targetId = hostGod?.god_id;
    if (!targetId || targetId === currentGod?.god_id) return;
    try {
      await api.followAngel(targetId);
      setFollowed(true);
      notify(`Following @${hostGod.godname} as an Angel!`);
    } catch (err) {
      if (String(err.message || "").toLowerCase().includes("already")) setFollowed(true);
      else notify(err.message);
    }
  };

  const handleSendChat = async (e) => {
    e.preventDefault();
    if (!inputText.trim()) return;
    const txt = inputText.trim();
    const authorName = currentGod?.godname || hostGod?.godname || "You";
    setInputText("");
    try {
      if (streamId) await api.addLiveComment(streamId, txt);
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: "CHAT", streamId, user: authorName, text: txt }));
      }
      setMessages((prev) => [...prev, { id: Date.now(), user: authorName, text: txt }]);
    } catch (err) {
      notify(err.message);
    }
  };

  const handleSendGift = async (amount = 10) => {
    setShowGiftTray(false);
    if (!streamId) {
      notify("No active live stream.");
      return;
    }
    try {
      const res = await api.interactLiveStream(streamId, { action: "GIFT", amount });
      const nextLikes = res.likes_count ?? (likes + amount * 10);
      setLikes(nextLikes);
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({
          type: "INTERACT",
          streamId,
          action: "GIFT",
          amount,
          sender: currentGod?.godname || "God",
          recipient_credit: res.recipient_credit ?? amount * 10,
          likes_count: nextLikes
        }));
      }
      notify(`Sent ${amount} DP gift! Host received +${res.recipient_credit ?? amount * 10} DP.`);
    } catch (err) {
      notify(err.message || "Gift failed.");
    }
  };

  const handleLike = async () => {
    try {
      const res = streamId ? await api.interactLiveStream(streamId, { action: "LIKE" }) : null;
      const nextLikes = res?.likes_count ?? (likes + 1);
      setLikes(nextLikes);
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: "INTERACT", streamId, action: "LIKE", likes_count: nextLikes }));
      }
    } catch {
      setLikes((l) => l + 1);
    }
  };

  if (isPiP) {
    return (
      <div style={{ position: "fixed", bottom: "5rem", right: "1.25rem", width: 220, height: 320, background: "#000", borderRadius: 16, border: "2px solid var(--crimson)", zIndex: 2500, overflow: "hidden", boxShadow: "0 12px 30px rgba(0,0,0,0.7)" }}>
        <video ref={videoRef} autoPlay playsInline muted={isHost || viewerMuted} style={{ width: "100%", height: "100%", objectFit: fitCover ? "cover" : "contain", background: "#000", transform: isHost && cameraMirror ? "scaleX(-1)" : "none" }} />
        <div style={{ position: "absolute", top: 8, right: 8, display: "flex", gap: 4 }}>
          <button className="btn btn-primary btn-pill" onClick={() => setIsPiP(false)} style={{ padding: "0.2rem 0.5rem", fontSize: "0.7rem" }}>Expand</button>
          <button className="btn btn-ghost" onClick={handleClose} style={{ color: "#fff", padding: "0.2rem" }}><X size={16} /></button>
        </div>
      </div>
    );
  }

  return (
    <div style={{ position: "fixed", inset: 0, width: "100vw", height: "100dvh", zIndex: 9999, background: "#000", display: "flex", flexDirection: "column", overflow: "hidden" }}>
      {/* Top Header (minimal floating pill, focused on Live) */}
      <div style={{ position: "absolute", top: 0, left: 0, right: 0, padding: "0.75rem 0.9rem", display: "flex", justifyContent: "space-between", alignItems: "center", background: "linear-gradient(to bottom, rgba(0,0,0,0.65), transparent)", zIndex: 10 }}>
        <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", background: "rgba(0,0,0,0.42)", padding: "0.25rem 0.7rem 0.25rem 0.25rem", borderRadius: "999px" }}>
          <div style={{ width: 34, height: 34, borderRadius: "999px", background: "linear-gradient(135deg, #fe2c55, #face15)", padding: "2px" }}>
            <div style={{ width: "100%", height: "100%", borderRadius: "999px", background: "#161823", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700, fontSize: "0.85rem", color: "#fff" }}>
              {(hostGod?.godname || "H")[0]}
            </div>
          </div>
          <div>
            <div style={{ fontWeight: 700, color: "#fff", fontSize: "0.85rem", display: "flex", alignItems: "center", gap: "0.4rem", flexWrap: "wrap" }}>
              {hostGod?.godname || "Celestial Host"}
              <span style={{ background: "#fe2c55", color: "#fff", fontSize: "0.6rem", fontWeight: 800, padding: "0.08rem 0.35rem", borderRadius: "4px" }}>{connStatus === "BROADCASTING" ? "LIVE" : connStatus}</span>
              {showDetails && diagText && (
                <span style={{ background: "rgba(0,0,0,0.65)", color: "#20d5ec", fontSize: "0.6rem", fontWeight: 700, padding: "0.08rem 0.35rem", borderRadius: "4px", border: "1px solid rgba(32,213,236,0.35)" }}>
                  {diagText}
                </span>
              )}
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "0.3rem", color: "rgba(255,255,255,0.75)", fontSize: "0.7rem" }}>
              <Users size={11} /> {viewerCount} watching
            </div>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
          <button
            className="btn btn-ghost"
            onClick={() => setFitCover((f) => !f)}
            title="Toggle video fit (default FIT shows full frame)"
            style={{ background: "rgba(0,0,0,0.6)", border: "1px solid rgba(255,255,255,0.25)", color: "#fff", fontSize: "0.64rem", fontWeight: 700, padding: "0.22rem 0.5rem", borderRadius: "999px" }}
          >
            {fitCover ? "FILL" : "FIT"}
          </button>
          {showDetails && (
            <button
              className="btn btn-ghost"
              onClick={cycleCodec}
              title="Switch video codec preference (VP8 / H264 / Auto)"
              style={{ background: "rgba(0,0,0,0.6)", border: "1px solid rgba(32,213,236,0.45)", color: "#20d5ec", fontSize: "0.64rem", fontWeight: 700, padding: "0.22rem 0.5rem", borderRadius: "999px" }}
            >
              {codecMode.toUpperCase()}
            </button>
          )}
          {!isHost && hostGod?.god_id && hostGod.god_id !== currentGod?.god_id && !followed && (
            <button className="btn btn-primary btn-pill" onClick={handleFollowHost} style={{ padding: "0.28rem 0.7rem", fontSize: "0.75rem" }}>
              + Follow
            </button>
          )}
          <button
            className="btn btn-ghost"
            onClick={() => setShowDetails((v) => !v)}
            title="Live options & diagnostics"
            style={{ color: "#fff", background: "rgba(0,0,0,0.42)", borderRadius: "999px", width: 32, height: 32, display: "grid", placeItems: "center", padding: 0 }}
          >
            <MoreHorizontal size={16} />
          </button>
          <button className="btn btn-ghost" onClick={() => setIsPiP(true)} title="Minimize to PiP" style={{ color: "#fff", background: "rgba(0,0,0,0.42)", borderRadius: "999px", width: 32, height: 32, display: "grid", placeItems: "center", padding: 0 }}>
            <Minimize2 size={15} />
          </button>
          <button className="btn btn-ghost" onClick={handleClose} title={isHost ? "End Broadcast" : "Leave Stream"} style={{ color: "#fff", background: "rgba(0,0,0,0.42)", borderRadius: "999px", width: 32, height: 32, display: "grid", placeItems: "center", padding: 0 }}>
            <X size={18} />
          </button>
        </div>
      </div>

      {/* Main Video Stage */}
      <div style={{ flex: 1, minHeight: 0, position: "relative", background: "#050509", overflow: "hidden" }}>
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted={isHost || viewerMuted}
          onLoadedMetadata={() => {
            if (videoRef.current?.videoWidth > 0) setVideoReady(true);
          }}
          onPlaying={() => {
            setVideoPaused(false);
            if (videoRef.current?.videoWidth > 0) {
              setVideoReady(true);
              setOverlayMsg("");
            }
          }}
          style={{ position: "absolute", inset: 0, width: "100%", height: "100%", display: "block", objectFit: fitCover ? "cover" : "contain", background: "#000", transform: isHost && cameraMirror ? "scaleX(-1)" : "none" }}
        />

        {!isHost && (!videoReady || videoPaused) && overlayMsg && (
          <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "0.75rem", padding: "1.5rem", textAlign: "center", zIndex: 5, pointerEvents: "auto" }}>
            <Radio size={36} style={{ color: "#20d5ec" }} />
            <div style={{ color: "#fff", fontSize: "0.9rem", fontWeight: 600, maxWidth: 320, background: "rgba(0,0,0,0.7)", padding: "0.5rem 0.9rem", borderRadius: 12, border: "1px solid rgba(255,255,255,0.16)" }}>
              {overlayMsg}
            </div>
            <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", justifyContent: "center" }}>
              <button className="btn btn-primary btn-pill" onClick={handleTapPlay} style={{ padding: "0.4rem 1rem", fontSize: "0.8rem" }}>
                Tap to Play / Unmute
              </button>
              <button
                className="btn btn-ghost btn-pill"
                onClick={() => {
                  const next = codecMode === "vp8" ? "h264" : "vp8";
                  setCodecMode(next);
                  codecModeRef.current = next;
                  if (wsRef.current?.readyState === WebSocket.OPEN) {
                    wsRef.current.send(JSON.stringify({ type: "REQUEST_OFFER", streamId, preferredCodec: next }));
                  }
                  setOverlayMsg(`Requesting ${next.toUpperCase()} stream…`);
                }}
                style={{ background: "rgba(0,0,0,0.75)", border: "1px solid rgba(32,213,236,0.5)", color: "#20d5ec", padding: "0.4rem 0.9rem", fontSize: "0.8rem" }}
              >
                Switch to {codecMode === "vp8" ? "H264" : "VP8"}
              </button>
            </div>
          </div>
        )}

        {cameraError && (
          <div style={{ position: "absolute", textAlign: "center", color: "rgba(255,255,255,0.75)", padding: "1.5rem", maxWidth: 420 }}>
            <Radio size={44} style={{ margin: "0 auto 0.75rem", color: "#fe2c55" }} />
            <div style={{ fontSize: "0.9rem" }}>{cameraError}</div>
          </div>
        )}

        {/* Chat Overlay */}
        <div style={{ position: "absolute", bottom: "calc(4.75rem + env(safe-area-inset-bottom, 0px))", left: "0.9rem", width: "min(300px, 72vw)", maxHeight: "220px", overflowY: "auto", display: "flex", flexDirection: "column", gap: "0.4rem", zIndex: 10 }}>
          {messages.map((m, idx) => (
            <div key={m.id || idx} style={{ background: "rgba(0,0,0,0.55)", backdropFilter: "blur(8px)", padding: "0.4rem 0.75rem", borderRadius: "10px", fontSize: "0.82rem", color: "#fff", width: "fit-content", border: "1px solid rgba(255,255,255,0.12)" }}>
              <span style={{ color: "#face15", fontWeight: 700, marginRight: "0.4rem" }}>{m.user}:</span>
              {m.text}
            </div>
          ))}
        </div>

        {/* Right Utility Rail (stays well above unified bottom bar) */}
        <div style={{ position: "absolute", bottom: "calc(4.75rem + env(safe-area-inset-bottom, 0px))", right: "0.9rem", display: "flex", flexDirection: "column", alignItems: "center", gap: "0.7rem", zIndex: 10 }}>
          {isHost ? (
            <>
              <button className="btn btn-ghost" onClick={toggleCamera} style={{ background: "rgba(0,0,0,0.6)", borderRadius: "999px", width: 42, height: 42, display: "grid", placeItems: "center", color: camActive ? "#fff" : "#ff4c3a" }} title="Toggle Camera">
                {camActive ? <Video size={18} /> : <VideoOff size={18} />}
              </button>
              <button
                className="btn btn-ghost"
                onClick={switchCameraTrack}
                disabled={switchingCamera}
                style={{ background: "rgba(0,0,0,0.6)", borderRadius: "999px", width: 42, height: 42, display: "grid", placeItems: "center", color: "#fff", opacity: switchingCamera ? 0.6 : 1 }}
                title={availableCameras > 1 ? `Switch Camera (${availableCameras} available)` : "Switch Camera"}
              >
                <SwitchCamera size={18} />
              </button>
              <button className="btn btn-ghost" onClick={toggleMic} style={{ background: "rgba(0,0,0,0.6)", borderRadius: "999px", width: 42, height: 42, display: "grid", placeItems: "center", color: micActive ? "#fff" : "#ff4c3a" }} title="Toggle Microphone">
                {micActive ? <Mic size={18} /> : <MicOff size={18} />}
              </button>
              <button className="btn btn-ghost" onClick={handleOpenObs} style={{ background: "rgba(0,0,0,0.6)", borderRadius: "999px", width: 42, height: 42, display: "grid", placeItems: "center", color: "var(--cyan)" }} title="OBS Studio / RTMP Settings">
                <Radio size={18} />
              </button>
            </>
          ) : (
            <button
              className="btn btn-ghost"
              onClick={() => {
                const next = !viewerMuted;
                setViewerMuted(next);
                if (videoRef.current) {
                  videoRef.current.muted = next;
                  videoRef.current.play().catch(() => {});
                }
              }}
              style={{ background: "rgba(0,0,0,0.6)", borderRadius: "999px", width: 42, height: 42, display: "grid", placeItems: "center", color: "#fff" }}
              title={viewerMuted ? "Unmute" : "Mute"}
            >
              {viewerMuted ? <VolumeX size={18} /> : <Volume2 size={18} />}
            </button>
          )}
        </div>
      </div>

      {/* Gift Tray */}
      {showGiftTray && (
        <div style={{ position: "absolute", bottom: "4.5rem", left: 0, right: 0, background: "#161823", borderTop: "2px solid var(--gold)", padding: "1.25rem", zIndex: 100, borderTopLeftRadius: 18, borderTopRightRadius: 18 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.85rem" }}>
            <strong style={{ color: "var(--gold)" }}>Celestial Gift Tray (10:100 DP)</strong>
            <button className="btn" onClick={() => setShowGiftTray(false)}>Close</button>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "0.6rem" }}>
            {[10, 25, 50, 100].map((amt) => (
              <button key={amt} className="btn btn-primary" onClick={() => handleSendGift(amt)} style={{ background: "var(--bg-elevated)", border: "1px solid var(--border-glow)", padding: "0.75rem", textAlign: "center" }}>
                <div style={{ fontWeight: 700, color: "var(--gold)" }}>{amt} DP</div>
                <div style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>+{amt * 10} DP</div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* OBS Modal */}
      {showObsModal && obsData && (
        <div className="modal-backdrop" onClick={() => setShowObsModal(false)}>
          <div className="card modal-card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 460 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.85rem" }}>
              <strong style={{ color: "var(--cyan)" }}>OBS Studio / RTMP Settings</strong>
              <button className="btn" onClick={() => setShowObsModal(false)}><X size={16} /></button>
            </div>
            <p style={{ fontSize: "0.84rem", color: "var(--text-secondary)", margin: "0 0 1rem" }}>{obsData.instructions}</p>
            <label className="label">RTMP Server URL</label>
            <div style={{ display: "flex", gap: "0.5rem", marginBottom: "0.85rem" }}>
              <input className="input" readOnly value={obsData.rtmp_server_url} style={{ marginTop: 0 }} />
              <button className="btn btn-primary" onClick={() => { navigator.clipboard.writeText(obsData.rtmp_server_url); notify("Copied RTMP URL!"); }}>Copy</button>
            </div>
            <label className="label">Stream Key</label>
            <div style={{ display: "flex", gap: "0.5rem", marginBottom: "1rem" }}>
              <input className="input" type="password" readOnly value={obsData.stream_key} style={{ marginTop: 0 }} />
              <button className="btn btn-primary" onClick={() => { navigator.clipboard.writeText(obsData.stream_key); notify("Copied Stream Key!"); }}>Copy</button>
            </div>
            <button className="btn btn-primary" onClick={() => setShowObsModal(false)} style={{ width: "100%" }}>Done</button>
          </div>
        </div>
      )}

      {/* Unified Non-Overlapping Bottom Bar */}
      <div style={{ position: "absolute", bottom: 0, left: 0, right: 0, padding: "0.65rem 0.9rem max(0.75rem, env(safe-area-inset-bottom, 0px))", background: "linear-gradient(to top, rgba(0,0,0,0.72), transparent)", display: "flex", alignItems: "center", gap: "0.5rem", zIndex: 10 }}>
        <form onSubmit={handleSendChat} style={{ flex: 1, minWidth: 0, display: "flex", alignItems: "center", gap: "0.4rem" }}>
          <input
            className="input"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder="Say hi..."
            style={{ flex: 1, minWidth: 0, height: 40, padding: "0 0.85rem", background: "rgba(0,0,0,0.48)", backdropFilter: "blur(8px)", borderColor: "rgba(255,255,255,0.22)", borderRadius: "999px", marginTop: 0, color: "#fff", fontSize: "0.85rem" }}
          />
          <button className="btn btn-primary btn-pill" type="submit" style={{ background: "#fe2c55", width: 38, height: 38, padding: 0, display: "grid", placeItems: "center", flexShrink: 0 }} title="Send">
            <Send size={15} />
          </button>
        </form>
        <button className="btn btn-ghost" onClick={handleLike} style={{ background: "rgba(0,0,0,0.55)", borderRadius: "999px", width: 42, height: 42, padding: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", color: "#fe2c55", flexShrink: 0 }} title="Like">
          <Heart size={18} fill="#fe2c55" />
          <span style={{ fontSize: "0.58rem", color: "#fff", fontWeight: 700, lineHeight: 1 }}>{likes}</span>
        </button>
        {!isHost && (
          <button className="btn btn-ghost" onClick={() => setShowGiftTray(!showGiftTray)} style={{ background: "rgba(0,0,0,0.55)", borderRadius: "999px", width: 42, height: 42, padding: 0, display: "grid", placeItems: "center", color: "#face15", flexShrink: 0 }} title="Send 10:100 DP Gift">
            <Gift size={20} />
          </button>
        )}
      </div>
    </div>
  );
}
