import type { ThermalDocument } from './types.js';

const TOKEN_REGEX = /\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g;

export function interpolateTemplate(
  text: string,
  vars: Record<string, string>,
  preserveTokens = false,
): string {
  if (!text || preserveTokens) return text;
  const lowerMap = new Map<string, string>();
  for (const [k, v] of Object.entries(vars)) {
    lowerMap.set(k.toLowerCase(), v);
  }
  return text.replace(TOKEN_REGEX, (match, rawKey: string) => {
    const key = rawKey.trim();
    if (Object.prototype.hasOwnProperty.call(vars, key)) {
      return vars[key];
    }
    const lowerVal = lowerMap.get(key.toLowerCase());
    if (lowerVal !== undefined) {
      return lowerVal;
    }
    return match;
  });
}

function collectFromString(text: string | undefined, target: Set<string>): void {
  if (!text) return;
  let match: RegExpExecArray | null;
  const regex = new RegExp(TOKEN_REGEX.source, 'g');
  while ((match = regex.exec(text)) !== null) {
    target.add(match[1].trim());
  }
}

export function extractTemplateVariables(doc: ThermalDocument): string[] {
  const vars = new Set<string>();
  for (const block of doc.blocks) {
    switch (block.type) {
      case 'text':
        collectFromString(block.content, vars);
        break;
      case 'kv':
        for (const row of block.rows) {
          collectFromString(row.left, vars);
          collectFromString(row.right, vars);
        }
        break;
      case 'items':
        for (const item of block.items) {
          collectFromString(item.name, vars);
          collectFromString(item.note, vars);
        }
        break;
      case 'qr':
        collectFromString(block.value, vars);
        collectFromString(block.caption, vars);
        break;
      case 'barcode':
        collectFromString(block.value, vars);
        break;
      case 'cut':
        collectFromString(block.footerMessage, vars);
        break;
      default:
        break;
    }
  }
  for (const el of doc.label.elements) {
    collectFromString(el.label, vars);
    collectFromString(el.value, vars);
  }
  return Array.from(vars);
}
