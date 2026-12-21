import { describe, expect, it } from "vitest";
import { statements } from "./statements";

describe("statement splitting", () => {
  it("splits on newlines and semicolons", () => {
    expect(statements("a:1;b:2\nc:3").map((s) => s.text)).toEqual(["a:1", "b:2", "c:3"]);
  });

  it("keeps a multi-line select together", () => {
    const src = "select\n  open:first price,\n  high:max price\n  by sym from trade";
    const out = statements(src);
    expect(out).toHaveLength(1);
    expect(out[0].text).toContain("by sym from trade");
  });

  it("starts a new statement after a completed select", () => {
    const src = "select from trade\nselect from quote";
    expect(statements(src)).toHaveLength(2);
  });

  it("drops comments and keeps line numbers", () => {
    const out = statements("/ header\ncount trade\n\n/skip\n1+1");
    expect(out.map((s) => s.text)).toEqual(["count trade", "1+1"]);
    expect(out[0].line).toBe(2);
  });

  it("ignores semicolons inside strings and brackets", () => {
    const out = statements('x:"a;b";y:til 3');
    expect(out.map((s) => s.text)).toEqual(['x:"a;b"', "y:til 3"]);
  });
});
