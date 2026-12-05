import { Spinner, FileBadge, Icon } from "./ui.jsx";

const STEPS = [
  { key: "uploading", label: "Upload" },
  { key: "extracting", label: "Extract" },
  { key: "chunking", label: "Chunk" },
  { key: "embedding", label: "Embed" },
  { key: "saving", label: "Save" },
];

// Map the current stage to an overall 0-100 percentage
function overallPercent(item) {
  switch (item.stage) {
    case "queued":
      return 0;
    case "uploading":
      return Math.round((item.percent || 0) * 0.25);
    case "extracting":
      return 30;
    case "chunking":
      return 38;
    case "embedding":
      return 40 + Math.round(((item.done || 0) / (item.total || 1)) * 52);
    case "saving":
      return 95;
    case "done":
      return 100;
    default:
      return 0;
  }
}

function statusText(item) {
  switch (item.stage) {
    case "queued":
      return "Waiting…";
    case "uploading":
      return `Uploading… ${item.percent || 0}%`;
    case "extracting":
      return "Extracting text…";
    case "chunking":
      return "Splitting into chunks…";
    case "embedding":
      return `Creating embeddings ${item.done || 0} / ${item.total || "?"} chunks`;
    case "saving":
      return "Saving to MongoDB…";
    case "done":
      return `Ready · ${item.total ?? ""} chunks indexed`;
    case "error":
      return item.error;
    default:
      return "";
  }
}

export default function UploadProgress({ item, onDismiss }) {
  const pct = overallPercent(item);
  const activeIdx = STEPS.findIndex((s) => s.key === item.stage);
  const isDone = item.stage === "done";
  const isError = item.stage === "error";

  return (
    <div className={`rounded-xl border p-3 bg-white shadow-sm ${isError ? "border-rose-200" : "border-slate-200"}`}>
      <div className="flex items-center gap-3">
        <FileBadge name={item.name} />
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-slate-800 truncate" title={item.name}>
            {item.name}
          </p>
          <p
            className={`text-xs truncate ${isError ? "text-rose-600" : isDone ? "text-emerald-600" : "text-slate-500"}`}
          >
            {statusText(item)}
          </p>
        </div>
        {isDone ? (
          <span className="w-6 h-6 rounded-full bg-emerald-500 text-white grid place-items-center">
            <Icon.check className="w-3.5 h-3.5" />
          </span>
        ) : isError ? (
          <button onClick={onDismiss} className="text-slate-400 hover:text-slate-600" title="Dismiss">
            <Icon.x className="w-4 h-4" />
          </button>
        ) : (
          <Spinner className="w-4 h-4 text-indigo-600" />
        )}
      </div>

      {!isError && (
        <>
          <div className="mt-3 h-1.5 rounded-full bg-slate-100 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${isDone ? "bg-emerald-500" : "bg-gradient-to-r from-indigo-500 to-violet-500"}`}
              style={{ width: `${pct}%` }}
            />
          </div>
          <div className="mt-2 flex justify-between">
            {STEPS.map((s, i) => {
              const state = isDone || i < activeIdx ? "done" : i === activeIdx ? "active" : "todo";
              return (
                <span
                  key={s.key}
                  className={`text-[10px] font-medium ${
                    state === "done" ? "text-emerald-600" : state === "active" ? "text-indigo-600" : "text-slate-300"
                  }`}
                >
                  {state === "done" ? "✓ " : ""}
                  {s.label}
                </span>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
