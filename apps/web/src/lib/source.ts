/** Get on Board's terms require crediting it and linking each job to its page (ADR 0002). */
const GETONBRD = 'getonbrd';

export function originalOfferLabel(source: string): string {
  return source === GETONBRD ? 'Ver la oferta original en Get on Board' : 'Ver la oferta original';
}

/** Demo instances run on the synthetic seed (ADR 0006), so they must not credit Get on Board. */
export function footerSourceNote(isDemo: boolean): string {
  return isDemo
    ? 'Fuente: ofertas de demostración generadas para este proyecto, procesadas con IA local.'
    : 'Fuente: ofertas públicas de Get on Board abiertas a Bolivia, procesadas con IA local.';
}
