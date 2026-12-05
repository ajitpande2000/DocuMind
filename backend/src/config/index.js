import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

// Load backend/.env relative to this file, so it works whatever folder Node is started from
dotenv.config({ path: fileURLToPath(new URL("../../.env", import.meta.url)), quiet: true });

const toInt = (value, fallback, { min = 1 } = {}) => {
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) && n >= min ? n : fallback;
};

const chunkSize = toInt(process.env.CHUNK_SIZE, 1000, { min: 100 });

// All environment-based settings live here, parsed and validated once.
export const config = Object.freeze({
  isProduction: process.env.NODE_ENV === "production",
  port: toInt(process.env.PORT, 5001),
  mongoUri: process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/documind",
  corsOrigins: (process.env.CORS_ORIGIN || "http://localhost:5173").split(",").map((s) => s.trim()),
  trustProxy: toInt(process.env.TRUST_PROXY, 0, { min: 0 }),

  groqApiKey: process.env.GROQ_API_KEY,
  groqModel: process.env.GROQ_MODEL || "openai/gpt-oss-120b",

  chunkSize,
  chunkOverlap: Math.min(toInt(process.env.CHUNK_OVERLAP, 200, { min: 0 }), Math.floor(chunkSize / 2)),
  topK: toInt(process.env.TOP_K, 4),

  maxUploadBytes: toInt(process.env.MAX_UPLOAD_MB, 20) * 1024 * 1024,
  maxQuestionLength: toInt(process.env.MAX_QUESTION_LENGTH, 2000),

  rateLimit: {
    windowMs: toInt(process.env.RATE_LIMIT_WINDOW_MS, 15 * 60 * 1000),
    max: toInt(process.env.RATE_LIMIT_MAX, 300),
    llmWindowMs: toInt(process.env.LLM_RATE_LIMIT_WINDOW_MS, 60 * 1000),
    llmMax: toInt(process.env.LLM_RATE_LIMIT_MAX, 15),
  },
});

export function validateConfig() {
  if (!config.groqApiKey || config.groqApiKey === "your_groq_api_key_here") {
    console.warn("⚠ GROQ_API_KEY is not set: uploads will work, but questions will fail.");
  }
}
