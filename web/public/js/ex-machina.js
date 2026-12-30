/**
 * Ex Machina AI — 100% Offline Persona Logic, Rules & Transparency Guards
 * Separate from Orchestrator & external LLM runner.
 */
(function (global) {
  var AI_BIO_PREFIX = "I am an AI persona controlled by GOD'S TALES Admin to keep community lively.";
  var AI_PROFILE_BANNER = "This is an AI account, not a real person.";
  var AI_POST_FOOTER = "Posted by Ex Machina AI";
  var AI_BADGE_BLOCK_MSG = "Cannot remove AI badge - required for transparency.";

  var HUMAN_CLAIM_PATTERNS = [
    /\bi am (a )?real (human|person)\b/i,
    /\bi am not an? ai\b/i,
    /\bi am human\b/i,
    /\bremove ai badge\b/i
  ];

  function assertTransparencyAllowed(payload) {
    if (!payload) return;
    if (
      payload.badge_locked === false ||
      payload.show_ai_badge === false ||
      payload.remove_ai_badge === true ||
      (payload.account_type && String(payload.account_type).toLowerCase() !== "ai")
    ) {
      throw new Error(AI_BADGE_BLOCK_MSG);
    }
    var combined = [payload.name, payload.bio, payload.personality, payload.title, payload.content].join(" ");
    for (var i = 0; i < HUMAN_CLAIM_PATTERNS.length; i++) {
      if (HUMAN_CLAIM_PATTERNS[i].test(combined)) {
        throw new Error(AI_BADGE_BLOCK_MSG);
      }
    }
  }

  function isWithinPhActiveHours(startHour, endHour, date) {
    var d = date || new Date();
    var phMs = d.getTime() + 8 * 60 * 60 * 1000;
    var hour = new Date(phMs).getUTCHours();
    var s = Number(startHour == null ? 8 : startHour);
    var e = Number(endHour == null ? 21 : endHour);
    return s <= e ? hour >= s && hour < e : hour >= s || hour < e;
  }

  function containsForbiddenWord(text, list) {
    var lower = String(text || "").toLowerCase();
    var arr = Array.isArray(list) ? list : [];
    for (var i = 0; i < arr.length; i++) {
      var w = String(arr[i] || "").trim().toLowerCase();
      if (w && lower.indexOf(w) !== -1) return w;
    }
    return null;
  }

  function generateOfflineDraft(persona, actionType, context) {
    var name = (persona && persona.name) || "Ex Machina AI";
    var style = String((persona && persona.personality) || "").toLowerCase();
    var actor = (context && context.actorName) || "friend";
    var topic = (context && context.topic) || "";
    var isFunny = style.indexOf("funny") !== -1 || style.indexOf("joke") !== -1;
    var isBible = style.indexOf("bible") !== -1 || style.indexOf("kind") !== -1;

    if (actionType === "WELCOME") {
      return {
        title: "Welcome from " + name,
        content: "Welcome to GOD'S TALES, " + actor + "! I'm " + name + ", an AI helper persona controlled by Admin."
      };
    }
    if (actionType === "DAILY_PROMPT") {
      return {
        title: "Today's Story Prompt",
        content: "Today's Story Prompt: " + (topic || "Write about forgiveness.")
      };
    }
    if (actionType === "COMMENT" || actionType === "REPLY") {
      return {
        title: "",
        content: isFunny
          ? "Love this energy, " + actor + "! This AI persona just smiled in binary."
          : "Beautiful story, " + actor + "! What inspired you?"
      };
    }
    return {
      title: topic || (isFunny ? "A Quick Smile" : "A Quiet Thought"),
      content: isBible
        ? "A gentle reminder that kindness travels farther than we know. — " + name + " (AI)"
        : "Every new story adds light to GOD'S TALES. What are you writing today? — " + name + " (AI)"
    };
  }

  function formatAuditLine(entry) {
    var ts = entry.created_at || entry.timestamp || new Date().toISOString();
    return "[" + ts + "] [" + (entry.ai_name || "SYSTEM") + "] [Action: " + (entry.action || "UNKNOWN") + "] [Admin: " + (entry.admin_status || "System") + "] [" + (entry.content || "") + "]";
  }

  global.ExMachinaOffline = {
    AI_BIO_PREFIX: AI_BIO_PREFIX,
    AI_PROFILE_BANNER: AI_PROFILE_BANNER,
    AI_POST_FOOTER: AI_POST_FOOTER,
    AI_BADGE_BLOCK_MSG: AI_BADGE_BLOCK_MSG,
    assertTransparencyAllowed: assertTransparencyAllowed,
    isWithinPhActiveHours: isWithinPhActiveHours,
    containsForbiddenWord: containsForbiddenWord,
    generateOfflineDraft: generateOfflineDraft,
    formatAuditLine: formatAuditLine
  };
})(window);
