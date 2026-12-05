const BASE = import.meta.env.VITE_API_URL || "/api";

async function json(res) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || `Request failed (${res.status})`);
  return data;
}

export const listDocuments = () => fetch(`${BASE}/documents`).then(json);

// Uploads a file and reports progress through onProgress(event):
//   {stage:"uploading", percent}  -> real upload progress from the browser
//   {stage:"extracting"|"chunking"|"saving"}, {stage:"embedding", done, total}  -> streamed by the server
// Uses XMLHttpRequest because fetch() cannot report upload progress.
export function uploadDocument(file, onProgress = () => {}) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const form = new FormData();
    form.append("file", file);
    let read = 0;
    let result = null;
    let failure = null;

    const consume = () => {
      const text = xhr.responseText;
      const end = text.lastIndexOf("\n");
      if (end < read) return;
      for (const line of text.slice(read, end).split("\n")) {
        if (!line.trim()) continue;
        try {
          const msg = JSON.parse(line);
          if (msg.type === "stage") onProgress(msg);
          else if (msg.type === "done") result = msg.document;
          else if (msg.type === "error") failure = msg.message;
          else if (msg.message) failure = msg.message;
        } catch {
          /* ignore partial line */
        }
      }
      read = end + 1;
    };

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress({ stage: "uploading", percent: Math.round((e.loaded / e.total) * 100) });
    };
    xhr.onprogress = consume;
    xhr.onload = () => {
      consume();
      if (xhr.status >= 400) {
        try {
          failure = JSON.parse(xhr.responseText).message;
        } catch {
          /* keep */
        }
        return reject(new Error(failure || `Upload failed (${xhr.status})`));
      }
      if (failure || !result) return reject(new Error(failure || "Upload failed"));
      resolve(result);
    };
    xhr.onerror = () => reject(new Error("Network error: is the backend running?"));

    xhr.open("POST", `${BASE}/documents`);
    xhr.send(form);
  });
}

export const deleteDocument = (id) => fetch(`${BASE}/documents/${id}`, { method: "DELETE" }).then(json);

// Streams the answer. Calls onSources once, onToken for each text piece.
export async function askQuestion(question, documentIds, { onSources, onToken }) {
  const res = await fetch(`${BASE}/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question, documentIds }),
  });
  if (!res.ok) await json(res);

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop();
    for (const line of lines) {
      if (!line.trim()) continue;
      const msg = JSON.parse(line);
      if (msg.type === "sources") onSources(msg.sources);
      else if (msg.type === "token") onToken(msg.text);
      else if (msg.type === "error") throw new Error(msg.message);
    }
  }
}
