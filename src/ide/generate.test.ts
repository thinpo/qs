import { describe, expect, it } from "vitest";
import { describeQuery, emptyForm, generateQuery, literal, parseMeta } from "./generate";
import { PRIMS, completions, hoverFor } from "./prims";

describe("query generator", () => {
  it("generates a plain select", () => {
    const form = emptyForm("trade");
    form.columns = ["sym", "price"];
    expect(generateQuery(form)).toBe("select sym, price from trade");
  });

  it("adds a where clause with typed literals", () => {
    const form = emptyForm("trade");
    form.columns = ["sym"];
    form.where = [
      { column: "sym", op: "=", value: "AAPL" },
      { column: "price", op: ">", value: "190" },
    ];
    expect(generateQuery(form)).toBe("select sym from trade where sym=`AAPL, price>190");
  });

  it("groups and aggregates", () => {
    const form = emptyForm("trade");
    form.groupBy = ["sym"];
    form.aggs = [
      { id: "a", kind: "count", column: "i", weight: "size", alias: "" },
      { id: "b", kind: "wavg", column: "price", weight: "size", alias: "" },
    ];
    expect(generateQuery(form)).toBe("select trades:count i, vwap:size wavg price by sym from trade");
  });

  it("sorts and limits through a named result", () => {
    const form = emptyForm("trade");
    form.columns = ["sym"];
    form.sort = { column: "sym", dir: "desc" };
    form.limit = 10;
    expect(generateQuery(form)).toBe("r:select sym from trade\n\n`sym xdesc r\n\n10#r");
  });

  it("quotes literals by shape", () => {
    expect(literal("AAPL")).toBe("`AAPL");
    expect(literal("190")).toBe("190");
    expect(literal("1.5")).toBe("1.5");
    expect(literal("a b")).toBe('"a b"');
    expect(literal("AAPL", "sym")).toBe("`AAPL");
  });

  it("summarises the form", () => {
    const form = emptyForm("quote");
    form.groupBy = ["sym"];
    expect(describeQuery(form)).toContain("grouped by sym");
  });
});

describe("primitive catalog", () => {
  it("covers every documented category", () => {
    const cats = new Set(PRIMS.map((p) => p.category));
    expect(cats.size).toBeGreaterThanOrEqual(10);
    expect(PRIMS.length).toBeGreaterThan(150);
  });

  it("gives hover help for a primitive and a keyword", () => {
    expect(hoverFor("wavg")).toContain("wavg");
    expect(hoverFor("select")).toContain("from");
    expect(hoverFor("nope")).toBeNull();
  });

  it("offers completions for primitives and keywords", () => {
    const all = completions();
    expect(all.some((c) => c.label === "mavg" && c.kind === "prim")).toBe(true);
    expect(all.some((c) => c.label === "select" && c.kind === "keyword")).toBe(true);
  });
});

describe("meta parsing", () => {
  it("reads pv's meta table", () => {
    const text = "c    | t f a\n-----| -----\ntime | p    \nsym  | s    \nprice| f    \n";
    expect(parseMeta(text).map((c) => c.name)).toEqual(["time", "sym", "price"]);
  });

  it("handles an empty table", () => {
    expect(parseMeta("")).toEqual([]);
  });
});
