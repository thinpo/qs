import { useEffect, useMemo, useState } from "react";
import { evalExpr } from "../q/bridge";

export type TableText = { text: string; json: string };

const GRAPH_QUERIES: { id: string; label: string; build: (edges: string, node: string) => string }[] = [
  { id: "degree", label: "Degrees", build: (e) => `graphDegree ${e}` },
  { id: "dijkstra", label: "Shortest paths", build: (e, n) => `graphDijkstra[${e}; \`${n}]` },
  { id: "ego", label: "2-hop neighbourhood", build: (e, n) => `egoGraph[${e}; \`${n}; 2]` },
  { id: "components", label: "Components", build: (e) => `connectedComponents ${e}` },
  { id: "triangles", label: "Triangles", build: (e) => `triangleCount ${e}` },
  { id: "bfs", label: "Breadth-first", build: (e, n) => `graphBfs[${e}; \`${n}]` },
];

export function GraphPanel({ tables }: { tables: string[] }) {
  const [edges, setEdges] = useState("");
  const [node, setNode] = useState("");
  const [query, setQuery] = useState("degree");
  const [result, setResult] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!edges && tables.length) setEdges(tables[0]);
  }, [tables, edges]);

  const active = useMemo(() => GRAPH_QUERIES.find((g) => g.id === query) ?? GRAPH_QUERIES[0], [query]);

  async function run() {
    if (!edges) return;
    setBusy(true);
    setError(null);
    try {
      const reply = await evalExpr(active.build(edges, node || "AAPL"));
      if (!reply.ok) {
        setError(reply.error ?? "query failed");
        setResult(null);
      } else {
        setResult(reply.text);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
    setBusy(false);
  }

  return (
    <div className="panel">
      <div className="panel-row">
        <label htmlFor="graph-edges">Edges</label>
        <select id="graph-edges" value={edges} onChange={(e) => setEdges(e.target.value)}>
          <option value="">pick a table</option>
          {tables.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
      </div>
      <div className="panel-row">
        <label htmlFor="graph-node">Node</label>
        <input
          id="graph-node"
          value={node}
          onChange={(e) => setNode(e.target.value)}
          placeholder="AAPL"
          spellCheck={false}
        />
      </div>
      <div className="panel-row">
        <label htmlFor="graph-query">Query</label>
        <select id="graph-query" value={query} onChange={(e) => setQuery(e.target.value)}>
          {GRAPH_QUERIES.map((g) => (
            <option key={g.id} value={g.id}>
              {g.label}
            </option>
          ))}
        </select>
      </div>
      <button className="panel-run" onClick={run} disabled={busy || !edges}>
        {busy ? "Running…" : "Run graph query"}
      </button>
      <div className="panel-code">{edges ? active.build(edges, node || "AAPL") : "pick a table with src and dst columns"}</div>
      {error && <div className="panel-err">{error}</div>}
      {result && <pre className="panel-out">{result}</pre>}
    </div>
  );
}

const DATALOG_TEMPLATES: { id: string; label: string; rules: string[]; query: string }[] = [
  {
    id: "ancestor",
    label: "Recursive ancestry",
    rules: [
      "ancestor(?x, ?y) :- eav(?x, :parent, ?y)",
      "ancestor(?x, ?z) :- eav(?x, :parent, ?y), ancestor(?y, ?z)",
    ],
    query: "find ?x, ?y where ancestor(?x, ?y)",
  },
  {
    id: "wash",
    label: "Wash-trade cycles",
    rules: [
      "reach(?x, ?y) :- flow(?x, ?y, _)",
      "reach(?x, ?z) :- flow(?x, ?y, _), reach(?y, ?z)",
      "wash(?x) :- reach(?x, ?x)",
    ],
    query: "find ?x where wash(?x)",
  },
];

export function DatalogPanel({ tables }: { tables: string[] }) {
  const [facts, setFacts] = useState("db");
  const [template, setTemplate] = useState("ancestor");
  const [rules, setRules] = useState<string[]>(DATALOG_TEMPLATES[0].rules);
  const [query, setQuery] = useState(DATALOG_TEMPLATES[0].query);
  const [context, setContext] = useState("");
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const found = DATALOG_TEMPLATES.find((t) => t.id === template);
    if (found) {
      setRules(found.rules);
      setQuery(found.query);
    }
  }, [template]);

  async function run() {
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const clear = await evalExpr("dlClear[]");
      if (!clear.ok) throw new Error(clear.error ?? "dlClear failed");
      for (const rule of rules) {
        const reply = await evalExpr(`dlRule "${rule.replace(/"/g, '\\"')}"`);
        if (!reply.ok) throw new Error(`${rule}\n${reply.error ?? "rule failed"}`);
      }
      const ctx = context ? `\`${facts}${context}!("${facts}"; ${context})` : facts;
      const reply = await evalExpr(`dlQuery[${ctx}; "${query.replace(/"/g, '\\"')}"]`);
      if (!reply.ok) throw new Error(reply.error ?? "query failed");
      setResult(reply.text);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
    setBusy(false);
  }

  return (
    <div className="panel">
      <div className="panel-row">
        <label htmlFor="dl-facts">Facts</label>
        <input id="dl-facts" value={facts} onChange={(e) => setFacts(e.target.value)} spellCheck={false} />
      </div>
      <div className="panel-row">
        <label htmlFor="dl-template">Rules</label>
        <select id="dl-template" value={template} onChange={(e) => setTemplate(e.target.value)}>
          {DATALOG_TEMPLATES.map((t) => (
            <option key={t.id} value={t.id}>
              {t.label}
            </option>
          ))}
        </select>
      </div>
      <div className="panel-row">
        <label htmlFor="dl-context">Join table</label>
        <select id="dl-context" value={context} onChange={(e) => setContext(e.target.value)}>
          <option value="">none</option>
          {tables.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
      </div>
      <div className="panel-rules">
        {rules.map((r, i) => (
          <code key={i}>{r}</code>
        ))}
      </div>
      <div className="panel-row">
        <label htmlFor="dl-query">Query</label>
      </div>
      <input
        id="dl-query"
        className="panel-query"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        spellCheck={false}
      />
      <button className="panel-run" onClick={run} disabled={busy}>
        {busy ? "Running…" : "Run Datalog query"}
      </button>
      {error && <div className="panel-err">{error}</div>}
      {result && <pre className="panel-out">{result}</pre>}
    </div>
  );
}

const ENGINE_EXAMPLES: { id: string; label: string; source: string }[] = [
  {
    id: "reactive",
    label: "Reactive state engine",
    source: `@[dropStreamEngine; \`hft; {::}]
qt:streamTable([] sym:0#\`; ts:0#0Np; bid:0#0f; ask:0#0f)
sig:streamTable([] sym:0#\`; mid:0#0f; spr:0#0f)
createReactiveStateEngine[\`name\`input\`keyColumn\`metrics\`output!
  (\`hft; \`qt; \`sym; "0.5*(bid+ask) as mid, ask-bid as spr"; \`sig)]
insert[\`qt; ([] sym:enlist \`AAPL; ts:enlist 2026.12.21D09:30:00.000000000; bid:enlist 100f; ask:enlist 102f)]
sig`,
  },
  {
    id: "asof",
    label: "PIT as-of join",
    source: `@[dropStreamEngine; \`pit1; {::}]
pit_tr:streamTable([] sym:0#\`; tradeTime:0#0Np; px:0#0f)
pit_fn:streamTable([] sym:0#\`; validTime:0#0Np; eps:0#0f)
pit_out:streamTable([] sym:0#\`; tradeTime:0#0Np; px:0#0f; eps:0#0f)
createAsofJoinEngine[\`name\`leftTable\`rightTable\`keyColumn\`leftTimeColumn\`rightTimeColumn\`output!
  (\`pit1; \`pit_tr; \`pit_fn; \`sym; \`tradeTime; \`validTime; \`pit_out)]
insert[\`pit_fn; ([] sym:enlist \`AAPL; validTime:enlist 2026.01.01D09:30:00.000000001; eps:enlist 1.5f)]
insert[\`pit_tr; ([] sym:enlist \`AAPL; tradeTime:enlist 2026.01.01D09:30:00.000000002; px:enlist 101f)]
pit_out`,
  },
];

export function StreamPanel({ onRun }: { onRun: (label: string, src: string) => void }) {
  const [example, setExample] = useState("reactive");
  const source = ENGINE_EXAMPLES.find((e) => e.id === example)?.source ?? "";

  return (
    <div className="panel">
      <div className="panel-row">
        <label htmlFor="stream-example">Engine</label>
        <select id="stream-example" value={example} onChange={(e) => setExample(e.target.value)}>
          {ENGINE_EXAMPLES.map((e) => (
            <option key={e.id} value={e.id}>
              {e.label}
            </option>
          ))}
        </select>
      </div>
      <pre className="panel-out small">{source}</pre>
      <button className="panel-run" onClick={() => onRun(`stream/${example}`, source)}>
        Run in live process
      </button>
      <div className="panel-note">
        Streaming engines keep state per key. The sample drops the engine first with
        <code> @[dropStreamEngine; `name; {"::"}]</code> so it can run again.
      </div>
    </div>
  );
}
