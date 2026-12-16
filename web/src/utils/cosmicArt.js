const CONCEPT_PALETTES = {
  Time: ["#312e81", "#1e1b4b", "#f5c451"],
  Fire: ["#7c2d12", "#450a0a", "#fb7185"],
  Water: ["#0c4a6e", "#082f49", "#38bdf8"],
  Space: ["#1e1b4b", "#090d24", "#818cf8"],
  Speed: ["#064e3b", "#022c22", "#34d399"],
  Light: ["#78350f", "#451a03", "#fde047"],
  Shadow: ["#1e293b", "#020617", "#a78bfa"],
  Steam: ["#164e63", "#334155", "#67e8f9"],
  Creation: ["#713f12", "#1e1b4b", "#f5c451"]
};

const AURA_STYLES = {
  SUPREME_GOLD: "linear-gradient(135deg, rgba(245,196,81,0.22) 0%, rgba(124,140,255,0.16) 60%, rgba(16,22,40,0.92) 100%)",
  ASTRAL_INDIGO: "linear-gradient(135deg, rgba(124,140,255,0.28) 0%, rgba(167,139,250,0.16) 55%, rgba(12,18,38,0.94) 100%)",
  SOLAR_EMBER: "linear-gradient(135deg, rgba(251,113,133,0.24) 0%, rgba(245,158,11,0.18) 55%, rgba(20,14,24,0.94) 100%)",
  ABYSSAL_CYAN: "linear-gradient(135deg, rgba(56,189,248,0.24) 0%, rgba(52,211,153,0.14) 55%, rgba(9,20,34,0.94) 100%)",
  CELESTIAL_GOLD: "linear-gradient(135deg, rgba(245,196,81,0.18) 0%, rgba(56,189,248,0.14) 60%, rgba(14,19,36,0.92) 100%)"
};

export function getConceptGradient(conceptName = "Space") {
  const [c1, c2, accent] = CONCEPT_PALETTES[conceptName] || ["#1e293b", "#0f172a", "#7c8cff"];
  return {
    background: `radial-gradient(circle at 20% 20%, ${accent}33 0%, transparent 55%), linear-gradient(135deg, ${c1} 0%, ${c2} 100%)`,
    accent
  };
}

export function getAuraBannerStyle(auraTheme = "CELESTIAL_GOLD") {
  return {
    background: AURA_STYLES[auraTheme] || AURA_STYLES.CELESTIAL_GOLD
  };
}

export function getInitials(name = "G") {
  return String(name)
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join("") || "G";
}

export function formatRelativeTime(iso) {
  if (!iso) return "";
  const diffSec = Math.max(1, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export function estimateReadTime(text = "") {
  const words = String(text).trim().split(/\s+/).filter(Boolean).length;
  return `${Math.max(1, Math.ceil(words / 180))} min read`;
}

export function extractYouTubeEmbedUrl(url = "") {
  const str = String(url || "");
  const m = str.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([A-Za-z0-9_-]{6,})/);
  return m ? `https://www.youtube.com/embed/${m[1]}` : null;
}

export function buildSvgCoverDataUri(title = "GOD'S TALES", subtitle = "Universe Chronicle", conceptName = "Space") {
  const [c1, c2, accent] = CONCEPT_PALETTES[conceptName] || ["#1e293b", "#090b14", "#f5c451"];
  const safeTitle = String(title).replace(/[<>&"]/g, "").slice(0, 34);
  const safeSub = String(subtitle).replace(/[<>&"]/g, "").slice(0, 44);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 450"><defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${c1}"/><stop offset="100%" stop-color="${c2}"/></linearGradient></defs><rect width="800" height="450" fill="url(#bg)"/><circle cx="640" cy="110" r="110" fill="${accent}" opacity="0.16"/><circle cx="170" cy="340" r="140" fill="${accent}" opacity="0.11"/><circle cx="400" cy="225" r="120" fill="none" stroke="${accent}" stroke-opacity="0.45" stroke-width="1.5" stroke-dasharray="6 8"/><text x="400" y="218" text-anchor="middle" fill="#f8fafc" font-family="Georgia,serif" font-size="28" font-weight="bold">${safeTitle}</text><text x="400" y="254" text-anchor="middle" fill="${accent}" font-family="sans-serif" font-size="14" letter-spacing="3">${safeSub.toUpperCase()}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
