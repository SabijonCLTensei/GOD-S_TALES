// Quotable API utility for Home feed ("Today's Whisper")
// HTTPS only, no API key, 1-hour localStorage cache, 5 local fallback quotes.

const QUOTE_ENDPOINT = "https://api.quotable.io/random?tags=inspirational|faith";
const CACHE_KEY = "gt_cache_daily_quote";
const CACHE_TTL_MS = 60 * 60 * 1000;

const FALLBACK_QUOTES = [
  { content: "Even in the darkest night over the islands, dawn keeps its promise.", author: "GOD'S TALES" },
  { content: "Create with patience; every enduring world begins with a single honest line.", author: "Chronos Proverb" },
  { content: "Faith is steady courage when the signal fades and the storm rolls in.", author: "Celestial Reflection" },
  { content: "Small kindnesses echo farther than thunder across the cosmos.", author: "GOD'S TALES" },
  { content: "Guard your heart, speak truth, and build stories worth remembering.", author: "Elder Chronicler" }
];

function pickFallbackQuote() {
  const idx = Math.floor(Date.now() / (60 * 60 * 1000)) % FALLBACK_QUOTES.length;
  return { ...FALLBACK_QUOTES[idx], source: "fallback" };
}

export async function fetchDailyWhisperQuote() {
  try {
    const cachedRaw = localStorage.getItem(CACHE_KEY);
    if (cachedRaw) {
      const cached = JSON.parse(cachedRaw);
      if (cached && typeof cached.ts === "number" && Date.now() - cached.ts < CACHE_TTL_MS && cached.content) {
        return { ...cached, source: "cache" };
      }
    }
  } catch (_) {
    // Ignore storage read errors
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    const res = await fetch(QUOTE_ENDPOINT, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const content = String(data?.content || "").trim();
    if (!content) throw new Error("Empty quote");
    const payload = {
      content,
      author: String(data?.author || "Unknown"),
      ts: Date.now()
    };
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(payload));
    } catch (_) {
      // Ignore quota errors
    }
    return { ...payload, source: "live" };
  } catch (_) {
    return pickFallbackQuote();
  }
}
