// Turns a report ({ title, columns, rows, summary, ... }) into CSV, Excel or PDF.
const ExcelJS = require('exceljs');
const PDFDocument = require('pdfkit');

const asText = (value, type) => {
  if (value === null || value === undefined || value === '') return '';
  if (type === 'date') { const d = new Date(value); return Number.isNaN(+d) ? '' : d.toISOString().slice(0, 10); }
  if (type === 'money') return `INR ${Math.round(Number(value)).toLocaleString('en-IN')}`;
  if (type === 'percent') return `${value}%`;
  if (type === 'number') return Number(value).toLocaleString('en-IN');
  return String(value);
};

const csvCell = (v) => {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // stops spreadsheet formula injection
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

const toCsv = (report) => {
  const head = report.columns.map((c) => csvCell(c.label)).join(',');
  const lines = report.rows.map((r) => report.columns.map((c) => csvCell(asText(r[c.key], c.type))).join(','));
  return `﻿${[head, ...lines].join('\r\n')}\r\n`;
};

const toXlsx = async (report) => {
  const wb = new ExcelJS.Workbook();
  wb.creator = report.incubator || 'Incubator';
  const ws = wb.addWorksheet(String(report.title).replace(/[\\/?*[\]:]/g, ' ').slice(0, 31) || 'Report');
  ws.addRow([report.title]).font = { bold: true, size: 14 };
  ws.addRow([[report.incubator, report.filters, `Generated ${new Date(report.generatedAt).toISOString().slice(0, 10)}`].filter(Boolean).join(' · ')]);
  if (report.headerNote) ws.addRow([report.headerNote]);
  ws.addRow([]);
  const header = ws.addRow(report.columns.map((c) => c.label));
  header.font = { bold: true };
  header.eachCell((cell) => { cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE9EEF8' } }; cell.border = { bottom: { style: 'thin' } }; });
  report.rows.forEach((r) => {
    const row = ws.addRow(report.columns.map((c) => {
      const v = r[c.key];
      if (v === null || v === undefined || v === '') return null;
      if (c.type === 'date') return new Date(v);
      if (['money', 'number', 'percent'].includes(c.type)) return Number(v);
      return String(v);
    }));
    report.columns.forEach((c, i) => {
      const cell = row.getCell(i + 1);
      if (c.type === 'money') cell.numFmt = '#,##0';
      if (c.type === 'date') cell.numFmt = 'yyyy-mm-dd';
      if (c.type === 'percent') cell.numFmt = '0"%"';
    });
  });
  report.summary?.forEach((s) => { ws.addRow([]); ws.addRow([s.label, s.value]).font = { bold: true }; });
  if (report.footerNote) { ws.addRow([]); ws.addRow([report.footerNote]); }
  ws.columns.forEach((column, i) => {
    const longest = Math.max(report.columns[i]?.label.length || 8, ...report.rows.slice(0, 200).map((r) => asText(r[report.columns[i]?.key], report.columns[i]?.type).length));
    column.width = Math.min(48, Math.max(10, longest + 2));
  });
  return wb.xlsx.writeBuffer();
};

// Plain formal PDF: black text on white, ruled table, landscape when there are many columns
const toPdf = (report) => new Promise((resolve, reject) => {
  const wide = report.columns.length > 5;
  const doc = new PDFDocument({ size: 'A4', layout: wide ? 'landscape' : 'portrait', margin: 40, bufferPages: true });
  const chunks = [];
  doc.on('data', (c) => chunks.push(c));
  doc.on('end', () => resolve(Buffer.concat(chunks)));
  doc.on('error', reject);

  const left = doc.page.margins.left;
  const width = doc.page.width - left - doc.page.margins.right;
  doc.font('Helvetica-Bold').fontSize(15).text(report.title, left, doc.y, { width });
  doc.font('Helvetica').fontSize(9).fillColor('#444').text([report.agency, report.incubator, report.filters, `Generated ${new Date(report.generatedAt).toISOString().slice(0, 10)}`].filter(Boolean).join('  |  '), { width });
  if (report.headerNote) doc.moveDown(0.5).fillColor('#000').fontSize(9.5).text(report.headerNote, { width });
  doc.moveDown(0.8).fillColor('#000');

  const widths = (() => {
    const weights = report.columns.map((c) => (['text'].includes(c.type) ? 2 : 1));
    const total = weights.reduce((a, b) => a + b, 0);
    return weights.map((w) => (w / total) * width);
  })();
  const fontSize = report.columns.length > 8 ? 7 : 8.5;
  const drawRow = (cells, bold) => {
    doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(fontSize);
    const heights = cells.map((t, i) => doc.heightOfString(t, { width: widths[i] - 6 }));
    const rowHeight = Math.max(...heights, fontSize) + 6;
    if (doc.y + rowHeight > doc.page.height - doc.page.margins.bottom - 20) { doc.addPage(); }
    const y = doc.y;
    let x = left;
    cells.forEach((t, i) => {
      const numeric = ['money', 'number', 'percent'].includes(report.columns[i].type) && !bold;
      doc.text(t, x + 3, y + 3, { width: widths[i] - 6, align: numeric ? 'right' : 'left' });
      x += widths[i];
    });
    doc.moveTo(left, y + rowHeight).lineTo(left + width, y + rowHeight).lineWidth(bold ? 1 : 0.3).strokeColor('#000').stroke();
    doc.y = y + rowHeight;
  };
  drawRow(report.columns.map((c) => c.label), true);
  if (!report.rows.length) doc.font('Helvetica-Oblique').fontSize(9).text('No records for the selected filters.', left, doc.y + 6);
  report.rows.forEach((r) => drawRow(report.columns.map((c) => asText(r[c.key], c.type)), false));
  report.summary?.forEach((s) => { doc.moveDown(0.6).font('Helvetica-Bold').fontSize(9.5).text(`${s.label}: ${s.value}`, left); });
  if (report.footerNote) doc.moveDown(1).font('Helvetica').fontSize(8.5).text(report.footerNote, left, doc.y, { width });

  const pages = doc.bufferedPageRange();
  for (let i = 0; i < pages.count; i += 1) {
    doc.switchToPage(i);
    doc.font('Helvetica').fontSize(8).fillColor('#555').text(`Page ${i + 1} of ${pages.count}`, left, doc.page.height - 28, { width, align: 'right', lineBreak: false });
  }
  doc.end();
});

const fileName = (report, ext) => `${String(report.title).replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'report'}.${ext}`;

module.exports = { toCsv, toXlsx, toPdf, fileName, asText };
