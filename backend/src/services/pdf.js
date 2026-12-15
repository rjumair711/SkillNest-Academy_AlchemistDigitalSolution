/** Server-generated PDFs: fee receipts and completion certificates (with a QR code to the public verify page). */
import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import { config } from '../config.js';

const NAVY = '#171D35';
const PRIMARY = '#5546E8';
const MUTED = '#5F687D';
const LINE = '#E9EBF2';

const money = (n) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 }).format(Number(n));
const longDate = (d) => new Date(d).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });

function toBuffer(doc) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    doc.end();
  });
}

function logo(doc, x, y, dark = false) {
  doc.save();
  doc.roundedRect(x, y, 26, 26, 6).fill(PRIMARY);
  doc.fillColor('#fff').font('Helvetica-Bold').fontSize(14).text('S', x, y + 6, { width: 26, align: 'center' });
  doc.fillColor(dark ? '#fff' : NAVY).font('Helvetica-Bold').fontSize(16).text('SkillNest', x + 34, y + 5);
  doc.restore();
}

/**
 * @param {{ receiptNo, date, amount, method, reference, note?, studentName, studentCode, courseTitle, totalFee, paidToDate }} r
 */
export async function receiptPdf(r) {
  const doc = new PDFDocument({ size: 'A4', margin: 56, info: { Title: `Receipt ${r.receiptNo}`, Author: config.academyName } });
  const W = doc.page.width - 112;
  logo(doc, 56, 56);
  doc.font('Helvetica').fontSize(9).fillColor(MUTED).text(`${config.academyName}\nbilling@skillnest.io`, 56, 92);
  doc.font('Helvetica-Bold').fontSize(20).fillColor(NAVY).text('Fee Receipt', 56, 56, { width: W, align: 'right' });
  doc.font('Helvetica').fontSize(10).fillColor(MUTED).text(r.receiptNo, 56, 82, { width: W, align: 'right' }).text(longDate(r.date), { width: W, align: 'right' });
  doc.moveTo(56, 130).lineTo(56 + W, 130).strokeColor(LINE).stroke();

  const rows = [['Student', `${r.studentName} (${r.studentCode})`], ['Course', r.courseTitle ?? '—'], ['Payment method', r.method], ['Reference', r.reference || '—']];
  if (r.note) rows.push(['Note', r.note]);
  let y = 150;
  rows.forEach(([k, v], i) => {
    const x = 56 + (i % 2) * (W / 2);
    if (i % 2 === 0 && i) y += 44;
    doc.font('Helvetica').fontSize(9).fillColor(MUTED).text(k, x, y);
    doc.font('Helvetica-Bold').fontSize(11).fillColor(NAVY).text(v, x, y + 13, { width: W / 2 - 12 });
  });
  y += 70;
  doc.roundedRect(56, y, W, 132, 8).fill('#F7F8FC');
  const line = (label, value, yy, bold = false) => {
    doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(bold ? 13 : 10).fillColor(bold ? NAVY : MUTED).text(label, 72, yy);
    doc.fillColor(NAVY).text(value, 72, yy, { width: W - 32, align: 'right' });
  };
  line('Total fees', money(r.totalFee), y + 16);
  line('Paid to date', money(r.paidToDate), y + 36);
  line('Balance after this payment', money(Math.max(0, r.totalFee - r.paidToDate)), y + 56);
  doc.moveTo(72, y + 82).lineTo(40 + W, y + 82).strokeColor(LINE).stroke();
  line('Amount received', money(r.amount), y + 96, true);
  doc.font('Helvetica').fontSize(9).fillColor(MUTED).text('This receipt was generated electronically and is valid without a signature.', 56, y + 160);
  return toBuffer(doc);
}

/**
 * @param {{ id, studentName, courseTitle, durationWeeks, grade, issuedAt, instructorName, directorName, directorTitle }} c
 */
export async function certificatePdf(c) {
  const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 0, info: { Title: `Certificate ${c.id}`, Author: config.academyName } });
  const W = doc.page.width;
  const H = doc.page.height;
  doc.rect(0, 0, W, H).fill('#fff');
  doc.lineWidth(3).rect(28, 28, W - 56, H - 56).stroke(NAVY);
  doc.lineWidth(1).rect(38, 38, W - 76, H - 76).stroke('#AFA6F6');

  logo(doc, W / 2 - 55, 70);
  const center = (text, y, font, size, color) => doc.font(font).fontSize(size).fillColor(color).text(text, 60, y, { width: W - 120, align: 'center' });
  center('CERTIFICATE OF COMPLETION', 130, 'Helvetica-Bold', 26, NAVY);
  center('This certifies that', 180, 'Helvetica', 12, MUTED);
  center(c.studentName, 202, 'Helvetica-Bold', 34, PRIMARY);
  center(`has successfully completed the ${c.durationWeeks}-week program in`, 254, 'Helvetica', 12, MUTED);
  center(c.courseTitle, 274, 'Helvetica-Bold', 20, NAVY);
  center(`awarded with ${c.grade} on ${longDate(c.issuedAt)}`, 306, 'Helvetica', 12, MUTED);

  const sigY = H - 150;
  const sig = (name, role, x) => {
    doc.font('Helvetica-BoldOblique').fontSize(14).fillColor(NAVY).text(name ?? '', x, sigY, { width: 200, align: 'center' });
    doc.moveTo(x, sigY + 20).lineTo(x + 200, sigY + 20).strokeColor(NAVY).lineWidth(0.8).stroke();
    doc.font('Helvetica').fontSize(10).fillColor(MUTED).text(role, x, sigY + 26, { width: 200, align: 'center' });
  };
  sig(c.instructorName, 'Lead Instructor', 110);
  sig(c.directorName, c.directorTitle || 'Academy Director', W - 310);

  const verifyUrl = `${config.frontendUrl}/verify/${encodeURIComponent(c.id)}`;
  const qr = await QRCode.toBuffer(verifyUrl, { margin: 0, width: 220, color: { dark: NAVY, light: '#FFFFFF' } });
  doc.image(qr, W / 2 - 40, sigY - 30, { width: 80 });
  center(`Verification ID ${c.id}`, H - 78, 'Helvetica', 9, MUTED);
  doc.font('Helvetica').fontSize(8).fillColor(PRIMARY).text(verifyUrl, 60, H - 64, { width: W - 120, align: 'center', link: verifyUrl });
  return toBuffer(doc);
}
