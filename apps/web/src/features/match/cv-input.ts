import { CV_PDF_MAX_BYTES, CV_TEXT_MIN_LENGTH } from '@radar/shared';
import { ApiError } from '../../lib/api';

const PDF_MIME_TYPE = 'application/pdf';
const MAX_MB = CV_PDF_MAX_BYTES / (1024 * 1024);

const NOT_PDF = 'El archivo debe ser un PDF.';
const TOO_LARGE = `El PDF pesa más de ${MAX_MB} MB.`;
const TOO_SHORT = `Pega el CV completo: al menos ${CV_TEXT_MIN_LENGTH} caracteres.`;

export interface CvFileInfo {
  type: string;
  size: number;
}

/** Checks a chosen file before uploading it; returns the problem or null. */
export function validateCvFile(file: CvFileInfo): string | null {
  if (file.type !== PDF_MIME_TYPE) return NOT_PDF;
  if (file.size > CV_PDF_MAX_BYTES) return TOO_LARGE;
  return null;
}

/** Checks pasted CV text before sending it; returns the problem or null. */
export function validateCvText(text: string): string | null {
  return text.trim().length < CV_TEXT_MIN_LENGTH ? TOO_SHORT : null;
}

/** What went wrong with POST /match, told to the person who sent the CV. */
export function matchErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) {
    return 'No se pudo conectar con la API. Revisa que esté en marcha y vuelve a intentarlo.';
  }
  switch (error.status) {
    case 400:
      return TOO_SHORT;
    case 413:
      return TOO_LARGE;
    case 415:
      return NOT_PDF;
    case 422:
      return 'El PDF no tiene texto seleccionable (puede ser una imagen escaneada). Pega el texto del CV.';
    case 503:
      return 'El servicio de IA no está disponible en este momento. Intenta de nuevo en unos minutos.';
    default:
      return `La API respondió con un error (${error.status}).`;
  }
}
