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
