import { useEffect, useState } from "react";
import { Toaster } from "sonner";
import { listDocuments } from "./api.js";
import DocumentPanel from "./components/DocumentPanel.jsx";
import ChatPanel from "./components/ChatPanel.jsx";
import { Icon, Spinner } from "./components/ui.jsx";

export default function App() {
  const [documents, setDocuments] = useState([]);
  const [selected, setSelected] = useState([]); // empty = search all documents
  const [status, setStatus] = useState("loading"); // loading | ok | offline

  const refresh = () =>
    listDocuments()
      .then((docs) => {
        setDocuments(docs);
        setStatus("ok");
      })
      .catch(() => setStatus("offline"));

  useEffect(() => {
    refresh();
  }, []);

  const totalChunks = documents.reduce((n, d) => n + (d.chunkCount || 0), 0);

  return (
    <div className="h-screen flex flex-col bg-slate-50">
      <header className="h-14 shrink-0 px-5 border-b border-slate-200 bg-white flex items-center gap-3">
        <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-500 to-violet-500 text-white grid place-items-center">
          <Icon.sparkle className="w-4 h-4" />
        </div>
        <div className="leading-tight">
          <h1 className="font-semibold text-slate-900">DocuMind</h1>
          <p className="text-[11px] text-slate-500">Chat with your documents</p>
        </div>

        <div className="ml-auto flex items-center gap-4 text-xs text-slate-500">
          <span>
            <b className="text-slate-800">{documents.length}</b> documents
          </span>
          <span>
            <b className="text-slate-800">{totalChunks}</b> chunks
          </span>
          <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100">
            {status === "loading" ? (
              <>
                <Spinner className="w-3 h-3" /> Connecting
              </>
            ) : (
              <>
                <span className={`w-2 h-2 rounded-full ${status === "ok" ? "bg-emerald-500" : "bg-rose-500"}`} />
                {status === "ok" ? "Connected" : "Backend offline"}
              </>
            )}
          </span>
        </div>
      </header>

      {status === "offline" && (
        <div className="px-5 py-2 bg-rose-50 border-b border-rose-200 text-sm text-rose-700 flex items-center justify-between">
          Can't reach the backend. Start it with <code className="mx-1">npm run dev</code> in the backend folder.
          <button onClick={refresh} className="font-medium underline">
            Retry
          </button>
        </div>
      )}

      <Toaster position="bottom-right" richColors closeButton />
      <main className="flex-1 flex min-h-0">
        <DocumentPanel documents={documents} selected={selected} setSelected={setSelected} onChange={refresh} />
        <ChatPanel hasDocuments={documents.length > 0} selected={selected} />
      </main>
    </div>
  );
}
