import { describe, expect, it } from "vitest";
import { createEnv, evalProgram } from "./eval";
import { seedWorkspace } from "./sample";
import { SAMPLE_PROJECT } from "../ide/project";

/** Files under pv/ use pv-only primitives and run against a live process. */
const sandboxScripts = SAMPLE_PROJECT.filter(
  (f) => f.path.endsWith(".q") && !f.path.startsWith("pv/"),
);

describe("sample scripts", () => {
  it("runs every sandbox q file in the sample project", () => {
    const env = createEnv();
    seedWorkspace(env);
    for (const file of sandboxScripts) {
      const results = evalProgram(file.content, env);
      const err = results.find((r) => r.error);
      expect(err, `${file.path}: ${err?.error ?? ""}`).toBeUndefined();
    }
  });

  it("ships pv engine samples that stay out of the sandbox", () => {
    const pv = SAMPLE_PROJECT.filter((f) => f.path.startsWith("pv/"));
    expect(pv.map((f) => f.path)).toEqual(["pv/graph.q", "pv/datalog.q", "pv/stream.q"]);
    for (const file of pv) {
      expect(file.content.length).toBeGreaterThan(40);
    }
  });
});
