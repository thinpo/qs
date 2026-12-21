import { describe, expect, it } from "vitest";
import { statements } from "./statements";
import { SAMPLE_PROJECT } from "../ide/project";

describe("pv sample splitting", () => {
  it("keeps the engine creation on one statement", () => {
    const file = SAMPLE_PROJECT.find((f) => f.path === "pv/stream.q");
    expect(file).toBeDefined();
    const out = statements(file!.content);
    const engine = out.find((s) => s.text.startsWith("createReactiveStateEngine"));
    expect(engine, JSON.stringify(out.map((s) => s.text))).toBeDefined();
    expect(engine!.text).toContain("`sig)]");
  });
});
