import multer from "multer";
import { config } from "../config/index.js";

export function notFound(req, res) {
  res.status(404).json({ message: `Route not found: ${req.method} ${req.originalUrl}` });
}

function resolveStatus(err) {
  if (err instanceof multer.MulterError) return err.code === "LIMIT_FILE_SIZE" ? 413 : 400;
  if (err.name === "CastError" || err.name === "ValidationError") return 400;
  return Number.isInteger(err.status) ? err.status : 500;
}

function resolveMessage(err, status) {
  if (err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE") {
    return `File is too large (max ${Math.round(config.maxUploadBytes / 1024 / 1024)} MB)`;
  }
  if (status >= 500 && config.isProduction) return "Internal server error";
  return err.message || "Internal server error";
}

// Central error handler: one consistent JSON shape for every error.
// eslint-disable-next-line no-unused-vars -- Express needs the 4-argument signature
export function errorHandler(err, _req, res, _next) {
  const status = resolveStatus(err);
  if (status >= 500) console.error(err);
  if (res.headersSent) return res.end();
  res.status(status).json({ message: resolveMessage(err, status) });
}
