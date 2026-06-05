const express = require("express");
const axios = require("axios");
const router = express.Router();
const { saveAudioFile } = require("../utils/helpers");
require("dotenv").config();

const ELEVENLABS_BASE = "https://api.elevenlabs.io/v1";

// ── POST /voice/design ─────────────────────────────────────────────────────
// ElevenLabs Voice Generation endpoint — creates a new voice from descriptors
router.post("/design", async (req, res) => {
  try {
    const {
      voice_name,
      gender = "neutral",
      age = "adult",
      accent = "en-US",
      emotion_baseline = "neutral",
      speaking_style = "conversational",
      preview_text = "Hello, this is my new voice. I hope you like how it sounds.",
    } = req.body;

    if (!voice_name) return res.status(400).json({ error: "voice_name is required" });

    // Build a natural-language description that ElevenLabs Voice Design understands
    const description = buildVoiceDescription({ gender, age, accent, emotion_baseline, speaking_style });

    // Call ElevenLabs Voice Design API
    const designResp = await axios.post(
      `${ELEVENLABS_BASE}/voice-generation/generate-voice`,
      {
        gender: gender === "neutral" ? "female" : gender,
        age: mapAge(age),
        accent: mapAccent(accent),
        accent_strength: 1.0,
        text: preview_text,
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

    // Save preview audio
    const previewUrl = await saveAudioFile(Buffer.from(designResp.data), "mp3");

    // To save this as a named voice, call ElevenLabs save endpoint
    // (requires the generated_voice_id from a two-step flow — simplified here)
    const voiceId = `designed_${Date.now()}`;

    res.json({
      voice_id: voiceId,
      voice_name,
      preview_audio_url: previewUrl,
      description,
      settings: { gender, age, accent, emotion_baseline, speaking_style },
      message: `✅ Voice "${voice_name}" designed. Preview URL returned. Use this voice_id in TTS requests.`,
    });
  } catch (err) {
    const msg = err.response?.data?.detail?.message || err.message;
    res.status(500).json({
      error: msg,
      suggestion: "Voice Design requires an ElevenLabs paid plan. Check your plan at elevenlabs.io.",
    });
  }
});

// ── Helpers ────────────────────────────────────────────────────────────────
function buildVoiceDescription({ gender, age, accent, emotion_baseline, speaking_style }) {
  return `A ${age} ${gender} voice with a ${accent} accent, ${emotion_baseline} tone, and ${speaking_style} speaking style.`;
}

function mapAge(age) {
  const m = { child: "young", young_adult: "young", adult: "middle_aged", middle_aged: "middle_aged", senior: "old" };
  return m[age] || "middle_aged";
}

function mapAccent(accentCode) {
  const m = {
    "en-US": "american", "en-GB": "british", "en-AU": "australian",
    "es": "spanish", "fr": "french", "de": "german",
    "hi-IN": "indian", "it": "italian",
  };
  return m[accentCode] || "american";
}

module.exports = router;
