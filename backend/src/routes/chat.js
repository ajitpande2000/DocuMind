import { Router } from "express";
import { config } from "../config/index.js";
import { heavyLimiter } from "../middleware/rateLimit.js";
import { isObjectIdArray } from "../middleware/validate.js";
import { retrieve } from "../services/retriever.js";
import { answerStream } from "../services/llm.js";
import { HttpError } from "../utils/httpError.js";
import { startNdjson } from "../utils/ndjson.js";

const router = Router();

function validateChatBody(body) {
  const { question, documentIds = [] } = body ?? {};
  if (typeof question !== "string" || !question.trim()) {
    throw new HttpError(400, "Question is required");
  }
  if (question.length > config.maxQuestionLength) {
    throw new HttpError(400, `Question must be at most ${config.maxQuestionLength} characters`);
  }
  if (!isObjectIdArray(documentIds)) {
    throw new HttpError(400, "documentIds must be an array of document IDs");
  }
  return { question: question.trim(), documentIds };
}

// POST /api/chat  { question, documentIds? }
// Streams NDJSON: {type:"sources"} first, then {type:"token"} pieces, then {type:"done"} or {type:"error"}
router.post("/", heavyLimiter, async (req, res) => {
  const { question, documentIds } = validateChatBody(req.body);

  const chunks = await retrieve(question, { topK: config.topK, documentIds });
  if (!chunks.length) throw new HttpError(400, "No documents found. Upload a document first.");

  // Stop the LLM if the user closes the page mid-answer (saves API quota)
  const controller = new AbortController();
  res.on("close", () => {
    if (!res.writableEnded) controller.abort();
  });

  const send = startNdjson(res);
  send({
    type: "sources",
    sources: chunks.map((c, i) => ({
      n: i + 1,
      documentName: c.documentName,
      chunkIndex: c.index,
      score: Number(c.score.toFixed(3)),
      text: c.text,
    })),
  });

  try {
    const result = answerStream(question, chunks, { abortSignal: controller.signal });
    let failed = false;
    for await (const part of result.fullStream) {
      if (part.type === "text-delta") {
        send({ type: "token", text: part.text });
      } else if (part.type === "error") {
        failed = true;
        console.error("LLM error:", part.error);
        send({ type: "error", message: part.error?.message || "The AI model failed to answer" });
      }
    }
    if (!failed) send({ type: "done" });
  } catch (err) {
    if (!controller.signal.aborted) {
      console.error(err);
      send({ type: "error", message: err.message || "The AI model failed to answer" });
    }
  }
  res.end();
});

export default router;
