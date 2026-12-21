import type { QVal } from "./types";

function pad(s: string, n: number, right = false): string {
  if (s.length >= n) return s;
  const gap = " ".repeat(n - s.length);
  return right ? gap + s : s + gap;
}

export function formatAtom(v: QVal): string {
  switch (v.k) {
    case "null":
      return "::";
    case "bool":
      return v.v ? "1b" : "0b";
    case "long":
      if (v.null) return "0N";
      if (v.v === Infinity) return "0W";
      if (v.v === -Infinity) return "-0W";
      return String(v.v);
    case "float":
      if (v.null) return "0n";
      if (v.v === Infinity) return "0w";
      if (v.v === -Infinity) return "-0w";
      if (Number.isInteger(v.v)) return `${v.v}f`;
      return String(Math.round(v.v * 1e6) / 1e6);
    case "sym":
      return `\`${v.v}`;
    case "str":
      return v.v.length === 1 ? `"${v.v}"` : `"${v.v}"`;
    default:
      return formatQ(v);
  }
}

function formatList(items: QVal[]): string {
  if (items.length === 0) return "()";
  if (items.every((x) => x.k === "str" && x.v.length === 1)) {
    return `"${items.map((x) => (x.k === "str" ? x.v : "")).join("")}"`;
  }
  if (items.every((x) => x.k === "sym")) {
    return items.map((x) => (x.k === "sym" ? `\`${x.v}` : "")).join("");
  }
  if (items.every((x) => x.k === "bool")) {
    return items.map((x) => (x.k === "bool" && x.v ? "1" : "0")).join("") + "b";
  }
  if (items.every((x) => x.k === "long" || x.k === "float" || x.k === "bool")) {
    return items.map(formatAtom).join(" ");
  }
  return "(" + items.map(formatQ).join(";") + ")";
}

function formatTable(v: Extract<QVal, { k: "table" }>): string {
  const rows = v.data[0]?.length ?? 0;
  if (v.cols.length === 0) return "([] )";
  const cells: string[][] = v.cols.map((col, c) => {
    const body = Array.from({ length: rows }, (_, r) => formatAtom(v.data[c][r] ?? { k: "null" }));
    return [col, ...body];
  });
  const widths = cells.map((col) => Math.max(...col.map((x) => x.length), 1));
  const header = cells.map((col, i) => pad(col[0], widths[i])).join(" ");
  const rule = widths.map((w) => "-".repeat(w)).join(" ");
  const body = Array.from({ length: rows }, (_, r) =>
    cells.map((col, i) => pad(col[r + 1], widths[i])).join(" "),
  );
  return [header, rule, ...body].join("\n");
}

function formatDict(v: Extract<QVal, { k: "dict" }>): string {
  if (v.keys.length === 0) return "()!()";
  const keyW = Math.max(...v.keys.map((k) => formatQ(k).length), 3);
  const lines = v.keys.map((k, i) => `${pad(formatQ(k), keyW)}| ${formatQ(v.vals[i])}`);
  return lines.join("\n");
}

export function formatQ(v: QVal): string {
  switch (v.k) {
    case "list":
      return formatList(v.v);
    case "table":
      return formatTable(v);
    case "dict":
      return formatDict(v);
    case "fn":
      return `{${v.params ? `[${v.params.join(";")}]` : ""}${v.body}}`;
    case "prim":
      return v.adverb ? `${v.name}${v.adverb}` : v.name;
    default:
      return formatAtom(v);
  }
}

export function typeName(v: QVal): string {
  switch (v.k) {
    case "null":
      return "null";
    case "bool":
      return "boolean";
    case "long":
      return "long";
    case "float":
      return "float";
    case "sym":
      return "symbol";
    case "str":
      return v.v.length === 1 ? "char" : "string";
    case "list":
      return "list";
    case "dict":
      return "dictionary";
    case "table":
      return "table";
    case "fn":
      return "lambda";
    case "prim":
      return "primitive";
  }
}
