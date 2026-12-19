import fs from 'node:fs';
import path from 'node:path';

export interface ExtractedPage {
  pageNumber: number;
  text: string;
}

export interface DocumentTextExtractionResult {
  fullText: string;
  pages: ExtractedPage[];
  pageCount: number;
  needsOcr: boolean;
  extractionMethod: 'pdf_text' | 'plain_text' | 'image_requires_ocr' | 'pdf_requires_ocr';
}

/**
 * Extracts text per page from PDFs using pdfjs-dist legacy build (Node-safe).
 * If extracted text is empty or very sparse (scanned PDF), sets needsOcr = true
 * so Gemini multimodal OCR can process the original PDF directly.
 */
export async function extractTextFromFile(
  filePath: string,
  mimeType: string
): Promise<DocumentTextExtractionResult> {
  const ext = path.extname(filePath).toLowerCase();

  // Image files always need OCR via Gemini multimodal
  if (mimeType.startsWith('image/') || ['.png', '.jpg', '.jpeg', '.webp'].includes(ext)) {
    return {
      fullText: '',
      pages: [],
      pageCount: 1,
      needsOcr: true,
      extractionMethod: 'image_requires_ocr',
    };
  }

  // Plain text / markdown / JSON uploads
  if (mimeType.startsWith('text/') || ['.txt', '.md', '.csv'].includes(ext)) {
    const raw = fs.readFileSync(filePath, 'utf-8').trim();
    return {
      fullText: raw,
      pages: [{ pageNumber: 1, text: raw }],
      pageCount: 1,
      needsOcr: raw.length === 0,
      extractionMethod: 'plain_text',
    };
  }

  // PDF files via pdfjs-dist legacy ESM build
  if (mimeType === 'application/pdf' || ext === '.pdf') {
    try {
      // Minimal globals required by pdfjs-dist v5 in headless Node/Vercel serverless environments
      const g = globalThis as Record<string, unknown>;
      if (typeof g.DOMMatrix === 'undefined') {
        g.DOMMatrix = class DOMMatrix {
          a = 1; b = 0; c = 0; d = 1; e = 0; f = 0;
          constructor(_init?: unknown) {}
          multiplySelf() { return this; }
          preMultiplySelf() { return this; }
          translate() { return this; }
          scale() { return this; }
          rotate() { return this; }
          invertSelf() { return this; }
          transformPoint(p?: { x?: number; y?: number }) { return { x: p?.x ?? 0, y: p?.y ?? 0, z: 0, w: 1 }; }
        };
      }
      if (typeof g.Path2D === 'undefined') {
        g.Path2D = class Path2D { addPath() {} };
      }
      if (typeof g.ImageData === 'undefined') {
        g.ImageData = class ImageData {
          data: Uint8ClampedArray;
          width: number;
          height: number;
          constructor(w: number, h: number) {
            this.width = w;
            this.height = h;
            this.data = new Uint8ClampedArray(w * h * 4);
          }
        };
      }

      const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
      const data = new Uint8Array(fs.readFileSync(filePath));
      const loadingTask = pdfjs.getDocument({
        data,
        useSystemFonts: true,
        disableFontFace: true,
        verbosity: 0,
      });
      const pdfDoc = await loadingTask.promise;
      const pages: ExtractedPage[] = [];

      for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum++) {
        const page = await pdfDoc.getPage(pageNum);
        const textContent = await page.getTextContent();
        const lines: string[] = [];
        let lastY: number | null = null;
        let currentLine = '';

        for (const item of textContent.items) {
          if (!('str' in item)) continue;
          const textItem = item as { str: string; transform?: number[]; hasEOL?: boolean };
          const y = textItem.transform ? Math.round(textItem.transform[5]) : null;
          if (lastY !== null && y !== null && Math.abs(y - lastY) > 4) {
            if (currentLine.trim()) lines.push(currentLine.trim());
            currentLine = textItem.str;
          } else {
            currentLine += (currentLine && textItem.str && !currentLine.endsWith(' ') ? ' ' : '') + textItem.str;
          }
          lastY = y;
          if (textItem.hasEOL && currentLine.trim()) {
            lines.push(currentLine.trim());
            currentLine = '';
            lastY = null;
          }
        }
        if (currentLine.trim()) lines.push(currentLine.trim());

        pages.push({
          pageNumber: pageNum,
          text: lines.join('\n').trim(),
        });
      }

      const fullText = pages
        .map((p) => `--- PAGE ${p.pageNumber} ---\n${p.text}`)
        .join('\n\n')
        .trim();

      const totalAlnum = fullText.replace(/[^a-zA-Z0-9]/g, '').length;
      const avgCharsPerPage = pdfDoc.numPages > 0 ? totalAlnum / pdfDoc.numPages : 0;
      const needsOcr = avgCharsPerPage < 40;

      return {
        fullText,
        pages,
        pageCount: pdfDoc.numPages,
        needsOcr,
        extractionMethod: needsOcr ? 'pdf_requires_ocr' : 'pdf_text',
      };
    } catch {
      // Serverless fallback: let Gemini multimodal OCR read the PDF directly
      return {
        fullText: '',
        pages: [],
        pageCount: 1,
        needsOcr: true,
        extractionMethod: 'pdf_requires_ocr',
      };
    }
  }

  // Fallback: attempt UTF-8 read
  const fallback = fs.readFileSync(filePath, 'utf-8').trim();
  return {
    fullText: fallback,
    pages: [{ pageNumber: 1, text: fallback }],
    pageCount: 1,
    needsOcr: fallback.length === 0,
    extractionMethod: 'plain_text',
  };
}
