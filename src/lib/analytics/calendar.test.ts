import { describe, expect, test } from "vitest";
import {
  addDays,
  buildHeatmap,
  computeStreaks,
  heatLevel,
  todayIn,
} from "./calendar";

describe("streaks", () => {
  const today = "2026-11-27";

  test("consecutive days ending today", () => {
    expect(
      computeStreaks(["2026-11-25", "2026-11-26", "2026-11-27"], today),
    ).toEqual({ current: 3, longest: 3 });
  });

  test("multiple tests on one day count once", () => {
    expect(
      computeStreaks(
        ["2026-11-26", "2026-11-26", "2026-11-27", "2026-11-27"],
        today,
      ),
    ).toEqual({
      current: 2,
      longest: 2,
    });
  });

  test("streak survives until today ends (no test yet today)", () => {
    expect(computeStreaks(["2026-11-25", "2026-11-26"], today).current).toBe(2);
  });

  test("streak breaks after a day without activity", () => {
    expect(
      computeStreaks(["2026-11-23", "2026-11-24", "2026-11-25"], today),
    ).toEqual({ current: 0, longest: 3 });
    expect(
      computeStreaks(
        ["2026-11-20", "2026-11-21", "2026-11-25", "2026-11-26", "2026-11-27"],
        today,
      ),
    ).toEqual({
      current: 3,
      longest: 3,
    });
  });

  test("gaps keep the longest run", () => {
    expect(
      computeStreaks(
        ["2026-10-01", "2026-10-02", "2026-10-03", "2026-10-04", "2026-11-27"],
        today,
      ),
    ).toEqual({ current: 1, longest: 4 });
  });

  test("month/year boundaries and DST dates are single days", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-08", 1)).toBe("2026-03-09"); // US DST start
    expect(
      computeStreaks(["2026-03-07", "2026-03-08", "2026-03-09"], "2026-03-09")
        .current,
    ).toBe(3);
  });

  test("no activity", () => {
    expect(computeStreaks([], today)).toEqual({ current: 0, longest: 0 });
  });

  test("today follows the user's time zone", () => {
    const instant = new Date("2026-11-26T20:00:00Z"); // 01:30 on the 27th in India
    expect(todayIn("Asia/Kolkata", instant)).toBe("2026-11-27");
    expect(todayIn("America/New_York", instant)).toBe("2026-11-26");
  });
});

describe("heatmap", () => {
  test("intensity matches exact test counts", () => {
    expect([0, 1, 2, 3, 4, 5, 9].map(heatLevel)).toEqual([0, 1, 2, 3, 3, 4, 4]);
  });

  test("grid ends at today, Sunday-first, with exact counts", () => {
    const grid = buildHeatmap(
      new Map([
        ["2026-11-27", 3],
        ["2026-11-01", 1],
      ]),
      "2026-11-27",
    ); // a Friday
    expect(grid).toHaveLength(53);
    const last = grid[52];
    expect(last[0]?.date).toBe("2026-11-22"); // Sunday
    expect(last[5]).toEqual({ date: "2026-11-27", count: 3, level: 3 });
    expect(last[6]).toBeNull(); // Saturday is in the future
    expect(grid.flat().find((c) => c?.date === "2026-11-01")?.count).toBe(1);
  });
});
