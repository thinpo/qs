export type ProjectFile = {
  path: string;
  content: string;
};

export const SAMPLE_PROJECT: ProjectFile[] = [
  {
    path: "README.md",
    content: `# Feed analytics

This workspace is a sample kdb+/q project opened in q Studio.

The process starts with two in-memory tables:

- trade — time, sym, price, size, side
- quote — time, sym, bid, ask, bsize, asize

Run a script with the toolbar button, or type expressions at the q) prompt.
`,
  },
  {
    path: "init.q",
    content: `/ Process start
/ trade and quote are already loaded in this session.

show "feed ready"
count trade
cols trade
`,
  },
  {
    path: "analytics/vwap.q",
    content: `/ Volume-weighted average price by symbol

vwap:{[t]
  select vwap:size wavg price, volume:sum size, trades:count i by sym from t
  }

vwap trade
`,
  },
  {
    path: "analytics/ohlc.q",
    content: `/ Session OHLC and volume by symbol

select
  open:first price,
  high:max price,
  low:min price,
  close:last price,
  volume:sum size
  by sym from trade
`,
  },
  {
    path: "analytics/spread.q",
    content: `/ Quoted spread

spread:{[q]
  update mid:0.5*bid+ask, spr:ask-bid from q
  }

select avg spr, avg mid by sym from spread quote
`,
  },
  {
    path: "queries/session.q",
    content: `/ Session queries

count trade

select from trade where sym=\`AAPL

select vwap:size wavg price, volume:sum size by sym from trade

select from trade where price>190, size>200
`,
  },
  {
    path: "queries/scratch.q",
    content: `/ Scratch pad

til 8
sum 1 2 3 4
2*3+4
`,
  },
  {
    path: "pv/graph.q",
    content: `/ pv graph engine: lead-lag flow network

flow:([] src:\`AAPL\`AAPL\`MSFT\`NVDA\`ACC1\`ACC2\`ACC3;
         dst:\`MSFT\`GOOG\`NVDA\`AMD\`ACC2\`ACC3\`ACC1;
         cost:0.2 1.5 0.3 0.4 0.1 0.1 0.1)

graphDegree flow
graphDijkstra[flow; \`AAPL]
egoGraph[flow; \`AAPL; 2]
connectedComponents flow
`,
  },
  {
    path: "pv/datalog.q",
    content: `/ pv Datalog: recursive reachability over an EAV fact store

dlClear[]
db:datoms[]
db:assertFact[db; 203; \`parent; 201]
db:assertFact[db; 204; \`parent; 203]

dlRule "ancestor(?x, ?y) :- eav(?x, :parent, ?y)"
dlRule "ancestor(?x, ?z) :- eav(?x, :parent, ?y), ancestor(?y, ?z)"

dlQuery[db; "find ?x, ?y where ancestor(?x, ?y)"]
`,
  },
  {
    path: "pv/stream.q",
    content: `/ pv streaming: reactive state engine over a tick stream

@[dropStreamEngine; \`hft; {::}]
qt:streamTable([] sym:0#\`; ts:0#0Np; bid:0#0f; ask:0#0f)
sig:streamTable([] sym:0#\`; mid:0#0f; spr:0#0f)

createReactiveStateEngine[\`name\`input\`keyColumn\`metrics\`output!
  (\`hft; \`qt; \`sym; "0.5*(bid+ask) as mid, ask-bid as spr"; \`sig)]

insert[\`qt; ([] sym:enlist \`AAPL; ts:enlist 2026.12.21D09:30:00.000000000; bid:enlist 100f; ask:enlist 102f)]
sig
`,
  },
];

const KEY = "q-studio-project-v1";

export function loadProject(): ProjectFile[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return SAMPLE_PROJECT.map((f) => ({ ...f }));
    const parsed = JSON.parse(raw) as ProjectFile[];
    if (!Array.isArray(parsed) || parsed.length === 0) return SAMPLE_PROJECT.map((f) => ({ ...f }));
    return parsed;
  } catch {
    return SAMPLE_PROJECT.map((f) => ({ ...f }));
  }
}

export function saveProject(files: ProjectFile[]) {
  localStorage.setItem(KEY, JSON.stringify(files));
}

export function fileName(path: string): string {
  const parts = path.split("/");
  return parts[parts.length - 1] ?? path;
}

export function languageFor(path: string): string {
  if (path.endsWith(".q") || path.endsWith(".k")) return "q";
  if (path.endsWith(".md")) return "markdown";
  return "plaintext";
}
