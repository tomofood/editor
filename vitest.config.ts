import { defineConfig } from "vitest/config";

export default defineConfig({
  // 显式用相对 root，避免 Windows 盘符大小写导致 vitest 模块被重复加载
  root: ".",
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node",
    passWithNoTests: false,
  },
});
