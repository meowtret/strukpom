import { describe, expect, it } from 'vitest';
import {
  createBlankDocument,
  encodeEscPos,
  encodeTspl,
  validateDocument,
  type BlankDocumentKind,
} from '../index.js';

describe('blank document factory', () => {
  const kinds: BlankDocumentKind[] = [
    'receipt-58',
    'receipt-80',
    'receipt-starter-58',
    'label-70x40',
  ];

  it('produces valid documents for all blank kinds', () => {
    for (const kind of kinds) {
      const doc = createBlankDocument(kind);
      const res = validateDocument(doc);
      expect(res.ok).toBe(true);
    }
  });

  it('encodes blank receipt and label documents without errors', () => {
    const r58 = createBlankDocument('receipt-58');
    expect(r58.blocks).toHaveLength(0);
    expect(encodeEscPos(r58).totalBytes).toBeGreaterThan(0);

    const r80 = createBlankDocument('receipt-80');
    expect(r80.paper.columns).toBe(48);
    expect(encodeEscPos(r80).totalBytes).toBeGreaterThan(0);

    const starter = createBlankDocument('receipt-starter-58');
    expect(starter.blocks).toHaveLength(5);
    expect(encodeEscPos(starter).totalBytes).toBeGreaterThan(40);

    const label = createBlankDocument('label-70x40');
    expect(label.mode).toBe('label');
    expect(label.label.elements).toHaveLength(0);
    expect(encodeTspl(label.label).labelCount).toBe(1);
  });
});
