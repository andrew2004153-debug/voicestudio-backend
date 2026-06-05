const express = require("express");
const cors = require("cors");
const multer = require("multer");
const path = require("path");

const ttsRoutes = require("./routes/tts");
const sttRoutes = require("./routes/stt");
const translateRoutes = require("./routes/translate");
const cloneRoutes = require("./routes/clone");
const designRoutes = require("./routes/design");
const libraryRoutes = require("./routes/library");
const dubbingRoutes = require("./routes/dubbing");

const app = express();
const PORT = process.env.PORT || 8080;

// ── Middleware ──────────────────────────────────────────────────────────────
app.use(cors());
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ extended: true, limit: "50mb" }));

// Serve generated audio files
app.use("/audio", express.static(path.join(__dirname, "../audio_output")));

// ── Health check (Google Cloud Run requires this) ──────────────────────────
app.get("/", (req, res) => {
  res.json({
    status: "ok",
    service: "VoiceStudio AI Backend",
    version: "1.0.0",
    endpoints: [
      "POST /tts/generate",
      "POST /tts/stream",
      "POST /stt/transcribe",
      "POST /voice/translate",
      "POST /voice/clone",
      "POST /voice/design",
      "GET  /voice/library",
      "POST /dubbing/create",
    ],
  });
});

// ── Routes ─────────────────────────────────────────────────────────────────
app.use("/tts", ttsRoutes);
app.use("/stt", sttRoutes);
app.use("/voice", translateRoutes);
app.use("/voice", cloneRoutes);
app.use("/voice", designRoutes);
app.use("/voice", libraryRoutes);
app.use("/dubbing", dubbingRoutes);

// ── Global error handler ────────────────────────────────────────────────────
app.use((err, req, res, next) => {
  console.error("❌ Server error:", err.message);
  res.status(500).json({
    error: err.message || "Internal server error",
    suggestion: "Check your API keys in .env and try again.",
  });
});

app.listen(PORT, () => {
  console.log(`✅ VoiceStudio AI running on port ${PORT}`);
});

module.exports = app;
