import { getApiOrigin, getToken } from "../api";

/**
 * Singleton authenticated WebSocket client for /ws/calls:
 * - Online presence updates
 * - Real-time Whisper message/edit/delete/react/read/typing pushes
 * - Private 1-to-1 WebRTC video/audio call signaling
 */
class CallSignalingClient {
  constructor() {
    this.ws = null;
    this.listeners = new Set();
    this.onlineGodIds = new Set();
    this.liveGodMap = {}; // godId -> streamId
    this.connected = false;
    this.shouldReconnect = false;
    this.reconnectTimer = null;
    this.pingTimer = null;
    this.lastToken = null;
  }

  getWsUrl() {
    try {
      const u = new URL(getApiOrigin());
      const proto = u.protocol === "https:" ? "wss:" : "ws:";
      const tok = getToken();
      const qs = tok ? `?token=${encodeURIComponent(tok)}` : "";
      return `${proto}//${u.host}/ws/calls${qs}`;
    } catch {
      const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
      const tok = getToken();
      const qs = tok ? `?token=${encodeURIComponent(tok)}` : "";
      return `${proto}//${window.location.host}/ws/calls${qs}`;
    }
  }

  connect() {
    this.shouldReconnect = true;
    const tok = getToken();
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      if (this.lastToken === tok) return;
      this.disconnect(true);
    }
    this.lastToken = tok;

    try {
      const ws = new WebSocket(this.getWsUrl());
      this.ws = ws;

      ws.onopen = () => {
        this.connected = true;
        this.emit({ type: "_WS_STATUS", connected: true });
        if (this.pingTimer) clearInterval(this.pingTimer);
        this.pingTimer = setInterval(() => {
          this.send({ type: "PING" });
        }, 25_000);
      };

      ws.onmessage = (evt) => {
        let data;
        try {
          data = JSON.parse(evt.data);
        } catch {
          return;
        }
        if (data.type === "CALL_WS_READY") {
          if (Array.isArray(data.onlineGodIds)) {
            this.onlineGodIds = new Set(data.onlineGodIds.map(String));
          }
          if (data.liveGodMap && typeof data.liveGodMap === "object") {
            this.liveGodMap = { ...data.liveGodMap };
          }
        } else if (data.type === "PRESENCE_UPDATE" && data.godId) {
          if (data.is_online) this.onlineGodIds.add(String(data.godId));
          else this.onlineGodIds.delete(String(data.godId));
        } else if (data.type === "LIVE_STATUS_CHANGE" && data.godId) {
          const gid = String(data.godId);
          if (data.live_status === "LIVE" && data.active_stream_id) {
            this.liveGodMap = { ...this.liveGodMap, [gid]: String(data.active_stream_id) };
          } else {
            const next = { ...this.liveGodMap };
            delete next[gid];
            this.liveGodMap = next;
          }
        }
        this.emit(data);
      };

      ws.onclose = () => {
        this.connected = false;
        if (this.pingTimer) {
          clearInterval(this.pingTimer);
          this.pingTimer = null;
        }
        this.emit({ type: "_WS_STATUS", connected: false });
        if (this.shouldReconnect) {
          if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
          this.reconnectTimer = setTimeout(() => this.connect(), 3000);
        }
      };

      ws.onerror = () => {
        // close event will handle reconnect
      };
    } catch {
      if (this.shouldReconnect) {
        if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
        this.reconnectTimer = setTimeout(() => this.connect(), 4000);
      }
    }
  }

  disconnect(keepReconnect = false) {
    if (!keepReconnect) this.shouldReconnect = false;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    if (this.ws) {
      try { this.ws.close(); } catch {}
      this.ws = null;
    }
    this.connected = false;
    if (!keepReconnect) {
      this.onlineGodIds.clear();
      this.liveGodMap = {};
    }
  }

  send(payload) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
      return true;
    }
    return false;
  }

  isOnline(godId) {
    return Boolean(godId && this.onlineGodIds.has(String(godId)));
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit(data) {
    for (const fn of this.listeners) {
      try { fn(data); } catch {}
    }
  }
}

export const callClient = new CallSignalingClient();
