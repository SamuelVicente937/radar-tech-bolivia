import { describe, expect, it } from 'bun:test';
import { footerSourceNote, originalOfferLabel } from './source';

describe('originalOfferLabel', () => {
  it('keeps the Get on Board attribution its terms require', () => {
    expect(originalOfferLabel('getonbrd')).toBe('Ver la oferta original en Get on Board');
  });

  it('uses a neutral label for other sources (CSV import, demo seed)', () => {
    expect(originalOfferLabel('csv')).toBe('Ver la oferta original');
  });
});

describe('footerSourceNote', () => {
  it('credits Get on Board on a live instance', () => {
    expect(footerSourceNote(false)).toBe(
      'Fuente: ofertas públicas de Get on Board abiertas a Bolivia, procesadas con IA local.',
    );
  });

  it('says the offers are synthetic on a demo instance', () => {
    expect(footerSourceNote(true)).toBe(
      'Fuente: ofertas de demostración generadas para este proyecto, procesadas con IA local.',
    );
  });
});
