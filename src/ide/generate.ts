/**
 * Builds q source from a small form. The generator is deliberately plain: it
 * emits readable q rather than clever q, so the result is a starting point you
 * can edit rather than something you have to decode.
 */

export type AggKind = "count" | "sum" | "avg" | "min" | "max" | "last" | "first" | "wavg" | "med";

export const AGG_LABEL: Record<AggKind, string> = {
  count: "count rows",
  sum: "sum",
  avg: "average",
  min: "minimum",
  max: "maximum",
  first: "first",
  last: "last",
  wavg: "weighted average",
  med: "median",
};

export type Agg = {
  id: string;
  kind: AggKind;
  column: string;
  weight: string;
  alias: string;
};

export type QueryForm = {
  table: string;
  columns: string[];
  groupBy: string[];
  where: { column: string; op: string; value: string }[];
  aggs: Agg[];
  sort: { column: string; dir: "asc" | "desc" } | null;
  limit: number | null;
};

export function emptyForm(table = ""): QueryForm {
  return { table, columns: [], groupBy: [], where: [], aggs: [], sort: null, limit: null };
}

const IDENT = /^[A-Za-z.][A-Za-z0-9_.]*$/;

/** Quote a value the way q needs it: symbols, numbers and strings differ. */
export function literal(value: string, kind: "auto" | "sym" | "num" | "str" = "auto"): string {
  const v = value.trim();
  if (!v) return "0N";
  if (kind === "sym") return "`" + v.replace(/^`/, "");
  if (kind === "num") return v;
  if (kind === "str") return '"' + v.replace(/"/g, '\\"') + '"';
  if (/^-?\d+(\.\d+)?$/.test(v)) return v;
  if (v.startsWith("`")) return v;
  if (v.startsWith('"')) return v;
  if (/^[A-Za-z][A-Za-z0-9_.]*$/.test(v)) return "`" + v;
  return '"' + v.replace(/"/g, '\\"') + '"';
}

function aggExpr(agg: Agg): string {
  const col = agg.column || "i";
  if (agg.kind === "count") return "count i";
  if (agg.kind === "wavg") return (agg.weight || "1") + " wavg " + col;
  return agg.kind + " " + col;
}

function aliasFor(agg: Agg): string {
  if (agg.alias.trim()) return IDENT.test(agg.alias) ? agg.alias : "";
  if (agg.kind === "count") return "trades";
  if (agg.kind === "wavg") return "vwap";
  return agg.kind + "_" + (agg.column || "i").replace(/[^A-Za-z0-9]/g, "");
}

/** The select phrase list: plain columns plus aggregate aliases. */
function phrases(form: QueryForm): string[] {
  const out: string[] = [];
  for (const c of form.columns) {
    if (c.trim()) out.push(c.trim());
  }
  for (const agg of form.aggs) {
    const alias = aliasFor(agg);
    const expr = aggExpr(agg);
    out.push(alias ? alias + ":" + expr : expr);
  }
  return out;
}

export function generateQuery(form: QueryForm): string {
  const table = form.table.trim() || "trade";
  const cols = phrases(form);
  const grouped = form.groupBy.length > 0;
  const parts: string[] = [];

  parts.push("select " + cols.join(", "));
  if (grouped) parts.push(" by " + form.groupBy.join(", "));
  parts.push(" from " + table);

  const conds = form.where
    .filter((w) => w.column.trim() && w.value.trim())
    .map((w) => w.column.trim() + w.op + literal(w.value));
  if (conds.length) parts.push(" where " + conds.join(", "));

  const query = parts.join("").replace(/\s+$/, "");
  const needsName = form.sort !== null || (form.limit !== null && form.limit > 0);
  if (!needsName) return query;

  let out = "r:" + query;
  if (form.sort) {
    const dir = form.sort.dir === "asc" ? "xasc" : "xdesc";
    out = out + "\n\n`" + form.sort.column + " " + dir + " r";
    if (form.limit && form.limit > 0) out = out + "\n\n" + form.limit + "#r";
    return out;
  }
  return out + "\n\n" + form.limit + "#r";
}

/** A readable one-line summary of what the form will do. */
export function describeQuery(form: QueryForm): string {
  const table = form.table.trim() || "trade";
  const grouped = form.groupBy.length ? " grouped by " + form.groupBy.join(", ") : "";
  const filtered = form.where.some((w) => w.column && w.value) ? " with a filter" : "";
  const aggs = form.aggs.length ? " and " + form.aggs.length + " aggregate" + (form.aggs.length > 1 ? "s" : "") : "";
  return "Reads " + table + filtered + grouped + aggs + ".";
}

export type ColumnInfo = { name: string; type: string };

/**
 * Read column names and types out of the live process using pv's own meta
 * query, so the form offers the real columns of the table you picked.
 */
export function parseMeta(text: string): ColumnInfo[] {
  const out: ColumnInfo[] = [];
  for (const raw of text.split("\n")) {
    const row = raw.trimEnd();
    if (!row) continue;
    // pv prints "name | type flags"; skip the header and the dashed rule.
    const bar = row.indexOf("|");
    if (bar < 0) continue;
    const name = row.slice(0, bar).trim();
    const rest = row.slice(bar + 1).trim();
    if (!name || !rest) continue;
    if (name === "c" || /^-+$/.test(name)) continue;
    const type = rest.split(/\s+/)[0];
    if (!type) continue;
    out.push({ name, type });
  }
  return out;
}

/** Fallback when no live process is connected. */
export const SAMPLE_COLUMNS: Record<string, ColumnInfo[]> = {
  trade: [
    { name: "time", type: "p" },
    { name: "sym", type: "s" },
    { name: "price", type: "f" },
    { name: "size", type: "j" },
    { name: "side", type: "s" },
  ],
  quote: [
    { name: "time", type: "p" },
    { name: "sym", type: "s" },
    { name: "bid", type: "f" },
    { name: "ask", type: "f" },
    { name: "bsize", type: "j" },
    { name: "asize", type: "j" },
  ],
};
