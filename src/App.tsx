import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Editor, { type OnMount } from "@monaco-editor/react";
import type { editor } from "monaco-editor";
import { formatQ, typeName } from "./q/format";
import { QSession } from "./q/session";
import { LiveSession } from "./q/live";
import { evalExpr, health, bridgeUrl, setBridgeUrl } from "./q/bridge";
import { DatalogPanel, GraphPanel, StreamPanel } from "./ide/panels";
import { GeneratorPanel } from "./ide/generator";
import { SAMPLE_COLUMNS, parseMeta, type ColumnInfo } from "./ide/generate";
import type { QVal } from "./q/types";
import {
  baseName,
  languageFor,
  folderOf as folderOfRel,
  loadLoose,
  byPath,
  loadRoots,
  saveLoose,
  saveRoots,
  splitKey,
  type ClasspathRoot,
  type ScriptFile,
} from "./ide/classpath";
import { hasFolderAccess, hasNativeBridge, openFolder, writeFile } from "./ide/fs";
import { registerQLanguage } from "./ide/qLanguage";
import "./App.css";

type Nav = "project" | "search" | "issues" | "help";
type DebugTab = "console" | "results" | "issues";
type InspTab = "file" | "workspace" | "generate" | "graph" | "datalog" | "stream";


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

type TreeDir = {
  name: string;
  path: string;
  dirs: TreeDir[];
  files: ScriptFile[];
};

/** Build a nested folder tree for one classpath root. */
function buildTree(list: ScriptFile[]): TreeDir {
  const root: TreeDir = { name: "", path: "", dirs: [], files: [] };
  for (const f of list) {
    const parts = folderOfRel(f.relPath).split("/").filter(Boolean);
    let node = root;
    for (const part of parts) {
      let next = node.dirs.find((d) => d.name === part);
      if (!next) {
        next = { name: part, path: node.path ? node.path + "/" + part : part, dirs: [], files: [] };
        node.dirs.push(next);
      }
      node = next;
    }
    node.files.push(f);
  }
  const sortDir = (d: TreeDir) => {
    d.dirs.sort((a, b) => byPath(a.name, b.name));
    d.files.sort((a, b) => byPath(baseName(a.relPath), baseName(b.relPath)));
    d.dirs.forEach(sortDir);
  };
  sortDir(root);
  return root;
}

/** Render a folder tree, open by default so the whole classpath is visible. */
function TreeView({
  dir,
  active,
  onOpen,
  depth,
}: {
  dir: TreeDir;
  active: string;
  onOpen: (key: string) => void;
  depth: number;
}) {
  return (
    <>
      {dir.dirs.map((child) => (
        <div key={child.path} className="tree-dir">
          <div className="folder" style={{ paddingLeft: 28 + depth * 14 }}>
            {child.name}
          </div>
          <TreeView dir={child} active={active} onOpen={onOpen} depth={depth + 1} />
        </div>
      ))}
      {dir.files.map((f) => (
        <button
          key={f.key}
          className={f.key === active ? "file on" : "file"}
          style={{ paddingLeft: 28 + depth * 14 }}
          onClick={() => onOpen(f.key)}
        >
          <span className="ficon">{f.relPath.endsWith(".q") ? "q" : "·"}</span>
          {baseName(f.relPath)}
          {f.dirty && <span className="dirty">•</span>}
        </button>
      ))}
    </>
  );
}

export default function App() {
  const [session] = useState(() => new QSession());
  const [live] = useState(() => new LiveSession());
  const editorRef = useRef<editor.IStandaloneCodeEditor | null>(null);
  const [roots, setRoots] = useState<ClasspathRoot[]>(() => loadRoots());
  const [files, setFiles] = useState<ScriptFile[]>(() => loadLoose());
  const [active, setActive] = useState("");
  const [openTabs, setOpenTabs] = useState<string[]>([]);
  const [loadingRoot, setLoadingRoot] = useState<string | null>(null);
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

  const file = files.find((f) => f.key === active) ?? files[0];

  useEffect(() => {
    saveRoots(roots);
  }, [roots]);

  useEffect(() => {
    saveLoose(files);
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
    const visible = files.filter((f) => !q || f.relPath.toLowerCase().includes(q));
    const byRoot = new Map<string, ScriptFile[]>();
    for (const f of visible) {
      const list = byRoot.get(f.rootId) ?? [];
      list.push(f);
      byRoot.set(f.rootId, list);
    }
    const order: { id: string; label: string; tree: TreeDir }[] = [];
    for (const root of roots) {
      const list = byRoot.get(root.id);
      if (!list) continue;
      order.push({ id: root.id, label: root.label, tree: buildTree(list) });
      byRoot.delete(root.id);
    }
    const scratch = byRoot.get("scratch");
    if (scratch) {
      order.push({ id: "scratch", label: "Scratch", tree: buildTree(scratch) });
      byRoot.delete("scratch");
    }
    for (const [id, list] of byRoot) {
      order.push({ id, label: id, tree: buildTree(list) });
    }
    return order;
  }, [files, filter, roots]);

  const hits = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return [];
    const out: { path: string; line: number; text: string }[] = [];
    for (const f of files) {
      f.content.split("\n").forEach((text, i) => {
        if (text.toLowerCase().includes(q)) out.push({ path: f.relPath, line: i + 1, text });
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

  function openFile(key: string) {
    setActive(key);
    setOpenTabs((tabs) => (tabs.includes(key) ? tabs : [...tabs, key]));
  }

  function updateActive(content: string) {
    setFiles((prev) =>
      prev.map((f) => (f.key === active ? { ...f, content, dirty: content !== (f.saved ?? "") } : f)),
    );
  }

  /** Put generated code at the cursor, or replace the selection. */
  function insertCode(code: string) {
    const ed = editorRef.current;
    if (!ed) return;
    const sel = ed.getSelection();
    const pos = ed.getPosition();
    if (!sel || !pos) return;
    const model = ed.getModel();
    const range = sel.isEmpty()
      ? { startLineNumber: pos.lineNumber, startColumn: pos.column, endLineNumber: pos.lineNumber, endColumn: pos.column }
      : sel;
    ed.executeEdits("generator", [{ range, text: code, forceMoveMarkers: true }]);
    ed.focus();
    if (model) {
      const last = model.getLineCount();
      ed.revealLine(last);
    }
    setStatus("Inserted generated code");
  }

  async function loadColumns(table: string): Promise<ColumnInfo[]> {
    if (!connected) return SAMPLE_COLUMNS[table] ?? [];
    const reply = await evalExpr("meta " + table);
    if (!reply.ok) return SAMPLE_COLUMNS[table] ?? [];
    const cols = parseMeta(reply.text);
    return cols.length ? cols : SAMPLE_COLUMNS[table] ?? [];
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
    runSource(file.relPath, file.content);
  }

  function runSelection() {
    const ed = editorRef.current;
    if (!ed || !file) return;
    const sel = ed.getSelection();
    const model = ed.getModel();
    if (!sel || !model || sel.isEmpty()) {
      const line = ed.getPosition()?.lineNumber ?? 1;
      runSource(`${file.relPath}:${line}`, model?.getLineContent(line) ?? "");
      return;
    }
    runSource(`${file.relPath} selection`, model.getValueInRange(sel));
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
    const key = `scratch::untitled${files.length}.q`;
    const content = "/ new script\n";
    setFiles((prev) => [
      ...prev,
      { key, relPath: `untitled${files.length}.q`, rootId: "scratch", content, saved: content },
    ]);
    openFile(key);
  }

  /** Add a folder of q scripts to the classpath. */
  async function addRoot() {
    setStatus("Choosing a folder…");
    try {
      const picked = await openFolder();
      if (!picked) {
        setStatus(
          hasNativeBridge() || hasFolderAccess()
            ? "No folder chosen"
            : "This browser cannot open folders; use the macOS app",
        );
        return;
      }
      setRoots((prev) => (prev.some((r) => r.id === picked.root.id) ? prev : [...prev, picked.root]));
      setFiles((prev) => {
        const known = new Set(prev.map((f) => f.key));
        return [...prev, ...picked.files.filter((f) => !known.has(f.key))];
      });
      if (picked.files.length) openFile(picked.files[0].key);
      setStatus(`Added ${picked.root.label} · ${picked.files.length} script${picked.files.length === 1 ? "" : "s"}`);
    } catch (err) {
      setStatus("Could not open that folder: " + (err instanceof Error ? err.message : String(err)));
    }
  }

  function removeRoot(id: string) {
    setRoots((prev) => prev.filter((r) => r.id !== id));
    setFiles((prev) => prev.filter((f) => f.rootId !== id));
    setOpenTabs((prev) => prev.filter((k) => splitKey(k).rootId !== id));
    if (splitKey(active).rootId === id) setActive("");
    setStatus("Removed from classpath");
  }

  /** Write the buffer back to the folder it came from. */
  async function saveActive() {
    if (!file) return;
    const root = roots.find((r) => r.id === file.rootId);
    if (!root) {
      setStatus("Scratch files stay in the IDE until you add a folder");
      return;
    }
    try {
      setLoadingRoot(file.key);
      await writeFile(root, file, file.content);
      setFiles((prev) => prev.map((f) => (f.key === file.key ? { ...f, saved: f.content, dirty: false } : f)));
      setStatus(`Saved ${baseName(file.relPath)}`);
    } catch (err) {
      setStatus("Save failed: " + (err instanceof Error ? err.message : String(err)));
    } finally {
      setLoadingRoot(null);
    }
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
                  <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter scripts" />
                  <button onClick={newFile} title="New scratch script">
                    +
                  </button>
                </div>
                <div className="tree">
                  {tree.length === 0 && (
                    <div className="empty">
                      No scripts yet. Add a folder of q files to the classpath.
                    </div>
                  )}
                  {tree.map((root) => (
                    <div key={root.id} className="root">
                      <div className="tree-root">
                        <span>{root.label}</span>
                        {root.id !== "scratch" && (
                          <button
                            className="root-x"
                            title="Remove from classpath"
                            onClick={() => removeRoot(root.id)}
                          >
                            ×
                          </button>
                        )}
                      </div>
                      <TreeView dir={root.tree} active={active} onOpen={openFile} depth={0} />
                    </div>
                  ))}
                </div>
                <div className="classpath-actions">
                  <button className="restore" onClick={() => void addRoot()}>
                    Add folder…
                  </button>
                  <div className="cp-hint">
                    {roots.length
                      ? `${roots.length} folder${roots.length === 1 ? "" : "s"} on the classpath`
                      : hasNativeBridge() || hasFolderAccess()
                        ? "Add a folder of q scripts, like a Java source root"
                        : "Folder access needs the macOS app"}
                  </div>
                </div>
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
            {openTabs.map((tabKey) => (
              <button key={tabKey} className={tabKey === active ? "tab on" : "tab"} onClick={() => setActive(tabKey)}>
                {baseName(splitKey(tabKey).relPath)}
                <span
                  className="tab-x"
                  onClick={(e) => {
                    e.stopPropagation();
                    setOpenTabs((tabs) => {
                      const next = tabs.filter((t) => t !== tabKey);
                      if (active === tabKey) setActive(next[next.length - 1] ?? files[0]?.key ?? "");
                      return next;
                    });
                  }}
                >
                  ×
                </span>
              </button>
            ))}
          </div>
          <div className="jump">
            <span>{file ? roots.find((r) => r.id === file.rootId)?.label ?? "Scratch" : "no file"}</span>
            <span className="chev">›</span>
            <span>{file ? folderOfRel(file.relPath) || "." : ""}</span>
            <span className="chev">›</span>
            <span>{file ? baseName(file.relPath) : ""}</span>
            {file?.dirty && <span className="jump-dirty">unsaved</span>}
            {file && file.rootId !== "scratch" && file.dirty && (
              <button className="jump-save" onClick={() => void saveActive()} disabled={loadingRoot === file.key}>
                {loadingRoot === file.key ? "Saving…" : "Save"}
              </button>
            )}
          </div>
          <div className="editor">
            {file && (
              <Editor
                path={file.key}
                language={languageFor(file.relPath)}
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
                  ["generate", "Build"],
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
                <div>{baseName(file.relPath)}</div>
                <label>Classpath</label>
                <div>{roots.find((r) => r.id === file.rootId)?.path ?? "scratch"}</div>
                <label>Path</label>
                <div>{file.relPath}</div>
                <label>Type</label>
                <div>{file.relPath.endsWith(".q") ? "q script" : "text"}</div>
                <label>State</label>
                <div>{file.dirty ? "unsaved changes" : "saved"}</div>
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
            {inspTab === "generate" && (
              <GeneratorPanel
                tables={liveVars.filter((v) => v.type === "98").map((v) => v.name)}
                loadColumns={loadColumns}
                onInsert={insertCode}
              />
            )}
          </aside>
        )}
      </div>

      <footer className="status">
        <span>{file?.relPath ?? ""}</span>
        <span>
          {file ? `Ln ${cursor.line}, Col ${cursor.col}` : "No file open"}
        </span>
        <span>{connected ? "pv live" : "q subset"}</span>
        <span>{connected ? `bridge ${bridgeUrl()}` : "built-in runtime"}</span>
      </footer>
    </div>
  );
}
