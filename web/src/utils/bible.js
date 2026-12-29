// Bible API utility — World English Bible (translation=web) ONLY
// HTTPS only, no API key, 24-hour localStorage cache, local offline fallback.

const CACHE_PREFIX = "gt_cache_bible_web_";
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

const FALLBACK_VERSES = [
  {
    reference: "John 3:16",
    text: "For God so loved the world, that he gave his one and only Son, that whoever believes in him should not perish, but have eternal life.",
    translation: "WEB"
  },
  {
    reference: "Psalm 23:1",
    text: "Yahweh is my shepherd; I shall lack nothing.",
    translation: "WEB"
  },
  {
    reference: "Genesis 1:1",
    text: "In the beginning, God created the heavens and the earth.",
    translation: "WEB"
  }
];

export async function fetchGodVerse(reference = "john 3:16") {
  const cleanRef = String(reference || "john 3:16").trim().toLowerCase();
  const cacheKey = `${CACHE_PREFIX}${cleanRef}`;

  try {
    const cachedRaw = localStorage.getItem(cacheKey);
    if (cachedRaw) {
      const cached = JSON.parse(cachedRaw);
      if (cached && typeof cached.ts === "number" && Date.now() - cached.ts < CACHE_TTL_MS && cached.text) {
        return { ...cached, source: "cache" };
      }
    }
  } catch (_) {
    // Ignore storage read errors
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const url = `https://bible-api.com/${encodeURIComponent(cleanRef)}?translation=web`;
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const text = String(data?.text || "").trim();
    if (!text) throw new Error("Empty verse response");
    const payload = {
      reference: String(data.reference || reference),
      text,
      translation: "WEB",
      ts: Date.now()
    };
    try {
      localStorage.setItem(cacheKey, JSON.stringify(payload));
    } catch (_) {
      // Ignore quota errors
    }
    return { ...payload, source: "live" };
  } catch (_) {
    const fallback = FALLBACK_VERSES.find((v) => v.reference.toLowerCase() === cleanRef) || FALLBACK_VERSES[0];
    return { ...fallback, source: "fallback" };
  }
}
