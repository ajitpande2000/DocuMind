import express from "express";
import cors from "cors";
import helmet from "helmet";
import mongoose from "mongoose";
import { config, validateConfig } from "./config/index.js";
import { connectDB } from "./db.js";
import documentsRouter from "./routes/documents.js";
import chatRouter from "./routes/chat.js";
import { apiLimiter } from "./middleware/rateLimit.js";
import { errorHandler, notFound } from "./middleware/errorHandler.js";
import { warmUpEmbedder } from "./services/embeddings.js";

const app = express();

if (config.trustProxy) app.set("trust proxy", config.trustProxy);
app.use(helmet());
app.use(cors({ origin: config.corsOrigins }));
app.use(express.json({ limit: "100kb" }));

app.get("/api/health", (_req, res) => res.json({ ok: true }));
app.use("/api", apiLimiter);
app.use("/api/documents", documentsRouter);
app.use("/api/chat", chatRouter);

app.use(notFound);
app.use(errorHandler);

async function start() {
  validateConfig();
  try {
    await connectDB(config.mongoUri);
  } catch (err) {
    console.error(`✖ Could not connect to MongoDB at ${config.mongoUri}: ${err.message}`);
    process.exit(1);
  }

  const server = app.listen(config.port, () => {
    console.log(`DocuMind API running on http://localhost:${config.port}`);
  });
  warmUpEmbedder(); // load the embedding model in the background

  const shutdown = (signal) => {
    console.log(`${signal} received, shutting down…`);
    server.close(async () => {
      await mongoose.disconnect();
      process.exit(0);
    });
  };
  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
}

start();
