const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
require("dotenv").config();

const authRoutes = require("./routes/auth");
const domainRoutes = require("./routes/domain");
const conceptRoutes = require("./routes/concepts");
const socialRoutes = require("./routes/social");
const dpRoutes = require("./routes/dp");
const worldRoutes = require("./routes/worlds");
const avatarRoutes = require("./routes/avatars");
const contentRoutes = require("./routes/content");
const heavenlyRoutes = require("./routes/heavenly");
const adminRoutes = require("./routes/admin");
const godsRoutes = require("./routes/gods");
const reportRoutes = require("./routes/reports");
const uploadRoutes = require("./routes/uploads");
const gameRoutes = require("./routes/games");
const vaultRoutes = require("./routes/vault");

function createApp() {
  const app = express();

  app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
  app.use(cors({
    origin: process.env.CORS_ORIGIN || "*",
    methods: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Requested-With"],
    credentials: true
  }));
  app.options("*", cors({
    origin: process.env.CORS_ORIGIN || "*",
    methods: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Requested-With"],
    credentials: true
  }));
  app.use(express.json({ limit: "10mb" }));

  app.get("/", (_req, res) => {
    res.json({
      name: "GOD'S TALES API Server",
      status: "ONLINE",
      health_endpoint: "/api/health",
      repository: "https://github.com/SabijonCLTensei/GOD-S_TALES"
    });
  });

  app.get("/api/health", (_req, res) => {
    res.json({
      service: "GOD'S TALES API",
      version: "2.0.0",
      mode: process.env.USE_EMBEDDED_DB === "true" ? "EMBEDDED_PG" : "POSTGRES",
      status: "ONLINE",
      timestamp: new Date().toISOString()
    });
  });

  app.use("/api/auth", authRoutes);
  app.use("/api/domain", domainRoutes);
  app.use("/api/concepts", conceptRoutes);
  app.use("/api/social", socialRoutes);
  app.use("/api/dp", dpRoutes);
  app.use("/api/worlds", worldRoutes);
  app.use("/api/avatars", avatarRoutes);
  app.use("/api/worlds", contentRoutes);
  app.use("/api/heavenly", heavenlyRoutes);
  app.use("/api/admin", adminRoutes);
  app.use("/api/reports", reportRoutes);
  app.use("/api/games", gameRoutes);
  app.use("/api/vault", vaultRoutes);
  app.use("/api", uploadRoutes);
  app.use("/api", godsRoutes);

  app.use((err, _req, res, _next) => {
    console.error(err);
    res.status(500).json({ error: "Internal celestial server error." });
  });

  return app;
}

function startServer(port = process.env.PORT || 4000) {
  const app = createApp();
  return app.listen(port, () => {
    console.log(`GOD'S TALES API running on http://localhost:${port}`);
  });
}

if (require.main === module) {
  startServer();
}

module.exports = { createApp, startServer };
