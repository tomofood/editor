import { beforeEach, describe, expect, it, vi } from "vitest";

class MemoryStorage {
  private readonly map = new Map<string, string>();

  get length(): number {
    return this.map.size;
  }

  clear(): void {
    this.map.clear();
  }

  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }

  key(index: number): string | null {
    return [...this.map.keys()][index] ?? null;
  }

  removeItem(key: string): void {
    this.map.delete(key);
  }

  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
}

function useMemoryStorage(): MemoryStorage {
  const storage = new MemoryStorage();
  (globalThis as { localStorage?: Storage }).localStorage = storage as unknown as Storage;
  return storage;
}

describe("上次打开目录", () => {
  beforeEach(() => {
    vi.resetModules();
    useMemoryStorage();
  });

  it("directoryOf 统一正斜杠并处理盘符根目录", async () => {
    const { directoryOf } = await import("../../src/stores/lastDir");
    expect(directoryOf("E:\\docs\\a.docx")).toBe("E:/docs");
    expect(directoryOf("E:/a.docx")).toBe("E:/");
    expect(directoryOf("a.txt")).toBe("");
  });

  it("打开路径句柄后记住其目录", async () => {
    const { getLastDir, rememberLocation } = await import("../../src/stores/lastDir");
    expect(getLastDir()).toBeNull();
    rememberLocation({ kind: "path", path: "E:\\docs\\sub\\a.docx", name: "a.docx" });
    expect(getLastDir()).toBe("E:/docs/sub");
  });

  it("SAF 句柄不记录（由系统记忆）", async () => {
    const { getLastDir, rememberLocation } = await import("../../src/stores/lastDir");
    rememberLocation({ kind: "saf", uri: "content://doc/1", name: "a.docx", persisted: true });
    expect(getLastDir()).toBeNull();
  });

  it("从 localStorage 读回上次目录", async () => {
    const storage = useMemoryStorage();
    storage.setItem("simpleoffice.lastdir.v1", "E:/docs");
    const { getLastDir } = await import("../../src/stores/lastDir");
    expect(getLastDir()).toBe("E:/docs");
  });
});
