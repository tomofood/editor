import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const dir = fileURLToPath(new URL("../node_modules/@univerjs", import.meta.url));

function versions(): Record<string, string> {
  const result: Record<string, string> = {};
  for (const name of readdirSync(dir)) {
    try {
      const pkg = JSON.parse(readFileSync(`${dir}/${name}/package.json`, "utf8")) as {
        version: string;
      };
      result[name] = pkg.version;
    } catch {
      // ignore non-package entries
    }
  }
  return result;
}

describe("Univer 版本一致性", () => {
  it("功能包全部 1.6.3；icons/icons-svg 为官方独立版本 1.50.0", () => {
    const all = versions();
    const iconPackages = ["icons", "icons-svg"];
    const functional = Object.entries(all).filter(([name]) => !iconPackages.includes(name));

    expect(functional.length).toBeGreaterThanOrEqual(20);
    for (const [name, version] of functional) {
      expect(version, name).toBe("1.6.3");
    }
    for (const name of iconPackages) {
      expect(all[name], name).toBe("1.50.0");
    }
  });
});
