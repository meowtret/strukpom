import { describe, expect, it } from 'vitest';
import {
  clonePresetDocument,
  encodeTspl,
  encodeZpl,
  expandLabelBatch,
  parseCsv,
} from '../index.js';

describe('CSV batch parser & label encoders (TSPL2 / ZPL II)', () => {
  it('parses quoted CSV fields and expands label batch rows', () => {
    const parsed = parseCsv('sku,name\n"A,1","Box ""Pro"""\nB2,Standard');
    expect(parsed.headers).toEqual(['sku', 'name']);
    expect(parsed.rows).toHaveLength(2);
    expect(parsed.rows[0].sku).toBe('A,1');
    expect(parsed.rows[0].name).toBe('Box "Pro"');

    const doc = clonePresetDocument('warehouse-label-70x40');
    const expanded = expandLabelBatch(doc.label);
    expect(expanded).toHaveLength(6);
    expect(expanded[0].elements.find((e) => e.id === 'le3')?.value).toBe('SKU-ARB-250');
  });

  it('compiles valid TSPL2 and ZPL II scripts for all batch labels', () => {
    const doc = clonePresetDocument('warehouse-label-70x40');
    const tspl = encodeTspl(doc.label);
    expect(tspl.labelCount).toBe(6);
    expect(tspl.script).toContain('SIZE 70 mm, 40 mm');
    expect(tspl.script).toContain('GAP 2 mm, 0 mm');
    expect(tspl.script).toContain('CLS');
    expect(tspl.script).toContain('BARCODE');
    expect(tspl.script).toContain('SKU-ARB-250');
    expect(tspl.script).toContain('SKU-CUP-12OZ');
    expect(tspl.script).toContain('PRINT 1,1');

    const zpl = encodeZpl(doc.label);
    expect(zpl.labelCount).toBe(6);
    expect(zpl.script).toContain('^XA');
    expect(zpl.script).toContain('^PW560');
    expect(zpl.script).toContain('^LL320');
    expect(zpl.script).toContain('^BCN');
    expect(zpl.script).toContain('^XZ');
  });
});
