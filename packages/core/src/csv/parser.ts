import { interpolateTemplate } from '../schema/templates.js';
import type { LabelConfig, LabelElement } from '../schema/types.js';

export interface ParsedCsv {
  headers: string[];
  rows: Record<string, string>[];
}

export interface ExpandedLabel {
  rowIndex: number;
  data: Record<string, string>;
  elements: LabelElement[];
}

function parseCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      fields.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  fields.push(current.trim());
  return fields;
}

export function parseCsv(input: string): ParsedCsv {
  const normalized = input.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = normalized
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  if (lines.length === 0) {
    return { headers: [], rows: [] };
  }

  const headers = parseCsvLine(lines[0]).map((h) => h.trim()).filter(Boolean);
  if (headers.length === 0) {
    return { headers: [], rows: [] };
  }

  const rows: Record<string, string>[] = [];
  for (let i = 1; i < lines.length; i += 1) {
    const values = parseCsvLine(lines[i]);
    const row: Record<string, string> = {};
    headers.forEach((header, idx) => {
      row[header] = values[idx] ?? '';
    });
    rows.push(row);
  }

  return { headers, rows };
}

export function expandLabelBatch(label: LabelConfig): ExpandedLabel[] {
  const parsed = parseCsv(label.batchCsv);
  if (parsed.rows.length === 0) {
    return [
      {
        rowIndex: 0,
        data: {},
        elements: label.elements.map((el) => ({ ...el })),
      },
    ];
  }

  return parsed.rows.map((row, rowIndex) => ({
    rowIndex,
    data: row,
    elements: label.elements.map((el) => ({
      ...el,
      label: el.label ? interpolateTemplate(el.label, row, false) : el.label,
      value: interpolateTemplate(el.value, row, false),
    })),
  }));
}
