export type Token =
  | { t: "num"; v: number; kind: "long" | "float"; null?: boolean; inf?: 1 | -1 }
  | { t: "sym"; v: string }
  | { t: "str"; v: string }
  | { t: "name"; v: string }
  | { t: "op"; v: string }
  | { t: "adv"; v: "'" | "/" | "\\" }
  | { t: "punc"; v: string }
  | { t: "kw"; v: string };

const KEYWORDS = new Set([
  "select",
  "exec",
  "update",
  "delete",
  "from",
  "where",
  "by",
]);

const TWO = new Set(["<=", ">=", "<>"]);

export function lex(src: string): Token[] {
  const out: Token[] = [];
  let i = 0;
  const n = src.length;

  const peek = (k = 0) => src[i + k] ?? "";

  while (i < n) {
    const c = src[i];
    if (c === " " || c === "\t" || c === "\r") {
      i++;
      continue;
    }
    if (c === "\n") {
      out.push({ t: "punc", v: "\n" });
      i++;
      continue;
    }
    if (c === "/" && (i === 0 || /\s/.test(src[i - 1] ?? ""))) {
      while (i < n && src[i] !== "\n") i++;
      continue;
    }
    if (c === '"') {
      i++;
      let s = "";
      while (i < n && src[i] !== '"') {
        if (src[i] === "\\" && i + 1 < n) {
          s += src[i + 1];
          i += 2;
        } else {
          s += src[i];
          i++;
        }
      }
      if (src[i] !== '"') throw new Error("unclosed string");
      i++;
      out.push({ t: "str", v: s });
      continue;
    }
    if (c === "`") {
      i++;
      let s = "";
      while (i < n && /[A-Za-z0-9_.:]/.test(src[i])) {
        s += src[i];
        i++;
      }
      out.push({ t: "sym", v: s });
      continue;
    }
    if (/[0-9]/.test(c) || (c === "." && /[0-9]/.test(peek(1)))) {
      const start = i;
      if (c === "0" && /[NnWw]/.test(peek(1)) && !/[A-Za-z0-9]/.test(peek(2))) {
        const flag = peek(1);
        i += 2;
        if (flag === "N" || flag === "n") {
          out.push({
            t: "num",
            v: 0,
            kind: flag === "n" ? "float" : "long",
            null: true,
          });
        } else {
          out.push({
            t: "num",
            v: 0,
            kind: flag === "w" ? "float" : "long",
            inf: 1,
          });
        }
        continue;
      }
      while (i < n && /[0-9]/.test(src[i])) i++;
      let kind: "long" | "float" = "long";
      if (src[i] === "." && /[0-9]/.test(src[i + 1] ?? "")) {
        kind = "float";
        i++;
        while (i < n && /[0-9]/.test(src[i])) i++;
      }
      if (src[i] === "e" || src[i] === "E") {
        kind = "float";
        i++;
        if (src[i] === "+" || src[i] === "-") i++;
        while (i < n && /[0-9]/.test(src[i])) i++;
      }
      if (src[i] === "f" || src[i] === "e") {
        kind = "float";
        i++;
      } else if (src[i] === "i" || src[i] === "j" || src[i] === "h") {
        i++;
      }
      out.push({ t: "num", v: Number(src.slice(start, i).replace(/[ijhfe]$/, "")), kind });
      continue;
    }
    if (/[A-Za-z.]/.test(c)) {
      let s = "";
      while (i < n && /[A-Za-z0-9_.]/.test(src[i])) {
        s += src[i];
        i++;
      }
      if (KEYWORDS.has(s)) out.push({ t: "kw", v: s });
      else out.push({ t: "name", v: s });
      continue;
    }
    const two = c + peek(1);
    if (TWO.has(two)) {
      out.push({ t: "op", v: two });
      i += 2;
      continue;
    }
    if ("+-*%&|<>=~,^#_$!?:@".includes(c)) {
      out.push({ t: "op", v: c });
      i++;
      continue;
    }
    if (c === "'" || c === "/" || c === "\\") {
      out.push({ t: "adv", v: c });
      i++;
      continue;
    }
    if ("()[]{};".includes(c)) {
      out.push({ t: "punc", v: c });
      i++;
      continue;
    }
    throw new Error(`unexpected character '${c}'`);
  }
  return out;
}

export function splitStatements(src: string): { text: string; line: number }[] {
  const stmts: { text: string; line: number }[] = [];
  let buf = "";
  let line = 1;
  let startLine = 1;
  let depth = 0;
  let inStr = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (c === "\n") line++;
    if (inStr) {
      buf += c;
      if (c === '"' && src[i - 1] !== "\\") inStr = false;
      continue;
    }
    if (c === '"') {
      inStr = true;
      buf += c;
      continue;
    }
    if (c === "/" && (i === 0 || /\s/.test(src[i - 1] ?? "")) && depth === 0) {
      while (i < src.length && src[i] !== "\n") i++;
      if (src[i] === "\n") {
        line++;
        if (buf.trim()) {
          stmts.push({ text: buf.trim(), line: startLine });
          buf = "";
          startLine = line;
        } else {
          startLine = line;
        }
      }
      continue;
    }
    if ("([{".includes(c)) depth++;
    if (")]}".includes(c)) depth = Math.max(0, depth - 1);
    if ((c === ";" || c === "\n") && depth === 0) {
      const qsql = /^(select|exec|update|delete)\b/.test(buf.trim());
      if (c === "\n" && qsql) {
        let j = i + 1;
        while (j < src.length && (src[j] === " " || src[j] === "\t")) j++;
        const next = src.slice(j, src.indexOf("\n", j) < 0 ? src.length : src.indexOf("\n", j)).trim();
        const continues =
          next.length > 0 &&
          !/^(select|exec|update|delete)\b/.test(next) &&
          (!/\bfrom\b/.test(buf) || /^\s/.test(src.slice(i + 1)) || /^(from|where|by)\b/.test(next));
        if (continues) {
          buf += " ";
          continue;
        }
      }
      if (buf.trim()) stmts.push({ text: buf.trim(), line: startLine });
      buf = "";
      startLine = line;
      continue;
    }
    if (!buf && /\s/.test(c)) {
      startLine = line;
      continue;
    }
    buf += c;
  }
  if (buf.trim()) stmts.push({ text: buf.trim(), line: startLine });
  return stmts;
}
