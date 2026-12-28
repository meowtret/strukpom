import type { LabelConfig, ThermalDocument } from '../schema/types.js';

// Built-in crisp monochrome SVG data URLs so presets render rich dithered logos immediately
export const COFFEE_LOGO_SVG =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="224" height="96" viewBox="0 0 224 96">
      <rect width="224" height="96" fill="#ffffff"/>
      <circle cx="112" cy="40" r="30" fill="none" stroke="#111111" stroke-width="4.5"/>
      <circle cx="112" cy="40" r="21" fill="#111111"/>
      <path d="M97 38 C97 48, 127 48, 127 38 L125 35 L99 35 Z" fill="#ffffff"/>
      <rect x="124" y="37" width="8" height="8" rx="4" fill="none" stroke="#ffffff" stroke-width="2.5"/>
      <path d="M105 26 C103 22, 107 20, 105 17 M112 25 C110 21, 114 19, 112 16 M119 26 C117 22, 121 20, 119 17" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round"/>
      <text x="112" y="86" font-family="Arial, sans-serif" font-size="14" font-weight="800" text-anchor="middle" letter-spacing="3.5" fill="#111111">FAIZPI</text>
    </svg>`,
  );

export const RETAIL_LOGO_SVG =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="72" viewBox="0 0 240 72">
      <rect width="240" height="72" fill="#ffffff"/>
      <rect x="28" y="14" width="44" height="44" rx="8" fill="#111111"/>
      <path d="M40 28 H60 L57 44 H43 Z" fill="none" stroke="#ffffff" stroke-width="3" stroke-linejoin="round"/>
      <circle cx="46" cy="50" r="2.6" fill="#ffffff"/>
      <circle cx="55" cy="50" r="2.6" fill="#ffffff"/>
      <text x="84" y="37" font-family="Arial, sans-serif" font-size="21" font-weight="900" letter-spacing="1" fill="#111111">FAIZPI MART</text>
      <text x="85" y="54" font-family="Arial, sans-serif" font-size="10.5" font-weight="700" letter-spacing="2.5" fill="#444444">RETAIL &amp; GROSIR</text>
    </svg>`,
  );

export const WASTE_BANK_LOGO_SVG =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="208" height="80" viewBox="0 0 208 80">
      <rect width="208" height="80" fill="#ffffff"/>
      <circle cx="104" cy="34" r="25" fill="none" stroke="#111111" stroke-width="3.5" stroke-dasharray="10 4"/>
      <path d="M92 40 L104 20 L116 40 Z" fill="none" stroke="#111111" stroke-width="3.5" stroke-linejoin="round"/>
      <circle cx="104" cy="33" r="4" fill="#111111"/>
      <text x="104" y="73" font-family="Arial, sans-serif" font-size="12" font-weight="800" text-anchor="middle" letter-spacing="2" fill="#111111">BANK SAMPAH</text>
    </svg>`,
  );

export const SAMPLE_WAREHOUSE_CSV = `sku,product,lot_no,qty,exp_date,rack,barcode
SKU-ARB-250,Arabica Gayo Beans 250g,LOT-2612-01,24 pcs,12/2027,A1-04,899100261201
SKU-RBS-500,Robusta Lampung Roast 500g,LOT-2612-02,16 pcs,12/2027,A1-08,899100261202
SKU-MTC-100,Uji Matcha Powder 100g,LOT-2612-03,30 pcs,09/2027,B2-02,899100261203
SKU-OAT-1000,Barista Oat Milk 1L Pack,LOT-2612-04,12 box,06/2027,C1-01,899100261204
SKU-SYR-750,Palm Sugar Syrup 750ml,LOT-2612-05,20 btl,10/2027,B3-05,899100261205
SKU-CUP-12OZ,Double-Wall Cup 12oz (50),LOT-2612-06,40 slv,N/A,D4-11,899100261206`;

export interface LabelSizePreset {
  id: string;
  name: string;
  widthMm: number;
  heightMm: number;
  gapMm: number;
}

export const LABEL_SIZE_PRESETS: LabelSizePreset[] = [
  { id: '50x30', name: '50 × 30 mm', widthMm: 50, heightMm: 30, gapMm: 2 },
  { id: '70x40', name: '70 × 40 mm', widthMm: 70, heightMm: 40, gapMm: 2 },
  { id: '100x50', name: '100 × 50 mm', widthMm: 100, heightMm: 50, gapMm: 3 },
];

export const DEFAULT_LABEL_CONFIG: LabelConfig = {
  widthMm: 70,
  heightMm: 40,
  gapMm: 2,
  paddingMm: 2.5,
  dpi: 203,
  showBorder: true,
  copiesPerRow: 1,
  batchCsv: SAMPLE_WAREHOUSE_CSV,
  elements: [
    {
      id: 'le1',
      type: 'header',
      enabled: true,
      colSpan: 2,
      value: 'FAIZPI WAREHOUSE - QC OK',
      align: 'center',
      bold: true,
      fontSizeMm: 3.1,
    },
    { id: 'le2', type: 'divider', enabled: true, colSpan: 2, value: '' },
    {
      id: 'le3',
      type: 'field',
      enabled: true,
      colSpan: 2,
      label: 'SKU CODE',
      value: '{{sku}}',
      bold: true,
      fontSizeMm: 3.4,
    },
    {
      id: 'le4',
      type: 'field',
      enabled: true,
      colSpan: 2,
      label: 'PRODUCT NAME',
      value: '{{product}}',
      bold: false,
      fontSizeMm: 2.6,
    },
    {
      id: 'le5',
      type: 'field',
      enabled: true,
      colSpan: 1,
      label: 'BATCH / LOT',
      value: '{{lot_no}}',
      bold: true,
      fontSizeMm: 2.4,
    },
    {
      id: 'le6',
      type: 'field',
      enabled: true,
      colSpan: 1,
      label: 'QTY / PACK',
      value: '{{qty}}',
      bold: true,
      fontSizeMm: 2.4,
    },
    {
      id: 'le7',
      type: 'field',
      enabled: true,
      colSpan: 1,
      label: 'EXP DATE',
      value: '{{exp_date}}',
      bold: false,
      fontSizeMm: 2.2,
    },
    {
      id: 'le8',
      type: 'field',
      enabled: true,
      colSpan: 1,
      label: 'RACK / BIN',
      value: '{{rack}}',
      bold: false,
      fontSizeMm: 2.2,
    },
    {
      id: 'le9',
      type: 'barcode',
      enabled: true,
      colSpan: 2,
      value: '{{barcode}}',
      barcodeFormat: 'CODE128',
      showHri: true,
      heightMm: 9.5,
      align: 'center',
    },
  ],
};

export interface StudioPreset {
  id: string;
  label: string;
  subtitle: string;
  badge: string;
  document: ThermalDocument;
}

export const PRESETS: StudioPreset[] = [
  {
    id: 'coffee-58',
    label: 'Faizpi Coffee (F&B)',
    subtitle: 'Modifiers, Service 5%, PB1 10%, QR',
    badge: '58mm',
    document: {
      version: 1,
      id: 'coffee-58',
      name: 'Faizpi Coffee & Roastery',
      mode: 'receipt',
      paper: { widthMm: 58, printableWidthMm: 48, dpi: 203, font: 'A', columns: 32 },
      currency: { symbol: 'Rp', locale: 'id-ID', decimals: 0, position: 'prefix' },
      variables: {
        store_name: 'FAIZPI COFFEE',
        invoice_no: 'INV-2026-0042',
        cashier: 'Nadia',
        table: 'Meja 04',
        date_time: '25/12/2026 14:32',
        wifi_pass: 'seduhpagi',
      },
      blocks: [
        {
          id: 'c_logo',
          type: 'logo',
          enabled: true,
          label: 'Store Logo',
          src: COFFEE_LOGO_SVG,
          dither: 'floyd-steinberg',
          threshold: 140,
          widthPx: 200,
          invert: false,
          align: 'center',
        },
        {
          id: 'c_title',
          type: 'text',
          enabled: true,
          label: 'Header Title',
          content: '{{store_name}}',
          align: 'center',
          bold: true,
          underline: false,
          invert: false,
          size: '2x1',
        },
        {
          id: 'c_addr',
          type: 'text',
          enabled: true,
          label: 'Address',
          content: 'Jl. Merdeka No. 48, Bandung\nIG: @faizpi.roastery',
          align: 'center',
          bold: false,
          underline: false,
          invert: false,
          size: '1x1',
        },
        { id: 'c_div1', type: 'divider', enabled: true, label: 'Divider', char: '-', blankLines: 0 },
        {
          id: 'c_kv',
          type: 'kv',
          enabled: true,
          label: 'Order Meta',
          rows: [
            { id: 'r1', left: '{{invoice_no}}', right: '{{table}}', bold: true },
            { id: 'r2', left: '{{date_time}}', right: 'Kasir: {{cashier}}' },
          ],
        },
        { id: 'c_div2', type: 'divider', enabled: true, label: 'Divider', char: '-', blankLines: 0 },
        {
          id: 'c_items',
          type: 'items',
          enabled: true,
          label: 'Order Items',
          layout: 'two-line',
          showHeader: true,
          items: [
            { id: 'i1', name: 'Kopi Susu Gula Aren', qty: 2, price: 24000, note: 'Less sugar, Ice normal' },
            { id: 'i2', name: 'Matcha Oat Latte', qty: 1, price: 32000, note: 'Oatside milk' },
            { id: 'i3', name: 'Butter Croissant', qty: 1, price: 22000, discount: 2000 },
          ],
        },
        { id: 'c_div3', type: 'divider', enabled: true, label: 'Divider', char: '-', blankLines: 0 },
        {
          id: 'c_totals',
          type: 'totals',
          enabled: true,
          label: 'Totals & Tax',
          discount: 0,
          discountType: 'fixed',
          serviceChargeRate: 5,
          taxRate: 10,
          taxLabel: 'PB1',
          taxInclusive: false,
          serviceBeforeTax: true,
          roundingStep: 100,
          showSubtotal: true,
          paid: 150000,
          paymentLabel: 'QRIS / Tunai',
          showChange: true,
        },
        { id: 'c_div4', type: 'divider', enabled: true, label: 'Divider', char: '-', blankLines: 0 },
        {
          id: 'c_wifi',
          type: 'text',
          enabled: true,
          label: 'Wi-Fi Info',
          content: 'Wi-Fi: FaizpiGuest\nPass : {{wifi_pass}}',
          align: 'center',
          bold: false,
          underline: false,
          invert: false,
          size: '1x1',
        },
        {
          id: 'c_qr',
          type: 'qr',
          enabled: true,
          label: 'Digital Receipt QR',
          value: 'https://thermalstudio.dev/r/{{invoice_no}}',
          size: 4,
          ecc: 'M',
          align: 'center',
          renderMode: 'raster',
          caption: 'Scan untuk e-Receipt & feedback',
        },
        {
          id: 'c_cut',
          type: 'cut',
          enabled: true,
          label: 'Footer & Cut',
          footerMessage: 'Terima kasih! Sampai jumpa lagi.',
          footerAlign: 'center',
          feedLines: 3,
          cutMode: 'partial',
        },
      ],
      label: DEFAULT_LABEL_CONFIG,
    },
  },
  {
    id: 'retail-80',
    label: 'Faizpi Retail POS (80mm)',
    subtitle: 'Single-line table, Rp jutaan, CODE128',
    badge: '80mm',
    document: {
      version: 1,
      id: 'retail-80',
      name: 'Faizpi Mart Retail POS',
      mode: 'receipt',
      paper: { widthMm: 80, printableWidthMm: 72, dpi: 203, font: 'A', columns: 48 },
      currency: { symbol: 'Rp', locale: 'id-ID', decimals: 0, position: 'prefix' },
      variables: {
        branch: 'Cabang Tangerang Selatan',
        warehouse: 'GDG-02',
        invoice_no: 'POS-20261225-0881',
        cashier: 'Arif Rahman',
      },
      blocks: [
        {
          id: 'r_logo',
          type: 'logo',
          enabled: true,
          label: 'Brand Logo',
          src: RETAIL_LOGO_SVG,
          dither: 'threshold',
          threshold: 160,
          widthPx: 240,
          invert: false,
          align: 'center',
        },
        {
          id: 'r_sub',
          type: 'text',
          enabled: true,
          label: 'Branch Info',
          content: '{{branch}}\nJl. Boulevard Bintaro Sektor 7 No. 12\nNPWP: 01.234.567.8-411.000',
          align: 'center',
          bold: false,
          underline: false,
          invert: false,
          size: '1x1',
        },
        { id: 'r_div1', type: 'divider', enabled: true, label: 'Divider', char: '=', blankLines: 0 },
        {
          id: 'r_kv',
          type: 'kv',
          enabled: true,
          label: 'Transaction Meta',
          rows: [
            { id: 'rk1', left: 'No. Struk: {{invoice_no}}', right: 'Gudang: {{warehouse}}', bold: true },
            { id: 'rk2', left: 'Tanggal  : 25/12/2026 16:08', right: 'Kasir: {{cashier}}' },
            { id: 'rk3', left: 'Pelanggan: Member Gold (#4409)', right: 'Poin +145' },
          ],
        },
        { id: 'r_div2', type: 'divider', enabled: true, label: 'Divider', char: '-', blankLines: 0 },
        {
          id: 'r_items',
          type: 'items',
          enabled: true,
          label: 'Line Items (80mm)',
          layout: 'single-line',
          showHeader: true,
          items: [
            { id: 'ri1', name: 'Printer Thermal Xprinter XP-58IIH', qty: 1, price: 425000, discount: 25000 },
            { id: 'ri2', name: 'Kertas Thermal 58x40mm (Dus 100 roll)', qty: 2, price: 625000 },
            { id: 'ri3', name: 'Barcode Scanner Wireless 2D', qty: 1, price: 385000, note: 'Garansi resmi 12 bulan' },
            { id: 'ri4', name: 'Label Stiker Thermal 70x40mm (500 pcs)', qty: 3, price: 45000 },
          ],
        },
        { id: 'r_div3', type: 'divider', enabled: true, label: 'Divider', char: '-', blankLines: 0 },
        {
          id: 'r_totals',
          type: 'totals',
          enabled: true,
          label: 'Totals & PPN 11%',
          discount: 5,
          discountType: 'percent',
          serviceChargeRate: 0,
          taxRate: 11,
          taxLabel: 'PPN',
          taxInclusive: false,
          serviceBeforeTax: true,
          roundingStep: 500,
          showSubtotal: true,
          paid: 2500000,
          paymentLabel: 'Transfer BCA',
          showChange: true,
        },
        { id: 'r_div4', type: 'divider', enabled: true, label: 'Divider', char: '-', blankLines: 0 },
        {
          id: 'r_bar',
          type: 'barcode',
          enabled: true,
          label: 'Invoice Barcode',
          value: 'POS202612250881',
          format: 'CODE128',
          height: 68,
          moduleWidth: 2,
          showHri: true,
          align: 'center',
        },
        {
          id: 'r_cut',
          type: 'cut',
          enabled: true,
          label: 'Footer & Cut',
          footerMessage: 'Barang yang sudah dibeli dapat ditukar maks. 7 hari\ndengan menyertakan struk asli ini.',
          footerAlign: 'center',
          feedLines: 3,
          cutMode: 'full',
        },
      ],
      label: DEFAULT_LABEL_CONFIG,
    },
  },
  {
    id: 'waste-bank-58',
    label: 'Bukti Digital Bank Sampah',
    subtitle: 'Setoran kg, saldo, QR verifikasi',
    badge: '58mm',
    document: {
      version: 1,
      id: 'waste-bank-58',
      name: 'Bank Sampah Digital',
      mode: 'receipt',
      paper: { widthMm: 58, printableWidthMm: 48, dpi: 203, font: 'A', columns: 32 },
      currency: { symbol: 'Rp', locale: 'id-ID', decimals: 0, position: 'prefix' },
      variables: {
        unit_name: 'Bank Sampah Faizpi',
        trx_no: 'STR-2612-019',
        member_id: 'NSB-0084',
        member_name: 'Ibu Sulastri',
        saldo_akhir: 'Rp 214.500',
      },
      blocks: [
        {
          id: 'w_logo',
          type: 'logo',
          enabled: true,
          label: 'Logo',
          src: WASTE_BANK_LOGO_SVG,
          dither: 'threshold',
          threshold: 150,
          widthPx: 184,
          invert: false,
          align: 'center',
        },
        {
          id: 'w_head',
          type: 'text',
          enabled: true,
          label: 'Unit Title',
          content: '{{unit_name}}\nBUKTI SETORAN SAMPAH',
          align: 'center',
          bold: true,
          underline: false,
          invert: false,
          size: '1x1',
        },
        { id: 'w_div1', type: 'divider', enabled: true, label: 'Divider', char: '=', blankLines: 0 },
        {
          id: 'w_kv',
          type: 'kv',
          enabled: true,
          label: 'Member Info',
          rows: [
            { id: 'wk1', left: 'No. Transaksi', right: '{{trx_no}}', bold: true },
            { id: 'wk2', left: 'ID Nasabah', right: '{{member_id}}' },
            { id: 'wk3', left: 'Nama', right: '{{member_name}}' },
            { id: 'wk4', left: 'Tanggal', right: '25/12/2026' },
          ],
        },
        { id: 'w_div2', type: 'divider', enabled: true, label: 'Divider', char: '-', blankLines: 0 },
        {
          id: 'w_items',
          type: 'items',
          enabled: true,
          label: 'Setoran Sampah (kg)',
          layout: 'two-line',
          showHeader: true,
          items: [
            { id: 'wi1', name: 'Botol PET Bening (Bersih)', qty: 4.5, unit: 'kg', price: 3500 },
            { id: 'wi2', name: 'Kardus Coklat Kering', qty: 8.2, unit: 'kg', price: 2000 },
            { id: 'wi3', name: 'Kaleng Aluminium', qty: 1.5, unit: 'kg', price: 12000 },
          ],
        },
        { id: 'w_div3', type: 'divider', enabled: true, label: 'Divider', char: '-', blankLines: 0 },
        {
          id: 'w_totals',
          type: 'totals',
          enabled: true,
          label: 'Total Kredit Saldo',
          discount: 0,
          discountType: 'fixed',
          serviceChargeRate: 0,
          taxRate: 0,
          taxLabel: 'PPN',
          taxInclusive: false,
          serviceBeforeTax: true,
          roundingStep: 0,
          showSubtotal: false,
          paid: 0,
          paymentLabel: 'Kredit Saldo',
          showChange: false,
        },
        {
          id: 'w_saldo',
          type: 'kv',
          enabled: true,
          label: 'Saldo Tabungan',
          rows: [{ id: 'ws1', left: 'Saldo Saat Ini', right: '{{saldo_akhir}}', bold: true }],
        },
        {
          id: 'w_qr',
          type: 'qr',
          enabled: true,
          label: 'QR Verifikasi',
          value: 'https://banksampah.example/verify/{{trx_no}}',
          size: 4,
          ecc: 'M',
          align: 'center',
          renderMode: 'raster',
          caption: 'Verifikasi digital setoran Anda',
        },
        {
          id: 'w_cut',
          type: 'cut',
          enabled: true,
          label: 'Footer & Cut',
          footerMessage: 'Terima kasih telah memilah sampah\nuntuk lingkungan yang lebih bersih.',
          footerAlign: 'center',
          feedLines: 3,
          cutMode: 'partial',
        },
      ],
      label: DEFAULT_LABEL_CONFIG,
    },
  },
  {
    id: 'warehouse-label-70x40',
    label: 'Warehouse SKU Label',
    subtitle: 'Batch CSV 6 SKUs, TSPL2 & ZPL II',
    badge: '70×40mm',
    document: {
      version: 1,
      id: 'warehouse-label-70x40',
      name: 'Faizpi Warehouse SKU Label',
      mode: 'label',
      paper: { widthMm: 58, printableWidthMm: 48, dpi: 203, font: 'A', columns: 32 },
      currency: { symbol: 'Rp', locale: 'id-ID', decimals: 0, position: 'prefix' },
      variables: {},
      blocks: [],
      label: DEFAULT_LABEL_CONFIG,
    },
  },
];

export function clonePresetDocument(presetId: string): ThermalDocument {
  const found = PRESETS.find((p) => p.id === presetId) ?? PRESETS[0];
  return JSON.parse(JSON.stringify(found.document)) as ThermalDocument;
}

export type BlankDocumentKind =
  | 'receipt-58'
  | 'receipt-80'
  | 'receipt-starter-58'
  | 'label-70x40';

export function createBlankDocument(kind: BlankDocumentKind): ThermalDocument {
  const emptyLabel: LabelConfig = {
    widthMm: 70,
    heightMm: 40,
    gapMm: 2,
    paddingMm: 2.5,
    dpi: 203,
    showBorder: true,
    elements: [],
    batchCsv: '',
    copiesPerRow: 1,
  };

  if (kind === 'label-70x40') {
    return {
      version: 1,
      id: `custom-label-${Date.now().toString(36)}`,
      name: 'Custom Sticker Label',
      mode: 'label',
      paper: { widthMm: 58, printableWidthMm: 48, dpi: 203, font: 'A', columns: 32 },
      currency: { symbol: 'Rp', locale: 'id-ID', decimals: 0, position: 'prefix' },
      variables: {},
      blocks: [],
      label: emptyLabel,
    };
  }

  if (kind === 'receipt-80') {
    return {
      version: 1,
      id: `custom-80-${Date.now().toString(36)}`,
      name: 'Custom Receipt 80mm',
      mode: 'receipt',
      paper: { widthMm: 80, printableWidthMm: 72, dpi: 203, font: 'A', columns: 48 },
      currency: { symbol: 'Rp', locale: 'id-ID', decimals: 0, position: 'prefix' },
      variables: {},
      blocks: [],
      label: emptyLabel,
    };
  }

  if (kind === 'receipt-starter-58') {
    return {
      version: 1,
      id: `starter-58-${Date.now().toString(36)}`,
      name: 'My Custom Receipt',
      mode: 'receipt',
      paper: { widthMm: 58, printableWidthMm: 48, dpi: 203, font: 'A', columns: 32 },
      currency: { symbol: 'Rp', locale: 'id-ID', decimals: 0, position: 'prefix' },
      variables: {},
      blocks: [
        {
          id: 's_title',
          type: 'text',
          enabled: true,
          label: 'Store Header',
          content: 'NAMA TOKO ANDA',
          align: 'center',
          bold: true,
          underline: false,
          invert: false,
          size: '2x1',
        },
        {
          id: 's_div1',
          type: 'divider',
          enabled: true,
          label: 'Divider',
          char: '-',
          blankLines: 0,
        },
        {
          id: 's_items',
          type: 'items',
          enabled: true,
          label: 'Line Items',
          layout: 'two-line',
          showHeader: true,
          items: [{ id: 'si1', name: 'Produk 1', qty: 1, price: 15000 }],
        },
        {
          id: 's_totals',
          type: 'totals',
          enabled: true,
          label: 'Totals',
          discount: 0,
          discountType: 'fixed',
          serviceChargeRate: 0,
          taxRate: 0,
          taxLabel: 'PPN',
          taxInclusive: false,
          serviceBeforeTax: true,
          roundingStep: 0,
          showSubtotal: true,
          paid: 20000,
          paymentLabel: 'Tunai',
          showChange: true,
        },
        {
          id: 's_cut',
          type: 'cut',
          enabled: true,
          label: 'Footer & Cut',
          footerMessage: 'Terima kasih!',
          footerAlign: 'center',
          feedLines: 3,
          cutMode: 'partial',
        },
      ],
      label: emptyLabel,
    };
  }

  return {
    version: 1,
    id: `custom-58-${Date.now().toString(36)}`,
    name: 'Custom Receipt 58mm',
    mode: 'receipt',
    paper: { widthMm: 58, printableWidthMm: 48, dpi: 203, font: 'A', columns: 32 },
    currency: { symbol: 'Rp', locale: 'id-ID', decimals: 0, position: 'prefix' },
    variables: {},
    blocks: [],
    label: emptyLabel,
  };
}

