/**
 * A catalog of q / pv primitives, used for hover help, completion and the
 * generator. Signatures and descriptions follow pv's q dialect.
 */

export type PrimCategory =
  | "arithmetic"
  | "logic"
  | "string"
  | "list"
  | "aggregate"
  | "window"
  | "table"
  | "graph"
  | "stream"
  | "datalog"
  | "io";

export type Prim = {
  name: string;
  signature: string;
  category: PrimCategory;
  summary: string;
  example?: string;
};

export const CATEGORY_LABEL: Record<PrimCategory, string> = {
  arithmetic: "Arithmetic & math",
  logic: "Logic & comparison",
  string: "Strings",
  list: "Lists & structure",
  aggregate: "Aggregation",
  window: "Windows & running",
  table: "Tables & joins",
  graph: "Graph",
  stream: "Streaming",
  datalog: "Datalog",
  io: "I/O",
};

export const PRIMS: Prim[] = [
  { name: "+", signature: "x+y", category: "arithmetic", summary: "Add, or join strings." },
  { name: "-", signature: "x-y", category: "arithmetic", summary: "Subtract." },
  { name: "*", signature: "x*y", category: "arithmetic", summary: "Multiply." },
  { name: "%", signature: "x%y", category: "arithmetic", summary: "Divide, returning a float." },
  { name: "neg", signature: "neg x", category: "arithmetic", summary: "Negate." },
  { name: "abs", signature: "abs x", category: "arithmetic", summary: "Absolute value." },
  { name: "sqrt", signature: "sqrt x", category: "arithmetic", summary: "Square root." },
  { name: "exp", signature: "exp x", category: "arithmetic", summary: "e raised to x." },
  { name: "log", signature: "log x", category: "arithmetic", summary: "Natural log." },
  { name: "floor", signature: "floor x", category: "arithmetic", summary: "Round down." },
  { name: "ceiling", signature: "ceiling x", category: "arithmetic", summary: "Round up." },
  { name: "signum", signature: "signum x", category: "arithmetic", summary: "Sign: -1, 0 or 1." },
  { name: "reciprocal", signature: "reciprocal x", category: "arithmetic", summary: "One divided by x." },
  { name: "mod", signature: "x mod y", category: "arithmetic", summary: "Remainder." },
  { name: "div", signature: "x div y", category: "arithmetic", summary: "Integer division." },
  { name: "xexp", signature: "x xexp y", category: "arithmetic", summary: "x raised to y." },
  { name: "xlog", signature: "x xlog y", category: "arithmetic", summary: "Log of y in base x." },
  { name: "xbar", signature: "x xbar y", category: "arithmetic", summary: "Round y down to a multiple of x.", example: "5 xbar 7 12 23  ->  5 10 20" },

  { name: "=", signature: "x=y", category: "logic", summary: "Equal." },
  { name: "<>", signature: "x<>y", category: "logic", summary: "Not equal." },
  { name: "<", signature: "x<y", category: "logic", summary: "Less than." },
  { name: ">", signature: "x>y", category: "logic", summary: "Greater than." },
  { name: "<=", signature: "x<=y", category: "logic", summary: "Less than or equal." },
  { name: ">=", signature: "x>=y", category: "logic", summary: "Greater than or equal." },
  { name: "~", signature: "x~y", category: "logic", summary: "Match: same value and type." },
  { name: "&", signature: "x&y", category: "logic", summary: "And, or the minimum." },
  { name: "|", signature: "x|y", category: "logic", summary: "Or, or the maximum." },
  { name: "not", signature: "not x", category: "logic", summary: "Boolean negation." },
  { name: "null", signature: "null x", category: "logic", summary: "Is x a null?" },
  { name: "in", signature: "x in y", category: "logic", summary: "Is x a member of y?", example: "`AAPL in `AAPL`MSFT  ->  1b" },
  { name: "within", signature: "x within (lo;hi)", category: "logic", summary: "Is x inside the closed range?" },
  { name: "like", signature: "x like y", category: "logic", summary: "Wildcard match; * and ? are supported." },

  { name: "upper", signature: "upper x", category: "string", summary: "Uppercase." },
  { name: "lower", signature: "lower x", category: "string", summary: "Lowercase." },
  { name: "trim", signature: "trim x", category: "string", summary: "Trim surrounding whitespace." },
  { name: "ltrim", signature: "ltrim x", category: "string", summary: "Trim leading whitespace." },
  { name: "rtrim", signature: "rtrim x", category: "string", summary: "Trim trailing whitespace." },
  { name: "string", signature: "string x", category: "string", summary: "Text form of x." },
  { name: "ssr", signature: "ssr[s;find;replace]", category: "string", summary: "Replace every match in s." },
  { name: "sv", signature: "sv x", category: "string", summary: "Join a list of strings." },
  { name: "vs", signature: "x vs y", category: "string", summary: "Split y on x.", example: "\" \" vs \"a b c\"  ->  (\"a\";\"b\";\"c\")" },
  { name: "ss", signature: "s ss t", category: "string", summary: "Positions where t occurs in s." },

  { name: "til", signature: "til n", category: "list", summary: "First n integers.", example: "til 5  ->  0 1 2 3 4" },
  { name: "enlist", signature: "enlist x", category: "list", summary: "Wrap x in a one-item list." },
  { name: "count", signature: "count x", category: "list", summary: "Number of items, rows or characters." },
  { name: "first", signature: "first x", category: "list", summary: "First item or row." },
  { name: "last", signature: "last x", category: "list", summary: "Last item or row." },
  { name: "raze", signature: "raze x", category: "list", summary: "Flatten one level." },
  { name: "reverse", signature: "reverse x", category: "list", summary: "Reverse." },
  { name: "distinct", signature: "distinct x", category: "list", summary: "Unique items, in first-seen order." },
  { name: "except", signature: "x except y", category: "list", summary: "Items of x not in y." },
  { name: "inter", signature: "x inter y", category: "list", summary: "Items in both x and y." },
  { name: "union", signature: "x union y", category: "list", summary: "Distinct items of both." },
  { name: "bin", signature: "x bin y", category: "list", summary: "Index of the last item of sorted x that is at most y." },
  { name: "binr", signature: "x binr y", category: "list", summary: "Index of the first item of sorted x that is at least y." },
  { name: "sublist", signature: "n sublist x", category: "list", summary: "First n items, or the last n when negative." },
  { name: "#", signature: "n#x", category: "list", summary: "Take n items.", example: "3#til 10  ->  0 1 2" },
  { name: "_", signature: "n_x", category: "list", summary: "Drop n items.", example: "2_til 5  ->  2 3 4" },
  { name: "?", signature: "x?y", category: "list", summary: "Index of y in x, or n?m for a random draw." },
  { name: "^", signature: "x^y", category: "list", summary: "Fill nulls in y with x." },
  { name: "$", signature: "t$x", category: "list", summary: "Cast x to type t.", example: "`float$1  ->  1f" },
  { name: ",", signature: "x,y", category: "list", summary: "Join lists, tables or atoms." },
  { name: "!", signature: "x!y", category: "list", summary: "Make a dictionary from keys and values." },
  { name: "where", signature: "where x", category: "list", summary: "Indices where x is true, or repeat indices by counts.", example: "where 1 0 1b  ->  0 2" },
  { name: "type", signature: "type x", category: "list", summary: "Type number of x." },

  { name: "sum", signature: "sum x", category: "aggregate", summary: "Total." },
  { name: "prd", signature: "prd x", category: "aggregate", summary: "Product." },
  { name: "avg", signature: "avg x", category: "aggregate", summary: "Mean." },
  { name: "min", signature: "min x", category: "aggregate", summary: "Minimum." },
  { name: "max", signature: "max x", category: "aggregate", summary: "Maximum." },
  { name: "med", signature: "med x", category: "aggregate", summary: "Median." },
  { name: "dev", signature: "dev x", category: "aggregate", summary: "Population standard deviation." },
  { name: "sdev", signature: "sdev x", category: "aggregate", summary: "Sample standard deviation." },
  { name: "var", signature: "var x", category: "aggregate", summary: "Population variance." },
  { name: "svar", signature: "svar x", category: "aggregate", summary: "Sample variance." },
  { name: "wavg", signature: "w wavg x", category: "aggregate", summary: "Weighted average of x with weights w.", example: "size wavg price" },
  { name: "wsum", signature: "w wsum x", category: "aggregate", summary: "Weighted sum." },
  { name: "cor", signature: "x cor y", category: "aggregate", summary: "Correlation." },
  { name: "cov", signature: "x cov y", category: "aggregate", summary: "Population covariance." },
  { name: "scov", signature: "x scov y", category: "aggregate", summary: "Sample covariance." },
  { name: "all", signature: "all x", category: "aggregate", summary: "True if every item is true." },
  { name: "any", signature: "any x", category: "aggregate", summary: "True if any item is true." },

  { name: "sums", signature: "sums x", category: "window", summary: "Running sum." },
  { name: "prds", signature: "prds x", category: "window", summary: "Running product." },
  { name: "mins", signature: "mins x", category: "window", summary: "Running minimum." },
  { name: "maxs", signature: "maxs x", category: "window", summary: "Running maximum." },
  { name: "avgs", signature: "avgs x", category: "window", summary: "Running average." },
  { name: "deltas", signature: "deltas x", category: "window", summary: "Differences between neighbours." },
  { name: "ratios", signature: "ratios x", category: "window", summary: "Ratios between neighbours." },
  { name: "differ", signature: "differ x", category: "window", summary: "True where x differs from its previous item." },
  { name: "prev", signature: "prev x", category: "window", summary: "Shift x one place forward." },
  { name: "next", signature: "next x", category: "window", summary: "Shift x one place back." },
  { name: "xprev", signature: "n xprev x", category: "window", summary: "Shift x by n places." },
  { name: "fills", signature: "fills x", category: "window", summary: "Carry the last non-null value forward." },
  { name: "mavg", signature: "n mavg x", category: "window", summary: "Moving average over n items.", example: "5 mavg price" },
  { name: "msum", signature: "n msum x", category: "window", summary: "Moving sum over n items." },
  { name: "mmax", signature: "n mmax x", category: "window", summary: "Moving maximum, skipping nulls." },
  { name: "mmin", signature: "n mmin x", category: "window", summary: "Moving minimum, skipping nulls." },
  { name: "mcount", signature: "n mcount x", category: "window", summary: "Moving count of non-nulls." },
  { name: "mdev", signature: "n mdev x", category: "window", summary: "Moving standard deviation." },
  { name: "mvar", signature: "n mvar x", category: "window", summary: "Moving variance." },
  { name: "mcorr", signature: "n mcorr x", category: "window", summary: "Moving correlation." },
  { name: "mbeta", signature: "n mbeta x", category: "window", summary: "Moving regression beta." },
  { name: "mwavg", signature: "n mwavg x", category: "window", summary: "Moving weighted average." },
  { name: "ema", signature: "n ema x", category: "window", summary: "Exponential moving average." },
  { name: "sma", signature: "n sma x", category: "window", summary: "Simple moving average." },
  { name: "cumsum", signature: "cumsum x", category: "window", summary: "Cumulative sum." },
  { name: "cumprod", signature: "cumprod x", category: "window", summary: "Cumulative product." },
  { name: "cummin", signature: "cummin x", category: "window", summary: "Cumulative minimum." },
  { name: "cummax", signature: "cummax x", category: "window", summary: "Cumulative maximum." },
  { name: "cumavg", signature: "cumavg x", category: "window", summary: "Cumulative average." },
  { name: "cumcount", signature: "cumcount x", category: "window", summary: "Cumulative count of non-nulls." },
  { name: "rsi", signature: "n rsi x", category: "window", summary: "Relative strength index." },
  { name: "asc", signature: "asc x", category: "window", summary: "Sort ascending." },
  { name: "desc", signature: "desc x", category: "window", summary: "Sort descending." },
  { name: "iasc", signature: "iasc x", category: "window", summary: "Indices that sort x ascending." },
  { name: "idesc", signature: "idesc x", category: "window", summary: "Indices that sort x descending." },

  { name: "cols", signature: "cols t", category: "table", summary: "Column names of a table." },
  { name: "meta", signature: "meta t", category: "table", summary: "Column types and attributes." },
  { name: "keys", signature: "keys t", category: "table", summary: "Key columns, or dictionary keys." },
  { name: "key", signature: "key t", category: "table", summary: "Key columns as a table." },
  { name: "value", signature: "value t", category: "table", summary: "Columns as a list, or the value of a symbol." },
  { name: "flip", signature: "flip t", category: "table", summary: "Transpose a dictionary to a table, or a table to a dictionary." },
  { name: "xasc", signature: "`c xasc t", category: "table", summary: "Sort a table up by columns.", example: "`sym`price xasc trade" },
  { name: "xdesc", signature: "`c xdesc t", category: "table", summary: "Sort a table down by columns." },
  { name: "xkey", signature: "`c xkey t", category: "table", summary: "Set key columns." },
  { name: "xcol", signature: "`c xcol t", category: "table", summary: "Rename columns." },
  { name: "xcols", signature: "`c xcols t", category: "table", summary: "Reorder columns." },
  { name: "lj", signature: "t lj u", category: "table", summary: "Left join on key columns." },
  { name: "ij", signature: "t ij u", category: "table", summary: "Inner join on key columns." },
  { name: "uj", signature: "t uj u", category: "table", summary: "Union join." },
  { name: "ej", signature: "t ej u", category: "table", summary: "Equi-join on the given columns." },
  { name: "aj", signature: "t aj u", category: "table", summary: "As-of join, taking the last matching row." },
  { name: "aj0", signature: "t aj0 u", category: "table", summary: "As-of join without the time column." },
  { name: "wj", signature: "t wj u", category: "table", summary: "Window join over time windows." },
  { name: "cross", signature: "t cross u", category: "table", summary: "Cartesian product." },
  { name: "fby", signature: "x fby y", category: "table", summary: "Group-by filter inside a query." },

  { name: "graphDegree", signature: "graphDegree edges", category: "graph", summary: "In, out and total degree for every node.", example: "graphDegree flow" },
  { name: "graphDijkstra", signature: "graphDijkstra[edges;src;(dst);(w)]", category: "graph", summary: "Weighted shortest paths from src.", example: "graphDijkstra[flow; `AAPL]" },
  { name: "egoGraph", signature: "egoGraph[edges;start;k;(dir)]", category: "graph", summary: "k-hop induced subgraph around a node.", example: "egoGraph[flow; `AAPL; 2]" },
  { name: "graphBfs", signature: "graphBfs[edges;start;(maxDepth)]", category: "graph", summary: "Breadth-first traversal with depths." },
  { name: "shortestPath", signature: "shortestPath[edges;src;dst]", category: "graph", summary: "Unweighted shortest path." },
  { name: "connectedComponents", signature: "connectedComponents edges", category: "graph", summary: "Weakly connected components." },
  { name: "transitiveClosure", signature: "transitiveClosure edges", category: "graph", summary: "All reachable pairs as edges." },
  { name: "triangleCount", signature: "triangleCount edges", category: "graph", summary: "Number of triangles." },
  { name: "labelProp", signature: "labelProp edges", category: "graph", summary: "Community detection by label propagation." },
  { name: "kCore", signature: "kCore[edges;k]", category: "graph", summary: "k-core subgraph." },
  { name: "scc", signature: "scc edges", category: "graph", summary: "Strongly connected components." },
  { name: "topoSort", signature: "topoSort edges", category: "graph", summary: "Topological order of a DAG." },

  { name: "streamTable", signature: "streamTable t", category: "stream", summary: "Create a stream table that engines can subscribe to.", example: "streamTable([] sym:0#`; px:0#0f)" },
  { name: "insert", signature: "insert[`t;rows]", category: "stream", summary: "Append rows to a table or stream table." },
  { name: "createReactiveStateEngine", signature: "createReactiveStateEngine cfg", category: "stream", summary: "Incremental per-key state engine over a stream." },
  { name: "createNarrowReactiveStateEngine", signature: "createNarrowReactiveStateEngine cfg", category: "stream", summary: "Reactive engine that emits narrow key, metric and value rows." },
  { name: "createAsofJoinEngine", signature: "createAsofJoinEngine cfg", category: "stream", summary: "Point-in-time as-of join between two streams." },
  { name: "createWindowJoinEngine", signature: "createWindowJoinEngine cfg", category: "stream", summary: "Time-window aggregate join between two streams." },
  { name: "createEqualJoinEngine", signature: "createEqualJoinEngine cfg", category: "stream", summary: "Equality join on key and time columns." },
  { name: "createLookupJoinEngine", signature: "createLookupJoinEngine cfg", category: "stream", summary: "Enrich a stream from a reference table." },
  { name: "createLeftSemiJoinEngine", signature: "createLeftSemiJoinEngine cfg", category: "stream", summary: "Emit left rows once the right side has a match." },
  { name: "createDailyTimeSeriesEngine", signature: "createDailyTimeSeriesEngine cfg", category: "stream", summary: "Calendar-aligned tumbling or sliding windows." },
  { name: "createTimeSeriesEngine", signature: "createTimeSeriesEngine cfg", category: "stream", summary: "Row-count windowed aggregates." },
  { name: "createAnomalyDetectionEngine", signature: "createAnomalyDetectionEngine cfg", category: "stream", summary: "Raise alerts when a predicate holds." },
  { name: "createSessionWindowEngine", signature: "createSessionWindowEngine cfg", category: "stream", summary: "Session windows split by a time gap." },
  { name: "createCrossSectionalEngine", signature: "createCrossSectionalEngine cfg", category: "stream", summary: "Latest value per key across symbols." },
  { name: "dropStreamEngine", signature: "dropStreamEngine `name", category: "stream", summary: "Remove a stream engine.", example: "@[dropStreamEngine; `sig; {::}]" },

  { name: "datoms", signature: "datoms[]", category: "datalog", summary: "An empty EAV fact store." },
  { name: "assertFact", signature: "assertFact[db;e;a;v]", category: "datalog", summary: "Add a fact to the store." },
  { name: "retractFact", signature: "retractFact[db;e;a;v]", category: "datalog", summary: "Remove a fact." },
  { name: "scanEav", signature: "scanEav[db;a]", category: "datalog", summary: "Scan facts by attribute, or by entity and attribute." },
  { name: "dlPull", signature: "dlPull[db;e;(attrs)]", category: "datalog", summary: "Pull an entity as a dictionary." },
  { name: "dlRule", signature: "dlRule \"head :- body\"", category: "datalog", summary: "Register a rule; recursion and stratified not are supported.", example: "dlRule \"ancestor(?x,?z) :- eav(?x,:parent,?y), ancestor(?y,?z)\"" },
  { name: "dlQuery", signature: "dlQuery[ctx;\"find ... where ...\"]", category: "datalog", summary: "Run a query against the rule set.", example: "dlQuery[db; \"find ?x,?y where ancestor(?x,?y)\"]" },
  { name: "dlClear", signature: "dlClear[]", category: "datalog", summary: "Remove every registered rule." },

  { name: "show", signature: "show x", category: "io", summary: "Print x to the console." },
  { name: "read0", signature: "read0 `:path", category: "io", summary: "Read a text file as lines." },
  { name: "writeJson", signature: "writeJson[`:p;x]", category: "io", summary: "Write x as JSON." },
  { name: "readJson", signature: "readJson `:p", category: "io", summary: "Read JSON or NDJSON." },
  { name: "jsonParse", signature: "jsonParse s", category: "io", summary: "Parse a JSON string." },
  { name: "jsonTable", signature: "jsonTable s", category: "io", summary: "Parse NDJSON into a typed table." },
  { name: "httpListen", signature: "httpListen port", category: "io", summary: "Start a REST listener; 0 picks a free port." },
  { name: "httpRoute", signature: "httpRoute[`GET;path;handler]", category: "io", summary: "Register a REST route." },
  { name: "httpPoll", signature: "httpPoll timeoutMs", category: "io", summary: "Serve one pending request." },
  { name: "httpStop", signature: "httpStop[]", category: "io", summary: "Stop the REST listener." },
  { name: "writeArrow", signature: "writeArrow[`:p;t]", category: "io", summary: "Write a table as an Arrow IPC file." },
  { name: "readArrow", signature: "readArrow `:p", category: "io", summary: "Read an Arrow IPC file." },
  { name: "writeParquet", signature: "writeParquet[`:p;t]", category: "io", summary: "Write a table as Parquet." },
  { name: "readParquet", signature: "readParquet `:p", category: "io", summary: "Read a Parquet file." },
];

export const PRIM_BY_NAME = new Map(PRIMS.map((p) => [p.name, p]));

export const KEYWORDS = ["select", "exec", "update", "delete", "from", "where", "by", "fby"];

export const KEYWORD_HELP: Record<string, { signature: string; summary: string; example: string }> = {
  select: {
    signature: "select cols by group from t where cond",
    summary: "Pick and compute columns from a table, optionally grouped.",
    example: "select vwap:size wavg price by sym from trade",
  },
  exec: {
    signature: "exec cols by group from t",
    summary: "Like select, but returns the column or dictionary rather than a table.",
    example: "exec last price by sym from trade",
  },
  update: {
    signature: "update cols from t where cond",
    summary: "Return the table with columns added or replaced.",
    example: "update mid:0.5*bid+ask from quote",
  },
  delete: {
    signature: "delete cols from t where cond",
    summary: "Return the table without the matching rows or columns.",
    example: "delete from trade where size<100",
  },
  from: { signature: "... from t", summary: "The table a query reads.", example: "select from trade" },
  where: {
    signature: "... where cond",
    summary: "Row filter; comma-separated conditions all apply.",
    example: "select from trade where price>190, size>200",
  },
  by: { signature: "... by col", summary: "Group the result by columns.", example: "select count i by sym from trade" },
  fby: { signature: "x fby y", summary: "Filter by a group aggregate inside a query.", example: "select from trade where size = max size fby sym" },
};

/** Ready-made programs offered by the generator. */
export type Snippet = {
  id: string;
  label: string;
  description: string;
  code: string;
};

export const SNIPPETS: Snippet[] = [
  {
    id: "select-where",
    label: "Select rows",
    description: "Read the rows of a table that match a condition.",
    code: "select from trade where sym=`AAPL, price>190",
  },
  {
    id: "select-columns",
    label: "Select columns",
    description: "Pick and rename columns.",
    code: "select sym, px:price, size from trade",
  },
  {
    id: "agg-by",
    label: "Aggregate by group",
    description: "One row per group, with several aggregates.",
    code: "select trades:count i, volume:sum size, vwap:size wavg price by sym from trade",
  },
  {
    id: "update",
    label: "Add a column",
    description: "Derive a new column from existing ones.",
    code: "update notional:price*size from trade",
  },
  {
    id: "window",
    label: "Moving averages",
    description: "Rolling averages over the last n rows.",
    code: "select time, price, ma5:5 mavg price, ema12:12 ema price from trade",
  },
  {
    id: "rank",
    label: "Top row per group",
    description: "Keep the rows that hit the group maximum.",
    code: "select from trade where size = max size fby sym",
  },
  {
    id: "graph",
    label: "Graph shortest paths",
    description: "Weighted shortest paths from one node.",
    code: "graphDijkstra[flow; `AAPL]",
  },
  {
    id: "datalog",
    label: "Datalog rules",
    description: "Register a recursive rule and query it.",
    code: "dlClear[]\ndlRule \"ancestor(?x, ?y) :- eav(?x, :parent, ?y)\"\ndlRule \"ancestor(?x, ?z) :- eav(?x, :parent, ?y), ancestor(?y, ?z)\"\ndlQuery[db; \"find ?x, ?y where ancestor(?x, ?y)\"]",
  },
  {
    id: "reactive",
    label: "Reactive engine",
    description: "Per-key incremental metrics over a tick stream.",
    code: "@[dropStreamEngine; `sig; {::}]\nqt:streamTable([] sym:0#`; px:0#0f)\nsig:streamTable([] sym:0#`; ma5:0#0f)\ncreateReactiveStateEngine[`name`input`keyColumn`metrics`output!(`sig;`qt;`sym;\"5 mavg px as ma5\";`sig)]\ninsert[`qt; ([] sym:enlist `AAPL; px:enlist 100f)]\nsig",
  },
];

export type Completion = {
  label: string;
  detail: string;
  insert: string;
  kind: "prim" | "keyword";
};

export function completions(): Completion[] {
  const out: Completion[] = [];
  for (const p of PRIMS) {
    out.push({ label: p.name, detail: p.signature, insert: p.name, kind: "prim" });
  }
  for (const k of KEYWORDS) {
    const help = KEYWORD_HELP[k];
    out.push({ label: k, detail: help?.summary ?? k, insert: k, kind: "keyword" });
  }
  return out;
}

/** Markdown shown in the hover card for a word under the cursor. */
export function hoverFor(word: string): string | null {
  const prim = PRIM_BY_NAME.get(word);
  if (prim) {
    const lines = ["**`" + prim.signature + "`**", "", prim.summary, "", "_" + CATEGORY_LABEL[prim.category] + "_"];
    if (prim.example) lines.push("", "```q", prim.example, "```");
    return lines.join("\n");
  }
  const kw = KEYWORD_HELP[word];
  if (kw) {
    return ["**`" + kw.signature + "`**", "", kw.summary, "", "```q", kw.example, "```"].join("\n");
  }
  return null;
}
