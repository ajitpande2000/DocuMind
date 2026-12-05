import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { toast } from "sonner";
import { askQuestion } from "../api.js";
import { Icon } from "./ui.jsx";

const SUGGESTIONS = [
  "Summarize the key points of these documents",
  "What are the most important dates or numbers?",
  "List any rules, policies or requirements mentioned",
];

export default function ChatPanel({ hasDocuments, selected }) {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef(null);
  const textareaRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Auto-grow the textarea
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight, 160) + "px";
  }, [input]);

  const patchLast = (fn) => setMessages((m) => [...m.slice(0, -1), fn(m[m.length - 1])]);

  async function ask(text) {
    const question = (text ?? input).trim();
    if (!question || loading || !hasDocuments) return;

    setInput("");
    setLoading(true);
    setMessages((m) => [
      ...m,
      { role: "user", text: question },
      { role: "assistant", text: "", sources: [], phase: "searching" },
    ]);

    try {
      await askQuestion(question, selected, {
        onSources: (sources) => patchLast((msg) => ({ ...msg, sources, phase: "thinking" })),
        onToken: (t) => patchLast((msg) => ({ ...msg, text: msg.text + t, phase: "writing" })),
      });
      patchLast((msg) => ({ ...msg, phase: "done" }));
    } catch (err) {
      patchLast((msg) => ({ ...msg, error: err.message, phase: "done" }));
    } finally {
      setLoading(false);
      textareaRef.current?.focus();
    }
  }

  const onKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      ask();
    }
  };

  return (
    <section className="flex-1 flex flex-col min-w-0 bg-white">
      {/* Chat toolbar */}
      <div className="h-12 px-6 border-b border-slate-100 flex items-center justify-between">
        <p className="text-sm font-medium text-slate-700">Chat</p>
        {messages.length > 0 && (
          <button
            onClick={() => setMessages([])}
            disabled={loading}
            className="text-xs text-slate-500 hover:text-slate-800 disabled:opacity-40"
          >
            Clear chat
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto scroll-thin">
        <div className="max-w-3xl mx-auto px-6 py-6 space-y-6">
          {!messages.length && <EmptyState hasDocuments={hasDocuments} onPick={ask} />}

          {messages.map((m, i) =>
            m.role === "user" ? (
              <div key={i} className="flex justify-end">
                <div className="bg-gradient-to-br from-indigo-600 to-violet-600 text-white rounded-2xl rounded-br-md px-4 py-2.5 max-w-[80%] text-sm shadow-sm whitespace-pre-wrap">
                  {m.text}
                </div>
              </div>
            ) : (
              <AssistantMessage key={i} msg={m} />
            ),
          )}
          <div ref={bottomRef} />
        </div>
      </div>

      {/* Composer */}
      <div className="border-t border-slate-100 bg-white">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            ask();
          }}
          className="max-w-3xl mx-auto px-6 py-4"
        >
          <div className="flex items-end gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2 focus-within:border-indigo-400 focus-within:ring-4 focus-within:ring-indigo-100 transition">
            <textarea
              ref={textareaRef}
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={onKeyDown}
              placeholder={
                hasDocuments ? "Ask a question about your documents…" : "Upload a document to start asking questions"
              }
              disabled={!hasDocuments}
              className="flex-1 resize-none bg-transparent py-1.5 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none disabled:cursor-not-allowed"
            />
            <button
              type="submit"
              disabled={loading || !input.trim() || !hasDocuments}
              className="w-9 h-9 shrink-0 rounded-xl bg-indigo-600 text-white grid place-items-center hover:bg-indigo-700 disabled:bg-slate-300 transition"
              title="Send"
            >
              <Icon.send className="w-4 h-4" />
            </button>
          </div>
          <p className="mt-2 text-[11px] text-slate-400 text-center">
            Enter to send · Shift + Enter for a new line · Answers come only from your uploaded documents
          </p>
        </form>
      </div>
    </section>
  );
}

function EmptyState({ hasDocuments, onPick }) {
  return (
    <div className="pt-16 text-center">
      <div className="mx-auto w-14 h-14 rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-500 text-white grid place-items-center shadow-lg shadow-indigo-200">
        <Icon.sparkle className="w-7 h-7" />
      </div>
      <h2 className="mt-4 text-xl font-semibold text-slate-800">Ask your documents anything</h2>
      <p className="mt-1 text-sm text-slate-500">
        {hasDocuments
          ? "I'll find the most relevant passages and answer with citations."
          : "Upload a PDF or text file on the left to build your knowledge base."}
      </p>
      {hasDocuments && (
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          {SUGGESTIONS.map((s) => (
            <button
              key={s}
              onClick={() => onPick(s)}
              className="text-sm px-3.5 py-2 rounded-full border border-slate-200 text-slate-600 hover:border-indigo-300 hover:text-indigo-700 hover:bg-indigo-50 transition"
            >
              {s}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function AssistantMessage({ msg }) {
  const [copied, setCopied] = useState(false);
  const [openSource, setOpenSource] = useState(null);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(msg.text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error("Copy failed", { description: "Your browser blocked clipboard access." });
    }
  };

  return (
    <div className="flex gap-3">
      <div className="w-8 h-8 shrink-0 rounded-lg bg-gradient-to-br from-indigo-500 to-violet-500 text-white grid place-items-center">
        <Icon.sparkle className="w-4 h-4" />
      </div>
      <div className="flex-1 min-w-0">
        {msg.error ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            ⚠ {msg.error}
          </div>
        ) : !msg.text ? (
          <div className="flex items-center gap-2 text-sm text-slate-500 py-1.5">
            <span className="flex gap-1">
              <span className="dot w-1.5 h-1.5 rounded-full bg-indigo-500" />
              <span className="dot w-1.5 h-1.5 rounded-full bg-indigo-500" />
              <span className="dot w-1.5 h-1.5 rounded-full bg-indigo-500" />
            </span>
            {msg.phase === "searching"
              ? "Searching your documents…"
              : `Found ${msg.sources.length} relevant passages · writing answer…`}
          </div>
        ) : (
          <div className="prose-chat text-sm leading-relaxed text-slate-700">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.text}</ReactMarkdown>
            {msg.phase === "writing" && (
              <span className="inline-block w-1.5 h-4 bg-indigo-500 animate-pulse align-middle ml-0.5" />
            )}
          </div>
        )}

        {msg.sources?.length > 0 && (
          <div className="mt-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                Sources · {msg.sources.length} passages
              </span>
              {msg.phase === "done" && msg.text && (
                <button onClick={copy} className="flex items-center gap-1 text-xs text-slate-400 hover:text-slate-700">
                  <Icon.copy className="h-3.5 w-3.5" /> {copied ? "Copied" : "Copy"}
                </button>
              )}
            </div>

            <div className="mt-1.5 space-y-1.5">
              {groupByDocument(msg.sources).map(([documentName, sources]) => (
                <div key={documentName} className="flex flex-wrap items-center gap-1.5">
                  <span
                    className="flex min-w-0 max-w-[260px] items-center gap-1.5 text-xs font-medium text-slate-600"
                    title={documentName}
                  >
                    <Icon.file className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span className="truncate">{documentName}</span>
                  </span>
                  {sources.map((s) => (
                    <button
                      key={s.n}
                      onClick={() => setOpenSource(openSource === s.n ? null : s.n)}
                      title={`Passage ${s.n}: chunk ${s.chunkIndex + 1}, ${toPercent(s.score)}% match. Click to view.`}
                      className={`flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs transition ${
                        openSource === s.n
                          ? "border-indigo-600 bg-indigo-600 text-white"
                          : "border-slate-200 bg-white text-slate-600 hover:border-indigo-300"
                      }`}
                    >
                      <span className="font-semibold">[{s.n}]</span>
                      <span className={openSource === s.n ? "text-indigo-100" : "text-slate-400"}>
                        chunk {s.chunkIndex + 1} · {toPercent(s.score)}%
                      </span>
                    </button>
                  ))}
                </div>
              ))}
            </div>

            {openSource && <SourceCard source={msg.sources.find((s) => s.n === openSource)} />}
          </div>
        )}
      </div>
    </div>
  );
}

const toPercent = (score) => Math.max(0, Math.min(100, Math.round(score * 100)));

// [[documentName, sources[]], ...] keeping the order in which documents first appear
function groupByDocument(sources) {
  const groups = new Map();
  for (const s of sources) {
    if (!groups.has(s.documentName)) groups.set(s.documentName, []);
    groups.get(s.documentName).push(s);
  }
  return [...groups.entries()];
}

function SourceCard({ source }) {
  const pct = toPercent(source.score);
  return (
    <div className="mt-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
      <div className="flex items-center justify-between gap-3 text-xs">
        <span className="font-medium text-slate-700 truncate">
          {source.documentName} · chunk {source.chunkIndex + 1}
        </span>
        <span className="flex items-center gap-2 shrink-0 text-slate-500">
          match
          <span className="w-16 h-1.5 rounded-full bg-slate-200 overflow-hidden">
            <span className="block h-full bg-indigo-500" style={{ width: `${pct}%` }} />
          </span>
          {source.score}
        </span>
      </div>
      <p className="mt-2 text-xs text-slate-600 whitespace-pre-wrap max-h-48 overflow-y-auto scroll-thin">
        {source.text}
      </p>
    </div>
  );
}
