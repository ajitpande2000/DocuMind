import { Router } from "express";
import { retrieve } from "../services/retriever.js";
import { answerStream } from "../services/llm.js";


const router = Router();

// POST /api/chat  { question, documentIds? }
// Streams newline-delimited JSON: {type:"sources"} first, then {type:"token"} pieces, then {type:"done"}
router.post("/", async (req, res) => {
  const { question, documentIds } = req.body ?? {};
  if (typeof question !== "string" || !question.trim()) {
    return res.status(400).json({ message: "Question is required" });
  }

  const chunks = await retrieve(question, { topK: Number(process.env.TOP_K) || 4, documentIds });
  if (!chunks.length) {
    return res.status(400).json({ message: "No documents found. Upload a document first." });
  }

  res.setHeader("Content-Type", "application/x-ndjson; charset=utf-8");
  const send = (obj) => res.write(JSON.stringify(obj) + "\n");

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
    const result = answerStream(question, chunks);
    let failed = false;
    for await (const part of result.fullStream) {
      if (part.type === "text-delta") send({ type: "token", text: part.text });
      else if (part.type === "error") {
        failed = true;
        send({ type: "error", message: part.error?.message || "LLM error" });
      }
    }
    if (!failed) send({ type: "done" });
  } catch (err) {
    console.error(err);
    send({ type: "error", message: err.message || "LLM error" });
  }
  res.end();
});

export default router;
