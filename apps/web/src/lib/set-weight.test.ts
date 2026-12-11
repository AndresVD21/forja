import { describe, expect, it } from "vitest";
import { formatSetWeight, type SetWeightKey } from "./set-weight";

// A fake translator that prints the key and values, so the test checks the decision, not the wording.
const t = (key: SetWeightKey, values: { value: string; unit: string }) => `${key}:${values.value}:${values.unit}`;

describe("formatSetWeight", () => {
  it("shows body weight for zero or blank added load", () => {
    expect(formatSetWeight(t, "bodyweight", "0", "kg")).toBe("weightBodyweight:0:kg");
    expect(formatSetWeight(t, "bodyweight", "", "lb")).toBe("weightBodyweight::lb");
    expect(formatSetWeight(t, "bodyweight", "0,0", "kg")).toBe("weightBodyweight:0,0:kg");
  });
  it("shows added load above zero", () => {
    expect(formatSetWeight(t, "bodyweight", "10", "kg")).toBe("weightAdded:10:kg");
    expect(formatSetWeight(t, "bodyweight", "1,250", "lb")).toBe("weightAdded:1,250:lb");
  });
  it("keeps the other modes as they were, zero included", () => {
    expect(formatSetWeight(t, "total", "0", "kg")).toBe("weightTotal:0:kg");
    expect(formatSetWeight(t, "per_side", "20", "kg")).toBe("weightPerSide:20:kg");
  });
});
