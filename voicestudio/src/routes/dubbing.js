const express = require("express");
const axios = require("axios");
const FormData = require("form-data");
const router = express.Router();
require("dotenv").config();

const ELEVENLABS_BASE = "https://api.elevenlabs.io/v1";

// ── POST /dubbing/create ───────────────────────────────────────────────────
// Uses ElevenLabs Dubbing API — the most powerful dubbing pipeline available
router.post("/create", async (req, res) => {
  try {
    const {
      media_url,
      target_language,
      source_language,
      include_subtitles = true,
      subtitle_format = "srt",
      preserve_background_audio = true,
    } = req.body;

    if (!media_url)       return res.status(400).json({ error: "media_url is required" });
    if (!target_language) return res.status(400).json({ error: "target_language is required" });

    // Step 1: Create dubbing job
    const form = new FormData();
    form.append("target_lang", target_language.split("-")[0]);
    form.append("mode", "automatic");
    form.append("source_url", media_url);
    if (source_language) form.append("source_lang", source_language.split("-")[0]);
    form.append("num_speakers", 0); // 0 = auto-detect

    const createResp = await axios.post(
      `${ELEVENLABS_BASE}/dubbing`,
      form,
      {
        headers: {
          "xi-api-key": process.env.ELEVENLABS_API_KEY,
          ...form.getHeaders(),
        },
      }
    );

    const { dubbing_id, expected_duration_sec } = createResp.data;

    // Step 2: Poll until complete (with timeout of 10 minutes)
    const dubbedUrl = await pollDubbingJob(dubbing_id, target_language);

    // Step 3: Fetch subtitle if requested
    let subtitleUrl = null;
    if (include_subtitles) {
      subtitleUrl = await fetchDubbingSubtitle(dubbing_id, target_language, subtitle_format);
    }

    res.json({
      dubbed_media_url: dubbedUrl,
      subtitle_url: subtitleUrl,
      dubbing_id,
      source_language: source_language || "auto-detected",
      target_language,
      expected_duration_sec,
      message: `✅ Dubbing complete. Download your dubbed file at the dubbed_media_url.`,
    });
  } catch (err) {
    const msg = err.response?.data?.detail?.message || err.message;
    res.status(500).json({
      error: msg,
      suggestion: "Dubbing requires ElevenLabs paid plan. Ensure media_url is a publicly accessible URL.",
    });
  }
});

// ── Poll dubbing job until status = "dubbed" ───────────────────────────────
async function pollDubbingJob(dubbingId, targetLang, maxWaitMs = 600000) {
  const startTime = Date.now();
  while (Date.now() - startTime < maxWaitMs) {
    await sleep(5000);
    const statusResp = await axios.get(
      `${ELEVENLABS_BASE}/dubbing/${dubbingId}`,
      { headers: { "xi-api-key": process.env.ELEVENLABS_API_KEY } }
    );
    const { status, error } = statusResp.data;
    if (status === "dubbed") {
      // Return audio download URL
      const langCode = targetLang.split("-")[0];
      return `${ELEVENLABS_BASE}/dubbing/${dubbingId}/audio/${langCode}`;
    }
    if (status === "failed") throw new Error(`Dubbing failed: ${error}`);
  }
  throw new Error("Dubbing timed out after 10 minutes.");
}

// ── Fetch subtitle file from ElevenLabs ────────────────────────────────────
async function fetchDubbingSubtitle(dubbingId, targetLang, format) {
  try {
    const langCode = targetLang.split("-")[0];
    const subtitleResp = await axios.get(
      `${ELEVENLABS_BASE}/dubbing/${dubbingId}/transcript/${langCode}?format_type=${format}`,
      { headers: { "xi-api-key": process.env.ELEVENLABS_API_KEY } }
    );
    // Return as data URI so Google Flow can handle it inline
    return `data:text/plain;charset=utf-8,${encodeURIComponent(subtitleResp.data)}`;
  } catch {
    return null;
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

module.exports = router;
