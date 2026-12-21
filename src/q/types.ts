export type QKind =
  | "null"
  | "bool"
  | "long"
  | "float"
  | "sym"
  | "str"
  | "list"
  | "dict"
  | "table"
  | "fn"
  | "prim";

export type QVal =
  | { k: "null" }
  | { k: "bool"; v: boolean }
  | { k: "long"; v: number; null?: boolean }
  | { k: "float"; v: number; null?: boolean }
  | { k: "sym"; v: string }
  | { k: "str"; v: string }
  | { k: "list"; v: QVal[] }
  | { k: "dict"; keys: QVal[]; vals: QVal[] }
  | { k: "table"; cols: string[]; data: QVal[][] }
  | { k: "fn"; params: string[] | null; body: string; env: Env }
  | { k: "prim"; name: string; adverb?: "'" | "/" | "\\" };

export type Env = {
  vars: Map<string, QVal>;
  parent: Env | null;
};

export class QError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "QError";
  }
}

export const NULL: QVal = { k: "null" };

export function qbool(v: boolean): QVal {
  return { k: "bool", v };
}
export function qlong(v: number, isNull = false): QVal {
  return { k: "long", v, null: isNull };
}
export function qfloat(v: number, isNull = false): QVal {
  return { k: "float", v, null: isNull };
}
export function qsym(v: string): QVal {
  return { k: "sym", v };
}
export function qstr(v: string): QVal {
  return { k: "str", v };
}
export function qlist(v: QVal[]): QVal {
  return { k: "list", v };
}
export function qtable(cols: string[], data: QVal[][]): QVal {
  return { k: "table", cols, data };
}
export function qprim(name: string, adverb?: "'" | "/" | "\\"): QVal {
  return { k: "prim", name, adverb };
}

export function isAtom(v: QVal): boolean {
  return v.k !== "list" && v.k !== "dict" && v.k !== "table";
}

export function truthy(v: QVal): boolean {
  if (v.k === "bool") return v.v;
  if (v.k === "long") return !v.null && v.v !== 0;
  if (v.k === "float") return !v.null && v.v !== 0;
  if (v.k === "null") return false;
  return true;
}

export function asList(v: QVal): QVal[] {
  if (v.k === "list") return v.v;
  if (v.k === "str") return [...v.v].map((ch) => qstr(ch));
  return [v];
}

export function numeric(v: QVal): number {
  if (v.k === "long" || v.k === "float") {
    if (v.null) throw new QError("type");
    return v.v;
  }
  if (v.k === "bool") return v.v ? 1 : 0;
  throw new QError("type");
}

export function isNumeric(v: QVal): boolean {
  return v.k === "long" || v.k === "float" || v.k === "bool";
}
