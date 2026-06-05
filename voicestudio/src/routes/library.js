const express = require("express");
const axios = require("axios");
const router = express.Router();
const { clonedVoices } = require("./clone");
require("dotenv").config();

const ELEVENLABS_BASE = "https://api.elevenlabs.io/v1";

// ── GET /voice/library ─────────────────────────────────────────────────────
router.get("/library", async (req, res) => {
  try {
    const {
      type = "all",
      language,
      gender,
      page = 1,
      page_size = 20,
    } = req.query;

    // Fetch all voices from ElevenLabs (includes pre-built + your cloned voices)
    const elevenlabsResp = await axios.get(`${ELEVENLABS_BASE}/voices`, {
      headers: { "xi-api-key": process.env.ELEVENLABS_API_KEY },
    });

    let voices = elevenlabsResp.data.voices.map((v) => ({
      voice_id: v.voice_id,
      name: v.name,
      type: v.category === "cloned" ? "cloned" : v.category === "generated" ? "designed" : "pre_built",
      language: v.labels?.language || "en",
      gender: v.labels?.gender || "neutral",
      accent: v.labels?.accent || "",
      description: v.description || "",
      preview_url: v.preview_url || null,
    }));

    // Filter
    if (type !== "all")   voices = voices.filter((v) => v.type === type);
    if (language)         voices = voices.filter((v) => v.language.startsWith(language.split("-")[0]));
    if (gender)           voices = voices.filter((v) => v.gender === gender);

    // Paginate
    const start = (Number(page) - 1) * Number(page_size);
    const paginated = voices.slice(start, start + Number(page_size));

    res.json({
      voices: paginated,
      total: voices.length,
      page: Number(page),
      page_size: Number(page_size),
      tip: "Use any voice_id from this list in your /tts/generate or /voice/translate requests.",
    });
  } catch (err) {
    const msg = err.response?.data?.detail?.message || err.message;
    res.status(500).json({ error: msg, suggestion: "Check your ELEVENLABS_API_KEY in .env" });
  }
});

module.exports = router;
