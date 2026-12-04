import { Router } from "express";
import multer from "multer";
import Document from "../models/Document.js";
import Chunk from "../models/Chunk.js";
import { extractText } from "../services/parser.js";
import { chunkText } from "../services/chunker.js";
import { embed } from "../services/embeddings.js";

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 20 * 1024 * 1024 } });

// List documents
router.get("/", async (_req, res) => {
  const docs = await Document.find().sort({ createdAt: -1 }).lean();
  res.json(docs);
});

// Upload -> extract text -> chunk -> embed -> store
// Streams NDJSON progress events so the UI can show each stage:
//   {type:"stage", stage:"extracting"|"chunking"|"embedding"|"saving", done?, total?}
//   {type:"done", document} | {type:"error", message}
router.post("/", upload.single("file"), async (req, res) => {
  if (!req.file) return res.status(400).json({ message: "No file uploaded (field name: file)" });

  res.setHeader("Content-Type", "application/x-ndjson; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache");
  res.flushHeaders();
  const send = (obj) => res.write(JSON.stringify(obj) + "\n");

  try {
    send({ type: "stage", stage: "extracting" });
    const text = await extractText(req.file);
    if (!text.trim()) throw Object.assign(new Error("No text could be extracted from this file"), { status: 400 });

    send({ type: "stage", stage: "chunking" });
    const pieces = chunkText(text, Number(process.env.CHUNK_SIZE) || 1000, Number(process.env.CHUNK_OVERLAP) || 200);

    send({ type: "stage", stage: "embedding", done: 0, total: pieces.length });
    const vectors = await embed(pieces, {
      batchSize: 8,
      onProgress: (done, total) => send({ type: "stage", stage: "embedding", done, total }),
    });

    send({ type: "stage", stage: "saving" });
    const doc = await Document.create({
      name: req.file.originalname,
      mimeType: req.file.mimetype,
      size: req.file.size,
      chunkCount: pieces.length,
    });
    await Chunk.insertMany(
      pieces.map((t, i) => ({
        documentId: doc._id,
        documentName: doc.name,
        index: i,
        text: t,
        embedding: vectors[i],
      }))
    );

    send({ type: "done", document: doc });
  } catch (err) {
    console.error(err);
    send({ type: "error", message: err.message || "Upload failed" });
  }
  res.end();
});

// Delete a document and its chunks
router.delete("/:id", async (req, res) => {
  await Chunk.deleteMany({ documentId: req.params.id });
  await Document.findByIdAndDelete(req.params.id);
  res.json({ ok: true });
});

export default router;
