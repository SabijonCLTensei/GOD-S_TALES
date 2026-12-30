const API_ORIGIN_KEY = "gods_tales_api_origin";
const TOKEN_KEY = "gods_tales_jwt";
const PRODUCTION_WEB_HOSTS = new Set(["godstales.dpdns.org", "www.godstales.dpdns.org"]);
let inMemoryToken = null;

try {
  localStorage.removeItem(TOKEN_KEY);
} catch (_) {}

function isPrivateOrLocalHost(hostname) {
  const h = String(hostname || "").toLowerCase();
  if (h === "localhost" || h === "127.0.0.1" || h === "10.0.2.2" || h === "::1") return true;
  if (/^192\.168\.\d{1,3}\.\d{1,3}$/.test(h)) return true;
  if (/^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(h)) return true;
  if (/^172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}$/.test(h)) return true;
  return false;
}

export function normalizeApiOrigin(raw) {
  const trimmed = String(raw || "").trim();
  if (!trimmed) throw new Error("Enter a server URL (e.g. https://unto-membership-accompanying-flip.trycloudflare.com).");
  if (/\s/.test(trimmed)) throw new Error("Server URL cannot contain spaces.");

  let candidate = trimmed;
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(candidate)) {
    const bareHost = candidate.split("/")[0].split(":")[0];
    const scheme = isPrivateOrLocalHost(bareHost) ? "http://" : "https://";
    candidate = `${scheme}${candidate}`;
  }

  let parsed;
  try {
    parsed = new URL(candidate);
  } catch {
    throw new Error("Invalid server URL format.");
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Only http:// and https:// URLs are supported.");
  }
  if (!parsed.hostname) {
    throw new Error("Server URL is missing a hostname.");
  }

  let origin = parsed.origin;
  let pathname = parsed.pathname.replace(/\/+$/, "").replace(/\/api$/i, "");
  // Keep optional subpath prefix if user mounted API under a subfolder
  return pathname && pathname !== "/" ? `${origin}${pathname}` : origin;
}

export function getDefaultApiOrigin() {
  const envUrl = import.meta.env.VITE_API_URL;
  if (envUrl) {
    try {
      return normalizeApiOrigin(envUrl);
    } catch {
      // ignore invalid env value
    }
  }
  if (typeof window !== "undefined" && window.location?.origin) {
    if (PRODUCTION_WEB_HOSTS.has(window.location.hostname.toLowerCase())) {
      return "https://api.godstales.dpdns.org";
    }
    return window.location.origin;
  }
  return "http://localhost:4000";
}

export function getCustomApiOrigin() {
  try {
    const saved = localStorage.getItem(API_ORIGIN_KEY);
    if (!saved) return "";
    return normalizeApiOrigin(saved);
  } catch {
    return "";
  }
}

export function isCustomApiOrigin() {
  return Boolean(getCustomApiOrigin());
}

export function getApiOrigin() {
  return getCustomApiOrigin() || getDefaultApiOrigin();
}

export function getApiBase() {
  return `${getApiOrigin()}/api`;
}

export function setApiOrigin(raw) {
  const normalized = normalizeApiOrigin(raw);
  localStorage.setItem(API_ORIGIN_KEY, normalized);
  return normalized;
}

export function resetApiOrigin() {
  localStorage.removeItem(API_ORIGIN_KEY);
  return getDefaultApiOrigin();
}

export async function testApiOrigin(raw) {
  let normalized;
  try {
    normalized = normalizeApiOrigin(raw);
  } catch (err) {
    return { ok: false, origin: "", error: err.message || "Invalid URL" };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  const started = performance.now();
  try {
    const res = await fetch(`${normalized}/api/health`, {
      method: "GET",
      signal: controller.signal
    });
    const latencyMs = Math.round(performance.now() - started);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        ok: false,
        origin: normalized,
        latencyMs,
        error: data.error || `Server responded HTTP ${res.status}`
      };
    }
    return {
      ok: true,
      origin: normalized,
      latencyMs,
      mode: data.mode || "ONLINE",
      version: data.version || "",
      status: data.status || "ONLINE"
    };
  } catch (err) {
    const msg = err?.name === "AbortError"
      ? "Timed out after 5s — server unreachable."
      : (err?.message || "Network error — check URL, Wi-Fi, or CORS.");
    return { ok: false, origin: normalized, error: msg };
  } finally {
    clearTimeout(timer);
  }
}

export function resolveMediaUrl(url) {
  if (!url) return "";
  if (url.startsWith("/api/")) return `${getApiOrigin()}${url}`;
  return url;
}

export function uploadMediaFile(file, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${getApiBase()}/media/upload`);
    const token = getToken();
    if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    xhr.setRequestHeader("Content-Type", file.type || "application/octet-stream");
    xhr.setRequestHeader("X-Filename", file.name || "upload.bin");

    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable && typeof onProgress === "function") {
        onProgress(Math.round((evt.loaded / evt.total) * 100));
      }
    };

    xhr.onload = () => {
      let data = {};
      try {
        data = JSON.parse(xhr.responseText || "{}");
      } catch {}
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(data);
      } else {
        reject(new Error(data.error || `Upload failed (${xhr.status})`));
      }
    };
    xhr.onerror = () => reject(new Error("Network error during file upload."));
    xhr.send(file);
  });
}

export function getToken() {
  return inMemoryToken;
}

export function setToken(token) {
  inMemoryToken = token || null;
  try {
    localStorage.removeItem(TOKEN_KEY);
  } catch (_) {}
}

async function request(path, options = {}) {
  const token = getToken();
  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {})
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${getApiBase()}${path}`, {
    credentials: "include",
    ...options,
    headers
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const error = new Error(data.error || `Request failed (${res.status})`);
    error.status = res.status;
    throw error;
  }
  return data;
}

export const api = {
  health: () => request("/health"),

  // Auth
  register: (payload) => request("/auth/register", { method: "POST", body: JSON.stringify({ platform: "WEB", ...payload }) }),
  login: (payload) => request("/auth/login", { method: "POST", body: JSON.stringify({ platform: "WEB", ...payload }) }),
  logout: () => request("/auth/logout", { method: "POST" }),
  getSessions: () => request("/auth/sessions"),
  revokeSession: (sessionId) => request(`/auth/sessions/${sessionId}`, { method: "DELETE" }),
  deleteAccount: (confirmation) => request("/auth/account", { method: "DELETE", body: JSON.stringify({ confirmation }) }),
  me: () => request("/auth/me"),

  // Domain & Profile
  getDashboard: () => request("/domain/dashboard"),
  renameDomain: (payload) => request("/domain/rename", { method: "PATCH", body: JSON.stringify(payload) }),
  updateProfile: (payload) => request("/domain/profile", { method: "PATCH", body: JSON.stringify(payload) }),

  // Concepts
  getConcepts: () => request("/concepts"),
  combineConcepts: (payload) => request("/concepts/combine", { method: "POST", body: JSON.stringify(payload) }),
  proposeConcept: (payload) => request("/concepts/propose", { method: "POST", body: JSON.stringify(payload) }),

  // Social & Delegation
  getSocialOverview: () => request("/social/overview"),
  requestNeighbor: (target_god_id) => request("/social/neighbors/request", { method: "POST", body: JSON.stringify({ target_god_id }) }),
  respondNeighbor: (id, action) => request(`/social/neighbors/${id}/respond`, { method: "POST", body: JSON.stringify({ action }) }),
  removeNeighbor: (godId) => request(`/social/neighbors/${godId}`, { method: "DELETE" }),
  blockGod: (target_god_id) => request("/social/block", { method: "POST", body: JSON.stringify({ target_god_id }) }),
  unblockGod: (godId) => request(`/social/block/${godId}`, { method: "DELETE" }),
  followAngel: (target_god_id) => request("/social/angels/follow", { method: "POST", body: JSON.stringify({ target_god_id }) }),
  unfollowAngel: (target_god_id) => request("/social/angels/unfollow", { method: "POST", body: JSON.stringify({ target_god_id }) }),
  delegateTask: (payload) => request("/social/angels/delegate", { method: "POST", body: JSON.stringify(payload) }),
  updateTask: (taskId, payload) => request(`/social/angels/tasks/${taskId}/complete`, { method: "POST", body: JSON.stringify(payload) }),

  // Divine Power & 10:100 Gift
  getDpLedger: () => request("/dp/ledger"),
  sendGift10x: (payload) => request("/dp/gift", { method: "POST", body: JSON.stringify(payload) }),

  // Worlds & Avatars
  listWorlds: (params = {}) => {
    const qs = new URLSearchParams();
    if (params.q) qs.set("q", params.q);
    if (params.category) qs.set("category", params.category);
    if (params.template) qs.set("template", params.template);
    const tail = qs.toString() ? `?${qs.toString()}` : "";
    return request(`/worlds${tail}`);
  },
  createWorld: (payload) => request("/worlds", { method: "POST", body: JSON.stringify(payload) }),
  getWorld: (worldId) => request(`/worlds/${worldId}`),
  updateWorld: (worldId, payload) => request(`/worlds/${worldId}`, { method: "PATCH", body: JSON.stringify(payload) }),
  leaveWorld: (worldId) => request(`/worlds/${worldId}/leave`, { method: "POST" }),
  getWorldBans: (worldId) => request(`/worlds/${worldId}/bans`),
  banFromWorld: (worldId, payload) => request(`/worlds/${worldId}/ban`, { method: "POST", body: JSON.stringify(payload) }),
  unbanFromWorld: (worldId, godId) => request(`/worlds/${worldId}/ban/${godId}`, { method: "DELETE" }),
  createWorldChannel: (worldId, payload) => request(`/worlds/${worldId}/channels`, { method: "POST", body: JSON.stringify(payload) }),
  updateWorldRole: (worldId, roleId, payload) => request(`/worlds/${worldId}/roles/${roleId}`, { method: "PATCH", body: JSON.stringify(payload) }),
  deleteWorldRole: (worldId, roleId) => request(`/worlds/${worldId}/roles/${roleId}`, { method: "DELETE" }),
  pinConvoMessage: (worldId, messageId, payload) => request(`/worlds/${worldId}/convo/${messageId}/pin`, { method: "PATCH", body: JSON.stringify(payload) }),
  deleteConvoMessage: (worldId, messageId) => request(`/worlds/${worldId}/convo/${messageId}`, { method: "DELETE" }),
  pinTale: (worldId, taleId, is_pinned) => request(`/worlds/${worldId}/tales/${taleId}/pin`, { method: "PATCH", body: JSON.stringify({ is_pinned }) }),
  deleteTale: (worldId, taleId) => request(`/worlds/${worldId}/tales/${taleId}`, { method: "DELETE" }),
  deleteMedia: (worldId, mediaId) => request(`/worlds/${worldId}/media/${mediaId}`, { method: "DELETE" }),
  addWorldRule: (worldId, payload) => request(`/worlds/${worldId}/rules`, { method: "POST", body: JSON.stringify(payload) }),
  deleteWorldRule: (worldId, ruleId) => request(`/worlds/${worldId}/rules/${ruleId}`, { method: "DELETE" }),
  createWorldRole: (worldId, payload) => request(`/worlds/${worldId}/roles`, { method: "POST", body: JSON.stringify(payload) }),
  reviewEntryRequest: (worldId, requestId, payload) => request(`/worlds/${worldId}/requests/${requestId}/review`, { method: "POST", body: JSON.stringify(payload) }),
  promoteMember: (worldId, avatarId, role_id) => request(`/worlds/${worldId}/members/${avatarId}/promote`, { method: "POST", body: JSON.stringify({ role_id }) }),
  setMemberStatus: (worldId, avatarId, status) => request(`/worlds/${worldId}/members/${avatarId}/status`, { method: "POST", body: JSON.stringify({ status }) }),
  sendInvitation: (worldId, payload) => request(`/worlds/${worldId}/invitations`, { method: "POST", body: JSON.stringify(payload) }),
  respondInvitation: (worldId, invitationId, payload) => request(`/worlds/${worldId}/invitations/${invitationId}/respond`, { method: "POST", body: JSON.stringify(payload) }),

  createAvatar: (payload) => request("/avatars", { method: "POST", body: JSON.stringify(payload) }),
  revealAvatar: (avatarId) => request(`/avatars/${avatarId}/reveal`, { method: "POST" }),
  getAvatarHistory: (avatarId) => request(`/avatars/${avatarId}/history`),

  // Tales, Media & Convo
  getTales: (worldId) => request(`/worlds/${worldId}/tales`),
  createTale: (worldId, payload) => request(`/worlds/${worldId}/tales`, { method: "POST", body: JSON.stringify(payload) }),
  addChapter: (worldId, taleId, payload) => request(`/worlds/${worldId}/tales/${taleId}/chapters`, { method: "POST", body: JSON.stringify(payload) }),
  editChapter: (worldId, taleId, chapterId, payload) => request(`/worlds/${worldId}/tales/${taleId}/chapters/${chapterId}`, { method: "PATCH", body: JSON.stringify(payload) }),
  getTaleVersions: (worldId, taleId) => request(`/worlds/${worldId}/tales/${taleId}/versions`),
  ratifyCanon: (worldId, taleId, canon_status) => request(`/worlds/${worldId}/tales/${taleId}/canon`, { method: "PATCH", body: JSON.stringify({ canon_status }) }),
  likeTale: (worldId, taleId) => request(`/worlds/${worldId}/tales/${taleId}/like`, { method: "POST" }),
  getTaleComments: (worldId, taleId) => request(`/worlds/${worldId}/tales/${taleId}/comments`),
  addTaleComment: (worldId, taleId, body) => request(`/worlds/${worldId}/tales/${taleId}/comments`, { method: "POST", body: JSON.stringify({ body }) }),

  getMedia: (worldId) => request(`/worlds/${worldId}/media`),
  createMedia: (worldId, payload) => request(`/worlds/${worldId}/media`, { method: "POST", body: JSON.stringify(payload) }),
  likeMedia: (worldId, mediaId) => request(`/worlds/${worldId}/media/${mediaId}/like`, { method: "POST" }),
  getMediaComments: (worldId, mediaId) => request(`/worlds/${worldId}/media/${mediaId}/comments`),
  addMediaComment: (worldId, mediaId, body) => request(`/worlds/${worldId}/media/${mediaId}/comments`, { method: "POST", body: JSON.stringify({ body }) }),

  getConvo: (worldId) => request(`/worlds/${worldId}/convo`),
  sendConvo: (worldId, payload) => request(`/worlds/${worldId}/convo`, { method: "POST", body: JSON.stringify(payload) }),
  reviewConvoIdea: (worldId, messageId, payload) => request(`/worlds/${worldId}/convo/${messageId}/idea`, { method: "PATCH", body: JSON.stringify(payload) }),

  // Heavenly Realm, Search, God Profile, Reports
  getFyp: () => request("/heavenly/fyp"),
  getLeaderboard: (sort = "angels", concept = "") =>
    request(`/heavenly/leaderboard?sort=${encodeURIComponent(sort)}&concept=${encodeURIComponent(concept)}`),
  getMessages: (q = "") => request(`/heavenly/messages${q ? `?q=${encodeURIComponent(q)}` : ""}`),
  sendMessage: (payload) => request("/heavenly/messages", { method: "POST", body: JSON.stringify(payload) }),
  editMessage: (pmId, body) => request(`/heavenly/messages/${pmId}`, { method: "PATCH", body: JSON.stringify({ body }) }),
  deleteMessage: (pmId) => request(`/heavenly/messages/${pmId}`, { method: "DELETE" }),
  reactMessage: (pmId, emoji = "❤️") => request(`/heavenly/messages/${pmId}/react`, { method: "POST", body: JSON.stringify({ emoji }) }),
  markMessagesRead: (partner_god_id = "") => request("/heavenly/messages/read", { method: "POST", body: JSON.stringify({ partner_god_id }) }),
  getHeavenlyPost: (postId) => request(`/heavenly/posts/${postId}`),
  getNotifications: () => request("/heavenly/notifications"),
  markNotificationsRead: (payload) => request("/heavenly/notifications/read", { method: "PATCH", body: JSON.stringify(payload) }),
  createHeavenlyPost: (payload) => request("/heavenly/posts", { method: "POST", body: JSON.stringify(payload) }),
  updateHeavenlyPost: (postId, payload) => request(`/heavenly/posts/${postId}`, { method: "PATCH", body: JSON.stringify(payload) }),
  reactHeavenlyPost: (postId, reaction_type = "LIKE") =>
    request(`/heavenly/posts/${postId}/react`, { method: "POST", body: JSON.stringify({ reaction_type }) }),
  getHeavenlyPostComments: (postId) => request(`/heavenly/posts/${postId}/comments`),
  addHeavenlyPostComment: (postId, body) =>
    request(`/heavenly/posts/${postId}/comments`, { method: "POST", body: JSON.stringify({ body }) }),
  deleteHeavenlyPost: (postId) => request(`/heavenly/posts/${postId}`, { method: "DELETE" }),
  setHideAiAccounts: (hide_ai_accounts) =>
    request("/ex-machina-personas/preferences/hide-ai", { method: "PATCH", body: JSON.stringify({ hide_ai_accounts: Boolean(hide_ai_accounts) }) }),

  // Celestial Game PaaS
  listGames: (params = {}) => {
    const qs = new URLSearchParams();
    if (params.category) qs.set("category", params.category);
    if (params.q) qs.set("q", params.q);
    if (params.sort) qs.set("sort", params.sort);
    const tail = qs.toString() ? `?${qs.toString()}` : "";
    return request(`/games${tail}`);
  },
  getGameLeaderboards: (period = "all", gameId = "") =>
    request(`/games/leaderboards?period=${encodeURIComponent(period)}&game_id=${encodeURIComponent(gameId)}`),
  getGameHistory: (limit = 30) => request(`/games/history?limit=${limit}`),
  startGameSession: (gameId) => request(`/games/${gameId}/session`, { method: "POST" }),
  deployGame: (payload) => request("/games", { method: "POST", body: JSON.stringify(payload) }),
  recordGameWin: (gameId, payload) => request(`/games/${gameId}/win`, { method: "POST", body: JSON.stringify(payload) }),
  deleteGame: (gameId) => request(`/games/${gameId}`, { method: "DELETE" }),

  // Activity History & Host Live Analytics
  getActivity: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && String(v).trim() !== "") qs.set(k, String(v));
    });
    const tail = qs.toString() ? `?${qs.toString()}` : "";
    return request(`/activity${tail}`);
  },
  getMyLiveActivity: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && String(v).trim() !== "") qs.set(k, String(v));
    });
    const tail = qs.toString() ? `?${qs.toString()}` : "";
    return request(`/activity/live/mine${tail}`);
  },
  getHostedLiveActivity: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && String(v).trim() !== "") qs.set(k, String(v));
    });
    const tail = qs.toString() ? `?${qs.toString()}` : "";
    return request(`/activity/live/hosted${tail}`);
  },
  getMyContentActivity: () => request("/activity/content"),

  // Celestial Live Streams
  getLiveHealth: () => request("/live/health"),
  getLiveStatusMap: () => request("/live/status-map"),
  getIceConfig: () => request("/live/ice-config"),
  getActiveLiveStreams: () => request("/live/active"),
  getLiveStream: (streamId) => request(`/live/${streamId}`),
  startLiveStream: (payload) => request("/live/start", { method: "POST", body: JSON.stringify(payload) }),
  heartbeatLiveStream: (streamId, status = "LIVE") => request(`/live/${streamId}/heartbeat`, { method: "POST", body: JSON.stringify({ status }) }),
  endLiveStream: (streamId) => request(`/live/${streamId}/end`, { method: "POST" }),
  joinLiveStream: (streamId) => request(`/live/${streamId}/join`, { method: "POST" }),
  leaveLiveStream: (streamId) => request(`/live/${streamId}/leave`, { method: "POST" }),
  getStreamKey: () => request("/live/stream-key"),
  getLiveComments: (streamId) => request(`/live/${streamId}/comments`),
  addLiveComment: (streamId, body) => request(`/live/${streamId}/comments`, { method: "POST", body: JSON.stringify({ body }) }),
  interactLiveStream: (streamId, payload) => request(`/live/${streamId}/interact`, { method: "POST", body: JSON.stringify(payload) }),

  // Whisper 1-to-1 Video/Audio Calls
  createCall: (payload) => request("/calls", { method: "POST", body: JSON.stringify(payload) }),
  getCallHistory: (peerId = "") => request(`/calls/history${peerId ? `?peerId=${encodeURIComponent(peerId)}` : ""}`),
  getCall: (callId) => request(`/calls/${callId}`),
  updateCallStatus: (callId, payload) => request(`/calls/${callId}`, { method: "PATCH", body: JSON.stringify(payload) }),

  // 24h Instagram-Style Stories
  getStories: () => request("/stories"),
  createStory: (payload) => request("/stories", { method: "POST", body: JSON.stringify(payload) }),
  viewStory: (storyId) => request(`/stories/${storyId}/view`, { method: "POST" }),
  deleteStory: (storyId) => request(`/stories/${storyId}`, { method: "DELETE" }),

  // Cosmic Vault & Daily Check-in
  getBookmarks: () => request("/vault/bookmarks"),
  toggleBookmark: (payload) => request("/vault/bookmarks", { method: "POST", body: JSON.stringify(payload) }),
  getCheckinStatus: () => request("/vault/checkin"),
  claimDailyCheckin: () => request("/vault/checkin", { method: "POST" }),

  // Heavenly Realm Feed & Discover Separation
  getFeed: (filter = "ALL", page = null, limit = null) => {
    const qs = new URLSearchParams({ filter });
    if (page != null) qs.set("page", String(page));
    if (limit != null) qs.set("limit", String(limit));
    return request(`/heavenly/feed?${qs.toString()}`);
  },
  getDiscover: () => request("/heavenly/discover"),

  // Divine Power Purchase
  getDpPackages: () => request("/dp/packages"),
  getDpOrders: () => request("/dp/orders"),
  initiateDpPurchase: (payload) => request("/dp/purchase/initiate", { method: "POST", body: JSON.stringify(payload) }),
  verifyDpPurchaseWebhook: (payload) => request("/dp/purchase/webhook", { method: "POST", body: JSON.stringify(payload) }),

  // Push Notifications & Settings
  getVapidPublicKey: () => request("/notifications/vapid-public-key"),
  getNotificationPreferences: () => request("/notifications/preferences"),
  updateNotificationPreference: (category, enabled) => request("/notifications/preferences", { method: "POST", body: JSON.stringify({ category, enabled }) }),
  registerPushToken: (payload) => request("/notifications/push-token", { method: "POST", body: JSON.stringify(payload) }),
  unregisterPushToken: (endpoint) => request("/notifications/push-token", { method: "DELETE", body: JSON.stringify({ endpoint }) }),

  getGodProfile: (godId) => request(`/gods/${godId}`),
  searchUniverse: (q, type = "ALL") => request(`/search?q=${encodeURIComponent(q)}&type=${encodeURIComponent(type)}`),
  submitReport: (payload) => request("/reports", { method: "POST", body: JSON.stringify(payload) }),

  // Whisper Messenger & Attachments
  getWhisperConversations: () => request("/heavenly/conversations"),
  uploadWhisperAttachment: async (file) => {
    const token = getToken();
    const headers = {
      "Content-Type": file.type || "application/octet-stream",
      "X-Filename": file.name || "attachment.bin"
    };
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(`${getApiBase()}/whispers/attachments`, {
      method: "POST",
      headers,
      credentials: "include",
      body: file
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Attachment upload failed.");
    return data;
  },
  deleteMessageScope: (pmId, scope = "everyone") =>
    request(`/heavenly/messages/${pmId}?scope=${encodeURIComponent(scope)}`, { method: "DELETE" }),

  // Admin
  getAdminOverview: () => request("/admin/overview"),
  getAdminStorage: () => request("/admin/storage"),
  getAdminSystem: () => request("/admin/system"),
  getAdminAuditLog: () => request("/admin/audit-log"),
  getAdminFailedLogins: () => request("/admin/failed-logins"),
  searchAdminGods: (q = "") => request(`/admin/gods/search?q=${encodeURIComponent(q)}`),
  banAdminGod: (godId, duration, reason) => request(`/admin/gods/${godId}/ban`, { method: "POST", body: JSON.stringify({ duration, reason }) }),
  unbanAdminGod: (godId) => request(`/admin/gods/${godId}/unban`, { method: "POST" }),
  warnAdminGod: (godId, reason) => request(`/admin/gods/${godId}/warn`, { method: "POST", body: JSON.stringify({ reason }) }),
  changeAdminGodRole: (godId, role) => request(`/admin/gods/${godId}/role`, { method: "PATCH", body: JSON.stringify({ role }) }),
  deleteAdminGod: (godId, confirm) => request(`/admin/gods/${godId}`, { method: "DELETE", body: JSON.stringify({ confirm }) }),
  getAdminPosts: () => request("/admin/posts"),
  pinAdminPost: (postId) => request(`/admin/posts/${postId}/pin`, { method: "POST" }),
  unpinAdminPost: (postId) => request(`/admin/posts/${postId}/unpin`, { method: "POST" }),
  hideAdminPost: (postId, hidden = true, reason = "Removed by GOD") => request(`/admin/posts/${postId}/hide`, { method: "POST", body: JSON.stringify({ hidden, reason }) }),
  deleteAdminPost: (postId) => request(`/admin/posts/${postId}`, { method: "DELETE" }),
  getAdminCoupons: () => request("/admin/coupons"),
  saveAdminCoupon: (payload) => request("/admin/coupons", { method: "POST", body: JSON.stringify(payload) }),
  deleteAdminCoupon: (code) => request(`/admin/coupons/${encodeURIComponent(code)}`, { method: "DELETE" }),
  redeemCoupon: (code) => request("/dp/coupons/redeem", { method: "POST", body: JSON.stringify({ code }) }),
  getAdminAnnouncements: () => request("/admin/announcements"),
  createAdminAnnouncement: (payload) => request("/admin/announcements", { method: "POST", body: JSON.stringify(payload) }),
  deleteAdminAnnouncement: (id) => request(`/admin/announcements/${id}`, { method: "DELETE" }),
  setupAdmin2fa: () => request("/admin/2fa/setup", { method: "POST" }),
  enableAdmin2fa: (totp_code) => request("/admin/2fa/enable", { method: "POST", body: JSON.stringify({ totp_code }) }),
  disableAdmin2fa: () => request("/admin/2fa/disable", { method: "POST" }),
  getAdminSessions: () => request("/admin/sessions"),
  kickAllSessions: () => request("/admin/sessions/kick-all", { method: "POST" }),
  getBlockedIps: () => request("/admin/blocked-ips"),
  blockIp: (ip_address, reason) => request("/admin/blocked-ips", { method: "POST", body: JSON.stringify({ ip_address, reason }) }),
  unblockIp: (ip) => request(`/admin/blocked-ips/${encodeURIComponent(ip)}`, { method: "DELETE" }),
  updateAdminStorage: (backup_relative_path) =>
    request("/admin/storage", { method: "PATCH", body: JSON.stringify({ backup_relative_path }) }),
  createAdminMediaBackup: () => request("/admin/storage/backup", { method: "POST", body: JSON.stringify({}) }),
  promoteAdminMediaBackup: (backup_relative_path) =>
    request("/admin/storage/promote-backup", { method: "POST", body: JSON.stringify({ backup_relative_path }) }),
  refundDpOrder: (orderId, reason = "Admin refund") =>
    request(`/admin/dp/orders/${encodeURIComponent(orderId)}/refund`, { method: "POST", body: JSON.stringify({ reason }) }),
  updatePolicy: (key, value) => request(`/admin/policies/${encodeURIComponent(key)}`, { method: "PATCH", body: JSON.stringify({ value }) }),
  reviewConcept: (conceptId, status) => request(`/admin/concepts/${conceptId}/review`, { method: "POST", body: JSON.stringify({ status }) }),
  resolveReport: (reportId, payload) => request(`/admin/reports/${reportId}/resolve`, { method: "POST", body: JSON.stringify(payload) }),
  setGodStatus: (godId, status) => request(`/admin/gods/${godId}/status`, { method: "PATCH", body: JSON.stringify({ status }) }),
  adjustGodDp: (payload) => request("/admin/dp/adjust", { method: "POST", body: JSON.stringify(payload) }),
  reviewPaaSGame: (gameId, payload) => request(`/admin/games/${gameId}/review`, { method: "POST", body: JSON.stringify(payload) }),
  getAdminExMachina: () => request("/admin/ex-machina"),
  controlAdminExMachina: (action) => request("/admin/ex-machina/control", { method: "POST", body: JSON.stringify({ action }) }),
  updateAdminExMachinaConfig: (config, restart = true) => request("/admin/ex-machina/config", { method: "PATCH", body: JSON.stringify({ config, restart }) }),
  triggerAdminExMachina: (payload) => request("/admin/ex-machina/trigger", { method: "POST", body: JSON.stringify(payload) })
};
