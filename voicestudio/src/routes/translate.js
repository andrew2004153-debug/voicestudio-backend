const express = require("express");
const axios = require("axios");
const FormData = require("form-data");
const router = express.Router();
const { saveAudioFile, requireFields } = require("../utils/helpers");
require("dotenv").config();

const ELEVENLABS_BASE = "https://api.elevenlabs.io/v1";
const DEFAULT_VOICE = "21m00Tcm4TlvDq8ikWAM"; // Rachel (neutral)

// ── POST /voice/translate ──────────────────────────────────────────────────
// Pipeline: audio/text → Whisper STT → DeepL/Google Translate → ElevenLabs TTS
router.post("/translate", async (req, res) => {
  try {
    const {
      input_text,
      audio_url,
      source_language,
      target_language,
      voice_id,
      output_format = "mp3",
    } = req.body;

    requireFields(req.body, ["target_language"]);

    if (!input_text && !audio_url) {
      return res.status(400).json({ error: "Provide either input_text or audio_url" });
    }

    // ── Step 1: Get source text ────────────────────────────────────────────
    let sourceText = input_text;
    let detectedLang = source_language || "auto";

    if (audio_url && !input_text) {
      const audioResp = await axios.get(audio_url, { responseType: "arraybuffer" });
      const form = new FormData();
      form.append("file", Buffer.from(audioResp.data), { filename: "audio.mp3", contentType: "audio/mpeg" });
      form.append("model", "whisper-1");
      form.append("response_format", "json");
      if (source_language) form.append("language", source_language.split("-")[0]);

      const whisperRes = await axios.post(
        "https://api.openai.com/v1/audio/transcriptions",
        form,
        { headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, ...form.getHeaders() } }
      );
      sourceText = whisperRes.data.text;
      detectedLang = whisperRes.data.language || detectedLang;
    }

    // ── Step 2: Translate text ─────────────────────────────────────────────
    const translatedText = await translateText(sourceText, target_language);

    // ── Step 3: Synthesise translated text to speech ───────────────────────
    const selectedVoice = voice_id || DEFAULT_VOICE;
    const ttsResp = await axios.post(
      `${ELEVENLABS_BASE}/text-to-speech/${selectedVoice}`,
      {
        text: translatedText,
        model_id: "eleven_multilingual_v2",
        voice_settings: { stability: 0.5, similarity_boost: 0.75 },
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

    const audioBuffer = Buffer.from(ttsResp.data);
    const audioUrl = await saveAudioFile(audioBuffer, output_format);

    res.json({
      translated_text: translatedText,
      original_text: sourceText,
      audio_url: audioUrl,
      source_language_detected: detectedLang,
      target_language,
      duration_seconds: Math.ceil(translatedText.split(" ").length / 2.5),
    });
  } catch (err) {
    const msg = err.response?.data?.detail?.message || err.response?.data?.error?.message || err.message;
    res.status(500).json({ error: msg });
  }
});

// ── Translation helper — tries DeepL first, falls back to Google ──────────
async function translateText(text, targetLang) {
  // Normalise target language code
  const targetCode = targetLang.split("-")[0].toUpperCase(); // e.g. "HI" from "hi-IN"

  // Try DeepL if key exists
  if (process.env.DEEPL_API_KEY) {
    try {
      const resp = await axios.post(
        "https://api-free.deepl.com/v2/translate",
        new URLSearchParams({ text, target_lang: targetCode }).toString(),
        {
          headers: {
            Authorization: `DeepL-Auth-Key ${process.env.DEEPL_API_KEY}`,
            "Content-Type": "application/x-www-form-urlencoded",
          },
        }
      );
      return resp.data.translations[0].text;
    } catch (e) {
      console.warn("DeepL failed, falling back to Google Translate:", e.message);
    }
  }

  // Fall back to Google Translate REST API (free tier)
  const googleResp = await axios.get(
    `https://translation.googleapis.com/language/translate/v2`,
    {
      params: {
        q: text,
        target: targetLang.split("-")[0],
        key: process.env.GOOGLE_CLOUD_API_KEY,
      },
    }
  );
  return googleResp.data.data.translations[0].translatedText;
}

module.exports = router;
