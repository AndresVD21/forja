import { describe, expect, it } from "vitest";
import { cn } from "./utils";

describe("cn with the workout type scale", () => {
  it("keeps a size token next to a text colour", () => {
    expect(cn("text-meta text-muted")).toBe("text-meta text-muted");
    expect(cn("text-item-title text-ink")).toBe("text-item-title text-ink");
  });

  it("knows the large-title and footnote sizes", () => {
    expect(cn("text-large-title text-ink")).toBe("text-large-title text-ink");
    expect(cn("text-footnote text-muted")).toBe("text-footnote text-muted");
  });

  it("lets a size token replace another font size", () => {
    expect(cn("text-base text-item-title")).toBe("text-item-title");
  });
});
