import { Router } from "express";
import multer from "multer";
import { config } from "../config/index.js";
import Document from "../models/Document.js";
import Chunk from "../models/Chunk.js";
import { heavyLimiter } from "../middleware/rateLimit.js";
import { validateObjectIdParam } from "../middleware/validate.js";
import { SUPPORTED_EXTENSIONS, extractText, isSupportedFile } from "../services/parser.js";
import { chunkText } from "../services/chunker.js";
import { embed } from "../services/embeddings.js";
import { HttpError } from "../utils/httpError.js";
import { startNdjson } from "../utils/ndjson.js";

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: config.maxUploadBytes, files: 1 } });

// GET /api/documents: list uploaded documents, newest first
router.get("/", async (_req, res) => {
  const docs = await Document.find().sort({ createdAt: -1 }).lean();
  res.json(docs);
});

// POST /api/documents: upload -> extract text -> chunk -> embed -> store.
// Streams NDJSON progress events so the UI can show each stage:
//   {type:"stage", stage:"extracting"|"chunking"|"embedding"|"saving", done?, total?}
//   {type:"done", document} | {type:"error", message}
router.post("/", heavyLimiter, upload.single("file"), async (req, res) => {
  if (!req.file) throw new HttpError(400, "No file uploaded (field name: file)");
  if (!isSupportedFile(req.file.originalname)) {
    throw new HttpError(400, `Unsupported file type. Use: ${SUPPORTED_EXTENSIONS.join(", ")}`);
  }

  const send = startNdjson(res);
  let doc;

  try {
    send({ type: "stage", stage: "extracting" });
    const text = await extractText(req.file);
    if (!text.trim()) throw new HttpError(400, "No text could be extracted from this file");

    send({ type: "stage", stage: "chunking" });
    const pieces = chunkText(text, config.chunkSize, config.chunkOverlap);

    send({ type: "stage", stage: "embedding", done: 0, total: pieces.length });
    const vectors = await embed(pieces, {
      batchSize: 8,
      onProgress: (done, total) => send({ type: "stage", stage: "embedding", done, total }),
    });

    send({ type: "stage", stage: "saving" });
    doc = await Document.create({
      name: req.file.originalname,
      mimeType: req.file.mimetype,
      size: req.file.size,
      chunkCount: pieces.length,
    });
    await Chunk.insertMany(
      pieces.map((content, index) => ({
        documentId: doc._id,
        documentName: doc.name,
        index,
        text: content,
        embedding: vectors[index],
      })),
    );

    send({ type: "done", document: doc });
  } catch (err) {
    // Roll back a half-saved document so no orphan records remain
    if (doc) await Promise.allSettled([Chunk.deleteMany({ documentId: doc._id }), doc.deleteOne()]);
    if (!(err instanceof HttpError)) console.error(err);
    const message = err instanceof HttpError || !config.isProduction ? err.message : "Upload failed";
    send({ type: "error", message });
  }
  res.end();
});

// DELETE /api/documents/:id: delete a document and all of its chunks
router.delete("/:id", validateObjectIdParam("id"), async (req, res) => {
  const doc = await Document.findByIdAndDelete(req.params.id);
  if (!doc) throw new HttpError(404, "Document not found");
  await Chunk.deleteMany({ documentId: doc._id });
  res.json({ ok: true });
});

export default router;
