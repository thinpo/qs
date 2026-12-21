import type { ClasspathRoot, ScriptFile } from "./classpath";
import { fileKey, isScript, relativeScripts } from "./classpath";

type DirHandle = {
  name: string;
  kind: "directory";
  values(): AsyncIterableIterator<FileHandle | DirHandle>;
  queryPermission?(d: { mode: string }): Promise<PermissionState>;
  requestPermission?(d: { mode: string }): Promise<PermissionState>;
};
type FileHandle = {
  name: string;
  kind: "file";
  getFile(): Promise<File>;
  createWritable(): Promise<{ write(data: string): Promise<void>; close(): Promise<void> }>;
};

type PickerWindow = Window & {
  showDirectoryPicker?: (opts?: { mode?: string }) => Promise<DirHandle>;
};

/** True when the browser can read and write real folders. */
export function hasFolderAccess(): boolean {
  return typeof (window as PickerWindow).showDirectoryPicker === "function";
}

/** True when the page is the native app's own web view. */
export function hasNativeBridge(): boolean {
  const w = window as unknown as { webkit?: { messageHandlers?: Record<string, unknown> } };
  return Boolean(w.webkit?.messageHandlers?.qstudio);
}

function post(action: string, body: Record<string, unknown> = {}) {
  const w = window as unknown as { webkit?: { messageHandlers?: Record<string, { postMessage(m: unknown): void }> } };
  w.webkit?.messageHandlers?.qstudio?.postMessage({ action, ...body });
}

/** Ask the native app for a folder; it answers through a page event. */
export function pickFolderNative(): Promise<string | null> {
  return new Promise((resolve) => {
    const done = (e: Event) => {
      window.removeEventListener("qstudio:folder", done as EventListener);
      const detail = (e as CustomEvent<{ path: string | null }>).detail;
      resolve(detail?.path ?? null);
    };
    window.addEventListener("qstudio:folder", done as EventListener);
    post("pickFolder");
  });
}

/** Ask the native app to list the scripts under a folder. */
export function listScriptsNative(root: string): Promise<string[]> {
  return new Promise((resolve, reject) => {
    const done = (e: Event) => {
      window.removeEventListener("qstudio:scripts", done as EventListener);
      const detail = (e as CustomEvent<{ root: string; paths?: string[]; error?: string }>).detail;
      if (detail?.error) reject(new Error(detail.error));
      else resolve(detail?.paths ?? []);
    };
    window.addEventListener("qstudio:scripts", done as EventListener);
    post("listScripts", { root });
    setTimeout(() => reject(new Error("the app did not answer")), 15000);
  });
}

export function readFileNative(path: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const done = (e: Event) => {
      window.removeEventListener("qstudio:file", done as EventListener);
      const detail = (e as CustomEvent<{ path: string; content?: string; error?: string }>).detail;
      if (detail?.error) reject(new Error(detail.error));
      else resolve(detail?.content ?? "");
    };
    window.addEventListener("qstudio:file", done as EventListener);
    post("readFile", { path });
    setTimeout(() => reject(new Error("the app did not answer")), 15000);
  });
}

export function writeFileNative(path: string, content: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const done = (e: Event) => {
      window.removeEventListener("qstudio:written", done as EventListener);
      const detail = (e as CustomEvent<{ path: string; error?: string }>).detail;
      if (detail?.error) reject(new Error(detail.error));
      else resolve();
    };
    window.addEventListener("qstudio:written", done as EventListener);
    post("writeFile", { path, content });
    setTimeout(() => reject(new Error("the app did not answer")), 15000);
  });
}

// Browser folder handles live for the session; they cannot be persisted.
const handles = new Map<string, DirHandle>();

export async function pickFolderBrowser(): Promise<{ path: string; files: { relPath: string; content: string }[] } | null> {
  const picker = (window as PickerWindow).showDirectoryPicker;
  if (!picker) return null;
  const dir = await picker({ mode: "readwrite" });
  const paths: string[] = [];
  const contents = new Map<string, string>();
  await walk(dir, "", paths, contents);
  const root: ClasspathRoot = { id: "browser:" + dir.name, label: dir.name, path: dir.name, kind: "browser" };
  handles.set(root.id, dir);
  const rels = relativeScripts(root, paths.map((p) => dir.name + "/" + p));
  return {
    path: dir.name,
    files: rels.map((rel) => ({ relPath: rel, content: contents.get(rel) ?? "" })),
  };
}

async function walk(dir: DirHandle, prefix: string, paths: string[], contents: Map<string, string>) {
  for await (const entry of dir.values()) {
    const rel = prefix ? prefix + "/" + entry.name : entry.name;
    if (entry.kind === "directory") {
      if (entry.name.startsWith(".") || entry.name === "node_modules") continue;
      await walk(entry as DirHandle, rel, paths, contents);
    } else if (isScript(entry.name)) {
      paths.push(rel);
      try {
        const file = await (entry as FileHandle).getFile();
        contents.set(rel, await file.text());
      } catch {
        contents.set(rel, "");
      }
    }
  }
}

async function findHandle(rootId: string, relPath: string): Promise<FileHandle | null> {
  const dir = handles.get(rootId);
  if (!dir) return null;
  const parts = relPath.split("/");
  let current: DirHandle | null = dir;
  for (const part of parts.slice(0, -1)) {
    let next: DirHandle | null = null;
    for await (const entry of current.values()) {
      if (entry.kind === "directory" && entry.name === part) {
        next = entry as DirHandle;
        break;
      }
    }
    current = next;
    if (!current) return null;
  }
  const leaf = parts[parts.length - 1];
  for await (const entry of current.values()) {
    if (entry.kind === "file" && entry.name === leaf) return entry as FileHandle;
  }
  return null;
}

export async function writeFileBrowser(rootId: string, relPath: string, content: string): Promise<void> {
  const handle = await findHandle(rootId, relPath);
  if (!handle) throw new Error("file not found in that folder");
  const writable = await handle.createWritable();
  await writable.write(content);
  await writable.close();
}

/** Load every script under a folder, whichever backend is available. */
export async function openFolder(): Promise<{ root: ClasspathRoot; files: ScriptFile[] } | null> {
  if (hasNativeBridge()) {
    const path = await pickFolderNative();
    if (!path) return null;
    const root: ClasspathRoot = { id: "native:" + path, label: path.split("/").filter(Boolean).pop() ?? path, path, kind: "native" };
    const paths = await listScriptsNative(path);
    const rels = relativeScripts(root, paths);
    const files: ScriptFile[] = [];
    for (const rel of rels) {
      const content = await readFileNative(root.path + "/" + rel);
      files.push({ key: fileKey(root.id, rel), relPath: rel, rootId: root.id, content, saved: content });
    }
    return { root, files };
  }
  if (hasFolderAccess()) {
    const picked = await pickFolderBrowser();
    if (!picked) return null;
    const root: ClasspathRoot = { id: "browser:" + picked.path, label: picked.path, path: picked.path, kind: "browser" };
    const files: ScriptFile[] = picked.files.map((f) => ({
      key: fileKey(root.id, f.relPath),
      relPath: f.relPath,
      rootId: root.id,
      content: f.content,
      saved: f.content,
    }));
    return { root, files };
  }
  return null;
}

export async function writeFile(root: ClasspathRoot, file: ScriptFile, content: string): Promise<void> {
  const path = root.path + "/" + file.relPath;
  if (root.kind === "native") return writeFileNative(path, content);
  if (root.kind === "browser") return writeFileBrowser(root.id, file.relPath, content);
  throw new Error("this file is not backed by a folder");
}
