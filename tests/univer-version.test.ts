import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const dir = fileURLToPath(new URL("../node_modules/@univerjs", import.meta.url));
const pkg = JSON.parse(
  readFileSync(fileURLToPath(new URL("../package.json", import.meta.url)), "utf8"),
) as { dependencies?: Record<string, string> };

function versions(): Record<string, string> {
  const result: Record<string, string> = {};
  for (const name of readdirSync(dir)) {
    try {
      const pkgJson = JSON.parse(readFileSync(`${dir}/${name}/package.json`, "utf8")) as {
        version: string;
      };
      result[name] = pkgJson.version;
    } catch {
      // ignore non-package entries
    }
  }
  return result;
}

describe("Univer/React 精确版本组合", () => {
  it("功能包 1.6.3 + icons 1.50.0 + React 18.3.1", () => {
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

    expect(pkg.dependencies?.["@univerjs/presets"]).toBe("1.6.3");
    expect(pkg.dependencies?.["@univerjs/preset-sheets-core"]).toBe("1.6.3");
    expect(pkg.dependencies?.react).toBe("18.3.1");
    expect(pkg.dependencies?.["react-dom"]).toBe("18.3.1");
  });
});
