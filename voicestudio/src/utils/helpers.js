const fs = require("fs-extra");
const path = require("path");
const { v4: uuidv4 } = require("uuid");
require("dotenv").config();

const OUTPUT_DIR = path.join(__dirname, "../../audio_output");

// ── Save audio buffer to disk and return a public URL ──────────────────────
// In production you'd upload to S3/GCS/Cloudinary instead.
// For local dev, we serve files from /audio static route.
async function saveAudioFile(buffer, format = "mp3") {
  await fs.ensureDir(OUTPUT_DIR);
  const filename = `${uuidv4()}.${format}`;
  const filepath = path.join(OUTPUT_DIR, filename);
  await fs.writeFile(filepath, buffer);
  const baseUrl = process.env.BASE_URL || "http://localhost:8080";
  return `${baseUrl}/audio/${filename}`;
}

// ── Detect language name from BCP-47 code ─────────────────────────────────
function langName(code) {
  const map = {
    "en": "English", "en-US": "English (US)", "en-GB": "English (UK)",
    "hi": "Hindi", "hi-IN": "Hindi", "te-IN": "Telugu", "ta-IN": "Tamil",
    "es": "Spanish", "es-ES": "Spanish", "fr": "French", "fr-FR": "French",
    "de": "German", "ja": "Japanese", "ja-JP": "Japanese",
    "zh": "Chinese", "zh-CN": "Chinese (Simplified)",
    "ar": "Arabic", "ar-SA": "Arabic", "pt": "Portuguese",
    "ko": "Korean", "ko-KR": "Korean", "ru": "Russian",
  };
  return map[code] || code;
}

// ── Validate required fields ───────────────────────────────────────────────
function requireFields(body, fields) {
  for (const f of fields) {
    if (!body[f] && body[f] !== false) {
      throw new Error(`Missing required field: "${f}"`);
    }
  }
}

module.exports = { saveAudioFile, langName, requireFields };
