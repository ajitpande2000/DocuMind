# DocuMind

Chat with your documents. A simple RAG app built with React, Node and MongoDB.

Upload documents, store their embeddings in MongoDB, then ask questions answered only from those documents, with sources.

## How it works

For the full upload and question flows with diagrams, see **[docs/HOW-IT-WORKS.md](docs/HOW-IT-WORKS.md)**.

```
Upload:   file → extract text → split into chunks → embed each chunk → save in MongoDB (chunks collection)
Ask:      question → embed → cosine similarity vs stored chunks → top K chunks → LLM (Groq) → streamed answer + sources
```

| Piece       | Choice                                                                 |
|-------------|------------------------------------------------------------------------|
| Frontend    | React 19 + Vite + Tailwind (`frontend/`)                               |
| Backend     | Node + Express 5 (`backend/`)                                          |
| Database    | MongoDB via Mongoose: `documents` and `chunks` (text + 384-dim vector) |
| Embeddings  | Local `Xenova/all-MiniLM-L6-v2` via Transformers.js (no API key)      |
| LLM         | Groq (`openai/gpt-oss-120b`) via Vercel AI SDK                        |
| File types  | PDF, TXT, MD, CSV, JSON                                                |

## Run it

Prerequisites: Node 20+, MongoDB running locally (or an Atlas URI), and a Groq API key.

```bash
# 1. Backend
cd backend
npm install
cp .env.example .env      # then set GROQ_API_KEY (and MONGODB_URI if not local)
npm run dev               # http://localhost:5001

# 2. Frontend (new terminal)
cd frontend
npm install
npm run dev               # http://localhost:5173
```

The first start downloads the embedding model (~25 MB) into `backend/.cache`.

## API

| Method | Route                 | Description                                                  |
|--------|-----------------------|--------------------------------------------------------------|
| GET    | `/api/documents`      | List uploaded documents                                      |
| POST   | `/api/documents`      | Upload (multipart, field `file`). Streams NDJSON progress: `stage` (extracting, chunking, embedding done/total, saving), then `done` |
| DELETE | `/api/documents/:id`  | Delete a document and its chunks                             |
| POST   | `/api/chat`           | `{ question, documentIds? }`. Streams NDJSON: `sources`, `token`…, `done` |

## Key files

- `backend/src/services/chunker.js`: text splitting (`CHUNK_SIZE`, `CHUNK_OVERLAP`)
- `backend/src/services/embeddings.js`: local embedding model
- `backend/src/services/retriever.js`: similarity search
- `backend/src/services/llm.js`: prompt and LLM call
- `backend/src/routes/`: REST endpoints

## Development

Both apps have the same scripts:

```bash
npm run lint           # oxlint: catches bugs and unused code
npm run format         # Prettier: formats the code
npm run format:check   # Prettier: check only (useful in CI)
```

Code style is shared through `.prettierrc.json` and `.editorconfig` at the project root.

### Backend structure

```
backend/src/
├── server.js              # app setup, middleware, startup and shutdown
├── db.js                  # MongoDB connection
├── config/index.js        # every .env setting, parsed and validated in one place
├── middleware/            # error handler, rate limiting, input validation
├── models/                # Mongoose schemas: Document, Chunk
├── routes/                # /api/documents, /api/chat
├── services/              # parser, chunker, embeddings, retriever, llm
└── utils/                 # HttpError, NDJSON streaming helper
```

## Scaling up

Similarity is computed in Node over all chunks, which is fine for hundreds of documents. For larger sets,
use MongoDB Atlas Vector Search: create a vector index on `chunks.embedding` (384 dims, cosine) and
replace the `Chunk.find()` in `retriever.js` with a `$vectorSearch` aggregation stage.
