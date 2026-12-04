import "dotenv/config";
import express from "express";
import cors from "cors";
import { connectDB } from "./db.js";
import documentsRouter from "./routes/documents.js";
import chatRouter from "./routes/chat.js";
import { warmUpEmbedder } from "./services/embeddings.js";

const app = express();
const PORT = process.env.PORT || 5001;

app.use(cors({ origin: process.env.CORS_ORIGIN || "http://localhost:5173" }));
app.use(express.json({ limit: "1mb" }));

app.get("/api/health", (_req, res) => res.json({ ok: true }));
app.use("/api/documents", documentsRouter);
app.use("/api/chat", chatRouter);

// Central error handler
app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(err.status || 500).json({ message: err.message || "Server error" });
});

await connectDB();
app.listen(PORT, () => console.log(`RAG API running on http://localhost:${PORT}`));
warmUpEmbedder(); // download/load the embedding model in the background
