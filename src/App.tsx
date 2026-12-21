import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Editor, { type OnMount } from "@monaco-editor/react";
import type { editor } from "monaco-editor";
import { formatQ, typeName } from "./q/format";
import { QSession } from "./q/session";
import { LiveSession } from "./q/live";
import { health, bridgeUrl, setBridgeUrl } from "./q/bridge";
import { DatalogPanel, GraphPanel, StreamPanel } from "./ide/panels";
import type { QVal } from "./q/types";
import {
  SAMPLE_PROJECT,
  fileName,
  languageFor,
  loadProject,
  saveProject,
  type ProjectFile,
} from "./ide/project";
import { registerQLanguage } from "./ide/qLanguage";
import "./App.css";

type Nav = "project" | "search" | "issues" | "help";
type DebugTab = "console" | "results" | "issues";
type InspTab = "file" | "workspace" | "graph" | "datalog" | "stream";

function folderOf(path: string): string {
  const i = path.lastIndexOf("/");
  return i < 0 ? "" : path.slice(0, i);
}

function ResultView({ value }: { value: QVal | null }) {
  if (!value) return <div className="empty">Run a query to see a result.</div>;
  if (value.k === "table") {
    const rows = value.data[0]?.length ?? 0;
    return (
      <div className="grid-wrap">
        <table className="grid">
          <thead>
            <tr>
              <th>#</th>
              {value.cols.map((c) => (
                <th key={c}>{c}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: rows }, (_, r) => (
              <tr key={r}>
                <td className="idx">{r}</td>
                {value.cols.map((c, i) => (
                  <td key={c}>{formatQ(value.data[i][r] ?? { k: "null" })}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        <div className="grid-meta">
          {rows} rows · {value.cols.length} columns
        </div>
      </div>
    );
  }
  return <pre className="plain-result">{formatQ(value)}</pre>;
}

export default function App() {
  const [session] = useState(() => new QSession());
  const [live] = useState(() => new LiveSession());
  const editorRef = useRef<editor.IStandaloneCodeEditor | null>(null);
  const [files, setFiles] = useState<ProjectFile[]>(() => loadProject());
  const [active, setActive] = useState("queries/session.q");
  const [openTabs, setOpenTabs] = useState<string[]>(["queries/session.q", "analytics/vwap.q"]);
  const [nav, setNav] = useState<Nav>("project");
  const [showNav, setShowNav] = useState(true);
  const [showInsp, setShowInsp] = useState(true);
  const [showDebug, setShowDebug] = useState(true);
  const [debugTab, setDebugTab] = useState<DebugTab>("console");
  const [inspTab, setInspTab] = useState<InspTab>("workspace");
  const [filter, setFilter] = useState("");
  const [search, setSearch] = useState("");
  const [consoleInput, setConsoleInput] = useState("");
  const [history, setHistory] = useState<string[]>([]);
  const [histIdx, setHistIdx] = useState(-1);
  const [status, setStatus] = useState("Ready");
  const [running, setRunning] = useState(false);
  const [lines, setLines] = useState(() => session.lines);
  const [issues, setIssues] = useState(() => session.issues);
  const [last, setLast] = useState(() => session.last);
  const [globals, setGlobals] = useState(() => session.globals());
  const [cursor, setCursor] = useState({ line: 1, col: 1 });
  const [connected, setConnected] = useState(false);
  const [liveResults, setLiveResults] = useState<{ source: string; line: number; text: string }[]>([]);
  const [liveVars, setLiveVars] = useState<{ name: string; type: string; text: string }[]>([]);
  const [showConnect, setShowConnect] = useState(false);
  const [urlDraft, setUrlDraft] = useState(() => bridgeUrl());
  const consoleEnd = useRef<HTMLDivElement>(null);

  const file = files.find((f) => f.path === active) ?? files[0];

  useEffect(() => {
    saveProject(files);
  }, [files]);

  useEffect(() => {
    consoleEnd.current?.scrollIntoView({ block: "end" });
  }, [lines, debugTab]);

  const probe = useCallback(async () => {
    try {
      const h = await health();
      setConnected(h.ok);
      if (h.ok) {
        await live.refreshVars();
        setLiveVars([...live.vars]);
      }
      return h.ok;
    } catch {
      setConnected(false);
      return false;
    }
  }, [live]);

  useEffect(() => {
    void probe();
  }, [probe]);

  const tree = useMemo(() => {
    const q = filter.trim().toLowerCase();
    const visible = files.filter((f) => !q || f.path.toLowerCase().includes(q));
    const groups = new Map<string, ProjectFile[]>();
    for (const f of visible) {
      const folder = folderOf(f.path) || ".";
      const list = groups.get(folder) ?? [];
      list.push(f);
      groups.set(folder, list);
    }
    return [...groups.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [files, filter]);

  const hits = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return [];
    const out: { path: string; line: number; text: string }[] = [];
    for (const f of files) {
      f.content.split("\n").forEach((text, i) => {
        if (text.toLowerCase().includes(q)) out.push({ path: f.path, line: i + 1, text });
      });
    }
    return out.slice(0, 80);
  }, [files, search]);

  function syncSession() {
    setLines([...session.lines]);
    setIssues([...session.issues]);
    setLast(session.last);
    setGlobals(session.globals());
  }

  function syncLive() {
    setLines([...live.lines]);
    setIssues([...live.issues]);
    setLiveResults(live.results.map((r) => ({ source: r.source, line: r.line, text: r.text })));
    setLiveVars([...live.vars]);
  }

  function openFile(path: string) {
    setActive(path);
    setOpenTabs((tabs) => (tabs.includes(path) ? tabs : [...tabs, path]));
  }

  function updateActive(content: string) {
    setFiles((prev) => prev.map((f) => (f.path === active ? { ...f, content } : f)));
  }

  function runSource(label: string, src: string) {
    setRunning(true);
    setStatus(`Running ${label}…`);
    window.setTimeout(async () => {
      if (connected) {
        const result = await live.runFile(label, src);
        setRunning(false);
        setShowDebug(true);
        if (result.issues.length) {
          setDebugTab("issues");
          setStatus(`Failed  ${label}`);
        } else {
          setDebugTab("results");
          setStatus(`Finished  ${label}`);
        }
        syncLive();
        return;
      }
      const result = session.runFile(label, src);
      setRunning(false);
      setShowDebug(true);
      if (result.issues.length) {
        setDebugTab("issues");
        setStatus(`Failed  ${label}`);
      } else {
        setDebugTab(result.last?.k === "table" ? "results" : "console");
        setStatus(`Finished  ${label}`);
      }
      syncSession();
    }, 20);
  }

  function runActive() {
    if (!file) return;
    runSource(file.path, file.content);
  }

  function runSelection() {
    const ed = editorRef.current;
    if (!ed || !file) return;
    const sel = ed.getSelection();
    const model = ed.getModel();
    if (!sel || !model || sel.isEmpty()) {
      const line = ed.getPosition()?.lineNumber ?? 1;
      runSource(`${file.path}:${line}`, model?.getLineContent(line) ?? "");
      return;
    }
    runSource(`${file.path} selection`, model.getValueInRange(sel));
  }

  async function submitConsole() {
    const text = consoleInput;
    if (connected) {
      await live.evalLine(text);
      syncLive();
      setDebugTab("console");
    } else {
      session.evalLine(text);
      setDebugTab(session.last?.k === "table" ? "results" : "console");
      syncSession();
    }
    if (text.trim()) setHistory((h) => [...h, text]);
    setConsoleInput("");
    setHistIdx(-1);
    setStatus("Ready");
  }

  function resetProcess() {
    if (connected) {
      live.reset();
      syncLive();
      setStatus("Live console cleared");
    } else {
      session.reset();
      syncSession();
      setStatus("Process reset");
    }
    setDebugTab("console");
  }

  async function connect() {
    setBridgeUrl(urlDraft);
    const ok = await probe();
    setStatus(ok ? "Connected to pv" : "No pv bridge at that address");
    setShowConnect(false);
    if (ok) {
      live.boot();
      syncLive();
    }
  }

  function disconnect() {
    setConnected(false);
    setStatus("Using the built-in q runtime");
  }

  function newFile() {
    const name = `queries/untitled${files.length}.q`;
    setFiles((prev) => [...prev, { path: name, content: "/ new script\n" }]);
    openFile(name);
  }

  function restoreSample() {
    setFiles(SAMPLE_PROJECT.map((f) => ({ ...f })));
    setActive("queries/session.q");
    setOpenTabs(["queries/session.q"]);
    setStatus("Sample project restored");
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const meta = e.metaKey || e.ctrlKey;
      if (meta && e.key === "r") {
        e.preventDefault();
        runActive();
      } else if (meta && e.key === "Enter") {
        e.preventDefault();
        runSelection();
      } else if (meta && e.key === "0" && !e.shiftKey) {
        e.preventDefault();
        setShowNav((v) => !v);
      } else if (meta && e.altKey && e.key === "0") {
        e.preventDefault();
        setShowInsp((v) => !v);
      } else if (meta && e.shiftKey && e.key.toLowerCase() === "y") {
        e.preventDefault();
        setShowDebug((v) => !v);
      } else if (meta && e.key === "n") {
        e.preventDefault();
        newFile();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const onMount: OnMount = (ed, monaco) => {
    editorRef.current = ed;
    registerQLanguage(monaco);
    monaco.editor.setTheme("q-xcode");
    ed.onDidChangeCursorPosition((e) => {
      setCursor({ line: e.position.lineNumber, col: e.position.column });
    });
  };

  return (
    <div className="ide">
      <header className="toolbar">
        <div className="traffic">
          <span className="dot red" />
          <span className="dot yellow" />
          <span className="dot green" />
        </div>
        <button className="icon-btn" title="Run (⌘R)" onClick={runActive} disabled={running}>
          <span className="play" />
        </button>
        <button className="icon-btn stop" title="Reset console" onClick={resetProcess}>
          <span className="stop-sq" />
        </button>
        <div className="scheme">
          <div className="scheme-title">q Studio</div>
          <div className="scheme-sub">
            {connected ? "pv  ·  live process" : "q process  ·  built-in runtime"}
          </div>
        </div>
        <button
          className={connected ? "conn on" : "conn"}
          onClick={() => setShowConnect((v) => !v)}
          title="Connect to a pv bridge"
        >
          <span className={connected ? "dot-on" : "dot-off"} />
          {connected ? `pv ${new URL(bridgeUrl()).port}` : "Connect pv"}
        </button>
        <div className="activity">{status}</div>
        <div className="toolbar-right">
          <button className={showNav ? "seg on" : "seg"} onClick={() => setShowNav((v) => !v)} title="Navigator">
            Nav
          </button>
          <button className={showDebug ? "seg on" : "seg"} onClick={() => setShowDebug((v) => !v)} title="Debug area">
            Debug
          </button>
          <button className={showInsp ? "seg on" : "seg"} onClick={() => setShowInsp((v) => !v)} title="Inspector">
            Insp
          </button>
        </div>
      </header>

      {showConnect && (
        <div className="connect-bar">
          <label htmlFor="bridge-url">pv bridge</label>
          <input
            id="bridge-url"
            value={urlDraft}
            onChange={(e) => setUrlDraft(e.target.value)}
            placeholder="http://127.0.0.1:7700"
            spellCheck={false}
          />
          <button onClick={connect}>Connect</button>
          {connected && (
            <button className="ghost" onClick={disconnect}>
              Use built-in runtime
            </button>
          )}
          <span className="hint">PV_BRIDGE_PORT=7700 pv -q bridge/bridge.q</span>
        </div>
      )}

      <div className="body">
        {showNav && (
          <aside className="nav">
            <div className="nav-tabs">
              {(
                [
                  ["project", "Project"],
                  ["search", "Find"],
                  ["issues", "Issues"],
                  ["help", "Help"],
                ] as const
              ).map(([id, label]) => (
                <button key={id} className={nav === id ? "nav-tab on" : "nav-tab"} onClick={() => setNav(id)}>
                  {label}
                </button>
              ))}
            </div>
            {nav === "project" && (
              <>
                <div className="nav-tools">
                  <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter" />
                  <button onClick={newFile}>+</button>
                </div>
                <div className="tree">
                  <div className="tree-root">feed-analytics</div>
                  {tree.map(([folder, items]) => (
                    <div key={folder}>
                      {folder !== "." && <div className="folder">{folder}</div>}
                      {items.map((f) => (
                        <button
                          key={f.path}
                          className={f.path === active ? "file on" : "file"}
                          onClick={() => openFile(f.path)}
                        >
                          <span className="ficon">{f.path.endsWith(".q") ? "q" : "·"}</span>
                          {fileName(f.path)}
                        </button>
                      ))}
                    </div>
                  ))}
                </div>
                <button className="restore" onClick={restoreSample}>
                  Restore sample project
                </button>
              </>
            )}
            {nav === "search" && (
              <div className="search-pane">
                <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search project" />
                {hits.map((h) => (
                  <button
                    key={`${h.path}:${h.line}`}
                    className="hit"
                    onClick={() => {
                      openFile(h.path);
                    }}
                  >
                    <span>
                      {h.path}:{h.line}
                    </span>
                    <em>{h.text.trim()}</em>
                  </button>
                ))}
              </div>
            )}
            {nav === "issues" && (
              <div className="issue-list">
                {issues.length === 0 && <div className="empty">No issues</div>}
                {issues.map((iss, i) => (
                  <button key={i} className="issue" onClick={() => openFile(iss.file)}>
                    {iss.file}:{iss.line} {iss.message}
                  </button>
                ))}
              </div>
            )}
            {nav === "help" && (
              <div className="help">
                <p>⌘R runs the current file. ⌘↩ runs the selection or current line.</p>
                <p>q evaluates right to left. <code>2*3+4</code> is 14.</p>
                <p>Connect a real pv process to run against your tables and primitives.</p>
                <p>The Graph, Datalog and Stream tabs drive pv's engines directly.</p>
                <p><code>select vwap:size wavg price by sym from trade</code></p>
                <p>Without a connection the IDE runs its built-in q subset on sample data.</p>
              </div>
            )}
          </aside>
        )}

        <main className="center">
          <div className="tabs">
            {openTabs.map((path) => (
              <button key={path} className={path === active ? "tab on" : "tab"} onClick={() => setActive(path)}>
                {fileName(path)}
                <span
                  className="tab-x"
                  onClick={(e) => {
                    e.stopPropagation();
                    setOpenTabs((tabs) => {
                      const next = tabs.filter((t) => t !== path);
                      if (active === path) setActive(next[next.length - 1] ?? files[0]?.path ?? "");
                      return next.length ? next : [path];
                    });
                  }}
                >
                  ×
                </span>
              </button>
            ))}
          </div>
          <div className="jump">
            <span>feed-analytics</span>
            <span className="chev">›</span>
            <span>{file ? folderOf(file.path) || "project" : ""}</span>
            <span className="chev">›</span>
            <span>{file ? fileName(file.path) : ""}</span>
          </div>
          <div className="editor">
            {file && (
              <Editor
                path={file.path}
                language={languageFor(file.path)}
                theme="q-xcode"
                value={file.content}
                onChange={(v) => updateActive(v ?? "")}
                onMount={onMount}
                beforeMount={(monaco) => registerQLanguage(monaco)}
                options={{
                  fontSize: 13,
                  fontFamily: "SF Mono, Menlo, ui-monospace, monospace",
                  minimap: { enabled: false },
                  scrollBeyondLastLine: false,
                  automaticLayout: true,
                  renderLineHighlight: "line",
                  padding: { top: 8 },
                  tabSize: 1,
                }}
              />
            )}
          </div>
          {showDebug && (
            <section className="debug">
              <div className="debug-tabs">
                {(["console", "results", "issues"] as const).map((id) => (
                  <button key={id} className={debugTab === id ? "on" : ""} onClick={() => setDebugTab(id)}>
                    {id}
                  </button>
                ))}
                <span className="debug-hint">
                  {connected ? "q) prompt · live pv" : "q) prompt · built-in runtime"}
                </span>
              </div>
              {debugTab === "console" && (
                <div className="console">
                  <div className="console-log">
                    {lines.map((line, i) => (
                      <div key={i} className={`cline ${line.kind}`}>
                        {line.kind === "in" ? `q) ${line.text}` : line.text}
                      </div>
                    ))}
                    <div ref={consoleEnd} />
                  </div>
                  <form
                    className="prompt"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void submitConsole();
                    }}
                  >
                    <span>q)</span>
                    <input
                      value={consoleInput}
                      onChange={(e) => setConsoleInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "ArrowUp") {
                          e.preventDefault();
                          const next = histIdx < 0 ? history.length - 1 : Math.max(0, histIdx - 1);
                          if (history[next] != null) {
                            setHistIdx(next);
                            setConsoleInput(history[next]);
                          }
                        } else if (e.key === "ArrowDown") {
                          e.preventDefault();
                          const next = histIdx + 1;
                          if (next >= history.length) {
                            setHistIdx(-1);
                            setConsoleInput("");
                          } else {
                            setHistIdx(next);
                            setConsoleInput(history[next]);
                          }
                        }
                      }}
                      spellCheck={false}
                      autoCapitalize="off"
                      placeholder="til 5"
                    />
                  </form>
                </div>
              )}
              {debugTab === "results" && (
                <>
                  {connected ? (
                    liveResults.length ? (
                      <div className="result-list">
                        {liveResults.map((r, i) => (
                          <details key={i} open={i === liveResults.length - 1}>
                            <summary>
                              <span className="result-src">{r.source}</span>
                              <em>line {r.line}</em>
                            </summary>
                            <pre className="plain-result">{r.text}</pre>
                          </details>
                        ))}
                      </div>
                    ) : (
                      <div className="empty">Run a query to see a result.</div>
                    )
                  ) : (
                    <ResultView value={last} />
                  )}
                </>
              )}
              {debugTab === "issues" && (
                <div className="issue-list">
                  {issues.length === 0 && <div className="empty">No issues</div>}
                  {issues.map((iss, i) => (
                    <div key={i} className="issue">
                      {iss.file}:{iss.line} {iss.message}
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </main>

        {showInsp && (
          <aside className="insp">
            <div className="nav-tabs insp-tabs">
              {(
                [
                  ["file", "File"],
                  ["workspace", "Vars"],
                  ["graph", "Graph"],
                  ["datalog", "Datalog"],
                  ["stream", "Stream"],
                ] as const
              ).map(([id, label]) => (
                <button key={id} className={inspTab === id ? "nav-tab on" : "nav-tab"} onClick={() => setInspTab(id)}>
                  {label}
                </button>
              ))}
            </div>
            {inspTab === "file" && file && (
              <div className="insp-body">
                <label>Name</label>
                <div>{fileName(file.path)}</div>
                <label>Path</label>
                <div>{file.path}</div>
                <label>Type</label>
                <div>{file.path.endsWith(".q") ? "q script" : "text"}</div>
                <label>Lines</label>
                <div>{file.content.split("\n").length}</div>
              </div>
            )}
            {inspTab === "workspace" && (
              <div className="vars">
                {connected
                  ? liveVars.map((v) => (
                      <details key={v.name}>
                        <summary>
                          <span>{v.name}</span>
                          <em>type {v.type}</em>
                        </summary>
                        <pre>{v.text}</pre>
                      </details>
                    ))
                  : globals.map((g) => (
                      <details key={g.name} open={g.value.k === "table"}>
                        <summary>
                          <span>{g.name}</span>
                          <em>{typeName(g.value)}</em>
                        </summary>
                        <pre>
                          {g.value.k === "table"
                            ? `${g.value.data[0]?.length ?? 0} rows\n${g.value.cols.join(", ")}`
                            : formatQ(g.value)}
                        </pre>
                      </details>
                    ))}
                {connected && liveVars.length === 0 && <div className="empty">No variables yet</div>}
              </div>
            )}
            {inspTab === "graph" &&
              (connected ? (
                <GraphPanel tables={liveVars.filter((v) => v.type === "98").map((v) => v.name)} />
              ) : (
                <div className="empty">Connect a pv process to use graph queries.</div>
              ))}
            {inspTab === "datalog" &&
              (connected ? (
                <DatalogPanel tables={liveVars.filter((v) => v.type === "98").map((v) => v.name)} />
              ) : (
                <div className="empty">Connect a pv process to use Datalog.</div>
              ))}
            {inspTab === "stream" &&
              (connected ? (
                <StreamPanel onRun={runSource} />
              ) : (
                <div className="empty">Connect a pv process to run streaming engines.</div>
              ))}
          </aside>
        )}
      </div>

      <footer className="status">
        <span>{file?.path ?? ""}</span>
        <span>
          Ln {cursor.line}, Col {cursor.col}
        </span>
        <span>{connected ? "pv live" : "q subset"}</span>
        <span>{connected ? `bridge ${bridgeUrl()}` : "sample feed"}</span>
      </footer>
    </div>
  );
}
