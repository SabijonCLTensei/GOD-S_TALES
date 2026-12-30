import React from "react";
import { formatPeso, PREMIUM_STORY_PESO } from "../utils/format";

const STATUS_META = {
  FREE: {
    icon: "🟢",
    label: "Free",
    action: "Read Story",
    className: "status-pill status-pill-green"
  },
  LOCKED: {
    icon: "🔒",
    label: `Locked - ${formatPeso(PREMIUM_STORY_PESO)}`,
    action: "Pay with Maya",
    className: "status-pill status-pill-gray"
  },
  PAID: {
    icon: "✅",
    label: "Paid",
    action: "Unlocked",
    className: "status-pill status-pill-green"
  },
  COMPLETED: {
    icon: "✅",
    label: "Paid",
    action: "Unlocked",
    className: "status-pill status-pill-green"
  },
  PENDING: {
    icon: "🟡",
    label: "Pending - Waiting for screenshot",
    action: "Send Screenshot",
    className: "status-pill status-pill-yellow"
  },
  FAILED: {
    icon: "🔴",
    label: "Failed - Try again",
    action: "Try again",
    className: "status-pill status-pill-red"
  }
};

/**
 * Status badge ALWAYS communicates Color + Icon + Words, min-height 44px.
 */
export default function StatusBadge({ status, labelOverride, actionOverride, pricePeso }) {
  const key = String(status || "FREE").toUpperCase();
  const base = STATUS_META[key] || STATUS_META.FAILED;
  const label = labelOverride || (key === "LOCKED" && pricePeso != null ? `Locked - ${formatPeso(pricePeso)}` : base.label);
  const action = actionOverride !== undefined ? actionOverride : base.action;

  return (
    <span className={base.className} role="status">
      <span aria-hidden="true" className="status-pill-icon">{base.icon}</span>
      <span className="status-pill-text">
        <strong>{label}</strong>
        {action ? <span className="status-pill-action"> · {action}</span> : null}
      </span>
    </span>
  );
}
