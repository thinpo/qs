import { evalProgram, createEnv, listGlobals } from "./eval";
import { formatQ } from "./format";
import { seedWorkspace } from "./sample";
import type { Env, QVal } from "./types";

export type ConsoleLine = {
  kind: "in" | "out" | "err" | "sys";
  text: string;
};

export type Issue = {
  file: string;
  line: number;
  message: string;
};

export class QSession {
  env: Env;
  lines: ConsoleLine[];
  issues: Issue[];
  last: QVal | null;

  constructor() {
    this.env = createEnv();
    this.lines = [];
    this.issues = [];
    this.last = null;
    this.boot();
  }

  boot() {
    seedWorkspace(this.env);
    this.lines = [
      { kind: "sys", text: "q Studio  ·  built-in q runtime" },
      { kind: "sys", text: "sample feed loaded: trade, quote" },
      { kind: "sys", text: "type \\v for variables, or run a script with the toolbar" },
    ];
    this.issues = [];
    this.last = null;
  }

  reset() {
    this.env = createEnv();
    this.boot();
  }

  evalLine(src: string): ConsoleLine[] {
    const input = src.trim();
    const added: ConsoleLine[] = [{ kind: "in", text: input }];
    if (!input) {
      this.lines.push(...added);
      return added;
    }
    const results = evalProgram(input, this.env);
    for (const r of results) {
      if (r.error) {
        added.push({ kind: "err", text: r.error });
        this.last = null;
      } else if (!r.silent && r.value) {
        const text = formatQ(r.value);
        added.push({ kind: "out", text });
        this.last = r.value;
      } else if (r.value) {
        this.last = r.value;
      }
    }
    this.lines.push(...added);
    return added;
  }

  runFile(path: string, src: string): { lines: ConsoleLine[]; issues: Issue[]; last: QVal | null } {
    const added: ConsoleLine[] = [{ kind: "sys", text: `run ${path}` }];
    const issues: Issue[] = [];
    let last: QVal | null = null;
    const results = evalProgram(src, this.env);
    for (const r of results) {
      if (r.error) {
        issues.push({ file: path, line: r.line, message: r.error });
        added.push({ kind: "err", text: `${path}:${r.line} ${r.error}` });
        last = null;
        break;
      }
      if (!r.silent && r.value) {
        added.push({ kind: "out", text: formatQ(r.value) });
        last = r.value;
      } else if (r.value) {
        last = r.value;
      }
    }
    if (!issues.length) added.push({ kind: "sys", text: `${path} finished` });
    this.lines.push(...added);
    this.issues = issues;
    this.last = last;
    return { lines: added, issues, last };
  }

  globals() {
    return listGlobals(this.env);
  }
}
