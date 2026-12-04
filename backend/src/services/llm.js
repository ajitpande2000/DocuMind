import { createGroq } from "@ai-sdk/groq";
import { streamText } from "ai";

const groq = createGroq({ apiKey: process.env.GROQ_API_KEY });
const MODEL = process.env.GROQ_MODEL || "openai/gpt-oss-120b";

const SYSTEM_PROMPT = `You are a helpful assistant that answers questions using ONLY the provided context.
- If the answer is not in the context, say "I couldn't find that in the uploaded documents."
- Cite sources inline like [1], [2] matching the numbered context blocks.
- Be concise and use markdown where helpful.`;

export function answerStream(question, chunks) {
  const context = chunks
    .map((c, i) => `[${i + 1}] (from "${c.documentName}")\n${c.text}`)
    .join("\n\n---\n\n");

  return streamText({
    model: groq(MODEL),
    system: SYSTEM_PROMPT,
    prompt: `Context:\n${context}\n\nQuestion: ${question}`,
    temperature: 0.2,
    onError: () => {}, // errors are forwarded to the client via fullStream
  });
}
