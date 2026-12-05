import { fileURLToPath } from "node:url";
import { pipeline, env } from "@huggingface/transformers";

// Local embedding model (runs on CPU, no API key). Produces 384-dim vectors.
// The model (~90 MB, fp32) is downloaded on first use and cached in backend/.cache
// (resolved from this file, so it works whatever folder Node is started from).
env.cacheDir = fileURLToPath(new URL("../../.cache", import.meta.url));
const MODEL = "Xenova/all-MiniLM-L6-v2";

let extractorPromise;
function getExtractor() {
  extractorPromise ??= pipeline("feature-extraction", MODEL, { dtype: "fp32" });
  return extractorPromise;
}

export function warmUpEmbedder() {
  getExtractor()
    .then(() => console.log(`Embedding model ready (${MODEL})`))
    .catch((e) => console.error("Failed to load embedding model:", e.message));
}

// Embed an array of strings -> array of normalized vectors.
// onProgress(done, total) is called after each batch.
export async function embed(texts, { batchSize = 16, onProgress } = {}) {
  const extractor = await getExtractor();
  const vectors = [];
  for (let i = 0; i < texts.length; i += batchSize) {
    const output = await extractor(texts.slice(i, i + batchSize), { pooling: "mean", normalize: true });
    vectors.push(...output.tolist());
    onProgress?.(vectors.length, texts.length);
  }
  return vectors;
}

// Vectors are normalized, so the dot product equals cosine similarity
export function cosineSimilarity(a, b) {
  let dot = 0;
  for (let i = 0; i < a.length; i++) dot += a[i] * b[i];
  return dot;
}
