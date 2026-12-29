// Open-Meteo Weather utility for Dinagat Islands, Philippines
// HTTPS only, no API key, 30-minute localStorage cache, safe offline fallback.

const WEATHER_ENDPOINT =
  "https://api.open-meteo.com/v1/forecast?latitude=10.13&longitude=125.60&current=temperature_2m,weather_code&timezone=Asia%2FManila";
const CACHE_KEY = "gt_cache_weather_dinagat";
const CACHE_TTL_MS = 30 * 60 * 1000;

export async function fetchDinagatWeather() {
  try {
    const cachedRaw = localStorage.getItem(CACHE_KEY);
    if (cachedRaw) {
      const cached = JSON.parse(cachedRaw);
      if (cached && typeof cached.ts === "number" && Date.now() - cached.ts < CACHE_TTL_MS && cached.label) {
        return { ...cached, source: "cache" };
      }
    }
  } catch (_) {
    // Ignore storage read errors
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(WEATHER_ENDPOINT, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const tempRaw = data?.current?.temperature_2m;
    if (typeof tempRaw !== "number" || Number.isNaN(tempRaw)) {
      throw new Error("Missing temperature");
    }
    const tempC = Math.round(tempRaw);
    const payload = {
      label: `Dinagat: ${tempC}°C`,
      tempC,
      weatherCode: data?.current?.weather_code ?? null,
      ts: Date.now()
    };
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(payload));
    } catch (_) {
      // Ignore storage quota errors
    }
    return { ...payload, source: "live" };
  } catch (_) {
    return {
      label: "Weather unavailable",
      tempC: null,
      weatherCode: null,
      source: "fallback"
    };
  }
}
