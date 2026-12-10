/** xlsx 转换层：ExcelJS 读取工作簿，转换为 Univer 快照，纯函数，不碰 DOM / 文件系统。 */

import {
  BooleanNumber,
  CellValueType,
  HorizontalAlign,
  LocaleType,
  VerticalAlign,
  WrapStrategy,
  type ICellData,
  type IWorkbookData,
  type IWorksheetData,
  type IStyleData,
} from "@univerjs/core";
import ExcelJS from "exceljs";
import JSZip from "jszip";

export type XlsxErrorCode = "legacy-xls" | "invalid" | "empty";

export class XlsxParseError extends Error {
  readonly code: XlsxErrorCode;
  readonly cause?: unknown;

  constructor(code: XlsxErrorCode, message: string, cause?: unknown) {
    super(message);
    this.name = "XlsxParseError";
    this.code = code;
    this.cause = cause;
  }
}

export interface XlsxImportResult {
  snapshot: IWorkbookData;
  warnings: string[];
}

const ZIP_SIGNATURE = [0x50, 0x4b, 0x03, 0x04];
const OLE_SIGNATURE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];

function startsWith(bytes: Uint8Array, signature: number[]): boolean {
  if (bytes.length < signature.length) return false;
  return signature.every((value, index) => bytes[index] === value);
}

function argbToRgb(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const hex = value.length === 8 ? value.slice(2) : value;
  return /^[0-9a-f]{6}$/i.test(hex) ? `#${hex}` : null;
}

function mapHorizontal(value: string | undefined): HorizontalAlign | null {
  switch (value) {
    case "left":
      return HorizontalAlign.LEFT;
    case "center":
    case "centerContinuous":
      return HorizontalAlign.CENTER;
    case "right":
      return HorizontalAlign.RIGHT;
    case "justify":
      return HorizontalAlign.JUSTIFIED;
    case "distributed":
      return HorizontalAlign.DISTRIBUTED;
    default:
      return null;
  }
}

function mapVertical(value: string | undefined): VerticalAlign | null {
  switch (value) {
    case "top":
      return VerticalAlign.TOP;
    case "middle":
      return VerticalAlign.MIDDLE;
    case "bottom":
      return VerticalAlign.BOTTOM;
    default:
      return null;
  }
}

function convertStyle(cell: ExcelJS.Cell): IStyleData | null {
  const style: IStyleData = {};
  const font = cell.font;
  if (font?.bold) style.bl = BooleanNumber.TRUE;
  if (font?.italic) style.it = BooleanNumber.TRUE;
  if (typeof font?.size === "number") style.fs = font.size;
  if (typeof font?.name === "string") style.ff = font.name;
  const fontColor = argbToRgb((font?.color as { argb?: string } | undefined)?.argb);
  if (fontColor) style.cl = { rgb: fontColor };

  const fill = cell.fill;
  if (fill && fill.type === "pattern" && fill.pattern === "solid") {
    const bg = argbToRgb((fill.fgColor as { argb?: string } | undefined)?.argb);
    if (bg) style.bg = { rgb: bg };
  }

  const horizontal = mapHorizontal(cell.alignment?.horizontal);
  if (horizontal) style.ht = horizontal;
  const vertical = mapVertical(cell.alignment?.vertical);
  if (vertical) style.vt = vertical;
  if (cell.alignment?.wrapText) style.tb = WrapStrategy.WRAP;
  if (typeof cell.numFmt === "string" && cell.numFmt !== "General") {
    style.n = { pattern: cell.numFmt };
  }

  return Object.keys(style).length > 0 ? style : null;
}

function applyValue(data: ICellData, value: unknown): void {
  if (typeof value === "number") {
    data.v = value;
    data.t = CellValueType.NUMBER;
    return;
  }
  if (typeof value === "boolean") {
    data.v = value;
    data.t = CellValueType.BOOLEAN;
    return;
  }
  if (typeof value === "string") {
    data.v = value;
    data.t = CellValueType.STRING;
    return;
  }
  if (value instanceof Date) {
    const serial = (value.getTime() - Date.UTC(1899, 11, 30)) / 86_400_000;
    data.v = serial;
    data.t = CellValueType.NUMBER;
    return;
  }
  if (value && typeof value === "object") {
    if ("richText" in value && Array.isArray((value as ExcelJS.CellRichTextValue).richText)) {
      data.v = (value as ExcelJS.CellRichTextValue).richText.map((part) => part.text).join("");
      data.t = CellValueType.STRING;
      return;
    }
    if ("text" in value && typeof (value as ExcelJS.CellHyperlinkValue).text === "string") {
      data.v = (value as ExcelJS.CellHyperlinkValue).text;
      data.t = CellValueType.STRING;
      return;
    }
    if ("error" in value) {
      data.v = (value as ExcelJS.CellErrorValue).error;
      data.t = CellValueType.STRING;
    }
  }
}

function convertCell(cell: ExcelJS.Cell): ICellData | null {
  const value = cell.value;
  if (value === null || value === undefined) return null;

  const data: ICellData = {};
  if (typeof value === "object" && "formula" in value) {
    const formula = (value as ExcelJS.CellFormulaValue).formula;
    if (formula) data.f = formula.startsWith("=") ? formula : `=${formula}`;
    applyValue(data, (value as ExcelJS.CellFormulaValue).result);
  } else if (typeof value === "object" && "sharedFormula" in value) {
    const shared = value as ExcelJS.CellSharedFormulaValue;
    if (shared.formula) data.f = `=${shared.formula}`;
    applyValue(data, shared.result);
  } else {
    applyValue(data, value);
  }

  const style = convertStyle(cell);
  if (style) data.s = style;
  return Object.keys(data).length > 0 ? data : null;
}

interface SheetConversion {
  sheet: Partial<IWorksheetData> & { id: string; name: string };
}

function convertWorksheet(worksheet: ExcelJS.Worksheet, index: number): SheetConversion {
  const cellData: Record<number, Record<number, ICellData>> = {};
  let maxRow = 1;
  let maxColumn = 1;

  worksheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    row.eachCell({ includeEmpty: false }, (cell, columnNumber) => {
      const data = convertCell(cell);
      if (!data) return;
      cellData[rowNumber - 1] ??= {};
      cellData[rowNumber - 1][columnNumber - 1] = data;
      maxRow = Math.max(maxRow, rowNumber);
      maxColumn = Math.max(maxColumn, columnNumber);
    });
  });

  const mergeData = (worksheet.model.merges ?? []).flatMap((range) => {
    const [startAddress, endAddress] = range.split(":");
    if (!startAddress || !endAddress) return [];
    const start = worksheet.getCell(startAddress);
    const end = worksheet.getCell(endAddress);
    return [
      {
        startRow: Number(start.row) - 1,
        endRow: Number(end.row) - 1,
        startColumn: Number(start.col) - 1,
        endColumn: Number(end.col) - 1,
      },
    ];
  });

  const columnData: Record<number, { w: number }> = {};
  worksheet.columns?.forEach((column, columnIndex) => {
    if (typeof column.width === "number" && column.width > 0) {
      columnData[columnIndex] = { w: Math.round(column.width * 8) };
    }
  });

  const rowData: Record<number, { h: number }> = {};
  worksheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    if (typeof row.height === "number" && row.height > 0) {
      rowData[rowNumber - 1] = { h: Math.round(row.height * 1.333) };
    }
  });

  return {
    sheet: {
      id: `sheet-${index}`,
      name: worksheet.name,
      rowCount: Math.max(maxRow, 1),
      columnCount: Math.max(maxColumn, 1),
      defaultRowHeight: 24,
      defaultColumnWidth: 88,
      cellData,
      mergeData,
      rowData,
      columnData,
    },
  };
}

const UNSUPPORTED_PARTS: Array<{ prefix: string; label: string }> = [
  { prefix: "xl/charts/", label: "图表" },
  { prefix: "xl/chartsheets/", label: "图表工作表" },
  { prefix: "xl/pivotTables/", label: "透视表" },
  { prefix: "xl/pivotCache/", label: "透视表缓存" },
  { prefix: "xl/slicers/", label: "切片器" },
  { prefix: "xl/slicerCaches/", label: "切片器缓存" },
  { prefix: "xl/media/", label: "图片" },
];

/**
 * ExcelJS 4.4.0 不解析图表/透视表，也不暴露对应 API；
 * 这里直接检查 OOXML 包内的部件路径，避免保存时静默丢失。
 */
export async function detectUnsupportedFeatures(data: ArrayBuffer): Promise<string[]> {
  const zip = await JSZip.loadAsync(data);
  const labels = new Set<string>();
  for (const path of Object.keys(zip.files)) {
    for (const part of UNSUPPORTED_PARTS) {
      if (path.startsWith(part.prefix)) labels.add(part.label);
    }
  }
  return [...labels].map((label) => `检测到${label}：当前版本不支持，保存后将丢失。`);
}

export async function importXlsx(data: ArrayBuffer): Promise<XlsxImportResult> {
  const bytes = new Uint8Array(data);
  if (bytes.length === 0) {
    throw new XlsxParseError("empty", "文件为空，无法解析 xlsx。");
  }
  if (startsWith(bytes, OLE_SIGNATURE)) {
    throw new XlsxParseError(
      "legacy-xls",
      "检测到旧版 .xls 或加密的 Office 文件，当前仅支持未加密的 .xlsx。请用 Excel/WPS 另存为 .xlsx 后重试。",
    );
  }
  if (!startsWith(bytes, ZIP_SIGNATURE)) {
    throw new XlsxParseError("invalid", "文件不是有效的 xlsx（缺少 ZIP/OOXML 结构）。");
  }

  let warnings: string[];
  try {
    warnings = await detectUnsupportedFeatures(data);
  } catch (error) {
    throw new XlsxParseError(
      "invalid",
      "无法解析 xlsx：文件可能已损坏或不是有效的 Excel 文件。",
      error,
    );
  }

  const workbook = new ExcelJS.Workbook();
  try {
    // ExcelJS 的 Node 类型签名要求 Buffer，浏览器构建接受 ArrayBuffer；运行时两者都支持。
    await workbook.xlsx.load(data as unknown as Parameters<typeof workbook.xlsx.load>[0]);
  } catch (error) {
    throw new XlsxParseError(
      "invalid",
      "无法解析 xlsx：文件可能已损坏或不是有效的 Excel 文件。",
      error,
    );
  }

  const sheets: Record<string, Partial<IWorksheetData>> = {};
  const sheetOrder: string[] = [];
  workbook.worksheets.forEach((worksheet, index) => {
    const { sheet } = convertWorksheet(worksheet, index);
    sheets[sheet.id] = sheet;
    sheetOrder.push(sheet.id);
  });

  if (sheetOrder.length === 0) {
    throw new XlsxParseError("invalid", "工作簿中没有工作表。");
  }

  return {
    snapshot: {
      id: "us007-workbook",
      name: "xlsx",
      appVersion: "1.0.0",
      locale: LocaleType.ZH_CN,
      styles: {},
      sheetOrder,
      sheets,
    },
    warnings,
  };
}

function columnName(index: number): string {
  let name = "";
  let value = index;
  while (value >= 0) {
    name = String.fromCharCode(65 + (value % 26)) + name;
    value = Math.floor(value / 26) - 1;
  }
  return name;
}

function argbFromRgb(rgb: unknown): string | undefined {
  if (typeof rgb !== "string") return undefined;
  const hex = rgb.startsWith("#") ? rgb.slice(1) : rgb;
  return /^[0-9a-f]{6}$/i.test(hex) ? `FF${hex.toUpperCase()}` : undefined;
}

function resolveStyle(style: ICellData["s"], styles: IWorkbookData["styles"]): IStyleData | null {
  if (!style) return null;
  if (typeof style === "string") return styles[style] ?? null;
  return style;
}

function applyStyle(cell: ExcelJS.Cell, style: IStyleData): void {
  const font: Partial<ExcelJS.Font> = {};
  if (style.bl === BooleanNumber.TRUE) font.bold = true;
  if (style.it === BooleanNumber.TRUE) font.italic = true;
  if (typeof style.fs === "number") font.size = style.fs;
  if (typeof style.ff === "string") font.name = style.ff;
  const fontColor = argbFromRgb(style.cl?.rgb);
  if (fontColor) font.color = { argb: fontColor };
  if (Object.keys(font).length > 0) cell.font = font as ExcelJS.Font;

  const background = argbFromRgb(style.bg?.rgb);
  if (background) {
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: background } };
  }

  const alignment: Partial<ExcelJS.Alignment> = {};
  switch (style.ht) {
    case HorizontalAlign.LEFT:
      alignment.horizontal = "left";
      break;
    case HorizontalAlign.CENTER:
      alignment.horizontal = "center";
      break;
    case HorizontalAlign.RIGHT:
      alignment.horizontal = "right";
      break;
    case HorizontalAlign.JUSTIFIED:
      alignment.horizontal = "justify";
      break;
    case HorizontalAlign.DISTRIBUTED:
      alignment.horizontal = "distributed";
      break;
  }
  switch (style.vt) {
    case VerticalAlign.TOP:
      alignment.vertical = "top";
      break;
    case VerticalAlign.MIDDLE:
      alignment.vertical = "middle";
      break;
    case VerticalAlign.BOTTOM:
      alignment.vertical = "bottom";
      break;
  }
  if (style.tb === WrapStrategy.WRAP) alignment.wrapText = true;
  if (Object.keys(alignment).length > 0) cell.alignment = alignment as ExcelJS.Alignment;

  if (style.n?.pattern) cell.numFmt = style.n.pattern;
}

function writeCell(cell: ExcelJS.Cell, data: ICellData, styles: IWorkbookData["styles"]): void {
  if (data.f) {
    const formula: ExcelJS.CellFormulaValue = { formula: data.f.replace(/^=/, "") };
    if (data.v !== null && data.v !== undefined) {
      formula.result = data.v;
    }
    cell.value = formula;
  } else if (data.v !== null && data.v !== undefined) {
    cell.value = data.v;
  }

  const style = resolveStyle(data.s, styles);
  if (style) applyStyle(cell, style);
}

/** Univer 快照 → xlsx 二进制。 */
export async function exportXlsx(snapshot: IWorkbookData): Promise<Uint8Array> {
  const workbook = new ExcelJS.Workbook();
  for (const sheetId of snapshot.sheetOrder) {
    const sheet = snapshot.sheets[sheetId];
    if (!sheet) continue;
    const worksheet = workbook.addWorksheet(sheet.name ?? sheetId);

    for (const [index, column] of Object.entries(sheet.columnData ?? {})) {
      const width = Number((column as { w?: number } | undefined)?.w);
      if (width > 0) worksheet.getColumn(Number(index) + 1).width = width / 8;
    }
    for (const [index, row] of Object.entries(sheet.rowData ?? {})) {
      const height = Number((row as { h?: number } | undefined)?.h);
      if (height > 0) worksheet.getRow(Number(index) + 1).height = height * 0.75;
    }

    const cellData = (sheet.cellData ?? {}) as Record<string, Record<string, ICellData>>;
    for (const [rowIndex, row] of Object.entries(cellData)) {
      for (const [columnIndex, data] of Object.entries(row)) {
        const cell = worksheet.getCell(Number(rowIndex) + 1, Number(columnIndex) + 1);
        writeCell(cell, data, snapshot.styles);
      }
    }

    for (const range of sheet.mergeData ?? []) {
      worksheet.mergeCells(
        `${columnName(range.startColumn)}${range.startRow + 1}:${columnName(range.endColumn)}${range.endRow + 1}`,
      );
    }
  }

  if (workbook.worksheets.length === 0) workbook.addWorksheet("Sheet1");
  const buffer = await workbook.xlsx.writeBuffer();
  return new Uint8Array(buffer);
}

/** 新建空白 xlsx 的初始快照。 */
export function createEmptyWorkbook(name = "xlsx"): IWorkbookData {
  const sheetId = "sheet-0";
  return {
    id: "us008-workbook",
    name,
    appVersion: "1.0.0",
    locale: LocaleType.ZH_CN,
    styles: {},
    sheetOrder: [sheetId],
    sheets: {
      [sheetId]: {
        id: sheetId,
        name: "Sheet1",
        rowCount: 100,
        columnCount: 26,
        defaultRowHeight: 24,
        defaultColumnWidth: 88,
        cellData: {},
        mergeData: [],
        rowData: {},
        columnData: {},
      },
    },
  };
}
