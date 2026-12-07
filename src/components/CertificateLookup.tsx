import { useEffect, useRef, useState, type SyntheticEvent } from "react";
import QRCode from "qrcode";
import type { Zip } from "fflate";

import { findCertificates, normalizeCode, type Certificate } from "@/lib/certificate-crypto";
import { medalOf, type Medal } from "@/lib/certificate-distinction";
import { BOLIVIA_DEPARTMENTS, BOLIVIA_VIEWBOX } from "@/lib/bolivia-map";

type Sheet = { name: string; code: string; certificate: Certificate };

export type CertificateLogo = { id: string; src: string; alt: string; height: number };

export type CertificateSignature = { id: string; src: string; name: string; role: string };

const ISSUED_IN = "Cochabamba";

function issuedDay(certificate: Certificate) {
  const date = certificate.issuedAt ? new Date(certificate.issuedAt) : null;
  if (!date || Number.isNaN(date.getTime())) return String(certificate.year);
  return date.toLocaleDateString("es-BO", { day: "numeric", month: "long", year: "numeric", timeZone: "America/La_Paz" });
}

function issuedLabel(certificate: Certificate) {
  return `${ISSUED_IN}, ${issuedDay(certificate)}`;
}

type Batch = { items: Sheet[]; index: number; title: string };

type Archive = { zip: Zip; done: Promise<Blob[]> };

function cleanFileName(value: string) {
  return value.replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim();
}

function certificateFileName(sheet: Sheet) {
  const { certificate } = sheet;
  const kind = certificate.kind === "teacher" ? "de maestro " : certificate.kind === "school" ? "de colegio " : "";
  return cleanFileName(`Certificado ${kind}Bebras ${certificate.year} - ${sheet.name}`) || "Certificado Bebras";
}

function uniqueFileName(base: string, extension: string, taken: Set<string>) {
  let candidate = `${base}.${extension}`;
  for (let copy = 2; taken.has(candidate.toLowerCase()); copy += 1) candidate = `${base} (${copy}).${extension}`;
  taken.add(candidate.toLowerCase());
  return candidate;
}

function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

const fontCssByKind = new Map<string, Promise<string>>();

async function captureOptions(node: HTMLElement, kind = "student") {
  const { getFontEmbedCSS } = await import("html-to-image");
  let fontCss = fontCssByKind.get(kind);
  if (!fontCss) {
    fontCss = getFontEmbedCSS(node);
    fontCssByKind.set(kind, fontCss);
    fontCss.catch(() => fontCssByKind.delete(kind));
  }
  return { fontEmbedCSS: await fontCss, style: { boxShadow: "none" } };
}

async function readySheet(container: HTMLElement | null) {
  for (let attempt = 0; attempt < 120; attempt += 1) {
    const node = container?.querySelector<HTMLElement>(".certificate-sheet");
    if (
      node &&
      node.querySelector('[role="img"] svg') &&
      Array.from(node.querySelectorAll("img")).every((image) => image.complete)
    ) {
      await document.fonts.ready;
      return node;
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error("El certificado no terminó de cargar");
}

export default function CertificateLookup({
  castorSrc,
  logos,
  signatures = [],
}: {
  castorSrc: string;
  logos: CertificateLogo[];
  signatures?: CertificateSignature[];
}) {
  const [code, setCode] = useState("");
  const [status, setStatus] = useState<"idle" | "searching" | "missing" | "error">("idle");
  const [sheets, setSheets] = useState<Sheet[]>([]);
  const [rosterEntry, setRosterEntry] = useState<Certificate | null>(null);
  const [selected, setSelected] = useState(0);
  const [downloading, setDownloading] = useState(false);
  const [downloadFailed, setDownloadFailed] = useState(false);
  const [reveal, setReveal] = useState(0);
  const [batch, setBatch] = useState<Batch | null>(null);
  const batchRef = useRef<HTMLDivElement>(null);
  const archiveRef = useRef<Archive | null>(null);
  const namesRef = useRef(new Set<string>());
  const autoRef = useRef(false);
  const scrollTargetRef = useRef("certificado-resultado");

  const downloadPdf = async (current: Sheet) => {
    const node = document.querySelector<HTMLElement>("#certificado-resultado .certificate-sheet");
    if (!node) return;
    setDownloading(true);
    setDownloadFailed(false);
    try {
      const [{ toJpeg }, { jsPDF }] = await Promise.all([import("html-to-image"), import("jspdf")]);
      const image = await toJpeg(node, {
        ...(await captureOptions(node, current.certificate.kind)),
        pixelRatio: 3508 / node.offsetWidth,
        quality: 0.93,
        backgroundColor: "#ffffff",
        cacheBust: true,
      });
      const pdf = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
      pdf.addImage(image, "JPEG", 0, 0, 297, 210, undefined, "FAST");
      pdf.save(`${certificateFileName(current)}.pdf`);
    } catch {
      setDownloadFailed(true);
    } finally {
      setDownloading(false);
    }
  };

  const search = async (value: string) => {
    const normalized = normalizeCode(value);
    if (normalized.length < 4) return;
    setStatus("searching");
    try {
      const found = await findCertificates(normalized);
      if (!found || found.length === 0) {
        setSheets([]);
        setRosterEntry(null);
        setStatus("missing");
        return;
      }
      const rosterFound = found.find((certificate) => certificate.kind === "roster") ?? null;
      const visible = found.filter((certificate) => certificate.kind !== "roster");
      setRosterEntry(rosterFound);
      scrollTargetRef.current = visible.length === 0 && rosterFound ? "certificados-estudiantes" : "certificado-resultado";
      setSheets(visible.flatMap((certificate) => certificate.participants.map((name) => ({ name, code: normalized, certificate }))));
      setSelected(0);
      setStatus("idle");
      setReveal((count) => count + 1);
    } catch {
      setStatus("error");
    }
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const fromUrl = params.get("codigo");
    autoRef.current = params.get("descargar") === "estudiantes";
    if (fromUrl) {
      setCode(normalizeCode(fromUrl));
      void search(fromUrl);
    }
  }, []);

  useEffect(() => {
    if (reveal === 0) return;
    let active = true;
    const result = document.getElementById("certificado-resultado");
    const images = Array.from(result?.querySelectorAll("img") ?? []).filter((image) => !image.complete);
    const loaded = Promise.all([
      document.fonts.ready,
      ...images.map(
        (image) =>
          new Promise((resolve) => {
            image.addEventListener("load", resolve, { once: true });
            image.addEventListener("error", resolve, { once: true });
          })
      ),
    ]);
    void Promise.race([loaded, new Promise((resolve) => setTimeout(resolve, 1500))]).then(() => {
      if (!active) return;
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const target = document.getElementById(scrollTargetRef.current) ?? result;
      target?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    });
    return () => {
      active = false;
    };
  }, [reveal]);

  useEffect(() => {
    if (!batch) return;
    let cancelled = false;
    void (async () => {
      try {
        const [{ toJpeg }, { jsPDF }, { Zip, ZipPassThrough }] = await Promise.all([
          import("html-to-image"),
          import("jspdf"),
          import("fflate"),
        ]);
        if (batch.index === 0 || !archiveRef.current) {
          namesRef.current = new Set();
          const parts: Blob[] = [];
          let zip!: Zip;
          const done = new Promise<Blob[]>((resolve, reject) => {
            zip = new Zip((error, chunk, final) => {
              if (error) return reject(error);
              parts.push(new Blob([chunk as Uint8Array<ArrayBuffer>]));
              if (final) resolve(parts);
            });
          });
          done.catch(() => undefined);
          archiveRef.current = { zip, done };
        }
        const archive = archiveRef.current;
        const item = batch.items[batch.index];
        const capture = async () => {
          const node = await readySheet(batchRef.current);
          return toJpeg(node, { ...(await captureOptions(node, item.certificate.kind)), pixelRatio: 3508 / node.offsetWidth, quality: 0.9 });
        };
        const image = await capture().catch(capture);
        if (cancelled) return;
        const pdf = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
        pdf.addImage(image, "JPEG", 0, 0, 297, 210, undefined, "FAST");
        const entry = new ZipPassThrough(uniqueFileName(certificateFileName(item), "pdf", namesRef.current));
        archive.zip.add(entry);
        entry.push(new Uint8Array(pdf.output("arraybuffer")), true);
        if (batch.index + 1 < batch.items.length) {
          setBatch({ ...batch, index: batch.index + 1 });
          return;
        }
        archive.zip.end();
        const parts = await archive.done;
        archiveRef.current = null;
        saveBlob(new Blob(parts, { type: "application/zip" }), `${cleanFileName(`Certificados Bebras ${batch.items[0].certificate.year} - Estudiantes de ${batch.title}`)}.zip`);
        setBatch(null);
      } catch {
        if (cancelled) return;
        archiveRef.current?.zip.terminate();
        archiveRef.current = null;
        setBatch(null);
        setDownloadFailed(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [batch]);

  const startBatch = (items: Sheet[], title: string) => {
    setDownloadFailed(false);
    setBatch({ items, index: 0, title });
  };

  const submit = (event: SyntheticEvent) => {
    event.preventDefault();
    void search(code);
  };

  const sheet = sheets[selected];
  const rosterSheets: Sheet[] = (rosterEntry?.roster ?? [])
    .flatMap((certificate) => certificate.participants.map((name) => ({ name, code: certificate.code, certificate })))
    .sort(
      (left, right) =>
        CATEGORY_ORDER.indexOf(left.certificate.category) - CATEGORY_ORDER.indexOf(right.certificate.category) ||
        left.name.localeCompare(right.name, "es")
    );

  useEffect(() => {
    if (!autoRef.current || rosterSheets.length === 0 || !rosterEntry) return;
    autoRef.current = false;
    startBatch(rosterSheets, rosterEntry.participants[0]);
    setTimeout(() => document.getElementById("certificados-estudiantes")?.scrollIntoView({ block: "start" }), 400);
  });

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-10 px-4 sm:px-6 lg:px-8">
      <form onSubmit={submit} className="certificate-no-print mx-auto flex w-full max-w-xl flex-col gap-3">
        <label htmlFor="certificate-code" className="text-sm font-semibold text-foreground">
          Tu código personal
        </label>
        <div className="flex flex-col gap-3 sm:flex-row">
          <input
            id="certificate-code"
            value={code}
            onChange={(event) => {
              setCode(event.target.value.toUpperCase().replace(/\s/g, ""));
              if (status === "missing" || status === "error") setStatus("idle");
            }}
            placeholder="Ej.: ABCD2345"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            maxLength={16}
            className="h-14 flex-1 rounded-2xl border-2 border-border bg-white px-5 font-mono text-xl font-semibold tracking-[0.2em] text-foreground outline-none transition focus:border-primary dark:bg-zinc-900"
          />
          <button
            type="submit"
            disabled={normalizeCode(code).length < 4 || status === "searching"}
            className="h-14 rounded-2xl bg-primary px-7 text-base font-semibold text-primary-foreground transition hover:-translate-y-0.5 disabled:translate-y-0 disabled:opacity-50"
          >
            {status === "searching" ? "Buscando..." : "Ver mi certificado"}
          </button>
        </div>
        <p className="text-sm text-muted-foreground" role={status === "missing" || status === "error" ? "alert" : undefined}>
          {status === "missing"
            ? "No encontramos un certificado con ese código. Revisa que esté bien escrito; los certificados aparecen cuando se publican los resultados del desafío."
            : status === "error"
              ? "No se pudo buscar el certificado. Revisa tu conexión y vuelve a intentar."
              : "Es el código que recibiste al inscribirte y usaste para entrar al desafío. Si lo perdiste, pídeselo a tu maestro."}
        </p>
      </form>

      {sheet ? (
        <div id="certificado-resultado" className="flex scroll-mt-24 flex-col items-center gap-6 sm:scroll-mt-28">
          {sheets.length > 1 ? (
            <div className="certificate-no-print flex flex-wrap justify-center gap-2">
              {sheets.map((item, index) => (
                <button
                  key={`${item.certificate.contest}-${item.name}`}
                  type="button"
                  onClick={() => setSelected(index)}
                  aria-pressed={index === selected}
                  className="rounded-full border-2 border-border px-4 py-1.5 text-sm font-medium transition aria-pressed:border-primary aria-pressed:bg-primary/10"
                >
                  {item.name} · {item.certificate.contest}
                </button>
              ))}
            </div>
          ) : null}

          <CertificateSheet sheet={sheet} castorSrc={castorSrc} logos={logos} signatures={signatures} />

          <div className="certificate-no-print flex flex-col items-center gap-2">
            <div className="flex flex-col gap-3 sm:flex-row">
              <button
                type="button"
                onClick={() => void downloadPdf(sheet)}
                disabled={downloading}
                className="h-12 rounded-2xl bg-primary px-6 text-base font-semibold text-primary-foreground transition hover:-translate-y-0.5 disabled:translate-y-0 disabled:opacity-60"
              >
                {downloading ? "Preparando PDF..." : "Descargar PDF"}
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="h-12 rounded-2xl border-2 border-foreground bg-white px-6 text-base font-semibold text-foreground transition hover:-translate-y-0.5 dark:bg-zinc-900"
              >
                Imprimir
              </button>
            </div>
            {downloadFailed ? (
              <p role="alert" className="text-sm text-muted-foreground">
                No se pudo crear el PDF. Usa «Imprimir» y elige «Guardar como PDF».
              </p>
            ) : null}
          </div>

        </div>
      ) : null}

      {rosterEntry && rosterSheets.length > 0 ? (
        <section id="certificados-estudiantes" className="certificate-no-print mx-auto w-full max-w-3xl scroll-mt-28">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="font-display text-2xl font-bold text-foreground">Certificados de tus estudiantes</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {rosterEntry.participants[0]} · {rosterEntry.contest}.{" "}
                {rosterSheets.length === 1 ? "1 certificado" : `${rosterSheets.length} certificados`} en PDF, uno por estudiante, dentro de un ZIP.
              </p>
              <p className="mt-1 text-sm text-muted-foreground">Este enlace es solo para ti: no lo compartas.</p>
            </div>
            <button
              type="button"
              onClick={() => startBatch(rosterSheets, rosterEntry.participants[0])}
              disabled={batch !== null}
              className="h-12 shrink-0 rounded-2xl bg-primary px-6 text-base font-semibold text-primary-foreground transition hover:-translate-y-0.5 disabled:translate-y-0 disabled:opacity-60"
            >
              {batch ? `Preparando ${batch.index + 1} de ${batch.items.length}...` : "Descargar todos (ZIP)"}
            </button>
          </div>
          <ul className="mt-5 divide-y divide-border border-y border-border">
            {rosterSheets.map((item) => (
              <li key={`${item.code}-${item.name}`} className="flex items-center gap-4 py-3">
                <span
                  className="size-3 shrink-0 rounded-full"
                  style={{ background: paletteOf(item.certificate.category).color }}
                  aria-hidden="true"
                />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate font-medium text-foreground">{item.name}</span>
                  <span className="truncate text-sm text-muted-foreground">
                    {[item.certificate.category, item.certificate.grade, LEVELS[medalOf(item.certificate)].title]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>
                <a
                  href={`/certificado?codigo=${encodeURIComponent(item.code)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="shrink-0 text-sm font-semibold text-primary hover:underline"
                >
                  Ver
                </a>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {batch ? (
        <div ref={batchRef} aria-hidden="true" className="certificate-no-print pointer-events-none fixed top-0 left-[-14000px] w-[1200px]">
          <CertificateSheet
            key={`${batch.index}-${batch.items[batch.index].code}`}
            sheet={batch.items[batch.index]}
            castorSrc={castorSrc}
            logos={logos}
            signatures={signatures}
          />
        </div>
      ) : null}
    </div>
  );
}

const DEPARTMENTS: Record<string, string> = {
  "la-paz": "La Paz",
  cochabamba: "Cochabamba",
  "santa-cruz": "Santa Cruz",
  oruro: "Oruro",
  potosi: "Potosí",
  sucre: "Chuquisaca",
  tarija: "Tarija",
  beni: "Beni",
  pando: "Pando",
};

function verifyUrl(code: string) {
  return `${window.location.origin}/certificado?codigo=${encodeURIComponent(code)}`;
}

function verifyHost() {
  return window.location.host;
}

/** Lleva a esta misma página con el código: quien lo escanea ve el certificado original. */
function VerificationQr({ code }: { code: string }) {
  const [svg, setSvg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void QRCode.toString(verifyUrl(code), { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: "#2B211C", light: "#FDFCFB" } }).then(
      (value) => {
        if (active) setSvg(value);
      }
    );
    return () => {
      active = false;
    };
  }, [code]);

  return (
    <div
      className="size-[8.5cqi] shrink-0 bg-[#FDFCFB] [&_svg]:size-full"
      role="img"
      aria-label="Código QR para verificar el certificado"
      dangerouslySetInnerHTML={svg ? { __html: svg } : undefined}
    />
  );
}

type Palette = { slug: string | null; color: string; dark: string };

const PALETTES: Record<string, Palette> = {
  Guacamayo: { slug: "guacamayo", color: "#E83B3B", dark: "#A82424" },
  Capibara: { slug: "capibara", color: "#F8AE31", dark: "#8A5A06" },
  Titi: { slug: "titi", color: "#1B8F60", dark: "#0F5E3E" },
  Jucumari: { slug: "jucumari", color: "#17808F", dark: "#0B5560" },
  Yaguareté: { slug: "yaguarete", color: "#324C87", dark: "#1E2F57" },
  Kuntur: { slug: "kuntur", color: "#6B3FA0", dark: "#4A2A72" },
};

const CATEGORY_ORDER = Object.keys(PALETTES);

const BRAND_PALETTE: Palette = { slug: null, color: "#1B8F60", dark: "#0F5E3E" };

function paletteOf(category: string) {
  return PALETTES[category] ?? BRAND_PALETTE;
}

function tint(hex: string, amount: number) {
  const value = Number.parseInt(hex.slice(1), 16);
  const channel = (shift: number) => {
    const base = (value >> shift) & 255;
    return Math.round(base + (255 - base) * amount)
      .toString(16)
      .padStart(2, "0");
  };
  return `#${channel(16)}${channel(8)}${channel(0)}`;
}

type Level = { title: string; seal: string; share: string | null; foil: string[] | null; ink: string | null };

const LEVELS: Record<Medal, Level> = {
  gold: {
    title: "Medalla de oro",
    seal: "ORO",
    share: "el 5 % superior",
    foil: ["#FFEFB0", "#FFD35A", "#F0A920", "#FBC244", "#FFF6D6", "#FFDF80", "#F5B32E", "#E39C1A", "#C27C0C", "#E9A526", "#FFDD88"],
    ink: "#52300A",
  },
  silver: {
    title: "Medalla de plata",
    seal: "PLATA",
    share: "el 15 % superior",
    foil: ["#FFFFFF", "#E3E9F0", "#B9C4D0", "#D9E0E8", "#FFFFFF", "#EEF2F6", "#CBD4DE", "#AEBAC7", "#8B98A8", "#BAC5D1", "#EEF2F7"],
    ink: "#2C3846",
  },
  bronze: {
    title: "Medalla de bronce",
    seal: "BRONCE",
    share: "el 30 % superior",
    foil: ["#FFD9B8", "#F2A873", "#D4824A", "#E69A62", "#FFE3CB", "#F6B88C", "#DA8A52", "#C27139", "#9C4F1F", "#C97640", "#F4B88D"],
    ink: "#481E06",
  },
  honor: { title: "Mención honrosa", seal: "MENCIÓN HONROSA", share: "la mitad superior", foil: null, ink: null },
  participation: { title: "Participación", seal: "PARTICIPANTE", share: null, foil: null, ink: null },
};

const HONOR_TINTS = [0.78, 0.58, 0.4, 0.55, 0.88, 0.72, 0.52, 0.4, 0.22, 0.42, 0.7];

function sealFoil(medal: Medal, palette: Palette) {
  const level = LEVELS[medal];
  if (level.foil) return { stops: level.foil, ink: level.ink! };
  if (medal === "honor") {
    return {
      stops: HONOR_TINTS.map((amount) => tint(palette.color, amount)),
      ink: palette.dark,
    };
  }
  return null;
}

function scallop(points: number, outer: number, inner: number) {
  return Array.from({ length: points * 2 }, (_, index) => {
    const radius = index % 2 === 0 ? outer : inner;
    const angle = (Math.PI * index) / points - Math.PI / 2;
    return `${(100 + radius * Math.cos(angle)).toFixed(2)},${(100 + radius * Math.sin(angle)).toFixed(2)}`;
  }).join(" ");
}

const SCALLOP = scallop(36, 98, 92);

function arc(radius: number, bottom: boolean) {
  return `M ${100 - radius} 100 A ${radius} ${radius} 0 0 ${bottom ? 0 : 1} ${100 + radius} 100`;
}

function star(x: number, y: number, size: number) {
  const t = size * 0.32;
  return `M${x} ${y - size} L${x + t} ${y - t} L${x + size} ${y} L${x + t} ${y + t} L${x} ${y + size} L${x - t} ${y + t} L${x - size} ${y} L${x - t} ${y - t} Z`;
}

type Foil = { stops: string[]; ink: string } | null;

function Seal({
  id,
  label,
  foil,
  palette,
  animal,
  year,
  width = "23.5cqi",
}: {
  id: string;
  label: string;
  foil: Foil;
  palette: Palette;
  animal: string;
  year: number;
  width?: string;
}) {
  const ink = foil?.ink ?? palette.dark;
  const height = foil ? 250 : 202;
  const stops = foil?.stops.map((color, index) => (
    <stop key={`${color}-${index}`} offset={index / (foil.stops.length - 1)} stopColor={color} />
  ));

  return (
    <div className="relative" style={{ width }}>
      <svg
        viewBox={`0 0 200 ${height}`}
        className="w-full font-display drop-shadow-[0_0.35cqi_0.5cqi_rgba(43,33,28,0.22)]"
        aria-hidden="true"
      >
        <defs>
          {foil ? (
            <>
              <linearGradient id={`${id}-foil`} x1="0" y1="0" x2="1" y2="1">
                {stops}
              </linearGradient>
              <linearGradient id={`${id}-rim`} x1="1" y1="1" x2="0" y2="0">
                {stops}
              </linearGradient>
              <radialGradient id={`${id}-sheen`} cx="0.3" cy="0.2" r="0.75">
                <stop offset="0" stopColor="#FFFFFF" stopOpacity="0.6" />
                <stop offset="0.45" stopColor="#FFFFFF" stopOpacity="0.1" />
                <stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
              </radialGradient>
            </>
          ) : (
            <radialGradient id={`${id}-paper`} cx="0.35" cy="0.3" r="0.8">
              <stop offset="0.45" stopColor="#FFFFFF" />
              <stop offset="1" stopColor={tint(palette.color, 0.88)} />
            </radialGradient>
          )}
          <radialGradient id={`${id}-core`} cx="0.35" cy="0.3" r="0.8">
            <stop offset="0" stopColor={tint(palette.color, 0.12)} />
            <stop offset="1" stopColor={palette.dark} />
          </radialGradient>
          <path id={`${id}-top`} d={arc(70, false)} />
          <path id={`${id}-bottom`} d={arc(79, true)} />
        </defs>

        {foil ? (
          <>
            <path d="M68 150 L44 246 L64 232 L80 248 L98 168 Z" fill={palette.dark} />
            <path d="M132 150 L156 246 L136 232 L120 248 L102 168 Z" fill={palette.color} />
            <path d="M74 160 L56 236 L61 232 L79 163 Z" fill={foil.stops[0]} opacity="0.85" />
            <path d="M126 160 L144 236 L139 232 L121 163 Z" fill={foil.stops[0]} opacity="0.85" />
          </>
        ) : null}

        <polygon
          points={SCALLOP}
          fill={`url(#${id}-${foil ? "rim" : "paper"})`}
          stroke={foil ? "none" : palette.color}
          strokeWidth="1.8"
        />
        {foil ? (
          <>
            <circle cx="100" cy="100" r="90" fill={`url(#${id}-foil)`} />
            <circle cx="100" cy="100" r="90" fill={`url(#${id}-sheen)`} />
          </>
        ) : null}
        <circle cx="100" cy="100" r="88" fill="none" stroke={ink} strokeWidth="0.8" opacity="0.5" />
        <circle cx="100" cy="100" r="85" fill="none" stroke={ink} strokeWidth="0.5" strokeDasharray="1.2 2.2" opacity="0.55" />
        <circle cx="100" cy="100" r="61" fill="#FDFCFB" />
        <circle cx="100" cy="100" r="57" fill={`url(#${id}-core)`} />
        <circle cx="100" cy="100" r="53" fill="none" stroke="#FDFCFB" strokeWidth="0.6" opacity="0.5" />

        <text fill={ink} fontSize="11" fontWeight="700" letterSpacing="1.7">
          <textPath href={`#${id}-top`} startOffset="50%" textAnchor="middle">
            BEBRAS BOLIVIA · {year}
          </textPath>
        </text>
        <text
          fill={ink}
          fontSize={label.length > 10 ? 10.5 : 13}
          fontWeight="800"
          letterSpacing={label.length > 10 ? 1.4 : 4}
        >
          <textPath href={`#${id}-bottom`} startOffset="50%" textAnchor="middle">
            {label}
          </textPath>
        </text>
        <path d={star(24, 100, 7)} fill={ink} />
        <path d={star(176, 100, 7)} fill={ink} />
      </svg>
      <img
        src={animal}
        alt=""
        className="absolute left-[31%] w-[38%] object-contain"
        style={{ top: `${(62 / height) * 100}%`, height: `${(76 / height) * 100}%` }}
      />
    </div>
  );
}

function Corner({ className, color }: { className: string; color: string }) {
  return (
    <span className={`absolute size-[1.5cqi] ${className}`}>
      <span className="absolute inset-[0.2cqi] rotate-45" style={{ background: color }} />
    </span>
  );
}

const gold = (angle: number) =>
  `linear-gradient(${angle}deg,#F9C24A,#F8AE31 18%,#C8861F 38%,#F9C650 52%,#F2AA26 72%,#C27C0C 88%,#F8B93A)`;
const GOLD = gold(135);
const TRICOLOR = "linear-gradient(90deg,#E83B3B 0 33.3%,#F8AE31 33.3% 66.6%,#1B8F60 66.6%)";

type StaffKind = "teacher" | "school";

const STAFF: Record<StaffKind, { title: string; palette: Palette }> = {
  teacher: { title: "Reconocimiento", palette: { slug: null, color: "#324C87", dark: "#1E2F57" } },
  school: { title: "Participación institucional", palette: { slug: null, color: "#1B8F60", dark: "#0F5E3E" } },
};

const SCHOOL_PREFIX = /^(unidad educativa|u\.\s?e\.|colegio|escuela|liceo|instituto|centro|complejo|n[uú]cleo)\b/i;

function schoolArticle(name: string) {
  return /^(unidad|escuela)/i.test(name.trim()) ? "a la" : "al";
}

function schoolTitle(name: string) {
  return SCHOOL_PREFIX.test(name.trim()) ? name : `Unidad Educativa ${name}`;
}

function Signature({ signature, pair }: { signature: CertificateSignature; pair: boolean }) {
  return (
    <div className={`flex flex-col items-center text-center ${pair ? "w-[17cqi]" : "w-[22cqi]"}`}>
      <img
        src={signature.src}
        alt={`Firma de ${signature.name}`}
        className={`relative z-10 w-auto max-w-full object-contain ${pair ? "-mb-[1.4cqi] h-[6.2cqi]" : "-mb-[1.6cqi] h-[7cqi]"}`}
      />
      <span className="h-[0.14cqi] w-full" style={{ background: gold(90) }} />
      <span
        className={`mt-[0.7cqi] font-display leading-tight font-semibold text-balance text-[#2B211C] ${pair ? "text-[1.05cqi]" : "text-[1.3cqi]"}`}
      >
        {signature.name}
      </span>
      {signature.role ? (
        <span className={`mt-[0.2cqi] leading-snug text-balance text-[#7B6A5D] ${pair ? "text-[0.95cqi]" : "text-[1.1cqi]"}`}>{signature.role}</span>
      ) : null}
    </div>
  );
}

function CertificateSheet({
  sheet,
  castorSrc,
  logos,
  signatures,
}: {
  sheet: Sheet;
  castorSrc: string;
  logos: CertificateLogo[];
  signatures: CertificateSignature[];
}) {
  const { certificate } = sheet;
  const kind = certificate.kind ?? "student";
  if (kind === "teacher" || kind === "school") {
    return <StaffSheet sheet={sheet} kind={kind} castorSrc={castorSrc} logos={logos} signatures={signatures} />;
  }
  const name = sheet.name;
  const medal = medalOf(certificate);
  const level = LEVELS[medal];
  const palette = paletteOf(certificate.category);
  const animal = palette.slug ? `/images/categorias/${palette.slug}.webp` : castorSrc;
  const department = certificate.department && DEPARTMENTS[certificate.department] ? certificate.department : null;
  const course = [certificate.category ? `categoría ${certificate.category}` : null, certificate.grade].filter(Boolean).join(", ");
  const origin = [certificate.school, certificate.place].filter(Boolean).join(" · ");

  return (
    <article
      className="certificate-sheet relative aspect-[297/210] w-full overflow-hidden bg-[#FDFCFB] text-[#2B211C] shadow-xl"
      style={{ containerType: "inline-size" }}
    >
      <div className="absolute top-[-15cqi] left-[-15cqi] size-[30cqi] rounded-full bg-[#1B8F60]/[0.08]" />
      <div className="absolute inset-x-0 top-0 h-[1cqi]" style={{ background: TRICOLOR }} />
      <div className="absolute inset-x-0 bottom-0 h-[1cqi]" style={{ background: TRICOLOR }} />

      <div className="absolute inset-x-[2.6cqi] top-[2.6cqi] h-[0.4cqi]" style={{ background: gold(90) }} />
      <div className="absolute inset-x-[2.6cqi] bottom-[2.6cqi] h-[0.4cqi]" style={{ background: gold(270) }} />
      <div className="absolute inset-y-[2.6cqi] left-[2.6cqi] w-[0.4cqi]" style={{ background: gold(180) }} />
      <div className="absolute inset-y-[2.6cqi] right-[2.6cqi] w-[0.4cqi]" style={{ background: gold(0) }} />
      <div className="absolute inset-[3.5cqi] border-[0.1cqi] border-[#324C87]/50" />
      <Corner className="top-[2.05cqi] left-[2.05cqi]" color="#F8B93A" />
      <Corner className="top-[2.05cqi] right-[2.05cqi]" color="#F8B93A" />
      <Corner className="bottom-[2.05cqi] left-[2.05cqi]" color="#F8B93A" />
      <Corner className="right-[2.05cqi] bottom-[2.05cqi]" color="#F8B93A" />

      <div className="absolute right-[-10cqi] bottom-[-14cqi] size-[48cqi] rounded-full bg-[#F8AE31]/15" />
      <div className="absolute top-[-24cqi] left-[68cqi] size-[40cqi] rounded-full bg-[#324C87]/[0.06]" />
      {palette.slug ? (
        <img
          src={`/images/categorias/${palette.slug}.webp`}
          alt=""
          className="absolute top-[24cqi] left-[42cqi] w-[28cqi] opacity-[0.07] [filter:brightness(0)]"
        />
      ) : null}

      <div className="absolute inset-[3.6cqi] grid grid-cols-[1fr_25cqi]">
        <div className="flex min-w-0 flex-col justify-between py-[3.4cqi] pr-[1cqi] pl-[5cqi]">
          <div className="flex items-center gap-[1.6cqi]">
            <div className="flex shrink-0 items-center gap-[1.1cqi]">
              <img src={castorSrc} alt="" className="h-[6cqi] w-auto" />
              <p className="font-display text-[2.15cqi] leading-[0.9] font-bold uppercase text-[#1B8F60]">
                <span className="block">Bebras</span>
                <span className="block">Bolivia</span>
              </p>
            </div>
            {logos.length > 0 ? <span className="h-[5.2cqi] w-[0.12cqi] shrink-0 bg-[#2B211C]/15" /> : null}
            {logos.map((logo) => (
              <img
                key={logo.id}
                src={logo.src}
                alt={logo.alt}
                className="w-auto shrink-0"
                style={{ height: `${logo.height * 0.9}cqi` }}
              />
            ))}
          </div>

          <div>
            <p className="text-[1.6cqi] font-bold uppercase tracking-[0.42em] text-[#C8861F]">
              Certificado
            </p>
            <h2 className="mt-[0.7cqi] font-display text-[5.8cqi] leading-none font-bold tracking-tight text-[#324C87]">
              {level.title}
            </h2>

            <p className="mt-[2.8cqi] text-[1.7cqi] text-[#7B6A5D]">Se otorga a</p>
            <p
              className="mt-[0.3cqi] font-display leading-tight font-bold"
              style={{ fontSize: name.length > 32 ? "3.2cqi" : name.length > 24 ? "3.8cqi" : "4.6cqi" }}
            >
              {name}
            </p>
            <div className="mt-[0.9cqi] flex items-center gap-[0.6cqi]">
              <span className="h-[0.3cqi] w-[26cqi]" style={{ background: GOLD }} />
              <span className="size-[0.7cqi] rotate-45" style={{ background: GOLD }} />
            </div>

            <p className="mt-[2.2cqi] max-w-[58cqi] text-[2cqi] leading-relaxed">
              {level.share ? (
                <>
                  por ubicarse en <strong>{level.share}</strong> de los puntajes de la categoría {certificate.category} del{" "}
                  <strong>{certificate.contest}</strong>
                  {certificate.grade ? <> ({certificate.grade})</> : null}.
                </>
              ) : (
                <>
                  por su participación en el <strong>{certificate.contest}</strong>
                  {course ? <>, {course}</> : null}, resolviendo desafíos de pensamiento computacional.
                </>
              )}
            </p>
            {origin ? <p className="mt-[0.7cqi] text-[1.7cqi] font-semibold text-[#7B6A5D]">{origin}</p> : null}
          </div>

          {signatures.length > 0 ? (
            <div className="flex items-end justify-between gap-[1.4cqi]">
              <div className="flex shrink-0 items-center gap-[1.1cqi]">
                <VerificationQr code={sheet.code} />
                <div className="flex flex-col gap-[0.35cqi] text-[1cqi] leading-snug whitespace-nowrap text-[#7B6A5D]">
                  <span className="text-[1.2cqi] leading-tight font-semibold text-[#2B211C]">
                    {ISSUED_IN},
                    <br />
                    {issuedDay(certificate)}
                  </span>
                  <span>
                    Verifícalo en
                    <br />
                    <strong className="text-[#2B211C]">{verifyHost()}/certificado</strong>
                    <br />
                    con el código <strong className="font-mono tracking-wider text-[#2B211C]">{sheet.code}</strong>
                  </span>
                </div>
              </div>
              <div className="flex gap-[2cqi]">
                {signatures.map((signature) => (
                  <Signature key={signature.id} signature={signature} pair={signatures.length > 1} />
                ))}
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-[1.4cqi]">
              <VerificationQr code={sheet.code} />
              <div className="flex flex-col gap-[0.3cqi] text-[1.2cqi] leading-snug text-[#7B6A5D]">
                <span className="text-[1.45cqi] font-semibold text-[#2B211C]">{issuedLabel(certificate)}</span>
                <span>
                  Verifica este certificado escaneando el código
                  <br />o en <strong className="text-[#2B211C]">{verifyHost()}/certificado</strong> con el código{" "}
                  <strong className="font-mono tracking-wider text-[#2B211C]">{sheet.code}</strong>
                </span>
              </div>
            </div>
          )}
        </div>

        <div className="relative flex flex-col items-center justify-between pt-[3.4cqi] pb-[2.6cqi]">
          <div className="flex flex-col items-center gap-[1.2cqi]">
            <Seal
              id={`seal-${medal}`}
              label={level.seal}
              foil={sealFoil(medal, palette)}
              palette={palette}
              animal={animal}
              year={certificate.year}
            />
            {certificate.category ? (
              <p
                className="px-[1.6cqi] py-[0.45cqi] text-[1.35cqi] font-bold uppercase tracking-[0.22em] text-[#FDFCFB]"
                style={{ background: palette.dark }}
              >
                {certificate.category}
              </p>
            ) : null}
          </div>
          <div className="flex flex-col items-center">
            <img src={`/images/castores/${department ?? "estandar"}.webp`} alt="" className="max-h-[17.5cqi] w-auto object-contain" />
            {department ? (
              <p className="mt-[0.6cqi] text-[1.3cqi] font-bold uppercase tracking-[0.24em] text-[#C8861F]">
                {DEPARTMENTS[department]}
              </p>
            ) : null}
          </div>
        </div>
      </div>
    </article>
  );
}

function StaffSheet({
  sheet,
  kind,
  castorSrc,
  logos,
  signatures,
}: {
  sheet: Sheet;
  kind: StaffKind;
  castorSrc: string;
  logos: CertificateLogo[];
  signatures: CertificateSignature[];
}) {
  const { certificate } = sheet;
  const staff = STAFF[kind];
  const palette = staff.palette;
  const name = kind === "school" ? schoolTitle(sheet.name) : sheet.name;
  const origin = (kind === "school" ? [certificate.place] : [certificate.school, certificate.place]).filter(Boolean).join(" · ");
  const department = certificate.department && DEPARTMENTS[certificate.department] ? certificate.department : null;

  return (
    <article
      className="certificate-sheet relative aspect-[297/210] w-full overflow-hidden bg-[#FDFCFB] text-[#2B211C] shadow-xl"
      style={{ containerType: "inline-size" }}
    >
      <div className="absolute inset-x-0 top-0 h-[1cqi]" style={{ background: TRICOLOR }} />
      <div className="absolute inset-x-0 bottom-0 h-[1cqi]" style={{ background: TRICOLOR }} />

      <div className="absolute inset-x-[2.6cqi] top-[2.6cqi] h-[0.4cqi]" style={{ background: gold(90) }} />
      <div className="absolute inset-x-[2.6cqi] bottom-[2.6cqi] h-[0.4cqi]" style={{ background: gold(270) }} />
      <div className="absolute inset-y-[2.6cqi] left-[2.6cqi] w-[0.4cqi]" style={{ background: gold(180) }} />
      <div className="absolute inset-y-[2.6cqi] right-[2.6cqi] w-[0.4cqi]" style={{ background: gold(0) }} />
      <div className="absolute inset-[3.5cqi] border-[0.12cqi]" style={{ borderColor: `${palette.color}99` }} />
      <Corner className="top-[2.05cqi] left-[2.05cqi]" color="#F8B93A" />
      <Corner className="top-[2.05cqi] right-[2.05cqi]" color="#F8B93A" />
      <Corner className="bottom-[2.05cqi] left-[2.05cqi]" color="#F8B93A" />
      <Corner className="right-[2.05cqi] bottom-[2.05cqi]" color="#F8B93A" />

      <svg viewBox={BOLIVIA_VIEWBOX} aria-hidden="true" className="absolute top-[11cqi] left-1/2 h-[50cqi] -translate-x-1/2">
        {Object.entries(BOLIVIA_DEPARTMENTS).map(([slug, path]) => (
          <path
            key={slug}
            d={path}
            fill={palette.color}
            fillOpacity={slug === department ? 0.15 : 0.075}
            stroke="#FDFCFB"
            strokeWidth={3}
            strokeLinejoin="round"
          />
        ))}
      </svg>

      <div className="absolute inset-[4.6cqi] flex flex-col items-center justify-between px-[4cqi] pt-[2.2cqi] pb-[1.6cqi] text-center">
        <div className="flex items-center justify-center gap-[1.6cqi]">
          <div className="flex shrink-0 items-center gap-[1cqi]">
            <img src={castorSrc} alt="" className="h-[5.2cqi] w-auto" />
            <p className="text-left font-display text-[1.9cqi] leading-[0.9] font-bold uppercase text-[#1B8F60]">
              <span className="block">Bebras</span>
              <span className="block">Bolivia</span>
            </p>
          </div>
          {logos.length > 0 ? <span className="h-[4.6cqi] w-[0.12cqi] shrink-0 bg-[#2B211C]/15" /> : null}
          {logos.map((logo) => (
            <img key={logo.id} src={logo.src} alt={logo.alt} className="w-auto shrink-0" style={{ height: `${logo.height * 0.8}cqi` }} />
          ))}
        </div>

        <div className="flex w-full flex-col items-center">
          <p className="text-[1.5cqi] font-bold uppercase tracking-[0.5em] text-[#C8861F]">Certificado de</p>
          <h2
            className="mt-[0.6cqi] font-display leading-none font-bold tracking-tight"
            style={{ fontSize: kind === "school" ? "5.2cqi" : "5.8cqi", color: palette.dark }}
          >
            {staff.title}
          </h2>
          <div className="mt-[1.4cqi] flex items-center gap-[0.8cqi]">
            <span className="h-[0.14cqi] w-[12cqi]" style={{ background: "linear-gradient(90deg,rgba(214,158,46,0),#D69E2E)" }} />
            <span className="size-[0.6cqi] rotate-45 bg-[#D69E2E]" />
            <span className="h-[0.14cqi] w-[12cqi]" style={{ background: "linear-gradient(270deg,rgba(214,158,46,0),#D69E2E)" }} />
          </div>

          <p className="mt-[1.6cqi] text-[1.7cqi] text-[#7B6A5D]">Se otorga {kind === "school" ? schoolArticle(name) : "a"}</p>
          <p
            className="mt-[0.3cqi] max-w-[78cqi] font-display leading-tight font-bold text-balance"
            style={{ fontSize: name.length > 40 ? "3.2cqi" : name.length > 30 ? "3.7cqi" : "4.4cqi" }}
          >
            {name}
          </p>

          <p className="mt-[1.4cqi] max-w-[66cqi] text-[1.95cqi] leading-relaxed text-balance">
            {kind === "teacher" ? (
              <>
                por acompañar a sus estudiantes en el <strong>{certificate.contest}</strong>, promoviendo el pensamiento computacional.
              </>
            ) : (
              <>
                por su participación en el <strong>{certificate.contest}</strong>, impulsando el pensamiento computacional en su comunidad
                educativa.
              </>
            )}
          </p>
          {origin ? <p className="mt-[0.6cqi] text-[1.6cqi] font-semibold text-[#7B6A5D]">{origin}</p> : null}
        </div>

        <div className="grid w-full grid-cols-[1fr_auto_1fr] items-end gap-[2cqi]">
          <div className="flex items-center gap-[1cqi] justify-self-start text-left">
            <VerificationQr code={sheet.code} />
            <div className="flex flex-col gap-[0.3cqi] text-[1cqi] leading-snug whitespace-nowrap text-[#7B6A5D]">
              <span className="text-[1.2cqi] leading-tight font-semibold text-[#2B211C]">
                {ISSUED_IN},
                <br />
                {issuedDay(certificate)}
              </span>
              <span>
                Verifícalo en
                <br />
                <strong className="text-[#2B211C]">{verifyHost()}/certificado</strong>
                <br />
                con el código <strong className="font-mono tracking-wider text-[#2B211C]">{sheet.code}</strong>
              </span>
            </div>
          </div>
          <div className="flex gap-[2cqi]">
            {signatures.map((signature) => (
              <Signature key={signature.id} signature={signature} pair={signatures.length > 1} />
            ))}
          </div>
          <div className="flex flex-col items-center justify-self-end">
            <img src={`/images/castores/${department ?? "estandar"}.webp`} alt="" className="max-h-[9.5cqi] w-auto object-contain" />
            {department ? (
              <p className="mt-[0.4cqi] text-[1.1cqi] font-bold uppercase tracking-[0.24em] text-[#C8861F]">{DEPARTMENTS[department]}</p>
            ) : null}
          </div>
        </div>
      </div>
    </article>
  );
}
