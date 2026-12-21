import { describe, expect, it } from "vitest";
import { createEnv, evalProgram } from "./eval";
import { seedWorkspace } from "./sample";
import { SAMPLE_PROJECT } from "../ide/project";

describe("sample scripts", () => {
  it("runs every q file in the sample project", () => {
    const env = createEnv();
    seedWorkspace(env);
    for (const file of SAMPLE_PROJECT.filter((f) => f.path.endsWith(".q"))) {
      const results = evalProgram(file.content, env);
      const err = results.find((r) => r.error);
      expect(err, `${file.path}: ${err?.error ?? ""}`).toBeUndefined();
    }
  });
});
