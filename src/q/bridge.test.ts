import { describe, expect, it } from "vitest";
import bridge from "../../bridge/bridge.q?raw";

describe("pv bridge script", () => {
  it("registers the endpoints the IDE calls", () => {
    for (const route of ['"/health"', '"/vars"', '"/eval"', '"/value"']) {
      expect(bridge).toContain(route);
    }
  });

  it("keeps a polling loop so the process serves requests", () => {
    expect(bridge).toContain("httpPoll");
    expect(bridge).toContain("httpListen");
  });

  it("has no line that is a lone slash, which pv reads as a block comment", () => {
    const lines: string[] = bridge.split("\n");
    expect(lines.some((line) => line.trim() === "/")).toBe(false);
  });

  it("loads staged source so assignments reach the root namespace", () => {
    expect(bridge).toContain('system "l "');
  });
});
