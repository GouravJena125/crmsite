/**
 * excelParser.js — reads data/BillingLines.xlsx and normalises every row.
 *
 * ┌──────────────────────────────────────────────────────────────────────┐
 * │ EDIT HERE if the client changes the Excel export's column headings.  │
 * │ Left side = internal field name used everywhere in the code.         │
 * │ Right side = exact header text in the Excel sheet.                   │
 * └──────────────────────────────────────────────────────────────────────┘
 */
const storage = require('./storage');
const XLSX = require('xlsx');

const COLUMN_MAP = {
  salesPerson: 'Sales Person',                 // blank -> "Unassigned"
  customerCode: 'Sold-to Party Number',
  customerName: 'Sold-to Party Name',
  shipToName: 'Ship to Party Name',
  invDate: 'Inv Date',
  orderDate: 'Sale Order Creation Date',
  billingType: 'Billing Type / Document Type',
  billingDesc: 'Billing Doc. Desc.',
  cancelled: 'Cancelled Invoice',
  billNo: 'Bill No.',
  invNo: 'Inv No',
  materialCode: 'Material No/Code',
  materialDesc: 'Material Description',
  materialGroup: 'Material group name',        // blank -> "Uncategorized"
  division: 'Division',
  distChannel: 'Distribution Channel',
  plant: 'Delivery Plant',
  qty: 'QTY',
  uom: 'UOM',
  rateInr: 'Rate in INR (Rate X Exchange Rate)',
  taxableAfterDiscount: 'Taxable Value After Discount in INR',
  discountAmount: 'Discount Amount',
  invoiceAmountInr: 'Invoice Amount In INR',
};

const SHEET_NAME = 'SAPUI5 Export (2)';        // falls back to first sheet if missing

/** Unit conversion: UOM -> tonnes (MT) / kilolitres (KL). Add more UOMs here. */
const UOM_TO_MT = { KG: 1 / 1000 };
const UOM_TO_KL = { L: 1 / 1000 };

let cache = null;

const IST_MS = 5.5 * 3600 * 1000;
/** Excel date -> integer "day number" (days since 1970, India time). */
function toDay(v) {
  if (v === '' || v == null) return null;
  let ms;
  if (v instanceof Date) ms = v.getTime();
  else if (typeof v === 'number') ms = Math.round((v - 25569) * 86400000); // Excel serial
  else { ms = Date.parse(v); if (isNaN(ms)) return null; }
  return Math.floor((ms + IST_MS) / 86400000);
}
const dayToISO = (d) => new Date(d * 86400000).toISOString().slice(0, 10);
const str = (v) => (v == null ? '' : String(v).trim());
const num = (v) => { const n = Number(v); return isNaN(n) ? 0 : n; };

function normalise(raw) {
  const C = COLUMN_MAP;
  const uom = str(raw[C.uom]).toUpperCase();
  const qty = num(raw[C.qty]);
  const invDay = toDay(raw[C.invDate]);
  return {
    salesPerson: str(raw[C.salesPerson]) || 'Unassigned',
    customerCode: str(raw[C.customerCode]),
    customerName: str(raw[C.customerName]),
    shipToName: str(raw[C.shipToName]),
    invDay, invDate: invDay == null ? '' : dayToISO(invDay),
    orderDay: toDay(raw[C.orderDate]),
    billingType: str(raw[C.billingType]),
    billingDesc: str(raw[C.billingDesc]),
    cancelled: num(raw[C.cancelled]),
    billNo: str(raw[C.billNo]),
    invNo: str(raw[C.invNo]),
    materialCode: str(raw[C.materialCode]),
    materialDesc: str(raw[C.materialDesc]),
    materialGroup: str(raw[C.materialGroup]) || 'Uncategorized',
    division: str(raw[C.division]),
    distChannel: str(raw[C.distChannel]),
    plant: str(raw[C.plant]),
    qty, uom,
    mt: UOM_TO_MT[uom] ? qty * UOM_TO_MT[uom] : 0,
    kl: UOM_TO_KL[uom] ? qty * UOM_TO_KL[uom] : 0,
    rateInr: num(raw[C.rateInr]),
    taxable: num(raw[C.taxableAfterDiscount]),
    discount: num(raw[C.discountAmount]),
    amount: num(raw[C.invoiceAmountInr]),
  };
}

/** Parse a workbook (Buffer). Throws a readable error if required columns are missing. */
function parseBuffer(buf) {
  const wb = XLSX.read(buf, { type: 'buffer', cellDates: true });
  const ws = wb.Sheets[SHEET_NAME] || wb.Sheets[wb.SheetNames[0]];
  if (!ws) throw new Error('Workbook has no sheets');
  const raw = XLSX.utils.sheet_to_json(ws, { defval: '' });
  if (!raw.length) throw new Error('Sheet is empty');
  const missing = Object.values(COLUMN_MAP).filter((h) => !(h in raw[0]));
  const critical = [COLUMN_MAP.customerCode, COLUMN_MAP.invDate, COLUMN_MAP.invoiceAmountInr];
  if (missing.some((m) => critical.includes(m))) throw new Error('Missing required columns: ' + missing.join(', '));
  const rows = raw.map(normalise).filter((r) => r.customerCode && r.invDay != null);
  return { rows, missing };
}

function build(buf) {
  const { rows, missing } = parseBuffer(buf);
  let min = Infinity, max = -Infinity;
  for (const r of rows) { if (r.invDay < min) min = r.invDay; if (r.invDay > max) max = r.invDay; }
  return { rows, missingColumns: missing, minDay: min, maxDay: max, loadedAt: new Date().toISOString() };
}

let version = null;
/** Call once per request: re-downloads/re-parses only if the stored workbook changed. */
async function refresh() {
  const r = await storage.read('billing', version);
  if (r.unchanged && cache) return cache;
  if (!r.data) throw new Error('data/BillingLines.xlsx not found');
  cache = build(r.data); version = r.version;
  return cache;
}
/** Replace the workbook (already validated by the caller). */
async function replace(buf) {
  await storage.write('billing', buf, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  cache = null; version = null;
  return refresh();
}
function getData() { if (!cache) throw new Error('Data not loaded'); return cache; }
const getRows = () => getData().rows;
const dataVersion = () => version;
const clearCache = () => { cache = null; version = null; };

module.exports = { COLUMN_MAP, getRows, getData, refresh, replace, clearCache, dataVersion, parseBuffer, dayToISO };
