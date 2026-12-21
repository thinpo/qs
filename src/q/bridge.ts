export type BridgeVar = {
  name: string;
  type: string;
  text: string;
};

export type BridgeHealth = {
  ok: boolean;
  service: string;
  version: string;
  port: number;
};

export type EvalReply = {
  ok: boolean;
  json: string;
  text: string;
  error?: string;
};

const STORE = "qs-bridge-url";
const DEFAULT_URL = "http://127.0.0.1:7700";

export function bridgeUrl(): string {
  return localStorage.getItem(STORE) ?? DEFAULT_URL;
}

export function setBridgeUrl(url: string) {
  localStorage.setItem(STORE, url.replace(/\/+$/, ""));
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${bridgeUrl()}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
  return (await res.json()) as T;
}

export async function health(): Promise<BridgeHealth> {
  return request<BridgeHealth>("/health", { method: "GET" });
}

export async function listVars(): Promise<BridgeVar[]> {
  const reply = await request<{ ok: boolean; vars: BridgeVar[] }>("/vars", { method: "GET" });
  return reply.vars ?? [];
}

/** Load source in the live process; assignments land in the root namespace. */
export async function loadSource(src: string): Promise<EvalReply> {
  return request<EvalReply>("/eval", { method: "POST", body: JSON.stringify({ src }) });
}

/** Evaluate one expression and return its value, JSON and text form. */
export async function evalExpr(src: string): Promise<EvalReply> {
  return request<EvalReply>("/value", { method: "POST", body: JSON.stringify({ src }) });
}

/** Split a script into statements and show the value of the last one. */
export async function runScript(src: string): Promise<EvalReply[]> {
  const load = await loadSource(src);
  if (!load.ok) return [load];
  const lines = src
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith("/"));
  const last = lines[lines.length - 1];
  if (!last) return [load];
  return [load, await evalExpr(last)];
}
