"use client";

import { FormEvent, useEffect, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Check, Copy, Download, FileSpreadsheet, FileText, History, Trash2 } from "lucide-react";

type AgentName = "researcher" | "verifier" | "writer";
type AgentStatus = "idle" | "running" | "done";
type Depth = "quick" | "standard" | "deep";
type Mode = "literature" | "general";

interface AgentLog {
  id: number;
  agent: AgentName;
  status: AgentStatus;
  message: string;
}

interface HistoryItem {
  id: string;
  topic: string;
  depth: Depth;
  mode: Mode;
  fromYear: number;
  toYear: number;
  report: string;
  csv: string;
  bibtex: string;
  paperCount: number;
  logs: AgentLog[];
  createdAt: string;
}

const STORAGE_KEY = "multi_agent_research_history_v2";

const AGENT_LABELS: Record<AgentName, string> = {
  researcher: "Researcher",
  verifier: "Fact-Checker",
  writer: "Report Writer",
};

function downloadFile(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export default function HomePage() {
  const [topic, setTopic] = useState(
    "crop recommendation yield prediction farm advisory sustainable agriculture"
  );
  const [depth, setDepth] = useState<Depth>("standard");
  const [mode, setMode] = useState<Mode>("literature");
  const [fromYear, setFromYear] = useState<number>(2022);
  const [toYear, setToYear] = useState<number>(2026);

  const [isRunning, setIsRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [logs, setLogs] = useState<AgentLog[]>([]);
  const [report, setReport] = useState<string>("");
  const [csvData, setCsvData] = useState<string>("");
  const [bibtexData, setBibtexData] = useState<string>("");
  const [paperCount, setPaperCount] = useState<number>(0);
  const [copied, setCopied] = useState(false);
  const [history, setHistory] = useState<HistoryItem[]>([]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        setHistory(JSON.parse(saved) as HistoryItem[]);
      }
    } catch {
      // Ignore invalid localStorage payloads
    }
  }, []);

  function persistHistory(next: HistoryItem[]) {
    setHistory(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }

  function slugTopic() {
    return (
      topic
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "") || "research-brief"
    );
  }

  async function handleCopy() {
    if (!report) return;
    await navigator.clipboard.writeText(report);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  function handleLoadRun(item: HistoryItem) {
    setTopic(item.topic);
    setDepth(item.depth);
    setMode(item.mode);
    setFromYear(item.fromYear);
    setToYear(item.toYear);
    setLogs(item.logs);
    setReport(item.report);
    setCsvData(item.csv || "");
    setBibtexData(item.bibtex || "");
    setPaperCount(item.paperCount || 0);
    setError(null);
  }

  function handleDeleteRun(id: string) {
    persistHistory(history.filter((item) => item.id !== id));
  }

  function handleClearHistory() {
    persistHistory([]);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!topic.trim() || isRunning) return;

    const currentTopic = topic.trim();
    const currentDepth = depth;
    const currentMode = mode;
    const currentFromYear = fromYear;
    const currentToYear = toYear;

    setIsRunning(true);
    setError(null);
    setLogs([]);
    setReport("");
    setCsvData("");
    setBibtexData("");
    setPaperCount(0);
    setCopied(false);

    const runLogs: AgentLog[] = [];
    let finalReport = "";
    let finalCsv = "";
    let finalBibtex = "";
    let finalCount = 0;

    try {
      const response = await fetch("http://127.0.0.1:8000/api/research/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic: currentTopic,
          depth: currentDepth,
          mode: currentMode,
          from_year: currentMode === "literature" ? currentFromYear : null,
          to_year: currentMode === "literature" ? currentToYear : null,
        }),
      });

      if (!response.ok || !response.body) {
        throw new Error(`Backend error: HTTP ${response.status}`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let logCounter = 1;

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const blocks = buffer.split("\n\n");
        buffer = blocks.pop() ?? "";

        for (const block of blocks) {
          const lines = block.split("\n");
          let eventName = "";
          let dataText = "";

          for (const line of lines) {
            if (line.startsWith("event: ")) {
              eventName = line.slice("event: ".length).trim();
            } else if (line.startsWith("data: ")) {
              dataText += line.slice("data: ".length);
            }
          }

          if (!dataText) continue;
          const parsed = JSON.parse(dataText);

          if (eventName === "agent_status") {
            const entry: AgentLog = {
              id: logCounter++,
              agent: parsed.agent as AgentName,
              status: parsed.status as AgentStatus,
              message: parsed.message as string,
            };
            runLogs.push(entry);
            setLogs((prev) => [...prev, entry]);
          } else if (eventName === "final_report") {
            finalReport = (parsed.report as string) || "";
            finalCsv = (parsed.csv as string) || "";
            finalBibtex = (parsed.bibtex as string) || "";
            finalCount = Number(parsed.paper_count || 0);

            setReport(finalReport);
            setCsvData(finalCsv);
            setBibtexData(finalBibtex);
            setPaperCount(finalCount);
          }
        }
      }

      if (finalReport) {
        const newItem: HistoryItem = {
          id: `${Date.now()}`,
          topic: currentTopic,
          depth: currentDepth,
          mode: currentMode,
          fromYear: currentFromYear,
          toYear: currentToYear,
          report: finalReport,
          csv: finalCsv,
          bibtex: finalBibtex,
          paperCount: finalCount,
          logs: runLogs,
          createdAt: new Date().toLocaleString(),
        };
        persistHistory([newItem, ...history].slice(0, 15));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to stream research.");
    } finally {
      setIsRunning(false);
    }
  }

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 p-6 md:p-10">
      <div className="mx-auto max-w-6xl grid grid-cols-1 lg:grid-cols-4 gap-6">
        <div className="lg:col-span-3 space-y-6">
          <header className="space-y-1">
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
              Multi-Agent Workflow Workspace
            </p>
            <h1 className="text-2xl md:text-3xl font-bold">
              Research &amp; Literature Matrix Assistant
            </h1>
            <p className="text-sm text-slate-400">
              Query OpenAlex by year for literature matrices (CSV/BibTeX) or run general web-grounded briefs.
            </p>
          </header>

          <form
            onSubmit={handleSubmit}
            className="rounded-xl border border-slate-800 bg-slate-900 p-4 space-y-3"
          >
            <div className="flex flex-col md:flex-row gap-3">
              <input
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="Enter a research topic or literature query..."
                className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white outline-none focus:border-emerald-400"
              />
              <select
                value={mode}
                onChange={(e) => setMode(e.target.value as Mode)}
                className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-emerald-400"
              >
                <option value="literature">Literature (OpenAlex)</option>
                <option value="general">General Web</option>
              </select>
              <select
                value={depth}
                onChange={(e) => setDepth(e.target.value as Depth)}
                className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-emerald-400"
              >
                <option value="quick">Quick</option>
                <option value="standard">Standard</option>
                <option value="deep">Deep</option>
              </select>
              <button
                type="submit"
                disabled={isRunning}
                className="rounded-lg bg-emerald-500 px-5 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50 cursor-pointer"
              >
                {isRunning ? "Running..." : "Start Research"}
              </button>
            </div>

            {mode === "literature" && (
              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-300">
                <label className="flex items-center gap-2">
                  <span>From Year</span>
                  <input
                    type="number"
                    min={1900}
                    max={2026}
                    value={fromYear}
                    onChange={(e) => setFromYear(Number(e.target.value))}
                    className="w-24 rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1 text-white"
                  />
                </label>
                <label className="flex items-center gap-2">
                  <span>To Year</span>
                  <input
                    type="number"
                    min={1900}
                    max={2026}
                    value={toYear}
                    onChange={(e) => setToYear(Number(e.target.value))}
                    className="w-24 rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1 text-white"
                  />
                </label>
              </div>
            )}
          </form>

          {error && (
            <div className="rounded-lg border border-red-500/40 bg-red-950/50 p-3 text-sm text-red-200">
              {error}
            </div>
          )}

          <section className="rounded-xl border border-slate-800 bg-slate-900 p-4 space-y-3">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
              Live Agent Stream
            </h2>
            {logs.length === 0 ? (
              <p className="text-sm text-slate-500">
                No agent events yet. Click &ldquo;Start Research&rdquo; to run the pipeline.
              </p>
            ) : (
              <ul className="space-y-2">
                {logs.map((entry) => (
                  <li
                    key={entry.id}
                    className="flex items-center justify-between gap-3 rounded-lg border border-slate-800 bg-slate-950 px-3.5 py-2 text-sm"
                  >
                    <div>
                      <span className="font-semibold text-emerald-300">
                        {AGENT_LABELS[entry.agent] ?? entry.agent}:
                      </span>{" "}
                      <span className="text-slate-200">{entry.message}</span>
                    </div>
                    <span className="shrink-0 rounded bg-slate-800 px-2 py-0.5 text-xs uppercase text-slate-300">
                      {entry.status}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {report && (
            <section className="rounded-xl border border-slate-800 bg-slate-900 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
                  Final Research Brief {paperCount > 0 ? `(${paperCount} papers)` : ""}
                </h2>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-emerald-400 cursor-pointer"
                  >
                    {copied ? (
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    {copied ? "Copied!" : "Copy Markdown"}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadFile(report, `${slugTopic()}.md`, "text/markdown;charset=utf-8")
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-emerald-400 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Export .md
                  </button>
                  {csvData && (
                    <button
                      type="button"
                      onClick={() =>
                        downloadFile(csvData, `${slugTopic()}.csv`, "text/csv;charset=utf-8")
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-emerald-400 cursor-pointer"
                    >
                      <FileSpreadsheet className="h-3.5 w-3.5" />
                      Export CSV
                    </button>
                  )}
                  {bibtexData && (
                    <button
                      type="button"
                      onClick={() =>
                        downloadFile(
                          bibtexData,
                          `${slugTopic()}.bib`,
                          "application/x-bibtex;charset=utf-8"
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-emerald-400 cursor-pointer"
                    >
                      <FileText className="h-3.5 w-3.5" />
                      Export BibTeX
                    </button>
                  )}
                </div>
              </div>

              <div className="overflow-x-auto rounded-lg bg-slate-950 p-5 text-sm leading-relaxed text-slate-100">
                <ReactMarkdown
                  remarkPlugins={[remarkGfm]}
                  components={{
                    h1: (props) => <h1 className="text-xl font-bold text-white mb-3 mt-1" {...props} />,
                    h2: (props) => <h2 className="text-lg font-semibold text-emerald-300 mt-5 mb-2" {...props} />,
                    h3: (props) => <h3 className="text-base font-semibold text-slate-100 mt-4 mb-1.5" {...props} />,
                    p: (props) => <p className="mb-3 text-slate-200" {...props} />,
                    ul: (props) => <ul className="list-disc pl-5 mb-3 space-y-1 text-slate-200" {...props} />,
                    ol: (props) => <ol className="list-decimal pl-5 mb-3 space-y-1 text-slate-200" {...props} />,
                    li: (props) => <li className="leading-relaxed" {...props} />,
                    table: (props) => (
                      <table className="w-full border-collapse my-4 text-xs" {...props} />
                    ),
                    th: (props) => (
                      <th className="border border-slate-800 bg-slate-900 px-2.5 py-2 text-left font-semibold text-emerald-300" {...props} />
                    ),
                    td: (props) => (
                      <td className="border border-slate-800 px-2.5 py-2 align-top text-slate-200" {...props} />
                    ),
                    a: (props) => (
                      <a
                        className="text-emerald-400 underline hover:text-emerald-300"
                        target="_blank"
                        rel="noopener noreferrer"
                        {...props}
                      />
                    ),
                    hr: () => <hr className="my-4 border-slate-800" />,
                    code: (props) => (
                      <code className="rounded bg-slate-800 px-1.5 py-0.5 text-xs text-emerald-200" {...props} />
                    ),
                  }}
                >
                  {report}
                </ReactMarkdown>
              </div>
            </section>
          )}
        </div>

        <aside className="rounded-xl border border-slate-800 bg-slate-900 p-4 space-y-3 h-fit">
          <div className="flex items-center justify-between">
            <h2 className="inline-flex items-center gap-1.5 text-sm font-semibold uppercase tracking-wider text-slate-300">
              <History className="h-4 w-4 text-emerald-400" />
              Run History
            </h2>
            {history.length > 0 && (
              <button
                type="button"
                onClick={handleClearHistory}
                className="text-xs text-slate-400 hover:text-red-300 cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>

          {history.length === 0 ? (
            <p className="text-xs text-slate-500">
              Completed runs will appear here automatically.
            </p>
          ) : (
            <ul className="space-y-2">
              {history.map((item) => (
                <li
                  key={item.id}
                  className="rounded-lg border border-slate-800 bg-slate-950 p-2.5 text-xs space-y-1.5"
                >
                  <button
                    type="button"
                    onClick={() => handleLoadRun(item)}
                    className="w-full text-left font-medium text-slate-100 hover:text-emerald-300 cursor-pointer line-clamp-2"
                  >
                    {item.topic}
                  </button>
                  <div className="flex items-center justify-between text-slate-400">
                    <span>
                      {item.mode === "literature"
                        ? `${item.fromYear}-${item.toYear}`
                        : item.depth}{" "}
                      · {item.createdAt}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDeleteRun(item.id)}
                      aria-label="Delete run"
                      className="hover:text-red-400 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </aside>
      </div>
    </main>
  );
}