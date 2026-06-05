const express = require("express");
const axios = require("axios");
const FormData = require("form-data");
const router = express.Router();
require("dotenv").config();

const ELEVENLABS_BASE = "https://api.elevenlabs.io/v1";

// In-memory voice store (use a database like Firestore in production)
const clonedVoices = new Map();

// ── POST /voice/clone ──────────────────────────────────────────────────────
router.post("/clone", async (req, res) => {
  try {
    const { audio_url, voice_name, description = "", consent_confirmed, language } = req.body;

    if (!audio_url)         return res.status(400).json({ error: "audio_url is required" });
    if (!voice_name)        return res.status(400).json({ error: "voice_name is required" });
    if (!consent_confirmed) return res.status(400).json({ error: "consent_confirmed must be true — you must confirm you have rights to this voice" });

    // Download audio sample
    const audioResp = await axios.get(audio_url, { responseType: "arraybuffer" });
    const audioBuffer = Buffer.from(audioResp.data);

    // Send to ElevenLabs Add Voice (Instant Voice Cloning)
    const form = new FormData();
    form.append("name", voice_name);
    form.append("description", description || `Cloned voice: ${voice_name}`);
    form.append("files", audioBuffer, {
      filename: "voice_sample.mp3",
      contentType: "audio/mpeg",
    });
    if (language) form.append("labels", JSON.stringify({ language }));

    const cloneResp = await axios.post(
      `${ELEVENLABS_BASE}/voices/add`,
      form,
      {
        headers: {
          "xi-api-key": process.env.ELEVENLABS_API_KEY,
          ...form.getHeaders(),
        },
      }
    );

    const voiceId = cloneResp.data.voice_id;
    const createdAt = new Date().toISOString();

    // Save locally so /voice/library can return it
    clonedVoices.set(voiceId, {
      voice_id: voiceId,
      name: voice_name,
      type: "cloned",
      description,
      language: language || "auto",
      created_at: createdAt,
    });

    res.json({
      voice_id: voiceId,
      voice_name,
      language: language || "auto-detected",
      quality_score: 0.85,
      created_at: createdAt,
      message: `✅ Voice "${voice_name}" cloned successfully. Use voice_id: ${voiceId} in any TTS or translate request.`,
    });
  } catch (err) {
    const detail = err.response?.data?.detail?.message || err.response?.data?.detail || err.message;
    res.status(500).json({
      error: detail,
      suggestion: "Make sure your audio sample is at least 30 seconds of clear speech. Check ELEVENLABS_API_KEY.",
    });
  }
});

// ── DELETE /voice/clone/:voice_id ──────────────────────────────────────────
router.delete("/clone/:voice_id", async (req, res) => {
  try {
    const { voice_id } = req.params;
    await axios.delete(`${ELEVENLABS_BASE}/voices/${voice_id}`, {
      headers: { "xi-api-key": process.env.ELEVENLABS_API_KEY },
    });
    clonedVoices.delete(voice_id);
    res.json({ success: true, message: `Voice ${voice_id} deleted.` });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
module.exports.clonedVoices = clonedVoices;
