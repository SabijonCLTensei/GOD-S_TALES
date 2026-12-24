const http = require("http");
const { WebSocket } = require("ws");

async function testConnection() {
  console.log("=== GOD'S TALES Connection Inspector ===");

  // 1. Test HTTP Health & API
  await new Promise((resolve) => {
    http.get("http://localhost:4000/api/health", (res) => {
      let data = "";
      res.on("data", (chunk) => { data += chunk; });
      res.on("end", () => {
        console.log("✅ HTTP API Health Check Response:", data);
        resolve();
      });
    }).on("error", (err) => {
      console.error("❌ HTTP API Error:", err.message);
      resolve();
    });
  });

  // 2. Test WebSocket Signaling Server
  await new Promise((resolve) => {
    const ws = new WebSocket("ws://localhost:4000");
    ws.on("open", () => {
      console.log("✅ WebSocket Signaling Server Connected Successfully!");
      ws.send(JSON.stringify({ type: "JOIN_STREAM", streamId: "test-stream-123" }));
      setTimeout(() => {
        ws.close();
        resolve();
      }, 500);
    });
    ws.on("error", (err) => {
      console.error("❌ WebSocket Connection Error:", err.message);
      resolve();
    });
  });

  console.log("=== Inspection Complete ===");
  process.exit(0);
}

testConnection();
