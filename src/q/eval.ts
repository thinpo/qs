import { lex, splitStatements, type Token } from "./lexer";
import {
  QError,
  asList,
  isNumeric,
  numeric,
  qbool,
  qfloat,
  qlist,
  qlong,
  qprim,
  qstr,
  qsym,
  qtable,
  truthy,
  type Env,
  type QVal,
} from "./types";

type Item =
  | { t: "val"; v: QVal }
  | { t: "name"; n: string }
  | { t: "op"; op: string }
  | { t: "group"; items: Item[] }
  | { t: "lambda"; params: string[] | null; body: string }
  | { t: "index"; target: Item; args: Item[][] }
  | { t: "derived"; base: Item; adv: "'" | "/" | "\\" };

const PRIM_NAMES = new Set([
  "til", "enlist", "count", "first", "last", "sum", "prd", "avg", "min", "max",
  "med", "reverse", "asc", "desc", "iasc", "distinct", "group", "where", "flip",
  "keys", "value", "cols", "meta", "tables", "type", "string", "floor", "ceiling",
  "abs", "neg", "reciprocal", "sqrt", "exp", "log", "sums", "prds", "mins", "maxs",
  "avgs", "deltas", "ratios", "differ", "next", "prev", "fills", "xbar", "wavg",
  "in", "within", "like", "lower", "upper", "trim", "ss", "raze", "except",
  "union", "inter", "show", "rand", "deal", "not", "null", "reciprocal", "signum",
  "mod", "div", "xasc", "xdesc", "lj", "ij", "uj", "aj", "asof", "dev", "svar",
  "var", "cov", "scov", "cor", "all", "any", "sums", "mmu", "lsq", "inv",
]);

function rootEnv(): Env {
  return { vars: new Map(), parent: null };
}

function lookup(env: Env, name: string): QVal {
  let cur: Env | null = env;
  while (cur) {
    const hit = cur.vars.get(name);
    if (hit) return hit;
    cur = cur.parent;
  }
  if (PRIM_NAMES.has(name) || name.length === 1 && "+-*%&|<>=~,^#_$!?:@.".includes(name)) {
    return qprim(name);
  }
  if (name.includes(".")) {
    const [head, ...rest] = name.split(".");
    let v = lookup(env, head);
    for (const part of rest) v = attr(v, part);
    return v;
  }
  throw new QError(`'${name}`);
}

function assign(env: Env, name: string, value: QVal, global: boolean) {
  if (global || !env.parent) {
    let root = env;
    while (root.parent) root = root.parent;
    root.vars.set(name, value);
    return;
  }
  env.vars.set(name, value);
}

function attr(v: QVal, part: string): QVal {
  const list = v.k === "list" ? v.v : [v];
  const mapped = list.map((item) => {
    if (item.k !== "str" && item.k !== "sym") throw new QError("type");
    const text = item.v;
    if (part === "minute" || part === "mm") {
      const m = text.match(/(\d{2}):(\d{2})/);
      return m ? qlong(Number(m[2]) + 60 * Number(m[1])) : qlong(0, true);
    }
    if (part === "date" || part === "dd") {
      const m = text.match(/^(\d{4}\.\d{2}\.\d{2})/);
      return m ? qsym(m[1]) : qsym("");
    }
    throw new QError("type");
  });
  return v.k === "list" ? qlist(mapped) : mapped[0];
}

function tokenVal(tok: Extract<Token, { t: "num" }>): QVal {
  if (tok.null) return tok.kind === "float" ? qfloat(0, true) : qlong(0, true);
  if (tok.inf) {
    const n = tok.inf * Infinity;
    return tok.kind === "float" ? qfloat(n) : qlong(n);
  }
  return tok.kind === "float" ? qfloat(tok.v) : qlong(tok.v);
}

function isLiteral(tok: Token): boolean {
  return tok.t === "num" || tok.t === "sym";
}

class Parser {
  tokens: Token[];
  i = 0;
  src: string;
  constructor(tokens: Token[], src: string) {
    this.tokens = tokens;
    this.src = src;
  }
  peek(): Token | undefined {
    return this.tokens[this.i];
  }
  eat(): Token {
    const t = this.tokens[this.i];
    if (!t) throw new QError("parse");
    this.i++;
    return t;
  }
  parseItems(stop?: string): Item[] {
    const items: Item[] = [];
    while (this.peek() && !(stop && this.peek()?.t === "punc" && this.peek() && (this.peek() as Token & { v: string }).v === stop)) {
      const tok = this.peek();
      if (!tok) break;
      if (tok.t === "punc" && (tok.v === stop || tok.v === ")" || tok.v === "]" || tok.v === "}" || tok.v === ";")) break;
      if (tok.t === "kw") {
        items.push({ t: "name", n: tok.v });
        this.i++;
        continue;
      }
      items.push(this.parseTerm());
      while (this.peek()?.t === "adv") {
        const adv = this.eat() as Extract<Token, { t: "adv" }>;
        const base = items.pop();
        if (!base) throw new QError("parse");
        items.push({ t: "derived", base, adv: adv.v });
      }
    }
    return items;
  }
  parseTerm(): Item {
    const tok = this.peek();
    if (!tok) throw new QError("parse");
    let item: Item;
    if (isLiteral(tok)) {
      item = this.parseVector();
    } else if (tok.t === "str") {
      this.i++;
      item = { t: "val", v: tok.v.length === 1 ? qstr(tok.v) : qstr(tok.v) };
    } else if (tok.t === "name") {
      this.i++;
      item = { t: "name", n: tok.v };
    } else if (tok.t === "op") {
      this.i++;
      item = { t: "op", op: tok.v };
    } else if (tok.t === "punc" && tok.v === "(") {
      this.i++;
      const items = this.parseItems(")");
      if (this.peek()?.t === "punc" && this.peek() && (this.peek() as { v: string }).v === ")") this.i++;
      else throw new QError("parse");
      item = { t: "group", items };
    } else if (tok.t === "punc" && tok.v === "{") {
      item = this.parseLambda();
    } else {
      throw new QError("parse");
    }
    while (this.peek()?.t === "punc" && (this.peek() as { v: string }).v === "[") {
      this.i++;
      const args: Item[][] = [];
      if (!(this.peek()?.t === "punc" && (this.peek() as { v: string }).v === "]")) {
        args.push(this.parseItems());
        while (this.peek()?.t === "punc" && (this.peek() as { v: string }).v === ";") {
          this.i++;
          args.push(this.parseItems());
        }
      }
      if (!(this.peek()?.t === "punc" && (this.peek() as { v: string }).v === "]")) throw new QError("parse");
      this.i++;
      item = { t: "index", target: item, args };
    }
    return item;
  }
  parseVector(): Item {
    const vals: QVal[] = [];
    while (this.peek() && isLiteral(this.peek()!)) {
      const tok = this.eat();
      if (tok.t === "num") vals.push(tokenVal(tok));
      else if (tok.t === "sym") vals.push(qsym(tok.v));
    }
    if (vals.length === 1) return { t: "val", v: vals[0] };
    return { t: "val", v: qlist(vals) };
  }
  parseLambda(): Item {
    this.i++;
    let params: string[] | null = null;
    if (this.peek()?.t === "punc" && (this.peek() as { v: string }).v === "[") {
      this.i++;
      params = [];
      while (this.peek() && !(this.peek()?.t === "punc" && (this.peek() as { v: string }).v === "]")) {
        const tok = this.eat();
        if (tok.t === "name") params.push(tok.v);
        else if (!(tok.t === "punc" && tok.v === ";")) throw new QError("parse");
      }
      if (!(this.peek()?.t === "punc" && (this.peek() as { v: string }).v === "]")) throw new QError("parse");
      this.i++;
    }
    let depth = 1;
    let body = "";
    // body is recovered from remaining source by brace matching on tokens poorly;
    // reconstruct from tokens until matching }
    const start = this.i;
    while (this.i < this.tokens.length && depth > 0) {
      const tok = this.tokens[this.i];
      if (tok.t === "punc" && tok.v === "{") depth++;
      if (tok.t === "punc" && tok.v === "}") {
        depth--;
        if (depth === 0) break;
      }
      this.i++;
    }
    if (depth !== 0) throw new QError("parse");
    body = tokensToSource(this.tokens.slice(start, this.i));
    this.i++; // closing }
    return { t: "lambda", params, body };
  }
}

function tokensToSource(tokens: Token[]): string {
  return tokens
    .map((tok) => {
      if (tok.t === "num") return tok.null ? (tok.kind === "float" ? "0n" : "0N") : String(tok.v);
      if (tok.t === "sym") return `\`${tok.v}`;
      if (tok.t === "str") return `"${tok.v}"`;
      if (tok.t === "name" || tok.t === "kw" || tok.t === "op" || tok.t === "adv" || tok.t === "punc") return tok.v;
      return "";
    })
    .join(" ");
}

function evalItem(item: Item, env: Env): QVal {
  switch (item.t) {
    case "val":
      return item.v;
    case "name":
      return lookup(env, item.n);
    case "op":
      return qprim(item.op);
    case "group":
      return evalItems(item.items, env);
    case "lambda":
      return { k: "fn", params: item.params, body: item.body, env };
    case "derived": {
      const base = evalItem(item.base, env);
      if (base.k === "prim") return qprim(base.name, item.adv);
      if (base.k === "fn") return { ...base }; // each on lambda handled at apply via wrapper
      return { k: "prim", name: "__derived", adverb: item.adv };
    }
    case "index": {
      const target = evalItem(item.target, env);
      const args = item.args.map((a) => (a.length ? evalItems(a, env) : null));
      return applyIndex(target, args, env);
    }
  }
}

function isVerbItem(item: Item, env: Env): boolean {
  if (item.t === "op" || item.t === "lambda" || item.t === "derived") return true;
  if (item.t === "name") {
    if (PRIM_NAMES.has(item.n)) return true;
    try {
      const v = lookup(env, item.n);
      return v.k === "fn" || v.k === "prim";
    } catch {
      return false;
    }
  }
  if (item.t === "index") return isVerbItem(item.target, env);
  return false;
}

function apply2(fn: QVal, left: QVal, right: QVal, env: Env): QVal {
  if (fn.k === "prim" && !fn.adverb && fn.name.length === 1) return binary(fn.name, left, right, env);
  if (fn.k === "prim" && !fn.adverb) return callPrim(fn.name, [left, right], env);
  if (fn.k === "prim" && fn.adverb) return apply(fn, qlist([left, right]), env);
  if (fn.k === "fn") return callLambda(fn, [left, right], env);
  throw new QError("rank");
}

function evalItems(items: Item[], env: Env): QVal {
  if (items.length === 0) return { k: "list", v: [] };
  let i = items.length - 1;
  let acc = evalItem(items[i], env);
  i--;
  while (i >= 0) {
    const cur = items[i];
    if (isVerbItem(cur, env) && i > 0 && !isVerbItem(items[i - 1], env)) {
      const left = evalItem(items[i - 1], env);
      acc = apply2(evalItem(cur, env), left, acc, env);
      i -= 2;
    } else if (cur.t === "op" && (i === 0 || isVerbItem(items[i - 1], env))) {
      acc = unary(cur.op, acc);
      i--;
    } else {
      const fn = evalItem(cur, env);
      acc = apply(fn, acc, env);
      i--;
    }
  }
  return acc;
}

function unary(op: string, x: QVal): QVal {
  if (op === "-") return mapNum(x, (n) => -n);
  if (op === ":") return x;
  throw new QError("rank");
}

function mapNum(x: QVal, fn: (n: number) => number, forceFloat = false): QVal {
  if (x.k === "list") return qlist(x.v.map((item) => mapNum(item, fn, forceFloat)));
  if (x.k === "table") {
    return qtable(
      x.cols,
      x.data.map((col) => asList(mapNum(qlist(col), fn, forceFloat))),
    );
  }
  const n = numeric(x);
  const out = fn(n);
  if (forceFloat || x.k === "float" || !Number.isInteger(out)) return qfloat(out);
  return qlong(out);
}

function zip(a: QVal, b: QVal, fn: (x: QVal, y: QVal) => QVal): QVal {
  const aList = a.k === "list" || a.k === "str";
  const bList = b.k === "list" || b.k === "str";
  if (!aList && !bList) return fn(a, b);
  const av = aList ? asList(a) : null;
  const bv = bList ? asList(b) : null;
  if (av && bv) {
    if (av.length !== bv.length) throw new QError("length");
    return qlist(av.map((item, i) => fn(item, bv[i])));
  }
  if (av) return qlist(av.map((item) => fn(item, b)));
  return qlist(bv!.map((item) => fn(a, item)));
}

function cmp(op: string, a: QVal, b: QVal): QVal {
  return zip(a, b, (x, y) => {
    if (op === "~") return qbool(formatEq(x, y));
    if (x.k === "sym" || y.k === "sym" || x.k === "str" || y.k === "str") {
      const xs = x.k === "sym" || x.k === "str" ? x.v : formatAtomish(x);
      const ys = y.k === "sym" || y.k === "str" ? y.v : formatAtomish(y);
      if (op === "=") return qbool(xs === ys);
      if (op === "<>") return qbool(xs !== ys);
      if (op === "<") return qbool(xs < ys);
      if (op === ">") return qbool(xs > ys);
      if (op === "<=") return qbool(xs <= ys);
      if (op === ">=") return qbool(xs >= ys);
    }
    const xn = numeric(x);
    const yn = numeric(y);
    if (op === "=") return qbool(xn === yn);
    if (op === "<>") return qbool(xn !== yn);
    if (op === "<") return qbool(xn < yn);
    if (op === ">") return qbool(xn > yn);
    if (op === "<=") return qbool(xn <= yn);
    if (op === ">=") return qbool(xn >= yn);
    throw new QError("type");
  });
}

function formatAtomish(v: QVal): string {
  if (v.k === "long" || v.k === "float") return String(v.v);
  return "";
}

function formatEq(a: QVal, b: QVal): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

function binary(op: string, a: QVal, b: QVal, env: Env): QVal {
  if (["=", "<>", "<", ">", "<=", ">=", "~"].includes(op)) return cmp(op, a, b);
  if (op === ",") return join(a, b);
  if (op === "#") return take(a, b);
  if (op === "_") return drop(a, b);
  if (op === "!") return bang(a, b);
  if (op === "^") return fill(a, b);
  if (op === "$") return cast(a, b);
  if (op === "?") return find(a, b);
  if (op === "@") return applyIndex(a, [b], env);
  if (op === ".") return apply(a, b, env);
  if (op === "&") return zip(a, b, (x, y) => (isNumeric(x) && isNumeric(y) ? qlong(Math.min(numeric(x), numeric(y))) : qbool(truthy(x) && truthy(y))));
  if (op === "|") return zip(a, b, (x, y) => (isNumeric(x) && isNumeric(y) ? qlong(Math.max(numeric(x), numeric(y))) : qbool(truthy(x) || truthy(y))));
  if (op === ":") return b;
  const math: Record<string, (x: number, y: number) => number> = {
    "+": (x, y) => x + y,
    "-": (x, y) => x - y,
    "*": (x, y) => x * y,
    "%": (x, y) => x / y,
  };
  if (math[op]) {
    return zip(a, b, (x, y) => {
      const n = math[op](numeric(x), numeric(y));
      if (op === "%" || x.k === "float" || y.k === "float" || !Number.isInteger(n)) return qfloat(n);
      return qlong(n);
    });
  }
  if (PRIM_NAMES.has(op)) return apply(qprim(op), qlist([a, b]), env);
  throw new QError("nyi");
}

function join(a: QVal, b: QVal): QVal {
  if (a.k === "table" && b.k === "table") {
    if (a.cols.join() !== b.cols.join()) throw new QError("mismatch");
    return qtable(
      a.cols,
      a.cols.map((_, i) => [...a.data[i], ...b.data[i]]),
    );
  }
  const left = a.k === "list" ? a.v : a.k === "str" ? [...a.v].map(qstr) : [a];
  const right = b.k === "list" ? b.v : b.k === "str" ? [...b.v].map(qstr) : [b];
  const out = [...left, ...right];
  if (out.every((x) => x.k === "str" && x.v.length === 1)) return qstr(out.map((x) => (x.k === "str" ? x.v : "")).join(""));
  return qlist(out);
}

function take(a: QVal, b: QVal): QVal {
  const n = numeric(a);
  const src = b.k === "table" ? tableRows(b) : asList(b);
  if (src.length === 0) return b.k === "list" ? b : qlist([]);
  const out: QVal[] = [];
  const count = Math.abs(n);
  for (let i = 0; i < count; i++) {
    const idx = n >= 0 ? i % src.length : (src.length - (count - i) % src.length) % src.length;
    out.push(src[idx]);
  }
  if (b.k === "str") return qstr(out.map((x) => (x.k === "str" ? x.v : "")).join(""));
  if (b.k === "table") return rowsToTable(b.cols, out);
  return qlist(out);
}

function drop(a: QVal, b: QVal): QVal {
  if (isNumeric(a) && (b.k === "list" || b.k === "str" || b.k === "table")) {
    const n = numeric(a);
    const src = b.k === "table" ? tableRows(b) : asList(b);
    const sliced = n >= 0 ? src.slice(n) : src.slice(0, Math.max(0, src.length + n));
    if (b.k === "table") return rowsToTable(b.cols, sliced);
    if (b.k === "str") return qstr(sliced.map((x) => (x.k === "str" ? x.v : "")).join(""));
    return qlist(sliced);
  }
  return mapNum(b, Math.floor);
}

function bang(a: QVal, b: QVal): QVal {
  if (a.k === "long" && b.k !== "list") {
    const m = numeric(a);
    return mapNum(b, (n) => ((n % m) + m) % m);
  }
  const keys = asList(a);
  const vals = asList(b);
  if (keys.length !== vals.length) throw new QError("length");
  return { k: "dict", keys, vals };
}

function fill(a: QVal, b: QVal): QVal {
  return zip(b, a, (x, fillWith) => {
    if (x.k === "null" || ((x.k === "long" || x.k === "float") && x.null)) return fillWith;
    return x;
  });
}

function cast(a: QVal, b: QVal): QVal {
  const t = a.k === "sym" ? a.v : a.k === "str" ? a.v : "";
  const conv = (x: QVal): QVal => {
    if (t === "float" || t === "f") return qfloat(x.k === "str" ? Number(x.v) : numeric(x));
    if (t === "long" || t === "j" || t === "int" || t === "i") return qlong(Math.trunc(x.k === "str" ? Number(x.v) : numeric(x)));
    if (t === "symbol") return qsym(x.k === "str" || x.k === "sym" ? x.v : formatAtomish(x));
    if (t === "string") return qstr(x.k === "str" || x.k === "sym" ? x.v : formatAtomish(x));
    throw new QError("type");
  };
  if (b.k === "list") return qlist(b.v.map(conv));
  return conv(b);
}

function find(a: QVal, b: QVal): QVal {
  if (a.k === "long" && (b.k === "long" || b.k === "null")) {
    const n = numeric(a);
    return qlist(Array.from({ length: n }, () => qlong(Math.floor(Math.random() * Math.max(1, numeric(b))))));
  }
  const src = asList(a);
  const keys = b.k === "list" ? b.v : [b];
  const found = keys.map((key) => {
    const idx = src.findIndex((item) => formatEq(item, key) || atomEq(item, key));
    return qlong(idx < 0 ? src.length : idx);
  });
  return b.k === "list" ? qlist(found) : found[0];
}

function atomEq(a: QVal, b: QVal): boolean {
  if (a.k === "sym" && b.k === "sym") return a.v === b.v;
  if (isNumeric(a) && isNumeric(b)) return numeric(a) === numeric(b);
  if (a.k === "str" && b.k === "str") return a.v === b.v;
  return false;
}

function applyIndex(target: QVal, args: (QVal | null)[], env: Env): QVal {
  if (target.k === "fn" || target.k === "prim") {
    const filled = args.map((a) => a ?? { k: "null" as const });
    if (filled.length === 1) return apply(target, filled[0], env);
    return applyN(target, filled, env);
  }
  if (args.length !== 1 || args[0] == null) throw new QError("rank");
  const idx = args[0];
  if (target.k === "table") {
    if (idx.k === "sym") {
      const c = target.cols.indexOf(idx.v);
      if (c < 0) throw new QError("missing");
      return qlist(target.data[c]);
    }
    if (idx.k === "long") return rowDict(target, idx.v);
    if (idx.k === "list") return rowsToTable(target.cols, idx.v.map((i) => tableRows(target)[numeric(i)]));
  }
  if (target.k === "dict") {
    const keys = idx.k === "list" ? idx.v : [idx];
    const vals = keys.map((key) => {
      const i = target.keys.findIndex((k) => atomEq(k, key) || formatEq(k, key));
      return i < 0 ? { k: "null" as const } : target.vals[i];
    });
    return idx.k === "list" ? qlist(vals) : vals[0];
  }
  const src = asList(target);
  if (idx.k === "list") return qlist(idx.v.map((i) => src[numeric(i)] ?? { k: "null" }));
  const n = numeric(idx);
  return src[n] ?? { k: "null" };
}

function apply(fn: QVal, arg: QVal, env: Env): QVal {
  if (fn.k === "prim" && fn.adverb) return applyAdverb(fn, arg, env);
  if (fn.k === "prim") return callPrim(fn.name, [arg], env);
  if (fn.k === "fn") return callLambda(fn, [arg], env);
  if (fn.k === "list" || fn.k === "dict" || fn.k === "table" || fn.k === "str") return applyIndex(fn, [arg], env);
  throw new QError("type");
}

function applyN(fn: QVal, args: QVal[], env: Env): QVal {
  if (fn.k === "prim") return callPrim(fn.name, args, env);
  if (fn.k === "fn") return callLambda(fn, args, env);
  throw new QError("rank");
}

function callLambda(fn: Extract<QVal, { k: "fn" }>, args: QVal[], env: Env): QVal {
  const local: Env = { vars: new Map(), parent: fn.env };
  const params = fn.params ?? ["x", "y", "z"].slice(0, Math.max(args.length, 1));
  params.forEach((p, i) => local.vars.set(p, args[i] ?? { k: "null" }));
  let last: QVal = { k: "null" };
  for (const stmt of splitStatements(fn.body)) {
    last = evalStatement(stmt.text, local).value ?? last;
  }
  void env;
  return last;
}

function applyAdverb(fn: Extract<QVal, { k: "prim" }>, arg: QVal, env: Env): QVal {
  const base = qprim(fn.name);
  if (fn.adverb === "'") {
    if (arg.k === "list") return qlist(arg.v.map((item) => apply(base, item, env)));
    return apply(base, arg, env);
  }
  if (fn.adverb === "/") {
    const items = asList(arg);
    if (items.length === 0) return qlong(0);
    return items.reduce((acc, item) => binary(fn.name, acc, item, env));
  }
  if (fn.adverb === "\\") {
    const items = asList(arg);
    const out: QVal[] = [];
    let acc = items[0];
    if (!acc) return qlist([]);
    out.push(acc);
    for (let i = 1; i < items.length; i++) {
      acc = binary(fn.name, acc, items[i], env);
      out.push(acc);
    }
    return qlist(out);
  }
  return arg;
}

function tableRows(t: Extract<QVal, { k: "table" }>): QVal[] {
  const n = t.data[0]?.length ?? 0;
  return Array.from({ length: n }, (_, r) => rowDict(t, r));
}

function rowDict(t: Extract<QVal, { k: "table" }>, r: number): QVal {
  return {
    k: "dict",
    keys: t.cols.map(qsym),
    vals: t.cols.map((_, c) => t.data[c][r] ?? { k: "null" }),
  };
}

function rowsToTable(cols: string[], rows: QVal[]): QVal {
  const data = cols.map(() => [] as QVal[]);
  for (const row of rows) {
    if (row.k !== "dict") throw new QError("type");
    cols.forEach((col, c) => {
      const i = row.keys.findIndex((k) => k.k === "sym" && k.v === col);
      data[c].push(i < 0 ? { k: "null" } : row.vals[i]);
    });
  }
  return qtable(cols, data);
}

function colList(t: Extract<QVal, { k: "table" }>, name: string): QVal[] {
  const i = t.cols.indexOf(name);
  if (i < 0) throw new QError(name);
  return t.data[i];
}

function callPrim(name: string, args: QVal[], env: Env): QVal {
  const a = args[0];
  const b = args[1];
  switch (name) {
    case "til": {
      const n = numeric(a);
      return qlist(Array.from({ length: Math.max(0, n) }, (_, i) => qlong(i)));
    }
    case "enlist":
      return qlist([a]);
    case "count":
      if (a.k === "table") return qlong(a.data[0]?.length ?? 0);
      if (a.k === "dict") return qlong(a.keys.length);
      if (a.k === "list") return qlong(a.v.length);
      if (a.k === "str") return qlong(a.v.length);
      return qlong(1);
    case "first":
      if (a.k === "table") return rowDict(a, 0);
      return asList(a)[0] ?? { k: "null" };
    case "last": {
      const xs = a.k === "table" ? tableRows(a) : asList(a);
      return xs[xs.length - 1] ?? { k: "null" };
    }
    case "sum":
      return agg(a, (xs) => xs.reduce((s, n) => s + n, 0), false);
    case "prd":
      return agg(a, (xs) => xs.reduce((s, n) => s * n, 1), false);
    case "avg":
      return agg(a, (xs) => (xs.length ? xs.reduce((s, n) => s + n, 0) / xs.length : 0), true);
    case "min":
      return agg(a, (xs) => Math.min(...xs), false);
    case "max":
      return agg(a, (xs) => Math.max(...xs), false);
    case "med":
      return agg(a, (xs) => {
        const s = [...xs].sort((x, y) => x - y);
        const m = Math.floor(s.length / 2);
        return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
      }, true);
    case "dev":
      return agg(a, (xs) => {
        if (!xs.length) return 0;
        const mean = xs.reduce((s, n) => s + n, 0) / xs.length;
        return Math.sqrt(xs.reduce((s, n) => s + (n - mean) ** 2, 0) / xs.length);
      }, true);
    case "reverse":
      if (a.k === "table") return rowsToTable(a.cols, tableRows(a).reverse());
      if (a.k === "str") return qstr([...a.v].reverse().join(""));
      return qlist([...asList(a)].reverse());
    case "asc":
      return order(a, 1);
    case "desc":
      return order(a, -1);
    case "iasc":
      return qlist(rankIdx(a, 1).map((n) => qlong(n)));
    case "distinct": {
      const seen = new Set<string>();
      const out: QVal[] = [];
      for (const item of asList(a)) {
        const key = JSON.stringify(item);
        if (!seen.has(key)) {
          seen.add(key);
          out.push(item);
        }
      }
      return qlist(out);
    }
    case "where": {
      if (a.k === "table") throw new QError("nyi");
      const xs = asList(a);
      if (xs.every((x) => x.k === "bool" || x.k === "long")) {
        const out: QVal[] = [];
        xs.forEach((x, i) => {
          const n = x.k === "bool" ? (x.v ? 1 : 0) : numeric(x);
          for (let k = 0; k < n; k++) out.push(qlong(i));
        });
        return qlist(out);
      }
      throw new QError("type");
    }
    case "flip":
      if (a.k === "dict") {
        const cols = a.keys.map((k) => (k.k === "sym" ? k.v : formatAtomish(k)));
        const data = a.vals.map((v) => asList(v));
        return qtable(cols, data);
      }
      if (a.k === "table") {
        return {
          k: "dict",
          keys: a.cols.map(qsym),
          vals: a.data.map((col) => qlist(col)),
        };
      }
      throw new QError("type");
    case "keys":
      if (a.k === "dict") return qlist(a.keys);
      if (a.k === "table") return qlist(a.cols.map(qsym));
      throw new QError("type");
    case "value":
      if (a.k === "dict") return qlist(a.vals);
      if (a.k === "table") return qlist(a.data.map((col) => qlist(col)));
      if (a.k === "sym") return lookup(env, a.v);
      throw new QError("type");
    case "cols":
      if (a.k === "table") return qlist(a.cols.map(qsym));
      throw new QError("type");
    case "meta":
      if (a.k !== "table") throw new QError("type");
      return qtable(
        ["c", "t", "f", "a"],
        [
          a.cols.map(qsym),
          a.data.map((col) => qstr(typeChar(col[0]))),
          a.cols.map(() => qsym("")),
          a.cols.map(() => qsym("")),
        ],
      );
    case "tables": {
      const names: QVal[] = [];
      let cur: Env | null = env;
      const seen = new Set<string>();
      while (cur) {
        for (const [k, v] of cur.vars) {
          if (v.k === "table" && !seen.has(k)) {
            seen.add(k);
            names.push(qsym(k));
          }
        }
        cur = cur.parent;
      }
      return qlist(names.sort((x, y) => (x.k === "sym" && y.k === "sym" ? x.v.localeCompare(y.v) : 0)));
    }
    case "type":
      return qlong(typeCode(a));
    case "string":
      if (a.k === "list") return qlist(a.v.map((x) => qstr(stringify(x))));
      return qstr(stringify(a));
    case "floor":
      return mapNum(a, Math.floor);
    case "ceiling":
      return mapNum(a, Math.ceil);
    case "abs":
      return mapNum(a, Math.abs);
    case "neg":
      return mapNum(a, (n) => -n);
    case "reciprocal":
      return mapNum(a, (n) => 1 / n, true);
    case "sqrt":
      return mapNum(a, Math.sqrt, true);
    case "exp":
      return mapNum(a, Math.exp, true);
    case "log":
      return mapNum(a, Math.log, true);
    case "signum":
      return mapNum(a, Math.sign);
    case "not":
      return zip(a, a, (x) => qbool(!truthy(x)));
    case "null":
      return zip(a, a, (x) => qbool(x.k === "null" || ((x.k === "long" || x.k === "float") && !!x.null)));
    case "sums":
      return scan(a, (x, y) => x + y);
    case "prds":
      return scan(a, (x, y) => x * y);
    case "mins":
      return scan(a, Math.min);
    case "maxs":
      return scan(a, Math.max);
    case "deltas": {
      const xs = asList(a).map(numeric);
      return qlist(xs.map((n, i) => qfloat(i === 0 ? n : n - xs[i - 1])));
    }
    case "ratios": {
      const xs = asList(a).map(numeric);
      return qlist(xs.map((n, i) => qfloat(i === 0 ? 1 : n / xs[i - 1])));
    }
    case "differ": {
      const xs = asList(a);
      return qlist(xs.map((item, i) => qbool(i === 0 || !atomEq(item, xs[i - 1]))));
    }
    case "next": {
      const xs = asList(a);
      return qlist(xs.map((_, i) => xs[i + 1] ?? { k: "null" }));
    }
    case "prev": {
      const xs = asList(a);
      return qlist(xs.map((_, i) => (i === 0 ? { k: "null" } : xs[i - 1])));
    }
    case "fills": {
      const xs = asList(a);
      let last: QVal = { k: "null" };
      return qlist(
        xs.map((item) => {
          if (item.k === "null" || ((item.k === "long" || item.k === "float") && item.null)) return last;
          last = item;
          return item;
        }),
      );
    }
    case "xbar": {
      const w = numeric(a);
      return mapNum(b, (n) => Math.floor(n / w) * w);
    }
    case "wavg": {
      const w = asList(a).map(numeric);
      const x = asList(b).map(numeric);
      if (w.length !== x.length) throw new QError("length");
      const den = w.reduce((s, n) => s + n, 0);
      const num = w.reduce((s, n, i) => s + n * x[i], 0);
      return qfloat(den === 0 ? 0 : num / den);
    }
    case "in": {
      const src = asList(b);
      const test = (x: QVal) => qbool(src.some((y) => atomEq(x, y)));
      return a.k === "list" ? qlist(a.v.map(test)) : test(a);
    }
    case "within": {
      const bounds = asList(b);
      if (bounds.length !== 2) throw new QError("length");
      const lo = numeric(bounds[0]);
      const hi = numeric(bounds[1]);
      const test = (x: QVal) => {
        const n = numeric(x);
        return qbool(n >= lo && n <= hi);
      };
      return a.k === "list" ? qlist(a.v.map(test)) : test(a);
    }
    case "like": {
      const pat = b.k === "str" || b.k === "sym" ? b.v : "";
      const re = new RegExp("^" + pat.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".") + "$");
      const test = (x: QVal) => qbool(re.test(x.k === "str" || x.k === "sym" ? x.v : ""));
      return a.k === "list" ? qlist(a.v.map(test)) : test(a);
    }
    case "lower":
      return mapStr(a, (s) => s.toLowerCase());
    case "upper":
      return mapStr(a, (s) => s.toUpperCase());
    case "trim":
      return mapStr(a, (s) => s.trim());
    case "ss": {
      const hay = a.k === "str" ? a.v : "";
      const needle = b.k === "str" ? b.v : "";
      const out: QVal[] = [];
      let from = 0;
      while (needle && from <= hay.length) {
        const i = hay.indexOf(needle, from);
        if (i < 0) break;
        out.push(qlong(i));
        from = i + needle.length;
      }
      return qlist(out);
    }
    case "raze": {
      if (a.k !== "list") return a;
      return qlist(a.v.flatMap((item) => (item.k === "list" ? item.v : [item])));
    }
    case "except":
      return qlist(asList(a).filter((x) => !asList(b).some((y) => atomEq(x, y))));
    case "union":
      return callPrim("distinct", [join(a, b)], env);
    case "inter":
      return qlist(asList(a).filter((x) => asList(b).some((y) => atomEq(x, y))));
    case "show":
      return a;
    case "rand":
      return mapNum(a, (n) => Math.random() * n, true);
    case "deal": {
      const n = numeric(a);
      const m = numeric(b);
      const pool = Array.from({ length: m }, (_, i) => i);
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
      return qlist(pool.slice(0, n).map((n) => qlong(n)));
    }
    case "mod":
      return bang(a, b);
    case "div":
      return mapNum(zip(a, b, (x, y) => qfloat(numeric(x) / numeric(y))), Math.floor);
    case "xasc":
    case "xdesc": {
      if (b.k !== "table") throw new QError("type");
      const keys = asList(a).map((k) => (k.k === "sym" ? k.v : ""));
      const rows = tableRows(b);
      const dir = name === "xasc" ? 1 : -1;
      rows.sort((r1, r2) => {
        if (r1.k !== "dict" || r2.k !== "dict") return 0;
        for (const key of keys) {
          const i1 = r1.keys.findIndex((k) => k.k === "sym" && k.v === key);
          const i2 = r2.keys.findIndex((k) => k.k === "sym" && k.v === key);
          const c = compareVal(r1.vals[i1], r2.vals[i2]);
          if (c) return c * dir;
        }
        return 0;
      });
      return rowsToTable(b.cols, rows);
    }
    case "all":
      return qbool(asList(a).every(truthy));
    case "any":
      return qbool(asList(a).some(truthy));
    default:
      if (name.length === 1) return args.length === 1 ? unary(name, a) : binary(name, a, b, env);
      throw new QError("nyi");
  }
}

function stringify(v: QVal): string {
  if (v.k === "str" || v.k === "sym") return v.v;
  if (v.k === "long" || v.k === "float") return String(v.v);
  if (v.k === "bool") return v.v ? "1" : "0";
  return "";
}

function mapStr(a: QVal, fn: (s: string) => string): QVal {
  if (a.k === "list") return qlist(a.v.map((x) => mapStr(x, fn)));
  if (a.k === "str") return qstr(fn(a.v));
  if (a.k === "sym") return qsym(fn(a.v));
  throw new QError("type");
}

function typeChar(v: QVal | undefined): string {
  if (!v) return " ";
  if (v.k === "bool") return "b";
  if (v.k === "long") return "j";
  if (v.k === "float") return "f";
  if (v.k === "sym") return "s";
  if (v.k === "str") return "c";
  return " ";
}

function typeCode(v: QVal): number {
  if (v.k === "bool") return -1;
  if (v.k === "long") return -7;
  if (v.k === "float") return -9;
  if (v.k === "sym") return -11;
  if (v.k === "str") return v.v.length === 1 ? -10 : 10;
  if (v.k === "list") return 0;
  if (v.k === "dict") return 99;
  if (v.k === "table") return 98;
  return 100;
}

function agg(a: QVal, fn: (xs: number[]) => number, forceFloat: boolean): QVal {
  const xs = asList(a).filter((x) => !(x.k === "null" || ((x.k === "long" || x.k === "float") && x.null))).map(numeric);
  const n = fn(xs);
  if (forceFloat || !Number.isInteger(n)) return qfloat(n);
  return qlong(n);
}

function scan(a: QVal, fn: (x: number, y: number) => number): QVal {
  const xs = asList(a).map(numeric);
  const out: QVal[] = [];
  let acc = 0;
  xs.forEach((n, i) => {
    acc = i === 0 ? n : fn(acc, n);
    out.push(Number.isInteger(acc) ? qlong(acc) : qfloat(acc));
  });
  return qlist(out);
}

function compareVal(a: QVal, b: QVal): number {
  if (isNumeric(a) && isNumeric(b)) return numeric(a) - numeric(b);
  const as = a.k === "sym" || a.k === "str" ? a.v : "";
  const bs = b.k === "sym" || b.k === "str" ? b.v : "";
  return as < bs ? -1 : as > bs ? 1 : 0;
}

function order(a: QVal, dir: 1 | -1): QVal {
  if (a.k === "table") {
    const rows = tableRows(a);
    rows.sort((r1, r2) => {
      if (r1.k !== "dict" || r2.k !== "dict") return 0;
      return compareVal(r1.vals[0], r2.vals[0]) * dir;
    });
    return rowsToTable(a.cols, rows);
  }
  const xs = [...asList(a)];
  xs.sort((x, y) => compareVal(x, y) * dir);
  return qlist(xs);
}

function rankIdx(a: QVal, dir: 1 | -1): number[] {
  const xs = asList(a);
  return xs
    .map((v, i) => ({ v, i }))
    .sort((p, q) => compareVal(p.v, q.v) * dir)
    .map((p) => p.i);
}

function evalAssign(text: string, env: Env): QVal | null {
  const m = text.match(/^([A-Za-z.][A-Za-z0-9_.]*)\s*(::|:)\s*([\s\S]+)$/);
  if (!m) return null;
  const value = evalExpr(m[3], env);
  assign(env, m[1], value, m[2] === "::");
  return value;
}

export function evalExpr(src: string, env: Env): QVal {
  const tokens = lex(src).filter((t) => !(t.t === "punc" && t.v === "\n"));
  const parser = new Parser(tokens, src);
  const items = parser.parseItems();
  if (parser.i < tokens.length) throw new QError("parse");
  return evalItems(items, env);
}

type QueryKind = "select" | "exec" | "update" | "delete";

function splitTop(src: string, sep: string): string[] {
  const out: string[] = [];
  let buf = "";
  let depth = 0;
  let inStr = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (c === '"' && src[i - 1] !== "\\") inStr = !inStr;
    if (!inStr) {
      if ("([{".includes(c)) depth++;
      if (")]}".includes(c)) depth--;
      if (c === sep && depth === 0) {
        out.push(buf.trim());
        buf = "";
        continue;
      }
    }
    buf += c;
  }
  if (buf.trim()) out.push(buf.trim());
  return out;
}

function findKw(src: string, kw: string): number {
  let depth = 0;
  let inStr = false;
  const re = new RegExp(`\\b${kw}\\b`);
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (c === '"' && src[i - 1] !== "\\") inStr = !inStr;
    if (inStr) continue;
    if ("([{".includes(c)) depth++;
    if (")]}".includes(c)) depth--;
    if (depth === 0 && re.test(src.slice(i)) && (i === 0 || /\s/.test(src[i - 1]))) {
      const m = src.slice(i).match(re);
      if (m && m.index === 0) return i;
    }
  }
  return -1;
}

function parseQuery(src: string): {
  kind: QueryKind;
  cols: string;
  by: string;
  from: string;
  where: string;
} | null {
  const m = src.match(/^(select|exec|update|delete)\b([\s\S]*)$/);
  if (!m) return null;
  const kind = m[1] as QueryKind;
  let rest = m[2].trim();
  let where = "";
  const wi = findKw(rest, "where");
  if (wi >= 0) {
    where = rest.slice(wi + 5).trim();
    rest = rest.slice(0, wi).trim();
  }
  const fi = findKw(rest, "from");
  if (fi < 0) throw new QError("parse");
  const from = rest.slice(fi + 4).trim();
  let head = rest.slice(0, fi).trim();
  let by = "";
  const bi = findKw(head, "by");
  if (bi >= 0) {
    by = head.slice(bi + 2).trim();
    head = head.slice(0, bi).trim();
  }
  return { kind, cols: head, by, from, where };
}

function rowEnv(table: Extract<QVal, { k: "table" }>, rows: number[], parent: Env, vector: boolean): Env {
  const env: Env = { vars: new Map(), parent };
  table.cols.forEach((col, c) => {
    const vals = rows.map((r) => table.data[c][r]);
    env.vars.set(col, vector ? (vals.length === 1 && !vector ? vals[0] : qlist(vals)) : vals[0]);
  });
  env.vars.set("i", vector ? qlist(rows.map((n) => qlong(n))) : qlong(rows[0] ?? 0));
  return env;
}

function evalQuery(src: string, env: Env): QVal {
  const q = parseQuery(src);
  if (!q) throw new QError("parse");
  const fromVal = evalExpr(q.from, env);
  if (fromVal.k !== "table") throw new QError("type");
  let rows = Array.from({ length: fromVal.data[0]?.length ?? 0 }, (_, i) => i);
  if (q.where) {
    const clauses = splitTop(q.where, ",");
    rows = rows.filter((r) => {
      const local = rowEnv(fromVal, [r], env, false);
      return clauses.every((cl) => truthy(evalExpr(cl, local)));
    });
  }
  if (q.kind === "delete") {
    const kept = Array.from({ length: fromVal.data[0]?.length ?? 0 }, (_, i) => i).filter((i) => !rows.includes(i));
    const next = qtable(
      fromVal.cols,
      fromVal.data.map((col) => kept.map((r) => col[r])),
    );
    const name = q.from.match(/^[A-Za-z.][A-Za-z0-9_.]*$/)?.[0];
    if (name) assign(env, name, next, false);
    return next;
  }
  if (q.kind === "update") {
    const nextCols = fromVal.cols.slice();
    const nextData = fromVal.data.map((col) => col.slice());
    const local = rowEnv(
      qtable(fromVal.cols, fromVal.data.map((col) => rows.map((r) => col[r]))) as Extract<QVal, { k: "table" }>,
      rows.map((_, i) => i),
      env,
      true,
    );
    // bind original full columns for expressions, then write filtered rows
    fromVal.cols.forEach((col, c) => local.vars.set(col, qlist(rows.map((r) => fromVal.data[c][r]))));
    for (const phrase of splitTop(q.cols, ",")) {
      const named = phrase.match(/^([A-Za-z.][A-Za-z0-9_.]*)\s*:\s*([\s\S]+)$/);
      const col = named ? named[1] : phrase;
      const expr = named ? named[2] : phrase;
      const val = evalExpr(expr, local);
      const list = asList(val);
      let ci = nextCols.indexOf(col);
      if (ci < 0) {
        nextCols.push(col);
        nextData.push(Array.from({ length: fromVal.data[0]?.length ?? 0 }, () => ({ k: "null" as const })));
        ci = nextCols.length - 1;
      }
      rows.forEach((r, i) => {
        nextData[ci][r] = list.length === rows.length ? list[i] : list[0] ?? val;
      });
    }
    const next = qtable(nextCols, nextData);
    const name = q.from.match(/^[A-Za-z.][A-Za-z0-9_.]*$/)?.[0];
    if (name) assign(env, name, next, false);
    return next;
  }

  const phrases = q.cols ? splitTop(q.cols, ",") : fromVal.cols.map((c) => c);
  const byPhrases = q.by ? splitTop(q.by, ",") : [];

  const groups: { key: QVal[]; rows: number[] }[] = [];
  if (byPhrases.length) {
    const map = new Map<string, { key: QVal[]; rows: number[] }>();
    for (const r of rows) {
      const local = rowEnv(fromVal, [r], env, false);
      const key = byPhrases.map((p) => {
        const named = p.match(/^([A-Za-z.][A-Za-z0-9_.]*)\s*:\s*([\s\S]+)$/);
        return evalExpr(named ? named[2] : p, local);
      });
      const id = JSON.stringify(key);
      const g = map.get(id) ?? { key, rows: [] };
      g.rows.push(r);
      map.set(id, g);
    }
    groups.push(...map.values());
  } else {
    groups.push({ key: [], rows });
  }

  const byNames = byPhrases.map((p, i) => {
    const named = p.match(/^([A-Za-z.][A-Za-z0-9_.]*)\s*:/);
    if (named) return named[1];
    return p.match(/^[A-Za-z.][A-Za-z0-9_.]*$/)?.[0] ?? `b${i}`;
  });
  const colNames = phrases.map((p, i) => {
    const named = p.match(/^([A-Za-z.][A-Za-z0-9_.]*)\s*:/);
    if (named) return named[1];
    return p.match(/^[A-Za-z.][A-Za-z0-9_.]*$/)?.[0] ?? `x${i || ""}`;
  });

  const outBy = byNames.map(() => [] as QVal[]);
  const outCols = colNames.map(() => [] as QVal[]);

  for (const g of groups) {
    const local = rowEnv(fromVal, g.rows, env, true);
    byNames.forEach((_, i) => outBy[i].push(g.key[i]));
    phrases.forEach((p, i) => {
      const named = p.match(/^([A-Za-z.][A-Za-z0-9_.]*)\s*:\s*([\s\S]+)$/);
      const expr = named ? named[2] : p;
      const val = evalExpr(expr, local);
      if (byPhrases.length) {
        outCols[i].push(val.k === "list" && val.v.length === 1 ? val.v[0] : val);
      } else {
        const list = val.k === "list" ? val.v : g.rows.map(() => val);
        if (list.length !== g.rows.length && val.k !== "list") {
          g.rows.forEach(() => outCols[i].push(val));
        } else if (val.k !== "list") {
          g.rows.forEach(() => outCols[i].push(val));
        } else {
          list.forEach((item) => outCols[i].push(item));
        }
      }
    });
  }

  if (q.kind === "exec") {
    const last = outCols[outCols.length - 1] ?? [];
    if (byPhrases.length) {
      return {
        k: "dict",
        keys: outBy.length === 1 ? outBy[0] : outBy[0].map((_, r) => qlist(outBy.map((c) => c[r]))),
        vals: last,
      };
    }
    return last.length === 1 ? last[0] : qlist(last);
  }

  return qtable([...byNames, ...colNames], [...outBy, ...outCols]);
}

export type StmtResult = { value: QVal | null; silent: boolean };

export function evalStatement(text: string, env: Env): StmtResult {
  const trimmed = text.trim();
  if (!trimmed) return { value: null, silent: true };
  if (trimmed.startsWith("\\")) return { value: systemCmd(trimmed, env), silent: false };
  if (/^(select|exec|update|delete)\b/.test(trimmed)) {
    return { value: evalQuery(trimmed, env), silent: false };
  }
  const assigned = evalAssign(trimmed, env);
  if (assigned) return { value: assigned, silent: true };
  return { value: evalExpr(trimmed, env), silent: false };
}

function systemCmd(cmd: string, env: Env): QVal {
  const body = cmd.slice(1).trim();
  if (body === "v" || body.startsWith("v ")) {
    const names: string[] = [];
    let cur: Env | null = env;
    while (cur) {
      names.push(...cur.vars.keys());
      cur = cur.parent;
    }
    return qlist([...new Set(names)].sort().map(qsym));
  }
  if (body === "a") return qlist([...PRIM_NAMES].sort().map(qsym));
  if (body.startsWith("t")) {
    const tables = callPrim("tables", [{ k: "null" }], env);
    return tables;
  }
  if (body === "b") return qlist([]);
  throw new QError("nyi");
}

export function createEnv(): Env {
  return rootEnv();
}

export function evalProgram(src: string, env: Env): { line: number; text: string; value: QVal | null; silent: boolean; error?: string }[] {
  const out: { line: number; text: string; value: QVal | null; silent: boolean; error?: string }[] = [];
  for (const stmt of splitStatements(src)) {
    try {
      const res = evalStatement(stmt.text, env);
      out.push({ line: stmt.line, text: stmt.text, value: res.value, silent: res.silent });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      out.push({ line: stmt.line, text: stmt.text, value: null, silent: false, error: message.startsWith("'") ? message : `'${message}` });
      break;
    }
  }
  return out;
}

export function listGlobals(env: Env): { name: string; value: QVal }[] {
  let root = env;
  while (root.parent) root = root.parent;
  return [...root.vars.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([name, value]) => ({ name, value }));
}

// silence unused helper if tree-shaken oddly
void colList;
