// Builds tiny PDFs for tests, so no binary fixture is committed and no PDF library is needed.
// Only used by tests.

export type TextRun = { text: string; size: number; x: number; y: number };

const escapePdf = (text: string) => text.replace(/[\\()]/g, (c) => `\\${c}`);

/** One page per entry. A page with no runs has no text layer (like a scanned page). */
export function makePdf(pages: TextRun[][], options: { height?: number } = {}): Buffer {
  const height = options.height ?? 792;
  const objects: string[] = [];
  // 1 = catalog, 2 = pages, 3 = font, then a page object and a content object per page.
  const pageIds = pages.map((_, i) => 4 + i * 2);
  objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  objects[2] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pages.length} >>`;
  objects[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
  pages.forEach((runs, i) => {
    const pageId = 4 + i * 2;
    const contentId = pageId + 1;
    const stream =
      runs.length === 0
        ? '0.8 g 100 100 200 200 re f'
        : runs.map((r) => `BT /F1 ${r.size} Tf ${r.x} ${r.y} Td (${escapePdf(r.text)}) Tj ET`).join('\n');
    objects[pageId] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 ${height}] /Resources << /Font << /F1 3 0 R >> >> /Contents ${contentId} 0 R >>`;
    objects[contentId] = `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`;
  });

  let out = '%PDF-1.4\n';
  const offsets: number[] = [];
  for (let id = 1; id < objects.length; id++) {
    offsets[id] = Buffer.byteLength(out);
    out += `${id} 0 obj\n${objects[id]}\nendobj\n`;
  }
  const xref = Buffer.byteLength(out);
  out += `xref\n0 ${objects.length}\n0000000000 65535 f \n`;
  for (let id = 1; id < objects.length; id++) out += `${String(offsets[id]).padStart(10, '0')} 00000 n \n`;
  out += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

/** A policy-like document: a title, two numbered chapters, a bullet list, a footer page number. */
export function samplePolicyPdf(): Buffer {
  const body = 11;
  const line = (text: string, y: number, size = body, x = 72): TextRun => ({ text, size, x, y });
  return makePdf([
    [
      line('Acme Training Policy', 720, 26),
      line('1. Purpose', 670, 16),
      line('This policy explains how trainees', 640),
      line('are expected to work during the programme.', 627),
      line('Attendance', 590, 13),
      line('Trainees must attend every session.', 565),
      line('Notify your PM in advance if you cannot.', 552),
      line('Page 1', 30, 9, 280),
    ],
    [
      line('2. Conduct', 720, 16),
      line('Everyone must:', 690),
      line('- respect colleagues', 670),
      line('- keep company data private', 657),
      line('- report problems early', 644),
      line('Breaking these rules may end the placement.', 610),
      line('Page 2', 30, 9, 280),
    ],
    [line('3. Contact', 720, 16), line('Ask your PM if anything is unclear.', 690), line('Page 3', 30, 9, 280)],
  ]);
}
