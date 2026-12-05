import mongoose from "mongoose";

const documentSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    mimeType: String,
    size: Number,
    chunkCount: { type: Number, default: 0 },
  },
  { timestamps: true },
);

export default mongoose.model("Document", documentSchema);
