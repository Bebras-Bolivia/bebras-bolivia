import { afterEach, describe, expect, test } from 'bun:test';
import {
  deriveCertificateSecrets,
  encryptCertificate,
  normalizeCode as cmsNormalize,
} from '../../cms/src/certificates/crypto';
import {
  findCertificates,
  normalizeCode,
  type Certificate,
} from '../../src/lib/certificate-crypto';
import { medalOf } from '../../src/lib/certificate-distinction';

const certificate: Certificate = {
  contest: 'Desafío de prueba',
  year: 2026,
  issuedAt: null,
  participants: ['Niña Muñoz'],
  category: 'Kuntur',
  grade: null,
  school: null,
  place: null,
  department: null,
  score: 50,
  correct: 5,
  questions: 10,
  rank: null,
  rankOf: null,
};
const realFetch = globalThis.fetch;
function mockFetch(handler: (...args: Parameters<typeof fetch>) => Promise<Response>) {
  globalThis.fetch = Object.assign(handler, { preconnect: realFetch.preconnect });
}
afterEach(() => {
  globalThis.fetch = realFetch;
});

describe('U-CRIP: certificados CMS → sitio', () => {
  test('normalización idéntica', () => {
    for (const value of [' abcd-2345 ', 'ABCD2345', 'á.b c\n12', ''])
      expect(normalizeCode(value)).toBe(cmsNormalize(value));
  });
  test('derivación determinista y formato no identificable', async () => {
    const first = await deriveCertificateSecrets('ABCD2345');
    expect(await deriveCertificateSecrets(' abcd-2345 ')).toEqual(first);
    expect(first.fileId).toMatch(/^[0-9a-f]{32}$/);
    expect(Buffer.from(first.secret, 'base64').length).toBe(32);
    expect(await deriveCertificateSecrets('WXYZ6789')).not.toEqual(first);
  });
  test('el sitio pide el archivo derivado y descifra UTF-8', async () => {
    const { fileId, secret } = await deriveCertificateSecrets('ABCD2345');
    const file = await encryptCertificate(secret, [certificate]);
    mockFetch(async (url, options) => {
      expect(String(url)).toBe(`/certificados/${fileId}.json`);
      expect(options?.cache).toBe('no-store');
      return Response.json(file);
    });
    expect(await findCertificates(' abcd-2345 ')).toEqual([certificate]);
    expect(JSON.stringify(file)).not.toContain('Muñoz');
  });
  test('cada cifrado usa un IV distinto', async () => {
    const { secret } = await deriveCertificateSecrets('ABCD2345');
    const first = await encryptCertificate(secret, [certificate]);
    const second = await encryptCertificate(secret, [certificate]);
    expect(first.iv).not.toBe(second.iv);
    expect(first.data).not.toBe(second.data);
  });
  test('otro código no descifra ni un archivo interceptado', async () => {
    const { secret } = await deriveCertificateSecrets('ABCD2345');
    const file = await encryptCertificate(secret, [certificate]);
    mockFetch(async () => Response.json(file));
    expect(await findCertificates('WXYZ6789')).toBeNull();
  });
  test('autenticación AES rechaza datos alterados', async () => {
    const { secret } = await deriveCertificateSecrets('ABCD2345');
    const file = await encryptCertificate(secret, [certificate]);
    const bytes = Buffer.from(file.data, 'base64');
    bytes[0] ^= 1;
    mockFetch(async () => Response.json({ ...file, data: bytes.toString('base64') }));
    expect(await findCertificates('ABCD2345')).toBeNull();
  });
  test('404 significa código inexistente', async () => {
    mockFetch(async () => new Response(null, { status: 404 }));
    expect(await findCertificates('ABCD2345')).toBeNull();
  });
  test('500 comunica error de consulta', async () => {
    mockFetch(async () => new Response(null, { status: 500 }));
    await expect(findCertificates('ABCD2345')).rejects.toThrow('No se pudo buscar');
  });
  test('JSON mal formado no revela información', async () => {
    mockFetch(async () => new Response('no-json'));
    expect(await findCertificates('ABCD2345')).toBeNull();
  });
  test('archivo sin campos de cifrado se descarta', async () => {
    mockFetch(async () => Response.json({ v: 1 }));
    expect(await findCertificates('ABCD2345')).toBeNull();
  });
});

describe('U-DIST: medallas', () => {
  test('usa la medalla que calculó el concurso', () => {
    for (const medal of ['gold', 'silver', 'bronze', 'honor', 'participation'] as const)
      expect(medalOf({ ...certificate, rank: 50, rankOf: 100, medal })).toBe(medal);
  });
  test('sin medalla, la calcula por porcentaje del puesto', () => {
    const at = (rank: number) => medalOf({ ...certificate, score: 10, rank, rankOf: 100 });
    expect([5, 6, 15, 16, 30, 31, 50, 51].map(at)).toEqual([
      'gold',
      'silver',
      'silver',
      'bronze',
      'bronze',
      'honor',
      'honor',
      'participation',
    ]);
  });
  test('categorías pequeñas, puntaje cero y sin puesto: participación', () => {
    expect(medalOf({ ...certificate, score: 10, rank: 1, rankOf: 9 })).toBe('participation');
    expect(medalOf({ ...certificate, score: 0, rank: 1, rankOf: 100 })).toBe('participation');
    expect(medalOf(certificate)).toBe('participation');
  });
  test('los certificados manuales antiguos se convierten', () => {
    expect(medalOf({ ...certificate, rank: 1 })).toBe('gold');
    expect(medalOf({ ...certificate, rank: 3 })).toBe('bronze');
    expect(medalOf({ ...certificate, rank: 1, distinction: 'participation' })).toBe(
      'participation'
    );
    expect(medalOf({ ...certificate, rank: 1, distinction: 'merit' })).toBe('honor');
  });
});
