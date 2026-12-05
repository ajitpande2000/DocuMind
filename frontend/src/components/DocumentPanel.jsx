import { useRef, useState } from "react";
import { toast } from "sonner";
import { uploadDocument, deleteDocument } from "../api.js";
import ConfirmDialog from "./ConfirmDialog.jsx";
import UploadProgress from "./UploadProgress.jsx";
import { FileBadge, Icon, Spinner, formatSize } from "./ui.jsx";

const ACCEPT = ".pdf,.txt,.md,.csv,.json";
let nextId = 1;

export default function DocumentPanel({ documents, selected, setSelected, onChange }) {
  const inputRef = useRef(null);
  const [uploads, setUploads] = useState([]); // upload queue with live progress
  const [dragOver, setDragOver] = useState(false);
  const [deleting, setDeleting] = useState(null); // id of the document being deleted
  const [pendingDelete, setPendingDelete] = useState(null); // document awaiting confirmation

  const patch = (id, data) => setUploads((u) => u.map((x) => (x.id === id ? { ...x, ...data } : x)));
  const remove = (id) => setUploads((u) => u.filter((x) => x.id !== id));

  async function handleFiles(fileList) {
    const files = [...fileList];
    if (!files.length) return;
    const items = files.map((f) => ({ id: nextId++, file: f, name: f.name, size: f.size, stage: "queued" }));
    setUploads((u) => [...items, ...u]);
    if (inputRef.current) inputRef.current.value = "";

    // Process one at a time so progress is easy to follow
    for (const item of items) {
      try {
        const doc = await uploadDocument(item.file, (ev) => patch(item.id, ev));
        patch(item.id, { stage: "done", total: doc.chunkCount });
        onChange();
        setTimeout(() => remove(item.id), 2500);
      } catch (e) {
        patch(item.id, { stage: "error", error: e.message });
      }
    }
  }

  async function confirmDelete() {
    const doc = pendingDelete;
    if (!doc) return;
    setDeleting(doc._id);
    try {
      await deleteDocument(doc._id);
      setSelected((s) => s.filter((x) => x !== doc._id));
      onChange();
      toast.success(`Deleted "${doc.name}"`);
      setPendingDelete(null);
    } catch (e) {
      toast.error(`Could not delete "${doc.name}"`, { description: e.message });
    } finally {
      setDeleting(null);
    }
  }

  const toggle = (id) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const busy = uploads.some((u) => !["done", "error"].includes(u.stage));

  return (
    <aside className="w-[340px] shrink-0 border-r border-slate-200 bg-slate-50/60 flex flex-col">
      {/* Dropzone */}
      <div className="p-4">
        <div
          role="button"
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            handleFiles(e.dataTransfer.files);
          }}
          className={`rounded-2xl border-2 border-dashed p-6 text-center cursor-pointer transition-all
            ${dragOver ? "border-indigo-500 bg-indigo-50 scale-[1.01]" : "border-slate-300 bg-white hover:border-indigo-400 hover:bg-indigo-50/40"}`}
        >
          <div className="mx-auto w-11 h-11 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-500 text-white grid place-items-center shadow-md shadow-indigo-200">
            {busy ? <Spinner className="w-5 h-5" /> : <Icon.upload className="w-5 h-5" />}
          </div>
          <p className="mt-3 text-sm font-semibold text-slate-800">
            {busy ? "Processing…" : dragOver ? "Drop to upload" : "Upload documents"}
          </p>
          <p className="text-xs text-slate-500 mt-0.5">Drag & drop or click · PDF, TXT, MD, CSV, JSON</p>
        </div>
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPT}
          multiple
          hidden
          onChange={(e) => handleFiles(e.target.files)}
        />
      </div>

      {/* Live upload progress */}
      {uploads.length > 0 && (
        <div className="px-4 pb-3 space-y-2">
          {uploads.map((u) => (
            <UploadProgress key={u.id} item={u} onDismiss={() => remove(u.id)} />
          ))}
        </div>
      )}

      {/* Document list */}
      <div className="px-4 pt-1 pb-2 flex items-center justify-between">
        <h2 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          Knowledge base · {documents.length}
        </h2>
        {selected.length > 0 && (
          <button className="text-xs font-medium text-indigo-600 hover:text-indigo-800" onClick={() => setSelected([])}>
            Clear selection
          </button>
        )}
      </div>

      <ul className="flex-1 overflow-y-auto scroll-thin px-3 pb-4 space-y-1.5">
        {documents.map((d) => {
          const isSel = selected.includes(d._id);
          return (
            <li
              key={d._id}
              onClick={() => toggle(d._id)}
              className={`group flex items-center gap-3 p-2.5 rounded-xl border cursor-pointer transition
                ${isSel ? "bg-indigo-50 border-indigo-300 ring-1 ring-indigo-200" : "bg-white border-slate-200 hover:border-slate-300 hover:shadow-sm"}`}
            >
              <FileBadge name={d.name} />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-slate-800 truncate" title={d.name}>
                  {d.name}
                </p>
                <p className="text-xs text-slate-500">
                  {d.chunkCount} chunks · {formatSize(d.size)} · {new Date(d.createdAt).toLocaleDateString()}
                </p>
              </div>
              <span
                className={`w-4 h-4 rounded border grid place-items-center ${isSel ? "bg-indigo-600 border-indigo-600 text-white" : "border-slate-300 bg-white"}`}
              >
                {isSel && <Icon.check className="w-3 h-3" />}
              </span>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setPendingDelete(d);
                }}
                className="opacity-0 group-hover:opacity-100 p-1 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition"
                title="Delete"
              >
                {deleting === d._id ? <Spinner className="w-4 h-4" /> : <Icon.trash className="w-4 h-4" />}
              </button>
            </li>
          );
        })}
        {!documents.length && !uploads.length && (
          <li className="text-center text-sm text-slate-400 py-8">
            No documents yet.
            <br />
            Upload one to build your knowledge base.
          </li>
        )}
      </ul>

      <div className="px-4 py-3 border-t border-slate-200 text-xs text-slate-500 bg-white">
        {selected.length ? (
          <>
            Answering from <b className="text-indigo-600">{selected.length} selected</b> document
            {selected.length > 1 ? "s" : ""}
          </>
        ) : (
          "Answering from all documents · click a document to narrow the search"
        )}
      </div>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        onOpenChange={(open) => !open && setPendingDelete(null)}
        title="Delete document?"
        description={
          <>
            <span className="font-medium text-slate-800">{pendingDelete?.name}</span> and its{" "}
            {pendingDelete?.chunkCount} chunks will be permanently removed from your knowledge base. This can&apos;t be
            undone.
          </>
        }
        confirmLabel={deleting ? "Deleting…" : "Delete"}
        destructive
        loading={Boolean(deleting)}
        onConfirm={confirmDelete}
      />
    </aside>
  );
}
