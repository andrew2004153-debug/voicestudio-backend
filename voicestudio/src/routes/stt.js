const express = require("express");
const axios = require("axios");
const FormData = require("form-data");
const router = express.Router();
require("dotenv").config();

// ── POST /stt/transcribe ───────────────────────────────────────────────────
router.post("/transcribe", async (req, res) => {
  try {
    const {
      audio_url,
      language,
      output_format = "text",
      diarize = false,
      timestamps = false,
      punctuate = true,
    } = req.body;

    if (!audio_url) {
      return res.status(400).json({ error: 'Missing required field: "audio_url"' });
    }

    // Step 1: Download the audio from the URL
    const audioResponse = await axios.get(audio_url, { responseType: "arraybuffer" });
    const audioBuffer = Buffer.from(audioResponse.data);

    // Step 2: Send to OpenAI Whisper
    const form = new FormData();
    form.append("file", audioBuffer, {
      filename: "audio.mp3",
      contentType: "audio/mpeg",
    });
    form.append("model", "whisper-1");
    form.append("response_format", timestamps ? "verbose_json" : "json");
    if (language) form.append("language", language.split("-")[0]); // e.g. "hi" from "hi-IN"

    const whisperRes = await axios.post(
      "https://api.openai.com/v1/audio/transcriptions",
      form,
      {
        headers: {
          Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
          ...form.getHeaders(),
        },
      }
    );

    const result = whisperRes.data;
    const detectedLang = result.language || language || "auto";

    // Step 3: Format output
    let transcript = result.text || "";
    let subtitleUrl = null;

    // Generate SRT or VTT if requested
    if ((output_format === "srt" || output_format === "vtt") && result.segments) {
      const subtitleContent = buildSubtitles(result.segments, output_format);
      // In production, save to cloud storage. Here we return inline.
      subtitleUrl = `data:text/plain;charset=utf-8,${encodeURIComponent(subtitleContent)}`;
    }

    res.json({
      transcript,
      language_detected: detectedLang,
      duration_seconds: result.duration || null,
      speakers: diarize ? [{ speaker: "Speaker 1", text: transcript }] : [],
      words: timestamps && result.words ? result.words : [],
      subtitle_url: subtitleUrl,
      format: output_format,
    });
  } catch (err) {
    const msg = err.response?.data?.error?.message || err.message;
    res.status(500).json({ error: msg, suggestion: "Check your OPENAI_API_KEY in .env" });
  }
});

// ── Build SRT/VTT subtitle content from segments ──────────────────────────
function buildSubtitles(segments, format) {
  if (format === "vtt") {
    let vtt = "WEBVTT\n\n";
    segments.forEach((seg, i) => {
      vtt += `${i + 1}\n`;
      vtt += `${toVttTime(seg.start)} --> ${toVttTime(seg.end)}\n`;
      vtt += `${seg.text.trim()}\n\n`;
    });
    return vtt;
  }
  // SRT
  let srt = "";
  segments.forEach((seg, i) => {
    srt += `${i + 1}\n`;
    srt += `${toSrtTime(seg.start)} --> ${toSrtTime(seg.end)}\n`;
    srt += `${seg.text.trim()}\n\n`;
  });
  return srt;
}

function toSrtTime(seconds) {
  const h = Math.floor(seconds / 3600).toString().padStart(2, "0");
  const m = Math.floor((seconds % 3600) / 60).toString().padStart(2, "0");
  const s = Math.floor(seconds % 60).toString().padStart(2, "0");
  const ms = Math.round((seconds % 1) * 1000).toString().padStart(3, "0");
  return `${h}:${m}:${s},${ms}`;
}

function toVttTime(seconds) {
  return toSrtTime(seconds).replace(",", ".");
}

module.exports = router;
