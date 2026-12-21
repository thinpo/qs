/**
 * A classpath is a list of folders whose q scripts the IDE can open and run,
 * the way a Java project puts source roots on its classpath. Roots are read
 * from disk by the native app; in a browser they come from a folder picker and
 * live in memory for the session.
 */

export type RootKind = "native" | "browser";

export type ClasspathRoot = {
  id: string;
  label: string;
  path: string;
  kind: RootKind;
};

export type ScriptFile = {
  /** Stable key: root id plus path inside the root. */
  key: string;
  /** Path relative to its root, which is what the navigator shows. */
  relPath: string;
  rootId: string;
  content: string;
  /** What was last read or written, used to tell whether the buffer changed. */
  saved?: string;
  /** True once the buffer differs from what was read from disk. */
  dirty?: boolean;
};

const STORE = "q-studio-classpath-v1";
const LOOSE = "q-studio-loose-v1";

export function loadRoots(): ClasspathRoot[] {
  try {
    const raw = localStorage.getItem(STORE);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ClasspathRoot[];
    return Array.isArray(parsed) ? parsed.filter((r) => r && r.id && r.path) : [];
  } catch {
    return [];
  }
}

export function saveRoots(roots: ClasspathRoot[]) {
  localStorage.setItem(STORE, JSON.stringify(roots));
}

/** Scratch files the user made in the IDE; they have no folder behind them. */
export function loadLoose(): ScriptFile[] {
  try {
    const raw = localStorage.getItem(LOOSE);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ScriptFile[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLoose(files: ScriptFile[]) {
  localStorage.setItem(LOOSE, JSON.stringify(files.filter((f) => f.rootId === "scratch")));
}

export function rootLabel(path: string): string {
  const parts = path.split("/").filter(Boolean);
  return parts[parts.length - 1] ?? path;
}

export function makeRoot(path: string, kind: RootKind): ClasspathRoot {
  return {
    id: kind + ":" + path,
    label: rootLabel(path),
    path,
    kind,
  };
}

const SCRIPT_EXT = [".q", ".k", ".md", ".txt", ".sql", ".d"];

export function isScript(path: string): boolean {
  const lower = path.toLowerCase();
  return SCRIPT_EXT.some((ext) => lower.endsWith(ext));
}

/** Turn a flat list of absolute paths into script files for one root. */
export function relativeScripts(root: ClasspathRoot, paths: string[]): string[] {
  const prefix = root.path.endsWith("/") ? root.path : root.path + "/";
  return paths
    .filter((p) => p.startsWith(prefix) && isScript(p))
    .map((p) => p.slice(prefix.length))
    .sort(byPath);
}

/** Plain code-point order, so README.md sorts before math.q. */
export function byPath(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function fileKey(rootId: string, relPath: string): string {
  return rootId + "::" + relPath;
}

export function splitKey(key: string): { rootId: string; relPath: string } {
  const i = key.indexOf("::");
  if (i < 0) return { rootId: "scratch", relPath: key };
  return { rootId: key.slice(0, i), relPath: key.slice(i + 2) };
}

export function folderOf(relPath: string): string {
  const i = relPath.lastIndexOf("/");
  return i < 0 ? "" : relPath.slice(0, i);
}

export function baseName(relPath: string): string {
  const i = relPath.lastIndexOf("/");
  return i < 0 ? relPath : relPath.slice(i + 1);
}

/** Monaco language id for a script path. */
export function languageFor(path: string): string {
  const lower = path.toLowerCase();
  if (lower.endsWith(".q") || lower.endsWith(".k")) return "q";
  if (lower.endsWith(".md")) return "markdown";
  if (lower.endsWith(".sql")) return "sql";
  return "plaintext";
}
