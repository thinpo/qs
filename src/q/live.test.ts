import { describe, expect, it } from "vitest";

/** Mirrors the rule LiveSession uses to decide what goes through staging. */
const isAssign = (text: string) => /^[A-Za-z.][A-Za-z0-9_.]*\s*::?\s*/.test(text);

describe("live statement routing", () => {
  it("stages plain and global assignments", () => {
    expect(isAssign("qt:streamTable([] sym:0#`)")).toBe(true);
    expect(isAssign("db:datoms[]")).toBe(true);
    expect(isAssign("cache::til 10")).toBe(true);
  });

  it("evaluates calls exactly once", () => {
    expect(isAssign("createReactiveStateEngine[`name`input!(`hft;`qt)]")).toBe(false);
    expect(isAssign("@[dropStreamEngine; `hft; {::}]")).toBe(false);
    expect(isAssign("insert[`qt; t]")).toBe(false);
    expect(isAssign("dlRule \"a(?x) :- b(?x)\"")).toBe(false);
    expect(isAssign("sig")).toBe(false);
    expect(isAssign("select from trade")).toBe(false);
  });

  it("does not treat comparison as assignment", () => {
    expect(isAssign("x = 1")).toBe(false);
  });
});
