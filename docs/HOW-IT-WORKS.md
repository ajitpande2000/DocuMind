# How DocuMind Works

DocuMind is a simple **RAG** (Retrieval-Augmented Generation) app. You upload documents. When you ask a question, the app finds the most relevant passages and has an LLM answer **only from those passages**, with citations.

- [Where RAG is used in real life](#where-rag-is-used-in-real-life)
- [When you don't need RAG](#when-you-dont-need-rag)
- [Architecture](#architecture)
- [Flow 1: Uploading a document](#flow-1-uploading-a-document)
- [Flow 2: Asking a question](#flow-2-asking-a-question)
- [Why it gives good answers, and when it doesn't](#why-it-gives-good-answers-and-when-it-doesnt)
- [Data model](#data-model)
- [Streaming protocol](#streaming-protocol)
- [Configuration](#configuration)
- [Limitations](#limitations)

---

## Where RAG is used in real life

| Use case | Example |
|---|---|
| Company knowledge bot | "What's our refund policy?" answered from internal documents |
| Customer support | A chatbot that answers from help-centre articles |
| Legal and compliance | Searching contracts: "Which contracts have auto-renewal?" |
| Healthcare and research | Answers from medical guidelines or papers, with citations |
| Developer docs | "How do I configure X?" answered from API documentation |
| Study and interview prep | Questions over your own notes or PDFs |

---

## When you don't need RAG

| Situation | Better option |
|---|---|
| General knowledge questions ("What is React?") | Ask the LLM directly; it already knows |
| One short document | Paste it straight into the prompt |
| Changing *how* the model writes (tone, format) | Prompting or fine-tuning |
| Exact lookups ("status of order #1234") | A normal database query |

---

## Architecture

```mermaid
flowchart LR
    U["User"] --> FE["React frontend<br/>(Vite, port 5173)"]
    FE -- "/api (proxied in dev)" --> BE["Node + Express backend<br/>(port 5001)"]
    BE --> EMB["Embedding model<br/>all-MiniLM-L6-v2<br/>(local, CPU)"]
    BE --> DB[("MongoDB<br/>documents + chunks")]
    BE --> LLM["Groq LLM API<br/>(writes the answer)"]
```

| Component | Role | Where |
|---|---|---|
| React frontend | Upload UI, progress cards, chat, source chips | [`frontend/src`](../frontend/src) |
| Express backend | Text extraction, chunking, embedding, retrieval, LLM call | [`backend/src`](../backend/src) |
| Embedding model | Turns text into 384 numbers that represent its meaning. Runs locally with no API key. | [`embeddings.js`](../backend/src/services/embeddings.js) |
| MongoDB | Stores each chunk's text and its embedding | [`models/`](../backend/src/models) |
| Groq LLM | Writes the final answer from the retrieved chunks | [`llm.js`](../backend/src/services/llm.js) |

**The key idea:** the LLM never sees your whole document. It only sees the few chunks that best match the question.

---

## Flow 1: Uploading a document

### Overview

```mermaid
flowchart LR
    A["PDF / TXT / MD<br/>CSV / JSON"] --> B["1. Extract text"]
    B --> C["2. Split into chunks<br/>~1000 chars, 200 overlap"]
    C --> D["3. Embed each chunk<br/>384 numbers"]
    D --> E[("4. Save to MongoDB")]
```

### Detailed sequence

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant UI as React (DocumentPanel)
    participant API as api.js (XHR)
    participant S as Express /api/documents
    participant P as parser.js
    participant C as chunker.js
    participant E as embeddings.js
    participant DB as MongoDB

    User->>UI: Drop or select file
    UI->>UI: Add progress card ("Waiting…")
    UI->>API: uploadDocument(file)
    API->>S: POST multipart/form-data
    API-->>UI: upload % (xhr.upload.onprogress)
    Note over S: multer keeps the file in memory (max 20 MB)
    S-->>API: {stage: "extracting"}
    S->>P: extractText(file)
    P-->>S: plain text
    S-->>API: {stage: "chunking"}
    S->>C: chunkText(text, 1000, 200)
    C-->>S: ["chunk 1", "chunk 2", ...]
    S-->>API: {stage: "embedding", done: 0, total: N}
    loop every 8 chunks
        S->>E: embed(batch)
        E-->>S: 8 × [384 numbers]
        S-->>API: {stage: "embedding", done, total}
    end
    S-->>API: {stage: "saving"}
    S->>DB: Document.create(...)
    S->>DB: Chunk.insertMany(N chunks)
    S-->>API: {type: "done", document}
    API-->>UI: resolve(document)
    UI->>UI: ✓ tick, refresh list, remove card after 2.5 s
```

### Step by step

| # | Step | What happens | Code |
|---|---|---|---|
| 1 | **Select file** | Drag-and-drop or file picker calls `handleFiles()`. Several files are processed one after another. | [`DocumentPanel.jsx`](../frontend/src/components/DocumentPanel.jsx) |
| 2 | **Send file** | `XMLHttpRequest` POSTs `FormData`. XHR is used instead of `fetch` because only XHR reports upload progress. | [`api.js`](../frontend/src/api.js) |
| 3 | **Receive** | `multer` reads the file into memory (`req.file.buffer`). The file is **never written to disk**. The response is opened immediately with `flushHeaders()` so progress can be streamed. | [`routes/documents.js`](../backend/src/routes/documents.js) |
| 4 | **Extract text** | PDF uses `pdf-parse`, with page markers removed. TXT, MD, CSV and JSON are read as UTF-8. A scanned PDF (images only) produces no text and returns an error. | [`parser.js`](../backend/src/services/parser.js) |
| 5 | **Chunk** | Text is cleaned, then cut into ~1000-character pieces. Each cut moves back to the nearest paragraph or sentence end. Each chunk overlaps the previous one by 200 characters, so facts on a boundary are not lost. | [`chunker.js`](../backend/src/services/chunker.js) |
| 6 | **Embed** | Chunks go through the local MiniLM model 8 at a time. Each becomes 384 normalized numbers. Progress is sent after every batch. | [`embeddings.js`](../backend/src/services/embeddings.js) |
| 7 | **Save** | One record goes into `documents` (the file summary) and N records into `chunks` (text + embedding). | [`models/`](../backend/src/models) |
| 8 | **Done** | The server sends `done` and closes the stream. The UI shows ✓, reloads the list and removes the card. | [`UploadProgress.jsx`](../frontend/src/components/UploadProgress.jsx) |

### Progress bar mapping

| Stage | Bar | Status text |
|---|---|---|
| `queued` | 0% | Waiting… |
| `uploading` | 0–25% | Uploading… 45% |
| `extracting` | 30% | Extracting text… |
| `chunking` | 38% | Splitting into chunks… |
| `embedding` | 40–92% | Creating embeddings 16 / 50 chunks |
| `saving` | 95% | Saving to MongoDB… |
| `done` | 100% | Ready · 50 chunks indexed |

### Chunking example

With `CHUNK_SIZE=1000` and `CHUNK_OVERLAP=200`:

```
Text:    |-------------------------------- 2,600 characters --------------------------------|
Chunk 1: |=========== 0–1000 ===========|
Chunk 2:                       |=========== 800–1800 ===========|
Chunk 3:                                             |=========== 1600–2600 ===========|
                               ^^^^^^^               ^^^^^^^
                               overlap               overlap
```

(Actual boundaries shift slightly to land on sentence or paragraph ends.)

---

## Flow 2: Asking a question

### Overview

```mermaid
flowchart LR
    Q["Question"] --> E1["1. Embed question<br/>384 numbers"]
    E1 --> S["2. Compare with every chunk<br/>cosine similarity"]
    DB[("MongoDB chunks")] --> S
    S --> K["3. Keep top 4 chunks"]
    K --> L["4. LLM: answer ONLY<br/>from these chunks"]
    L --> A["5. Streamed answer<br/>+ sources"]
```

### Detailed sequence

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant UI as React (ChatPanel)
    participant S as Express /api/chat
    participant R as retriever.js
    participant E as embeddings.js
    participant DB as MongoDB
    participant L as llm.js → Groq

    User->>UI: "How many leave days do I get?"
    UI->>UI: Show "Searching your documents…"
    UI->>S: POST {question, documentIds?}
    S->>R: retrieve(question, topK = 4)
    R->>E: embed([question])
    E-->>R: [384 numbers]
    R->>DB: Chunk.find(filter)
    DB-->>R: all chunks (with embeddings)
    R->>R: score = dot(question, chunk) for each, sort, keep top 4
    R-->>S: 4 best chunks
    S-->>UI: {type: "sources", sources: [...]}
    UI->>UI: Show source chips, "writing answer…"
    S->>L: answerStream(question, chunks)
    loop as the LLM writes
        L-->>S: text piece
        S-->>UI: {type: "token", text}
        UI->>UI: Append to answer
    end
    S-->>UI: {type: "done"}
    UI->>UI: Show copy button
```

### Step by step

| # | Step | What happens | Code |
|---|---|---|---|
| 1 | **Ask** | The question is sent with the selected document IDs. An empty list means search all documents. | [`ChatPanel.jsx`](../frontend/src/components/ChatPanel.jsx), [`api.js`](../frontend/src/api.js) |
| 2 | **Embed question** | The **same** MiniLM model turns the question into 384 numbers. It must be the same model used for the chunks, or the numbers cannot be compared. | [`embeddings.js`](../backend/src/services/embeddings.js) |
| 3 | **Search** | Every chunk (optionally filtered by document) is loaded from MongoDB and scored with cosine similarity. Because vectors are normalized, this is a plain dot product. | [`retriever.js`](../backend/src/services/retriever.js) |
| 4 | **Top K** | Chunks are sorted by score and the best 4 (`TOP_K`) are kept. | [`retriever.js`](../backend/src/services/retriever.js) |
| 5 | **Sources first** | The 4 chunks are sent to the browser immediately, so source chips appear before the answer. | [`routes/chat.js`](../backend/src/routes/chat.js) |
| 6 | **Prompt the LLM** | The chunks are numbered [1]–[4] and sent to Groq with strict instructions: answer only from this context, cite sources, and say so if the answer isn't there. | [`llm.js`](../backend/src/services/llm.js) |
| 7 | **Stream** | Each piece of text the LLM writes is forwarded to the browser as it arrives. Errors (such as an invalid API key) are sent as an `error` event. | [`routes/chat.js`](../backend/src/routes/chat.js) |

### Why similar meaning gives a high score

The embedding model was trained to place texts with similar meaning close together, even when they share no words:

| Text A | Text B | Score |
|---|---|---|
| "The cat sat on the mat" | "A feline rested on a rug" | **0.561** (similar) |
| "The cat sat on the mat" | "Stock markets fell today" | **0.076** (unrelated) |

Typical scores in DocuMind: **0.5–0.8** is a strong match, **below 0.2** is unrelated.

### The prompt sent to the LLM

```
System: You are a helpful assistant that answers questions using ONLY the provided context.
        - If the answer is not in the context, say "I couldn't find that in the uploaded documents."
        - Cite sources inline like [1], [2] matching the numbered context blocks.
        - Be concise and use markdown where helpful.

User:   Context:
        [1] (from "policy.pdf")
        Employees get 24 paid leave days per year...
        ---
        [2] (from "policy.pdf")
        Unused leave up to 10 days can be carried forward...
        ---
        ...

        Question: How many leave days do I get?
```

---

## Why it gives good answers, and when it doesn't

Search works by **meaning, not keywords**: "leave days" also matches "holidays" or "time off". The LLM is told to answer only from the retrieved chunks, with `temperature: 0.2` so it stays factual.

| Situation | Result | What to do |
|---|---|---|
| The answer is in your documents | ✅ The right chunk scores high, so you get an accurate answer with a citation | Nothing |
| The answer is **not** in your documents | ✅ *"I couldn't find that in the uploaded documents"* instead of a made-up answer | Nothing; this is intended |
| The answer is spread across many places | ⚠️ Only `TOP_K` (4) chunks are sent, so parts may be missed | Raise `TOP_K` in `.env` |
| A broad question ("summarize everything") | ⚠️ It summarizes only the 4 best chunks, not the whole document | Ask about specific topics, or raise `TOP_K` |
| A follow-up that names the topic ("what about sick leave?") | ✅ Works | Nothing |
| A follow-up that relies on earlier messages ("and how many of those carry over?") | ⚠️ Each question is handled on its own, so "those" has no meaning | Ask full, self-contained questions |
| A question in another language, or documents not in English | ⚠️ Weak matches, because MiniLM is English-focused | Use a multilingual embedding model |
| A scanned PDF (images, no text layer) | ❌ No text is extracted, so there's nothing to search | Run OCR first, or upload a text-based PDF |

**Tip:** to see why an answer came out a certain way, click the **source chips** under it. They show exactly which text the LLM was given and each chunk's match score.

---

## Data model

```mermaid
erDiagram
    DOCUMENT ||--o{ CHUNK : "split into"
    DOCUMENT {
        ObjectId _id
        string name
        string mimeType
        number size
        number chunkCount
        date createdAt
    }
    CHUNK {
        ObjectId _id
        ObjectId documentId
        string documentName
        number index
        string text
        number[] embedding "384 numbers"
    }
```

Example `chunks` record:

```js
{
  documentId: ObjectId("6b12e70517c2fadef896f9b3"),
  documentName: "policy.pdf",
  index: 0,
  text: "Employees get 24 paid leave days per year...",
  embedding: [0.0123, -0.0841, 0.0337, /* ... 384 numbers */]
}
```

**What is stored and what is discarded**

| | Stored? |
|---|---|
| Original file | ❌ Discarded after processing (only ever in memory) |
| Extracted text | ✅ Split across `chunks.text` |
| Embeddings | ✅ `chunks.embedding` |
| File name, size, chunk count | ✅ `documents` |

Deleting a document removes its `documents` record and all of its `chunks`.

---

## Streaming protocol

Both `POST /api/documents` and `POST /api/chat` reply with **NDJSON**: one JSON object per line, sent as work progresses.

**Upload** (`/api/documents`)
```json
{"type":"stage","stage":"extracting"}
{"type":"stage","stage":"chunking"}
{"type":"stage","stage":"embedding","done":0,"total":50}
{"type":"stage","stage":"embedding","done":8,"total":50}
{"type":"stage","stage":"saving"}
{"type":"done","document":{"_id":"...","name":"policy.pdf","chunkCount":50}}
```

**Chat** (`/api/chat`)
```json
{"type":"sources","sources":[{"n":1,"documentName":"policy.pdf","chunkIndex":0,"score":0.573,"text":"..."}]}
{"type":"token","text":"You get "}
{"type":"token","text":"24 paid leave days [1]."}
{"type":"done"}
```

Either stream may end with `{"type":"error","message":"..."}` instead of `done`.

---

## Configuration

Set in `backend/.env` (see [`.env.example`](../backend/.env.example)):

| Variable | Default | Effect |
|---|---|---|
| `MONGODB_URI` | `mongodb://127.0.0.1:27017/documind` | Where documents and chunks are stored |
| `GROQ_API_KEY` | (none) | Required to generate answers |
| `GROQ_MODEL` | `openai/gpt-oss-120b` | LLM used for answers |
| `CHUNK_SIZE` | `1000` | Characters per chunk. Larger gives more context per chunk but less precise matches. Keep it under ~1200 because the embedding model reads at most 256 tokens. |
| `CHUNK_OVERLAP` | `200` | Characters shared between neighbouring chunks |
| `TOP_K` | `4` | Chunks sent to the LLM per question |
| `CORS_ORIGIN` | `http://localhost:5173` | Frontend origin allowed to call the API |
| `MAX_UPLOAD_MB` | `20` | Largest file accepted (larger files get HTTP 413) |
| `MAX_QUESTION_LENGTH` | `2000` | Longest question accepted, in characters |
| `RATE_LIMIT_WINDOW_MS` / `RATE_LIMIT_MAX` | 15 min / `300` | Requests per IP for all `/api` routes |
| `LLM_RATE_LIMIT_WINDOW_MS` / `LLM_RATE_LIMIT_MAX` | 1 min / `15` | Uploads and questions per IP |
| `TRUST_PROXY` | (off) | Set to `1` behind Nginx or a hosting proxy so rate limits see real client IPs |
| `NODE_ENV` | (none) | `production` hides internal error details from API responses |

Changing `CHUNK_SIZE`, `CHUNK_OVERLAP` or the embedding model only affects **new** uploads. Re-upload existing documents to apply the change.

---

## Limitations

- **Search loads every chunk.** Similarity is computed in Node, which is fine for hundreds of documents. For larger collections, use MongoDB Atlas Vector Search (`$vectorSearch`) with a 384-dimension cosine index on `chunks.embedding`.
- **English-focused embeddings.** MiniLM retrieves poorly in other languages. A multilingual model such as `multilingual-e5-small` fixes this.
- **No OCR.** Scanned PDFs without a text layer can't be read.
- **No authentication.** Rate limiting is on (see `RATE_LIMIT_*` and `LLM_RATE_LIMIT_*`), but anyone who can reach the server can still upload and delete documents. Add a login before deploying publicly.
- **Each question is answered on its own.** Earlier messages in the chat are not sent to the LLM.
