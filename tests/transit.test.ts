import { describe, it, expect } from "vitest";
import { commuteFor, lineLabel, liveTimetableUrl } from "@/lib/transit";
import { SPACES } from "@data/spaces";

describe("commute to HSG", () => {
  it("has a timetable-based commute for every Space", () => {
    for (const sp of SPACES) {
      const c = commuteFor(sp.slug);
      expect(c, sp.slug).not.toBeNull();
      expect(c!.minutes).toBeGreaterThan(0);
      expect(c!.minutes).toBeLessThan(60);
    }
  });
  it("prefers walking when it is about as fast as the bus", () => {
    for (const sp of SPACES) {
      const c = commuteFor(sp.slug)!;
      if (c.bus && c.walkOnlyMin <= c.bus.totalMin + 2) expect(c.mode).toBe("walk");
      if (c.mode === "bus") expect(c.minutes).toBe(c.bus!.totalMin);
    }
  });
  it("labels lines and builds a live timetable link", () => {
    expect(lineLabel("B5")).toBe("Bus 5");
    expect(liveTimetableUrl("St. Gallen, Bleicheli", "St. Gallen, Uni/Gatterstrasse")).toContain("from=St.%20Gallen%2C%20Bleicheli");
  });
});
