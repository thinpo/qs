export type Statement = {
  text: string;
  line: number;
};

/**
 * Split a q script into statements. q separates statements with `;` or a
 * newline, but a select/update/delete keeps going across newlines until its
 * next `from`/`where`/`by` clause is complete.
 */
export function statements(src: string): Statement[] {
  const out: Statement[] = [];
  let buf = "";
  let depth = 0;
  let inStr = false;
  let line = 1;
  let start = 1;

  const flush = () => {
    const text = buf.trim();
    if (text) out.push({ text, line: start });
    buf = "";
    start = line;
  };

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
    if (c === "/" && (i === 0 || /\s/.test(src[i - 1] ?? ""))) {
      while (i < src.length && src[i] !== "\n") i++;
      line++;
      flush();
      continue;
    }
    if ("([{".includes(c)) depth++;
    if (")]}".includes(c)) depth = Math.max(0, depth - 1);
    if (c === ";" && depth === 0) {
      flush();
      continue;
    }
    if (c === "\n" && depth === 0) {
      const text = buf.trim();
      const qsql = /^(select|exec|update|delete)\b/.test(text);
      const nextLine = src.slice(i + 1).split("\n")[0]?.trim() ?? "";
      const startsClause = /^(from|where|by)\b/.test(nextLine);
      const newStatement = /^(select|exec|update|delete)\b/.test(nextLine);
      // A select keeps reading lines until it has a `from` clause, and then
      // while the next line is still one of its clauses.
      const continues =
        qsql && nextLine.length > 0 && !newStatement && (startsClause || !/\bfrom\b/.test(text));
      if (continues) {
        buf += " ";
        continue;
      }
      flush();
      continue;
    }
    if (!buf && /\s/.test(c)) {
      start = line;
      continue;
    }
    buf += c;
  }
  flush();
  return out;
}
