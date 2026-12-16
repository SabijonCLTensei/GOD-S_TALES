const API_BASE = import.meta.env.VITE_API_URL || "https://w0rl1l1l-4000.asse.devtunnels.ms/api";
export const API_ORIGIN = API_BASE.replace(/\/api\/?$/, "");
const TOKEN_KEY = "gods_tales_jwt";

export function resolveMediaUrl(url) {
  if (!url) return "";
  if (url.startsWith("/api/")) return `${API_ORIGIN}${url}`;
  return url;
}

export function uploadMediaFile(file, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${API_BASE}/media/upload`);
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
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

async function request(path, options = {}) {
  const token = getToken();
  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {})
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  health: () => request("/health"),

  // Auth
  register: (payload) => request("/auth/register", { method: "POST", body: JSON.stringify(payload) }),
  login: (payload) => request("/auth/login", { method: "POST", body: JSON.stringify(payload) }),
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
  listWorlds: () => request("/worlds"),
  createWorld: (payload) => request("/worlds", { method: "POST", body: JSON.stringify(payload) }),
  getWorld: (worldId) => request(`/worlds/${worldId}`),
  updateWorld: (worldId, payload) => request(`/worlds/${worldId}`, { method: "PATCH", body: JSON.stringify(payload) }),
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
  getMessages: () => request("/heavenly/messages"),
  sendMessage: (payload) => request("/heavenly/messages", { method: "POST", body: JSON.stringify(payload) }),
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

  // Celestial Game PaaS
  listGames: () => request("/games"),
  deployGame: (payload) => request("/games", { method: "POST", body: JSON.stringify(payload) }),
  recordGameWin: (gameId, payload) => request(`/games/${gameId}/win`, { method: "POST", body: JSON.stringify(payload) }),

  // Cosmic Vault & Daily Check-in
  getBookmarks: () => request("/vault/bookmarks"),
  toggleBookmark: (payload) => request("/vault/bookmarks", { method: "POST", body: JSON.stringify(payload) }),
  getCheckinStatus: () => request("/vault/checkin"),
  claimDailyCheckin: () => request("/vault/checkin", { method: "POST" }),

  getGodProfile: (godId) => request(`/gods/${godId}`),
  searchUniverse: (q, type = "ALL") => request(`/search?q=${encodeURIComponent(q)}&type=${encodeURIComponent(type)}`),
  submitReport: (payload) => request("/reports", { method: "POST", body: JSON.stringify(payload) }),

  // Admin
  getAdminOverview: () => request("/admin/overview"),
  updatePolicy: (key, value) => request(`/admin/policies/${encodeURIComponent(key)}`, { method: "PATCH", body: JSON.stringify({ value }) }),
  reviewConcept: (conceptId, status) => request(`/admin/concepts/${conceptId}/review`, { method: "POST", body: JSON.stringify({ status }) }),
  resolveReport: (reportId, payload) => request(`/admin/reports/${reportId}/resolve`, { method: "POST", body: JSON.stringify(payload) }),
  setGodStatus: (godId, status) => request(`/admin/gods/${godId}/status`, { method: "PATCH", body: JSON.stringify({ status }) }),
  adjustGodDp: (payload) => request("/admin/dp/adjust", { method: "POST", body: JSON.stringify(payload) }),
  reviewPaaSGame: (gameId, payload) => request(`/admin/games/${gameId}/review`, { method: "POST", body: JSON.stringify(payload) })
};
