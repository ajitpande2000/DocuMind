import path from "node:path";
import { PDFParse } from "pdf-parse";
import { HttpError } from "../utils/httpError.js";

export const SUPPORTED_EXTENSIONS = [".pdf", ".txt", ".md", ".csv", ".json"];

export function isSupportedFile(filename) {
  return SUPPORTED_EXTENSIONS.includes(path.extname(filename).toLowerCase());
}

// Turn an uploaded file buffer into plain text.
export async function extractText(file) {
  const ext = path.extname(file.originalname).toLowerCase();

  if (ext === ".pdf") {
    const parser = new PDFParse({ data: file.buffer });
    try {
      const result = await parser.getText();
      return result.text.replace(/\n*-- \d+ of \d+ --\n*/g, "\n\n"); // drop page markers
    } catch {
      throw new HttpError(400, "Could not read this PDF. It may be corrupted or password-protected.");
    } finally {
      await parser.destroy();
    }
  }

  if (SUPPORTED_EXTENSIONS.includes(ext)) {
    return file.buffer.toString("utf8");
  }

  throw new HttpError(400, `Unsupported file type "${ext || "unknown"}". Use: ${SUPPORTED_EXTENSIONS.join(", ")}`);
}
