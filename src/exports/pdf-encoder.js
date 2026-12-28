const formatPdfNumber = (value) => Number(value.toFixed(3)).toString();

export function encodeJpegPagesPdf(pages) {
  const encoder = new TextEncoder();
  const chunks = [];
  const offsets = [];
  let byteLength = 0;
  const objectCount = 2 + pages.length * 3;
  const push = (chunk) => {
    const bytes = typeof chunk === "string" ? encoder.encode(chunk) : chunk;
    chunks.push(bytes);
    byteLength += bytes.length;
  };
  const writeObject = (number, writer) => {
    offsets[number] = byteLength;
    push(`${number} 0 obj\n`);
    writer();
    push("\nendobj\n");
  };
  const pageObject = (index) => 3 + index * 3;
  push("%PDF-1.4\n%CabPhp labels\n");
  writeObject(1, () => push("<< /Type /Catalog /Pages 2 0 R >>"));
  writeObject(2, () => push(`<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, index) => `${pageObject(index)} 0 R`).join(" ")}] >>`));
  pages.forEach((page, index) => {
    const pageNo = pageObject(index);
    const contentNo = pageNo + 1;
    const imageNo = pageNo + 2;
    const width = formatPdfNumber(page.widthPt);
    const height = formatPdfNumber(page.heightPt);
    const imageName = `Im${index + 1}`;
    const content = `q\n${width} 0 0 ${height} 0 0 cm\n/${imageName} Do\nQ\n`;
    writeObject(pageNo, () => push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Resources << /ProcSet [/PDF /ImageC] /XObject << /${imageName} ${imageNo} 0 R >> >> /Contents ${contentNo} 0 R >>`));
    writeObject(contentNo, () => push(`<< /Length ${encoder.encode(content).length} >>\nstream\n${content}endstream`));
    writeObject(imageNo, () => {
      push(`<< /Type /XObject /Subtype /Image /Width ${page.imageWidth} /Height ${page.imageHeight} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.imageBytes.length} >>\nstream\n`);
      push(page.imageBytes);
      push("\nendstream");
    });
  });
  const xrefOffset = byteLength;
  push(`xref\n0 ${objectCount + 1}\n0000000000 65535 f \n`);
  for (let number = 1; number <= objectCount; number += 1) push(`${String(offsets[number]).padStart(10, "0")} 00000 n \n`);
  push(`trailer\n<< /Size ${objectCount + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`);
  return new Blob(chunks, { type: "application/pdf" });
}
