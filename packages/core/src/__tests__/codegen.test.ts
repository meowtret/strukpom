import { describe, expect, it } from 'vitest';
import {
  clonePresetDocument,
  generateFlutterCode,
  generateJavaScriptCode,
  generateLaravelCode,
} from '../index.js';

describe('multi-target code generators', () => {
  it('generates dynamic and static Flutter, Laravel, and JS snippets for receipts', () => {
    const doc = clonePresetDocument('coffee-58');

    const dartDyn = generateFlutterCode(doc, 'dynamic');
    expect(dartDyn).toContain('class ReceiptPayload');
    expect(dartDyn).toContain('buildThermalReceipt(');
    expect(dartDyn).toContain('ReceiptPayload data');
    expect(dartDyn).toContain('${sign}Rp');
    expect(dartDyn).toContain('esc_pos_utils_plus');

    const dartStat = generateFlutterCode(doc, 'static');
    expect(dartStat).toContain('generator.reset()');
    expect(dartStat).toContain('generator.qrcode(');
    expect(dartStat).toContain('generator.cut(');

    const phpDyn = generateLaravelCode(doc, 'dynamic');
    expect(phpDyn).toContain('class ThermalReceiptPrinter');
    expect(phpDyn).toContain('public function printOrder(');

    const phpStat = generateLaravelCode(doc, 'static');
    expect(phpStat).toContain('new NetworkPrintConnector');
    expect(phpStat).toContain('$printer->qrCode(');

    const jsDyn = generateJavaScriptCode(doc, 'dynamic');
    expect(jsDyn).toContain('buildReceiptBytes');
    expect(jsDyn).toContain('printOrderViaWebSerial');

    const jsStat = generateJavaScriptCode(doc, 'static');
    expect(jsStat).toContain('export const escPosBase64');
  });

  it('generates TSPL2/ZPL II helpers in label mode', () => {
    const doc = clonePresetDocument('warehouse-label-70x40');
    expect(generateFlutterCode(doc, 'dynamic')).toContain('buildTsplBatch');
    expect(generateFlutterCode(doc, 'static')).toContain('buildLabelZplBytes');
    expect(generateLaravelCode(doc, 'dynamic')).toContain('buildTsplBatch');
    expect(generateJavaScriptCode(doc, 'dynamic')).toContain('buildBatchLabels');
  });
});
