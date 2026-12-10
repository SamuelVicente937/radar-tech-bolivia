import { describe, expect, it } from 'bun:test';
import { CV_PDF_MAX_BYTES, CV_TEXT_MIN_LENGTH } from '@radar/shared';
import { ApiError } from '../../lib/api';
import { matchErrorMessage, validateCvFile, validateCvText } from './cv-input';

describe('validateCvFile', () => {
  it('accepts a PDF within the size limit', () => {
    expect(validateCvFile({ type: 'application/pdf', size: 1000 })).toBeNull();
  });

  it('rejects a file that is not a PDF', () => {
    expect(validateCvFile({ type: 'image/png', size: 1000 })).toBe('El archivo debe ser un PDF.');
  });

  it('rejects a PDF larger than the limit', () => {
    expect(validateCvFile({ type: 'application/pdf', size: CV_PDF_MAX_BYTES + 1 })).toBe(
      'El PDF pesa más de 5 MB.',
    );
  });
});

describe('validateCvText', () => {
  it('rejects text shorter than the minimum, ignoring surrounding spaces', () => {
    const short = `  ${'a'.repeat(CV_TEXT_MIN_LENGTH - 1)}  `;

    expect(validateCvText(short)).toBe(
      `Pega el CV completo: al menos ${CV_TEXT_MIN_LENGTH} caracteres.`,
    );
    expect(validateCvText('a'.repeat(CV_TEXT_MIN_LENGTH))).toBeNull();
  });
});

describe('matchErrorMessage', () => {
  it('explains each API rejection in Spanish', () => {
    expect(matchErrorMessage(new ApiError(415, 'x'))).toBe('El archivo debe ser un PDF.');
    expect(matchErrorMessage(new ApiError(413, 'x'))).toBe('El PDF pesa más de 5 MB.');
    expect(matchErrorMessage(new ApiError(422, 'x'))).toContain('no tiene texto seleccionable');
    expect(matchErrorMessage(new ApiError(503, 'x'))).toContain('servicio de IA');
    expect(matchErrorMessage(new ApiError(400, 'x'))).toContain('al menos');
  });

  it('falls back to a connection message for network errors', () => {
    expect(matchErrorMessage(new TypeError('Failed to fetch'))).toContain('conectar con la API');
  });
});
