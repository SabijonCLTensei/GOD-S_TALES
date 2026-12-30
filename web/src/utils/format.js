/**
 * GOD'S TALES — Shared Number, Peso & Divine Power Formatters
 * Rule: NEVER emit scientific notation (e.g. 1e+7, 1.5e+7, 10000000E7).
 */

export const DP_PER_PESO_DEFAULT = 100; // Matches backend default package DP_10K: 10,000 DP = ₱100.00
export const PREMIUM_STORY_PESO = 150;

function toSafeFiniteNumber(n) {
  if (n == null || n === "") return 0;
  if (typeof n === "bigint") {
    const asNum = Number(n);
    return Number.isFinite(asNum) ? asNum : 0;
  }
  const num = Number(n);
  return Number.isFinite(num) ? num : 0;
}

/**
 * Format integer/decimal without scientific notation using en-PH grouping.
 * Handles huge numbers like 10000000, 100000000, 999999999, "1e+7", "1.5e+7".
 */
export function formatNumber(n, { maxDecimals = 0, minDecimals = 0 } = {}) {
  if (n == null || n === "") return "0";
  const num = toSafeFiniteNumber(n);
  return num.toLocaleString("en-PH", {
    useGrouping: true,
    minimumFractionDigits: minDecimals,
    maximumFractionDigits: maxDecimals
  });
}

/**
 * ALWAYS returns "₱150.00" format (never "150", "P150", "150.0", or "1e+7").
 */
export function formatPeso(n) {
  const safe = toSafeFiniteNumber(n);
  return `₱${safe.toLocaleString("en-PH", {
    useGrouping: true,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;
}

/**
 * Formats DP balance:
 * - Up to 999,999 -> "1,000 DP" (or "1,000.50 DP" if showDecimals)
 * - Above 999,999 -> compact "1.2M DP" in `text`, full "10,000,000 DP" in `full` (for title tooltip)
 */
export function formatDP(n, { compact = true, showDecimals = false } = {}) {
  const safe = toSafeFiniteNumber(n);
  const abs = Math.abs(safe);
  const full = `${formatNumber(safe, {
    maxDecimals: showDecimals ? 2 : 0,
    minDecimals: showDecimals ? 2 : 0
  })} DP`;

  if (compact && abs > 999_999) {
    const millions = safe / 1_000_000;
    const short = `${millions.toLocaleString("en-PH", {
      useGrouping: true,
      minimumFractionDigits: 0,
      maximumFractionDigits: 1
    })}M DP`;
    return { text: short, full, isCompact: true };
  }
  return { text: full, full, isCompact: false };
}

export function formatDPText(n, opts) {
  return formatDP(n, opts).text;
}

export function formatViews(n) {
  const safe = Math.max(0, toSafeFiniteNumber(n));
  if (safe > 1_000_000) {
    const millions = safe / 1_000_000;
    return `${millions.toLocaleString("en-PH", {
      useGrouping: true,
      minimumFractionDigits: 0,
      maximumFractionDigits: 1
    })}M views`;
  }
  return `${formatNumber(safe)} ${safe === 1 ? "view" : "views"}`;
}

export function formatStoryCount(n) {
  const count = Math.max(0, Math.floor(toSafeFiniteNumber(n)));
  return `${formatNumber(count)} ${count === 1 ? "Story" : "Stories"}`;
}

export function dpToPeso(dp, dpPerPeso = DP_PER_PESO_DEFAULT) {
  const safe = toSafeFiniteNumber(dp);
  const rate = toSafeFiniteNumber(dpPerPeso) || DP_PER_PESO_DEFAULT;
  return safe / rate;
}
