import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CSV_TEMPLATES,
  escapeCsvCell,
  parseHoldingsCsv,
  parseHistoricalPricesCsv,
  parseInflationCsv,
} from './csvImport';

test('Built-in CSV_TEMPLATES parse with zero errors across all 3 schemas', () => {
  const h = parseHoldingsCsv(CSV_TEMPLATES.holdings);
  assert.equal(h.errors.length, 0);
  assert.equal(h.rows.length, 2);
  assert.equal(h.rows[0].priceSource, 'CSV Import');

  const p = parseHistoricalPricesCsv(CSV_TEMPLATES.prices);
  assert.equal(p.errors.length, 0);
  assert.equal(p.rows.length, 4);

  const inf = parseInflationCsv(CSV_TEMPLATES.inflation);
  assert.equal(inf.errors.length, 0);
  assert.equal(inf.rows.length, 3);
});

test('parseHoldingsCsv enforces non-future dates, skips duplicates, and handles TSV input', () => {
  const tsv = [
    'name\ttype\tsymbol\tquantity\tpurchasePrice\tcurrentPrice\tpurchaseDate',
    'Reliance\tStocks\tRELIANCE.BSE\t10\t1200\t1400\t2024-05-01',
    'Reliance\tStocks\tRELIANCE.BSE\t10\t1200\t1400\t2024-05-01',
    'Gold Coins\tGold\t\t5\t6000\t7200\t2024-01-10',
    'Future Asset\tStocks\tFUT.BSE\t1\t100\t100\t2099-01-01',
  ].join('\n');

  const res = parseHoldingsCsv(tsv);
  assert.equal(res.rows.length, 2);
  assert.equal(res.duplicatesSkipped, 1);
  assert.equal(res.errors.length, 1);
  assert.match(res.errors[0], /non-future/i);
  assert.ok(res.warnings.some((w) => w.includes('Duplicate holding skipped')));
  assert.ok(res.warnings.some((w) => w.includes('No ticker/ISIN symbol')));
});

test('parseHistoricalPricesCsv rejects bad dates/currencies and flags >3 sigma return outliers', () => {
  // Build deterministic series where 14 calm moves (~0% variance except tiny drift) precede one massive jump
  const calmRows = Array.from({ length: 15 }, (_, idx) => {
    const day = String(idx + 1).padStart(2, '0');
    const price = 100 + (idx % 2 === 0 ? 0.1 : -0.1);
    return `TEST.BSE,2025-01-${day},${price.toFixed(2)},INR,NSE`;
  });
  const csv = [
    'symbol,date,closePrice,currency,source',
    ...calmRows,
    'TEST.BSE,2025-01-16,450.00,INR,NSE', // Extreme jump triggers >3 sigma check
    'TEST.BSE,2025-01-16,450.00,INR,NSE', // Duplicate
    'TEST.BSE,2025-01-17,450.00,EUR,XETRA', // Unsupported currency skipped
    'TEST.BSE,18-01-2025,450.00,INR,NSE', // Invalid ISO date
  ].join('\n');

  const res = parseHistoricalPricesCsv(csv);
  assert.equal(res.rows.length, 16);
  assert.equal(res.duplicatesSkipped, 1);
  assert.ok(res.outliersFlagged >= 1, `Expected >=1 outlier flagged, got ${res.outliersFlagged}`);
  assert.ok(res.warnings.some((w) => w.includes('exceeds 3σ threshold')));
  assert.ok(res.warnings.some((w) => w.includes('outside INR/USD')));
  assert.equal(res.errors.length, 1);
});

test('parseInflationCsv validates percentage bounds and deduplicates categories', () => {
  const csv = [
    'category,yoyRatePct,source,observationDate',
    'Food,7.2,MoSPI,2026-11-30',
    'food,8.0,MoSPI,2026-11-30',
    'BadRange,350,Fake,2026-11-30',
  ].join('\n');

  const res = parseInflationCsv(csv);
  assert.equal(res.rows.length, 1);
  assert.equal(res.duplicatesSkipped, 1);
  assert.equal(res.errors.length, 1);
  assert.match(res.errors[0], /between -50% and 200%/);
});

test('escapeCsvCell neutralizes spreadsheet formula injection and doubles quotes', () => {
  assert.equal(escapeCsvCell('=CMD("calc")'), `"'=CMD(""calc"")"`);
  assert.equal(escapeCsvCell('+100'), `"'+100"`);
  assert.equal(escapeCsvCell('-20'), `"'-20"`);
  assert.equal(escapeCsvCell('@SUM(A1)'), `"'@SUM(A1)"`);
  assert.equal(escapeCsvCell('Nifty "Direct" Plan'), `"Nifty ""Direct"" Plan"`);
  assert.equal(escapeCsvCell(null), '""');
});
