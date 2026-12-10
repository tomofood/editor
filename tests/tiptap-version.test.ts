import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const pkg = JSON.parse(
  readFileSync(fileURLToPath(new URL("../package.json", import.meta.url)), "utf8"),
) as { dependencies?: Record<string, string>; devDependencies?: Record<string, string> };

describe("Tiptap 版本一致性", () => {
  it("所有 @tiptap/* 依赖都精确锁定在 2.27.3", () => {
    const all = { ...pkg.dependencies, ...pkg.devDependencies };
    const tiptap = Object.entries(all).filter(([name]) => name.startsWith("@tiptap/"));
    expect(tiptap.length).toBeGreaterThanOrEqual(10);
    for (const [name, version] of tiptap) {
      expect(version, name).toBe("2.27.3");
    }
  });
});
