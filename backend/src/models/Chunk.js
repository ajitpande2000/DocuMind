import mongoose from "mongoose";

// One piece of a document's text plus its embedding vector.
const chunkSchema = new mongoose.Schema({
  documentId: { type: mongoose.Schema.Types.ObjectId, ref: "Document", index: true, required: true },
  documentName: String,
  index: Number,
  text: { type: String, required: true },
  embedding: { type: [Number], required: true },
});

export default mongoose.model("Chunk", chunkSchema);
