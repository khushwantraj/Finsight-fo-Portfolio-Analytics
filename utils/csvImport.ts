import type { ImportedInflationRate, Investment, SupportedCurrency, VerifiedPricePoint } from '../types';

export interface CsvImportResult<T> {
  rows: T[];
  warnings: string[];
  errors: string[];
  duplicatesSkipped: number;
  outliersFlagged: number;
}

function splitDelimitedLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function parseDelimitedText(rawText: string): { headers: string[]; records: string[][] } {
  const lines = rawText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length < 2) {
    return { headers: [], records: [] };
  }

  const firstLine = lines[0];
  const delimiter = firstLine.includes('\t') && !firstLine.includes(',') ? '\t' : ',';
  const headers = splitDelimitedLine(firstLine, delimiter).map((h) =>
    h.toLowerCase().replace(/[^a-z0-9_]/g, '')
  );
  const records = lines.slice(1).map((line) => splitDelimitedLine(line, delimiter));
  return { headers, records };
}

function isValidIsoDate(val: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(val)) return false;
  const d = new Date(val);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(val);
}

export function parseHoldingsCsv(rawText: string): CsvImportResult<Omit<Investment, 'id'>> {
  const { headers, records } = parseDelimitedText(rawText);
  const rows: Omit<Investment, 'id'>[] = [];
  const warnings: string[] = [];
  const errors: string[] = [];
  let duplicatesSkipped = 0;

  if (headers.length === 0) {
    return {
      rows,
      warnings,
      errors: ['CSV must contain a header row and at least one data row.'],
      duplicatesSkipped: 0,
      outliersFlagged: 0,
    };
  }

  const colIndex = (candidates: string[]): number => {
    for (const c of candidates) {
      const idx = headers.indexOf(c);
      if (idx !== -1) return idx;
    }
    return -1;
  };

  const nameIdx = colIndex(['name', 'asset', 'assetname', 'holding']);
  const typeIdx = colIndex(['type', 'category', 'assetclass']);
  const symbolIdx = colIndex(['symbol', 'ticker', 'isin']);
  const qtyIdx = colIndex(['quantity', 'qty', 'units']);
  const buyIdx = colIndex(['purchaseprice', 'buyprice', 'avgcost', 'costprice']);
  const curIdx = colIndex(['currentprice', 'price', 'nav', 'latestprice']);
  const dateIdx = colIndex(['purchasedate', 'date', 'tradedate']);

  if (nameIdx === -1 || qtyIdx === -1 || buyIdx === -1 || curIdx === -1 || dateIdx === -1) {
    return {
      rows,
      warnings,
      errors: [
        'Missing required columns. Expected header columns: name, type, symbol, quantity, purchasePrice, currentPrice, purchaseDate',
      ],
      duplicatesSkipped: 0,
      outliersFlagged: 0,
    };
  }

  const seenKeys = new Set<string>();
  const todayIso = new Date().toISOString().split('T')[0];

  records.forEach((cols, i) => {
    const rowNum = i + 2;
    const name = (cols[nameIdx] || '').trim();
    const type = (typeIdx !== -1 ? cols[typeIdx] : 'Stocks')?.trim() || 'Stocks';
    const symbol = (symbolIdx !== -1 ? cols[symbolIdx] : '')?.trim().toUpperCase();
    const quantity = Number(cols[qtyIdx]);
    const purchasePrice = Number(cols[buyIdx]);
    const currentPrice = Number(cols[curIdx]);
    const purchaseDate = (cols[dateIdx] || '').trim();

    if (!name) {
      errors.push(`Row ${rowNum}: Missing asset name.`);
      return;
    }
    if (!Number.isFinite(quantity) || quantity <= 0) {
      errors.push(`Row ${rowNum} (${name}): Quantity must be a positive number.`);
      return;
    }
    if (!Number.isFinite(purchasePrice) || purchasePrice < 0) {
      errors.push(`Row ${rowNum} (${name}): Purchase price cannot be negative.`);
      return;
    }
    if (!Number.isFinite(currentPrice) || currentPrice <= 0) {
      errors.push(`Row ${rowNum} (${name}): Current price must be positive.`);
      return;
    }
    if (!isValidIsoDate(purchaseDate) || purchaseDate > todayIso) {
      errors.push(`Row ${rowNum} (${name}): Purchase date "${purchaseDate}" must be a non-future YYYY-MM-DD date.`);
      return;
    }

    const dedupeKey = `${name.toLowerCase()}|${symbol || ''}|${purchaseDate}`;
    if (seenKeys.has(dedupeKey)) {
      duplicatesSkipped++;
      warnings.push(`Row ${rowNum}: Duplicate holding skipped (${name} on ${purchaseDate}).`);
      return;
    }
    seenKeys.add(dedupeKey);

    if (!symbol) {
      warnings.push(`Row ${rowNum} (${name}): No ticker/ISIN symbol supplied; automated quote refresh and historical price series matching will be unavailable.`);
    }

    rows.push({
      name,
      type,
      ...(symbol ? { symbol } : {}),
      quantity,
      purchasePrice,
      currentPrice,
      purchaseDate,
      priceSource: 'CSV Import',
      lastRefreshed: new Date().toISOString(),
    });
  });

  return { rows, warnings, errors, duplicatesSkipped, outliersFlagged: 0 };
}

export function parseHistoricalPricesCsv(rawText: string): CsvImportResult<VerifiedPricePoint> {
  const { headers, records } = parseDelimitedText(rawText);
  const rows: VerifiedPricePoint[] = [];
  const warnings: string[] = [];
  const errors: string[] = [];
  let duplicatesSkipped = 0;
  let outliersFlagged = 0;

  if (headers.length === 0) {
    return {
      rows,
      warnings,
      errors: ['CSV must contain a header row and at least one observation row.'],
      duplicatesSkipped: 0,
      outliersFlagged: 0,
    };
  }

  const colIndex = (candidates: string[]): number => {
    for (const c of candidates) {
      const idx = headers.indexOf(c);
      if (idx !== -1) return idx;
    }
    return -1;
  };

  const symIdx = colIndex(['symbol', 'ticker', 'isin']);
  const dateIdx = colIndex(['date', 'observationdate', 'navdate']);
  const priceIdx = colIndex(['closeprice', 'price', 'nav', 'close', 'value']);
  const currIdx = colIndex(['currency', 'ccy']);
  const srcIdx = colIndex(['source', 'provider']);

  if (symIdx === -1 || dateIdx === -1 || priceIdx === -1) {
    return {
      rows,
      warnings,
      errors: ['Missing required columns. Expected header columns: symbol, date, closePrice, currency, source'],
      duplicatesSkipped: 0,
      outliersFlagged: 0,
    };
  }

  const seen = new Set<string>();
  const nowIso = new Date().toISOString();

  records.forEach((cols, i) => {
    const rowNum = i + 2;
    const symbol = (cols[symIdx] || '').trim().toUpperCase();
    const date = (cols[dateIdx] || '').trim();
    const closePrice = Number(cols[priceIdx]);
    const rawCurr = (currIdx !== -1 ? cols[currIdx] : 'INR')?.trim().toUpperCase() || 'INR';
    const source = (srcIdx !== -1 ? cols[srcIdx] : 'User CSV Import')?.trim() || 'User CSV Import';

    if (!symbol) {
      errors.push(`Row ${rowNum}: Missing symbol/ISIN.`);
      return;
    }
    if (!isValidIsoDate(date)) {
      errors.push(`Row ${rowNum} (${symbol}): Invalid date "${date}" (expected YYYY-MM-DD).`);
      return;
    }
    if (!Number.isFinite(closePrice) || closePrice <= 0) {
      errors.push(`Row ${rowNum} (${symbol} ${date}): Close price/NAV must be positive.`);
      return;
    }
    if (rawCurr !== 'INR' && rawCurr !== 'USD') {
      warnings.push(`Row ${rowNum} (${symbol}): Currency "${rawCurr}" is outside INR/USD base support; skipped to prevent currency mismatch.`);
      return;
    }

    const key = `${symbol}|${date}`;
    if (seen.has(key)) {
      duplicatesSkipped++;
      warnings.push(`Row ${rowNum}: Duplicate price observation skipped (${symbol} on ${date}).`);
      return;
    }
    seen.add(key);

    rows.push({
      symbol,
      date,
      closePrice,
      currency: rawCurr as SupportedCurrency,
      source,
      importedAt: nowIso,
    });
  });

  // Check for >3 sigma periodic return outliers per symbol
  const bySym = new Map<string, VerifiedPricePoint[]>();
  for (const r of rows) {
    const list = bySym.get(r.symbol) || [];
    list.push(r);
    bySym.set(r.symbol, list);
  }

  for (const [sym, pts] of bySym.entries()) {
    pts.sort((a, b) => a.date.localeCompare(b.date));
    if (pts.length >= 4) {
      const returns: number[] = [];
      for (let i = 1; i < pts.length; i++) {
        returns.push((pts[i].closePrice - pts[i - 1].closePrice) / pts[i - 1].closePrice);
      }
      const mean = returns.reduce((a, b) => a + b, 0) / returns.length;
      const variance = returns.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / returns.length;
      const std = Math.sqrt(variance);
      if (std > 0) {
        returns.forEach((ret, idx) => {
          if (Math.abs(ret - mean) > 3 * std) {
            outliersFlagged++;
            warnings.push(
              `Outlier check (${sym} on ${pts[idx + 1].date}): ${(ret * 100).toFixed(1)}% period move exceeds 3σ threshold.`
            );
          }
        });
      }
    }
  }

  return { rows, warnings, errors, duplicatesSkipped, outliersFlagged };
}

export function parseInflationCsv(rawText: string): CsvImportResult<ImportedInflationRate> {
  const { headers, records } = parseDelimitedText(rawText);
  const rows: ImportedInflationRate[] = [];
  const warnings: string[] = [];
  const errors: string[] = [];
  let duplicatesSkipped = 0;

  if (headers.length === 0) {
    return {
      rows,
      warnings,
      errors: ['CSV must contain a header row and at least one category inflation row.'],
      duplicatesSkipped: 0,
      outliersFlagged: 0,
    };
  }

  const colIndex = (candidates: string[]): number => {
    for (const c of candidates) {
      const idx = headers.indexOf(c);
      if (idx !== -1) return idx;
    }
    return -1;
  };

  const catIdx = colIndex(['category', 'expensecategory']);
  const rateIdx = colIndex(['yoyratepct', 'rate', 'inflation', 'yoy']);
  const srcIdx = colIndex(['source', 'provider']);
  const dateIdx = colIndex(['observationdate', 'date']);

  if (catIdx === -1 || rateIdx === -1) {
    return {
      rows,
      warnings,
      errors: ['Missing required columns. Expected header columns: category, yoyRatePct, source, observationDate'],
      duplicatesSkipped: 0,
      outliersFlagged: 0,
    };
  }

  const seen = new Set<string>();
  const todayIso = new Date().toISOString().split('T')[0];

  records.forEach((cols, i) => {
    const rowNum = i + 2;
    const category = (cols[catIdx] || '').trim();
    const yoyRatePct = Number(cols[rateIdx]);
    const source = (srcIdx !== -1 ? cols[srcIdx] : 'User CSV Import')?.trim() || 'User CSV Import';
    const observationDate = (dateIdx !== -1 ? cols[dateIdx] : todayIso)?.trim() || todayIso;

    if (!category) {
      errors.push(`Row ${rowNum}: Missing category name.`);
      return;
    }
    if (!Number.isFinite(yoyRatePct) || yoyRatePct < -50 || yoyRatePct > 200) {
      errors.push(`Row ${rowNum} (${category}): Inflation rate must be between -50% and 200%.`);
      return;
    }
    if (!isValidIsoDate(observationDate)) {
      warnings.push(`Row ${rowNum} (${category}): Invalid observationDate "${observationDate}"; using ${todayIso}.`);
    }

    const key = category.toLowerCase();
    if (seen.has(key)) {
      duplicatesSkipped++;
      warnings.push(`Row ${rowNum}: Duplicate category "${category}" skipped.`);
      return;
    }
    seen.add(key);

    rows.push({
      category,
      yoyRatePct,
      source,
      observationDate: isValidIsoDate(observationDate) ? observationDate : todayIso,
    });
  });

  return { rows, warnings, errors, duplicatesSkipped, outliersFlagged: 0 };
}

export const CSV_TEMPLATES = {
  holdings:
    'name,type,symbol,quantity,purchasePrice,currentPrice,purchaseDate\nNifty 50 Index ETF,Mutual Funds,NIFTYBEES.BSE,100,220.50,265.10,2024-03-15\nHDFC Bank,Stocks,HDFCBANK.BSE,25,1480.00,1725.00,2024-06-10\n',
  prices:
    'symbol,date,closePrice,currency,source\nNIFTYBEES.BSE,2025-01-15,248.10,INR,NSE Historical CSV\nNIFTYBEES.BSE,2025-06-15,259.40,INR,NSE Historical CSV\nNIFTYBEES.BSE,2026-01-15,262.80,INR,NSE Historical CSV\nNIFTYBEES.BSE,2026-12-15,265.10,INR,NSE Historical CSV\n',
  inflation:
    'category,yoyRatePct,source,observationDate\nHousing,4.9,MoSPI CPI Urban,2026-11-30\nFood,6.4,MoSPI CPI Urban,2026-11-30\nTransportation,3.2,MoSPI CPI Urban,2026-11-30\n',
};

/**
 * Escapes a single CSV cell safely: neutralizes Excel/Sheets formula injection
 * prefixes (=, +, -, @, tab, CR) and doubles embedded quotes.
 */
export function escapeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}
