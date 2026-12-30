import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  formatNumber,
  formatPeso,
  formatDP,
  formatDPText,
  formatViews,
  formatStoryCount
} from "./format.js";

describe("GOD'S TALES formatters — zero scientific notation", () => {
  it("formats extreme numbers without e+/E notation", () => {
    assert.equal(formatNumber(10000000), "10,000,000");
    assert.equal(formatNumber(100000000), "100,000,000");
    assert.equal(formatNumber(999999999), "999,999,999");
    assert.equal(formatNumber("1e+7"), "10,000,000");
    assert.equal(formatNumber("1.5e+7"), "15,000,000");
    assert.equal(formatNumber(null), "0");
    assert.equal(formatNumber(undefined), "0");
    assert.equal(formatNumber("not-a-number"), "0");
    for (const v of [10000000, 100000000, 999999999, "1e+7", "1.5e+7"]) {
      assert.doesNotMatch(formatNumber(v), /e\+|E\d/i);
    }
  });

  it("formats DP cleanly with full tooltip above 999,999", () => {
    assert.equal(formatDPText(1000), "1,000 DP");
    assert.equal(formatDPText(999999), "999,999 DP");
    assert.deepEqual(formatDP(10000000), { text: "10M DP", full: "10,000,000 DP", isCompact: true });
    assert.deepEqual(formatDP(100000000), { text: "100M DP", full: "100,000,000 DP", isCompact: true });
    assert.deepEqual(formatDP(999999999), { text: "1,000M DP", full: "999,999,999 DP", isCompact: true });
    assert.equal(formatDP(10000000, { compact: false }).text, "10,000,000 DP");
    assert.equal(formatDP(100000000, { compact: false }).text, "100,000,000 DP");
    assert.equal(formatDP(999999999, { compact: false }).text, "999,999,999 DP");
  });

  it("formats Peso, views, and story counts consistently", () => {
    assert.equal(formatPeso(150), "₱150.00");
    assert.equal(formatPeso("150.0"), "₱150.00");
    assert.equal(formatPeso(10000), "₱10,000.00");
    assert.equal(formatViews(1), "1 view");
    assert.equal(formatViews(1000000), "1,000,000 views");
    assert.equal(formatViews(1500000), "1.5M views");
    assert.equal(formatStoryCount(1), "1 Story");
    assert.equal(formatStoryCount(12), "12 Stories");
  });
});
