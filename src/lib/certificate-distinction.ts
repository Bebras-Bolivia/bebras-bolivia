import type { Certificate } from './certificate-crypto';

export type Medal = 'gold' | 'silver' | 'bronze' | 'honor' | 'participation';

export const MEDAL_CUTS: Array<[Medal, number]> = [
  ['gold', 0.05],
  ['silver', 0.15],
  ['bronze', 0.3],
  ['honor', 0.5],
];

const LEGACY_PODIUM: Record<number, Medal> = { 1: 'gold', 2: 'silver', 3: 'bronze' };

export function medalOf(certificate: Certificate): Medal {
  if (certificate.medal) return certificate.medal;
  if (certificate.distinction === 'merit') return 'honor';
  if (certificate.distinction === 'participation') return 'participation';
  const { rank, rankOf } = certificate;
  if (!rank) return 'participation';
  if (!rankOf) return LEGACY_PODIUM[rank] ?? 'participation';
  if (rankOf < 10 || certificate.score <= 0) return 'participation';
  return MEDAL_CUTS.find(([, share]) => rank <= Math.ceil(rankOf * share))?.[0] ?? 'participation';
}
