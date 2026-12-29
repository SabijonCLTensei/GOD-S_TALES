"use strict";
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { spawn } = require("child_process");

const EX_ROOT = process.env.EX_MACHINA_ROOT || "D:\\EX-MACHINA";
const LLAMA_EXE = path.join(EX_ROOT, "llama", "llama-server.exe");
const BOT_ENTRY = path.join(EX_ROOT, "bot", "index.js");
const BOT_ENV = path.join(EX_ROOT, "bot", ".env");
const BOT_STATE = path.join(EX_ROOT, "bot", "state.json");
const BOT_LOG = path.join(EX_ROOT, "bot", "ex-machina.log");
const CONTROL_QUEUE = path.join(EX_ROOT, "bot", "control.queue");
const PIDS_FILE = path.join(EX_ROOT, "pids.json");
const MODEL_PATH = process.env.EX_MACHINA_MODEL || "D:\\AnviLLM models\\Qwen3.5-2B-Q4_K_M.gguf";
const MMPROJ_PATH = process.env.EX_MACHINA_MMPROJ || "D:\\AnviLLM models\\mmproj-Qwen3.5-2B-F16.gguf";
const LLM_HEALTH_URL = process.env.EX_MACHINA_HEALTH_URL || "http://127.0.0.1:8088/health";

const ALLOWED_CONFIG_KEYS = new Map([
  ["ENABLE_VISION", "bool"],
  ["ENABLE_FEED_INTERACTIONS", "bool"],
  ["ENABLE_AUTONOMOUS_POSTS", "bool"],
  ["ENABLE_AUTONOMOUS_STORIES", "bool"],
  ["ENABLE_WORLD_INTERACTIONS", "bool"],
  ["ENABLE_AUTO_WORLD_JOIN", "bool"],
  ["ENABLE_DP_GIFTS", "bool"],
  ["TRUSTED_COMMANDERS", "string"],
  ["BOT_WORLD_NAME", "string"],
  ["MAX_BULK_COMMENTS_PER_CMD", "int"],
  ["MAX_FEED_COMMENTS_PER_HOUR", "int"],
  ["FEED_INTERVAL_MS", "int"],
  ["AUTO_POST_INTERVAL_MS", "int"],
  ["MAX_AUTO_POSTS_PER_DAY", "int"],
  ["STORY_INTERVAL_MS", "int"],
  ["MAX_AUTO_STORIES_PER_DAY", "int"],
  ["OWN_WORLD_INTERVAL_MS", "int"],
  ["OTHER_WORLD_INTERVAL_MS", "int"],
  ["MIN_DP_RESERVE", "int"],
  ["MAX_GIFT_DP_PER_DAY", "int"],
  ["MAX_FOLLOW_DP_PER_DAY", "int"],
  ["WHISPER_COOLDOWN_MS", "int"]
]);

const ALLOWED_TRIGGER_ACTIONS = new Set([
  "COMMENT_ALL_POSTS",
  "REACT_ALL_POSTS",
  "CREATE_POST",
  "CREATE_STORY",
  "OWN_WORLD_TALE",
  "OWN_WORLD_CHAPTER",
  "OWN_WORLD_CONVO",
  "OWN_WORLD_IDEA",
  "VIEW_STORIES",
  "CLAIM_CHECKIN",
  "CHECK_TASKS",
  "ACCEPT_INVITATIONS",
  "OTHER_WORLD_CYCLE",
  "FEED_CYCLE",
  "ECHO_LATEST_POST",
  "BOOKMARK_LATEST_POST",
  "FOLLOW_ANGEL",
  "REQUEST_NEIGHBOR",
  "GIFT_DP",
  "JOIN_WORLD",
  "GET_STATUS",
  "CUSTOM_CMD"
]);

let llamaChild = null;
let botChild = null;
let stopped = false;
let lastPort = 4000;

function readEnvLines(filePath) {
  try {
    if (!fs.existsSync(filePath)) return [];
    return fs.readFileSync(filePath, "utf8").split(/\r?\n/);
  } catch (_) {
    return [];
  }
}

function readEnvValue(filePath, key) {
  const line = readEnvLines(filePath).find((l) => l.trim().startsWith(`${key}=`));
  if (!line) return "";
  return line.slice(line.indexOf("=") + 1).trim().replace(/^["']|["']$/g, "");
}

function readPublicConfig() {
  const out = {};
  for (const [key, type] of ALLOWED_CONFIG_KEYS.entries()) {
    const raw = readEnvValue(BOT_ENV, key);
    if (type === "bool") out[key] = raw.toLowerCase() === "true";
    else if (type === "int") out[key] = raw !== "" ? Number(raw) : null;
    else out[key] = raw;
  }
  return out;
}

function updateExMachinaConfig(patch = {}) {
  if (!fs.existsSync(BOT_ENV)) {
    throw new Error("Ex Machina .env file not found.");
  }
  const lines = readEnvLines(BOT_ENV);
  const updatedKeys = [];
  for (const [key, value] of Object.entries(patch || {})) {
    if (!ALLOWED_CONFIG_KEYS.has(key)) continue;
    const type = ALLOWED_CONFIG_KEYS.get(key);
    let formatted;
    if (type === "bool") {
      formatted = Boolean(value) ? "true" : "false";
    } else if (type === "int") {
      const n = Math.max(0, Math.round(Number(value)));
      if (!Number.isFinite(n)) continue;
      formatted = String(n);
    } else {
      formatted = String(value ?? "").replace(/[\r\n]/g, " ").trim().slice(0, 200);
    }
    const idx = lines.findIndex((l) => l.trim().startsWith(`${key}=`));
    if (idx >= 0) lines[idx] = `${key}=${formatted}`;
    else lines.push(`${key}=${formatted}`);
    updatedKeys.push(key);
  }
  fs.writeFileSync(BOT_ENV, lines.join("\n").replace(/\n{3,}/g, "\n\n"), "utf8");
  return { updatedKeys, config: readPublicConfig() };
}

function readStateSummary() {
  try {
    if (!fs.existsSync(BOT_STATE)) return null;
    const s = JSON.parse(fs.readFileSync(BOT_STATE, "utf8"));
    return {
      godId: s.godId || null,
      commentedPostsCount: (s.commentedPosts || []).length,
      seenPostsCount: (s.seenPosts || []).length,
      seenWhispersCount: (s.seenWhispers || []).length,
      viewedStoriesCount: (s.viewedStories || []).length,
      likedTalesCount: (s.likedTales || []).length,
      commentedTalesCount: (s.commentedTales || []).length,
      likedMediaCount: (s.likedMedia || []).length,
      autoPosts24h: (s.autoPostTs || []).filter((t) => t > Date.now() - 86_400_000).length,
      autoStories24h: (s.autoStoryTs || []).filter((t) => t > Date.now() - 86_400_000).length,
      commentsLastHour: (s.hourlyCommentTs || []).filter((t) => t > Date.now() - 3600_000).length,
      giftDpToday: s.giftDpToday || { date: "", amount: 0 },
      followDpToday: s.followDpToday || { date: "", amount: 0 },
      lastCheckinDate: s.lastCheckinDate || ""
    };
  } catch (_) {
    return null;
  }
}

function readRecentLogs(limit = 80) {
  try {
    if (!fs.existsSync(BOT_LOG)) return [];
    const lines = fs.readFileSync(BOT_LOG, "utf8").split(/\r?\n/).filter(Boolean);
    return lines.slice(-Math.min(200, Math.max(10, limit)));
  } catch (_) {
    return [];
  }
}

function readQueueLength() {
  try {
    if (!fs.existsSync(CONTROL_QUEUE)) return 0;
    const arr = JSON.parse(fs.readFileSync(CONTROL_QUEUE, "utf8"));
    return Array.isArray(arr) ? arr.length : 0;
  } catch (_) {
    return 0;
  }
}

function clearExMachinaLogs() {
  if (fs.existsSync(BOT_LOG)) {
    fs.writeFileSync(BOT_LOG, `[${new Date().toISOString()}] [INFO] Logs cleared by GOD Admin.\n`, "utf8");
  }
  return { cleared: true };
}

function resetExMachinaSeen() {
  if (!fs.existsSync(BOT_STATE)) return { reset: false };
  const s = JSON.parse(fs.readFileSync(BOT_STATE, "utf8"));
  s.seenPosts = [];
  s.commentedPosts = [];
  s.viewedStories = [];
  s.likedTales = [];
  s.commentedTales = [];
  s.likedMedia = [];
  s.commentedMedia = [];
  s.requestedWorlds = [];
  fs.writeFileSync(BOT_STATE, JSON.stringify(s, null, 2), "utf8");
  return { reset: true };
}

function enqueueExMachinaCommand(cmd = {}) {
  const action = String(cmd.action || "").trim().toUpperCase();
  if (!ALLOWED_TRIGGER_ACTIONS.has(action)) {
    const err = new Error(`Unsupported Ex Machina action: ${action}`);
    err.status = 400;
    throw err;
  }
  let queue = [];
  try {
    if (fs.existsSync(CONTROL_QUEUE)) {
      const parsed = JSON.parse(fs.readFileSync(CONTROL_QUEUE, "utf8"));
      if (Array.isArray(parsed)) queue = parsed;
    }
  } catch (_) {}

  const entry = {
    id: crypto.randomUUID(),
    action,
    topic: String(cmd.topic || "").trim().slice(0, 200),
    targetName: String(cmd.targetName || "").trim().slice(0, 80),
    worldName: String(cmd.worldName || "").trim().slice(0, 100),
    reaction: String(cmd.reaction || "LIKE").trim().toUpperCase(),
    amount: Math.min(25, Math.max(1, Number(cmd.amount || 10))),
    text: String(cmd.text || "").trim().slice(0, 500),
    queuedAt: new Date().toISOString()
  };
  queue.push(entry);
  if (queue.length > 50) queue = queue.slice(-50);
  fs.writeFileSync(CONTROL_QUEUE, JSON.stringify(queue, null, 2), "utf8");
  return entry;
}

async function isLlmHealthy() {
  try {
    const controller = new AbortController();
    const t = setTimeout(() => controller.abort(), 1500);
    const res = await fetch(LLM_HEALTH_URL, { signal: controller.signal });
    clearTimeout(t);
    if (!res.ok) return false;
    const data = await res.json().catch(() => ({}));
    return data.status === "ok";
  } catch (_) {
    return false;
  }
}

function savePids() {
  try {
    fs.writeFileSync(
      PIDS_FILE,
      JSON.stringify(
        {
          llamaPid: llamaChild?.pid || null,
          botPid: botChild?.pid || null,
          startedAt: new Date().toISOString(),
          managedByServer: true
        },
        null,
        2
      )
    );
  } catch (_) {}
}

async function waitForLlm(timeoutMs = 45000) {
  const deadline = Date.now() + timeoutMs;
  while (!stopped && Date.now() < deadline) {
    if (await isLlmHealthy()) return true;
    await new Promise((r) => setTimeout(r, 1500));
  }
  return false;
}

function spawnBot(port) {
  if (stopped || botChild) return;
  const configuredOrigin = readEnvValue(BOT_ENV, "API_ORIGIN");
  const effectiveOrigin =
    configuredOrigin && !configuredOrigin.includes("127.0.0.1:4000") && !configuredOrigin.includes("localhost:4000")
      ? configuredOrigin
      : `http://127.0.0.1:${port}`;

  botChild = spawn(process.execPath, [BOT_ENTRY], {
    cwd: path.dirname(BOT_ENTRY),
    env: { ...process.env, API_ORIGIN: effectiveOrigin },
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true
  });
  botChild.stdout?.on("data", (buf) => {
    const text = String(buf).trim();
    if (text) console.log(`[EX-MACHINA] ${text}`);
  });
  botChild.stderr?.on("data", (buf) => {
    const text = String(buf).trim();
    if (text) console.warn(`[EX-MACHINA] ${text}`);
  });
  botChild.on("exit", (code) => {
    if (!stopped) console.log(`[EX-MACHINA] Bot exited (code=${code}).`);
    botChild = null;
    savePids();
  });
  botChild.on("error", (err) => {
    console.warn("[EX-MACHINA] Failed to launch bot:", err.message);
    botChild = null;
  });
  savePids();
  console.log(`[EX-MACHINA] Bot launched (PID ${botChild.pid}, API=${effectiveOrigin}).`);
}

async function startExMachina({ port = lastPort || 4000, force = false } = {}) {
  lastPort = port;
  stopped = false;
  if (!force && process.env.NODE_ENV === "test") return;
  if (!force && String(process.env.EX_MACHINA_AUTOSTART || "").toLowerCase() === "false") return;
  if (process.platform !== "win32") return;
  if (!fs.existsSync(BOT_ENTRY) || !fs.existsSync(LLAMA_EXE) || !fs.existsSync(MODEL_PATH)) return;

  try {
    const alreadyUp = await isLlmHealthy();
    if (alreadyUp) {
      console.log("[EX-MACHINA] Reusing already-running llama-server on 127.0.0.1:8088.");
    } else {
      const enableVision = readEnvValue(BOT_ENV, "ENABLE_VISION").toLowerCase() === "true";
      const args = [
        "-m", MODEL_PATH,
        "--host", "127.0.0.1",
        "--port", "8088",
        "-c", "2048",
        "-t", "8",
        "--parallel", "1",
        "--no-webui"
      ];
      if (enableVision && fs.existsSync(MMPROJ_PATH)) args.push("--mmproj", MMPROJ_PATH);

      console.log("[EX-MACHINA] Starting local Qwen3.5-2B llama-server on 127.0.0.1:8088...");
      llamaChild = spawn(LLAMA_EXE, args, {
        cwd: path.dirname(LLAMA_EXE),
        stdio: "ignore",
        windowsHide: true
      });
      llamaChild.on("exit", (code) => {
        if (!stopped) console.log(`[EX-MACHINA] llama-server exited (code=${code}).`);
        llamaChild = null;
        savePids();
      });
      llamaChild.on("error", (err) => {
        console.warn("[EX-MACHINA] Failed to launch llama-server:", err.message);
        llamaChild = null;
      });
      savePids();

      const ok = await waitForLlm(45000);
      if (!ok || stopped) {
        console.warn("[EX-MACHINA] llama-server did not become ready in time; skipping bot start.");
        return;
      }
      console.log("[EX-MACHINA] llama-server READY.");
    }

    spawnBot(port);
  } catch (err) {
    console.warn("[EX-MACHINA] Auto-start error:", err.message);
  }
}

function killChild(child) {
  if (!child) return;
  try { child.kill("SIGTERM"); } catch (_) {}
  setTimeout(() => {
    try { if (!child.killed) child.kill("SIGKILL"); } catch (_) {}
  }, 1500).unref();
}

function stopBotOnly() {
  if (botChild) {
    killChild(botChild);
    botChild = null;
    savePids();
  }
}

function stopExMachina() {
  stopped = true;
  killChild(botChild);
  killChild(llamaChild);
  botChild = null;
  llamaChild = null;
  try { if (fs.existsSync(PIDS_FILE)) fs.unlinkSync(PIDS_FILE); } catch (_) {}
}

async function restartBotOnly({ port = lastPort || 4000 } = {}) {
  lastPort = port;
  stopBotOnly();
  stopped = false;
  await new Promise((r) => setTimeout(r, 800));
  const ok = await isLlmHealthy();
  if (!ok) {
    await startExMachina({ port, force: true });
    return;
  }
  spawnBot(port);
}

async function restartExMachina({ port = lastPort || 4000 } = {}) {
  lastPort = port;
  stopExMachina();
  await new Promise((r) => setTimeout(r, 1200));
  await startExMachina({ port, force: true });
}

async function getExMachinaStatus() {
  const available = process.platform === "win32" && fs.existsSync(BOT_ENTRY) && fs.existsSync(LLAMA_EXE);
  const llmHealthy = available ? await isLlmHealthy() : false;
  return {
    available,
    platform: process.platform,
    llmHealthy,
    llamaRunning: Boolean(llamaChild?.pid) || llmHealthy,
    llamaPid: llamaChild?.pid || null,
    botRunning: Boolean(botChild?.pid),
    botPid: botChild?.pid || null,
    queueLength: readQueueLength(),
    config: readPublicConfig(),
    stateSummary: readStateSummary(),
    recentLogs: readRecentLogs(80)
  };
}

module.exports = {
  startExMachina,
  stopExMachina,
  stopBotOnly,
  restartBotOnly,
  restartExMachina,
  getExMachinaStatus,
  updateExMachinaConfig,
  enqueueExMachinaCommand,
  clearExMachinaLogs,
  resetExMachinaSeen,
  ALLOWED_TRIGGER_ACTIONS: Array.from(ALLOWED_TRIGGER_ACTIONS)
};
