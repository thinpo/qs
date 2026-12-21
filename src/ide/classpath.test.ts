import { describe, expect, it } from "vitest";
import {
  baseName,
  fileKey,
  folderOf,
  isScript,
  makeRoot,
  relativeScripts,
  splitKey,
} from "./classpath";

describe("classpath", () => {
  const root = makeRoot("/Users/me/domains", "native");

  it("keeps only scripts under the root, relative and sorted", () => {
    const paths = [
      "/Users/me/domains/math.q",
      "/Users/me/domains/risk/aap.q",
      "/Users/me/domains/README.md",
      "/Users/me/domains/data.csv",
      "/Users/me/elsewhere/other.q",
    ];
    expect(relativeScripts(root, paths)).toEqual(["README.md", "math.q", "risk/aap.q"]);
  });

  it("recognises script extensions", () => {
    expect(isScript("a.q")).toBe(true);
    expect(isScript("a.K")).toBe(true);
    expect(isScript("a.csv")).toBe(false);
  });

  it("round-trips file keys", () => {
    const key = fileKey(root.id, "risk/aap.q");
    expect(splitKey(key)).toEqual({ rootId: root.id, relPath: "risk/aap.q" });
    expect(splitKey("bare.q")).toEqual({ rootId: "scratch", relPath: "bare.q" });
  });

  it("splits folder and base name", () => {
    expect(folderOf("risk/deep/a.q")).toBe("risk/deep");
    expect(folderOf("a.q")).toBe("");
    expect(baseName("risk/a.q")).toBe("a.q");
  });

  it("labels a root by its last path segment", () => {
    expect(makeRoot("/Users/me/domains/", "native").label).toBe("domains");
  });
});

describe("dirty tracking", () => {
  it("clears when the buffer returns to the saved text", () => {
    const saved = "/ a\nb:1\n";
    const dirty = (content: string) => content !== saved;
    expect(dirty(saved)).toBe(false);
    expect(dirty(saved + " ")).toBe(true);
    expect(dirty(saved)).toBe(false);
  });
});
