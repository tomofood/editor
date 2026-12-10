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
    warnings: [],
  };
}
