import path from "node:path";
import { PDFParse } from "pdf-parse";

export const SUPPORTED_EXTENSIONS = [".pdf", ".txt", ".md", ".csv", ".json"];

// Turn an uploaded file buffer into plain text.
export async function extractText(file) {
  const ext = path.extname(file.originalname).toLowerCase();

  if (ext === ".pdf") {
    const parser = new PDFParse({ data: file.buffer });
    try {
      const result = await parser.getText();
      return result.text.replace(/\n*-- \d+ of \d+ --\n*/g, "\n\n"); // drop page markers
    } finally {
      await parser.destroy();
    }
  }

  if (SUPPORTED_EXTENSIONS.includes(ext)) {
    return file.buffer.toString("utf8");
  }

  const err = new Error(`Unsupported file type "${ext}". Use: ${SUPPORTED_EXTENSIONS.join(", ")}`);
  err.status = 400;
  throw err;
}
