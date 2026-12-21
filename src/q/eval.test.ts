import { describe, expect, it } from "vitest";
import { createEnv, evalProgram, evalStatement } from "./eval";
import { formatQ } from "./format";
import { seedWorkspace } from "./sample";

function run(src: string) {
  const env = createEnv();
  seedWorkspace(env);
  const results = evalProgram(src, env);
  const err = results.find((r) => r.error);
  if (err) throw new Error(err.error);
  return results;
}

describe("q runtime", () => {
  it("evaluates right to left", () => {
    const env = createEnv();
    expect(formatQ(evalStatement("2*3+4", env).value!)).toBe("14");
  });

  it("builds vectors and applies verbs", () => {
    const env = createEnv();
    expect(formatQ(evalStatement("til 5", env).value!)).toBe("0 1 2 3 4");
    expect(formatQ(evalStatement("sum 1 2 3", env).value!)).toBe("6");
    expect(formatQ(evalStatement("1 2+3", env).value!)).toBe("4 5");
    expect(formatQ(evalStatement("1 3 wavg 10 20", env).value!)).toBe("17.5");
  });

  it("runs lambdas and assignment", () => {
    const env = createEnv();
    evalStatement("f:{x+1}", env);
    expect(formatQ(evalStatement("f 4", env).value!)).toBe("5");
  });

  it("queries the sample trade table", () => {
    const results = run("count trade\nselect vwap:size wavg price, volume:sum size by sym from trade");
    expect(formatQ(results[0].value!)).toBe("160");
    const table = results[1].value;
    expect(table?.k).toBe("table");
    if (table?.k === "table") {
      expect(table.cols).toEqual(["sym", "vwap", "volume"]);
      expect(table.data[0].length).toBe(4);
    }
  });

  it("filters rows", () => {
    const results = run("select from trade where sym=`AAPL");
    const table = results[0].value;
    expect(table?.k).toBe("table");
    if (table?.k === "table") {
      expect(table.data[0].length).toBeGreaterThan(0);
      expect(table.data[1].every((s) => s.k === "sym" && s.v === "AAPL")).toBe(true);
    }
  });
});
