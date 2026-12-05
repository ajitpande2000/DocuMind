import Chunk from "../models/Chunk.js";
import { embed, cosineSimilarity } from "./embeddings.js";

// Find the chunks most similar to the question.
// Similarity is computed in Node so it works with any MongoDB (local or Atlas).
// For large collections, switch to MongoDB Atlas Vector Search ($vectorSearch).
export async function retrieve(question, { topK = 4, documentIds } = {}) {
  const [queryVector] = await embed([question]);

  const filter = documentIds?.length ? { documentId: { $in: documentIds } } : {};
  const chunks = await Chunk.find(filter, { documentId: 1, documentName: 1, index: 1, text: 1, embedding: 1 }).lean();

  return chunks
    .map((c) => ({ ...c, score: cosineSimilarity(queryVector, c.embedding) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, topK)
    .map(({ embedding: _embedding, ...rest }) => rest); // the vector is not needed after scoring
}
