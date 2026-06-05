const express = require("express");
const axios = require("axios");
const router = express.Router();
const { saveAudioFile, requireFields } = require("../utils/helpers");
require("dotenv").config();

const ELEVENLABS_BASE = "https://api.elevenlabs.io/v1";

// ── Default voice IDs from ElevenLabs free tier ────────────────────────────
const DEFAULT_VOICES = {
  male:    "TxGEqnHWrfWFTfGW9XjX",   // Josh
  female:  "EXAVITQu4vr4xnSDxMaL",   // Bella
  neutral: "21m00Tcm4TlvDq8ikWAM",   // Rachel
};

// ── POST /tts/generate ─────────────────────────────────────────────────────
router.post("/generate", async (req, res) => {
  try {
    const {
      text,
      voice_id,
      output_format = "mp3",
      speed = 1.0,
      stability = 0.5,
      clarity = 0.75,
      style_exaggeration = 0,
      emotion = "neutral",
    } = req.body;

    requireFields(req.body, ["text"]);

    const selectedVoice = voice_id || DEFAULT_VOICES.neutral;

    // Call ElevenLabs TTS API
    const response = await axios.post(
      `${ELEVENLABS_BASE}/text-to-speech/${selectedVoice}`,
      {
        text,
        model_id: "eleven_multilingual_v2",   // supports 29 languages
        voice_settings: {
          stability,
          similarity_boost: clarity,
          style: style_exaggeration,
          use_speaker_boost: true,
          speaking_rate: speed,
        },
      },
      {
        headers: {
          "xi-api-key": process.env.ELEVENLABS_API_KEY,
          "Content-Type": "application/json",
          Accept: "audio/mpeg",
        },
        responseType: "arraybuffer",
      }
    );

    const audioBuffer = Buffer.from(response.data);
    const audioUrl = await saveAudioFile(audioBuffer, output_format);
    const durationEstimate = Math.ceil(text.split(" ").length / 2.5); // rough estimate

    res.json({
      audio_url: audioUrl,
      duration_seconds: durationEstimate,
      language_detected: "auto",
      voice_used: selectedVoice,
      format: output_format,
    });
  } catch (err) {
    const msg = err.response?.data?.detail?.message || err.message;
    res.status(500).json({ error: msg, suggestion: "Check your ELEVENLABS_API_KEY in .env" });
  }
});

// ── POST /tts/stream ───────────────────────────────────────────────────────
router.post("/stream", async (req, res) => {
  try {
    const { text, voice_id, output_format = "mp3" } = req.body;
    requireFields(req.body, ["text"]);

    const selectedVoice = voice_id || DEFAULT_VOICES.neutral;

    res.setHeader("Content-Type", "audio/mpeg");
    res.setHeader("Transfer-Encoding", "chunked");
    res.setHeader("X-Voice-Used", selectedVoice);

    const response = await axios.post(
      `${ELEVENLABS_BASE}/text-to-speech/${selectedVoice}/stream`,
      {
        text,
        model_id: "eleven_multilingual_v2",
        voice_settings: { stability: 0.5, similarity_boost: 0.75 },
      },
      {
        headers: {
          "xi-api-key": process.env.ELEVENLABS_API_KEY,
          "Content-Type": "application/json",
          Accept: "audio/mpeg",
        },
        responseType: "stream",
      }
    );

    response.data.pipe(res);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
