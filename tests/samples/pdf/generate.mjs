// 生成 US-009 PDF 样例：多页中文 / 加密 / 损坏
// 运行：node tests/samples/pdf/generate.mjs
// 前置：本机 Edge（打印 PDF）、Python + pypdf（加密与校验）。
// 这些工具只用于生成夹具，不是产品依赖。
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const dir = path.dirname(fileURLToPath(import.meta.url));
const htmlPath = path.join(dir, "sample.html");
const pdfPath = path.join(dir, "multi-page.pdf");

const edgeCandidates = [
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
];
const edge = edgeCandidates.find((candidate) => fs.existsSync(candidate));
if (!edge) throw new Error("未找到 Edge，可用 --headless 的 Chromium 代替并调整本脚本");

// 独立 user-data-dir，避免与正在运行的 Edge 冲突。
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "us009-pdf-"));
const printed = spawnSync(
  edge,
  [
    "--headless=new",
    "--disable-gpu",
    `--user-data-dir=${profile}`,
    "--no-pdf-header-footer",
    `--print-to-pdf=${pdfPath}`,
    pathToFileURL(htmlPath).href,
  ],
  { encoding: "utf8", timeout: 120_000 },
);
if (printed.status !== 0 && !fs.existsSync(pdfPath)) {
  throw new Error(`Edge 打印失败：${printed.stderr || printed.stdout}`);
}
fs.rmSync(profile, { recursive: true, force: true });

const python = process.env.PYTHON || "python";
const verify = spawnSync(
  python,
  [
    "-c",
    [
      "import pypdf,sys",
      "r=pypdf.PdfReader(sys.argv[1])",
      "text=''.join(p.extract_text() or '' for p in r.pages)",
      "print('pages',len(r.pages))",
      "print('has_cn', '中文段落' in text)",
      "print('has_end', 'US-009-END' in text)",
    ].join("\n"),
    pdfPath,
  ],
  { encoding: "utf8" },
);
console.log("print:", (printed.stdout || "").trim().slice(0, 200));
console.log("verify:", (verify.stdout || verify.stderr || "").trim());

const encrypted = spawnSync(
  python,
  [
    "-c",
    [
      "import pypdf,sys",
      "r=pypdf.PdfReader(sys.argv[1])",
      "w=pypdf.PdfWriter()",
      "w.append_pages_from_reader(r)",
      "w.encrypt('secret', algorithm='RC4-128')",
      "w.write(sys.argv[2])",
      "print('encrypted', len(r.pages))",
    ].join("\n"),
    pdfPath,
    path.join(dir, "encrypted.pdf"),
  ],
  { encoding: "utf8" },
);
console.log("encrypt:", (encrypted.stdout || encrypted.stderr || "").trim());

// 损坏：保留 %PDF 头，截断到约 40%，并破坏尾部 startxref。
const valid = fs.readFileSync(pdfPath);
const cut = Math.floor(valid.length * 0.4);
const broken = Buffer.from(valid.subarray(0, cut));
const marker = broken.lastIndexOf(Buffer.from("startxref"));
if (marker !== -1) broken.write("startxxxx", marker, "latin1");
fs.writeFileSync(path.join(dir, "corrupted.pdf"), broken);

console.log("generated:", fs.readdirSync(dir).join(", "));
