import { UnprocessableEntityException, UnsupportedMediaTypeException } from '@nestjs/common';
import { PDFParse } from 'pdf-parse';

const PDF_MIME_TYPE = 'application/pdf';
const PDF_MAGIC = '%PDF-';
/** pdf-parse appends "-- 1 of 2 --" after every page. */
const PAGE_MARKER = /^-- \d+ of \d+ --$/gm;

/** Only the fields of a multer upload this module reads. */
export interface UploadedCv {
  buffer: Buffer;
  mimetype: string;
}

/** Collapses runs of spaces and blank lines left by the PDF layout. */
export function normalizeCvText(text: string): string {
  return text
    .replace(PAGE_MARKER, '')
    .replace(/[^\S\n]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Reads the text layer of a PDF CV, in memory only (spec §8.1: the CV is never stored).
 * Rejects files that are not PDFs (415) and PDFs without extractable text, such as scans (422).
 */
export async function extractPdfText(file: UploadedCv): Promise<string> {
  const looksLikePdf = file.buffer.subarray(0, PDF_MAGIC.length).toString('latin1') === PDF_MAGIC;
  if (file.mimetype !== PDF_MIME_TYPE || !looksLikePdf) {
    throw new UnsupportedMediaTypeException('The CV file must be a PDF.');
  }

  const parser = new PDFParse({ data: new Uint8Array(file.buffer) });
  let text: string;
  try {
    text = normalizeCvText((await parser.getText()).text);
  } catch {
    throw new UnprocessableEntityException('The PDF could not be read. Try exporting it again.');
  } finally {
    await parser.destroy();
  }
  if (!text) {
    throw new UnprocessableEntityException(
      'The PDF has no selectable text (it may be a scanned image). Paste the CV as text instead.',
    );
  }
  return text;
}
