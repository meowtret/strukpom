const TYPOGRAPHIC_MAP: Record<string, string> = {
  '\u201C': '"',
  '\u201D': '"',
  '\u201E': '"',
  '\u2018': "'",
  '\u2019': "'",
  '\u201A': "'",
  '\u2013': '-',
  '\u2014': '-',
  '\u2212': '-',
  '\u00D7': 'x',
  '\u2022': '*',
  '\u00B7': '*',
  '\u2026': '...',
  '\u00A0': ' ',
  '\u2192': '->',
  '\u2190': '<-',
};

export interface SanitizeResult {
  sanitized: string;
  unsupportedChars: string[];
}

export function sanitizeForEscPos(text: string): SanitizeResult {
  let out = '';
  const unsupported = new Set<string>();

  for (const ch of text) {
    if (Object.prototype.hasOwnProperty.call(TYPOGRAPHIC_MAP, ch)) {
      out += TYPOGRAPHIC_MAP[ch];
      continue;
    }
    const cp = ch.codePointAt(0) ?? 0;
    const isAllowedControl = cp === 0x0a || cp === 0x0d || cp === 0x09;
    const isPrintableAscii = cp >= 0x20 && cp <= 0x7e;

    if (isAllowedControl || isPrintableAscii) {
      out += ch;
    } else {
      unsupported.add(ch);
      // Emoji/surrogate symbols are replaced with '?' or empty for clean thermal lines
      out += cp > 0xffff ? '' : '?';
    }
  }

  return {
    sanitized: out,
    unsupportedChars: Array.from(unsupported),
  };
}
