import { evalExpr, listVars, loadSource } from "./bridge";
import { statements } from "./statements";
import type { ConsoleLine, Issue } from "./session";

export type LiveVar = { name: string; type: string; text: string };
export type LiveResult = { source: string; line: number; text: string; json: string };

/**
 * Talks to a running pv process through the qs bridge. Every statement runs in
 * the live process and reports its own value, so a script shows all of its
 * output rather than only the last line.
 */
export class LiveSession {
  lines: ConsoleLine[] = [];
  issues: Issue[] = [];
  results: LiveResult[] = [];
  lastText: string | null = null;
  lastJson: string | null = null;
  vars: LiveVar[] = [];

  boot() {
    this.lines = [
      { kind: "sys", text: "pv connection  ·  live process" },
      { kind: "sys", text: "run a script or type at the q) prompt" },
    ];
    this.issues = [];
    this.results = [];
    this.lastText = null;
    this.lastJson = null;
  }

  async refreshVars() {
    try {
      this.vars = await listVars();
    } catch {
      this.vars = [];
    }
  }

  private async runStatements(src: string): Promise<ConsoleLine[]> {
    const added: ConsoleLine[] = [];
    const issues: Issue[] = [];
    const results: LiveResult[] = [];

    for (const stmt of statements(src)) {
      try {
        // pv only keeps assignments made at top level, so those go through the
        // staging file. Everything else is evaluated once, because calls like
        // createReactiveStateEngine are not idempotent.
        const assigns = /^[A-Za-z.][A-Za-z0-9_.]*\s*::?\s*/.test(stmt.text);
        if (assigns) {
          const load = await loadSource(stmt.text);
          if (!load.ok) {
            issues.push({ file: "console", line: stmt.line, message: load.error ?? "eval failed" });
            added.push({ kind: "err", text: `line ${stmt.line}: ${load.error ?? "eval failed"}` });
          }
          continue;
        }
        const reply = await evalExpr(stmt.text);
        if (!reply.ok) {
          issues.push({ file: "console", line: stmt.line, message: reply.error ?? "eval failed" });
          added.push({ kind: "err", text: `line ${stmt.line}: ${reply.error ?? "eval failed"}` });
          continue;
        }
        if (reply.text.trim()) {
          added.push({ kind: "out", text: reply.text.trimEnd() });
          results.push({ source: stmt.text, line: stmt.line, text: reply.text, json: reply.json });
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        issues.push({ file: "console", line: stmt.line, message: `bridge unreachable: ${message}` });
        added.push({ kind: "err", text: `bridge unreachable: ${message}` });
        break;
      }
    }

    this.issues = issues;
    if (results.length) {
      const last = results[results.length - 1];
      this.lastText = last.text;
      this.lastJson = last.json;
    }
    this.results = results;
    return added;
  }

  async evalLine(src: string): Promise<ConsoleLine[]> {
    const input = src.trim();
    if (!input) return [];
    const added: ConsoleLine[] = [{ kind: "in", text: input }, ...(await this.runStatements(input))];
    this.lines.push(...added);
    await this.refreshVars();
    return added;
  }

  async runFile(path: string, src: string): Promise<{ lines: ConsoleLine[]; issues: Issue[] }> {
    const header: ConsoleLine[] = [{ kind: "sys", text: `run ${path}` }];
    const body = await this.runStatements(src);
    const tail: ConsoleLine[] =
      this.issues.length === 0 ? [{ kind: "sys", text: `${path} finished` }] : [];
    const added = [...header, ...body, ...tail];
    this.lines.push(...added);
    await this.refreshVars();
    return { lines: added, issues: this.issues };
  }

  reset() {
    this.boot();
    void this.refreshVars();
  }
}
