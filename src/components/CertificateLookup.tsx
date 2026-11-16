import { useEffect, useState, type SyntheticEvent } from "react";
import QRCode from "qrcode";

import { findCertificates, normalizeCode, type Certificate } from "@/lib/certificate-crypto";
import { medalOf, type Medal } from "@/lib/certificate-distinction";

type Sheet = { name: string; code: string; certificate: Certificate };

export type CertificateLogo = { id: string; src: string; alt: string; height: number };

const ISSUED_IN = "Cochabamba";

function issuedLabel(certificate: Certificate) {
  const date = certificate.issuedAt ? new Date(certificate.issuedAt) : null;
  if (!date || Number.isNaN(date.getTime())) return `${ISSUED_IN}, ${certificate.year}`;
  const day = date.toLocaleDateString("es-BO", { day: "numeric", month: "long", year: "numeric", timeZone: "America/La_Paz" });
  return `${ISSUED_IN}, ${day}`;
}

export default function CertificateLookup({ castorSrc, logos }: { castorSrc: string; logos: CertificateLogo[] }) {
  const [code, setCode] = useState("");
  const [status, setStatus] = useState<"idle" | "searching" | "missing" | "error">("idle");
  const [sheets, setSheets] = useState<Sheet[]>([]);
  const [selected, setSelected] = useState(0);
  const [downloading, setDownloading] = useState(false);
  const [downloadFailed, setDownloadFailed] = useState(false);

  const downloadPdf = async (current: Sheet) => {
    const node = document.querySelector<HTMLElement>(".certificate-sheet");
    if (!node) return;
    setDownloading(true);
    setDownloadFailed(false);
    try {
      const [{ toPng }, { jsPDF }] = await Promise.all([import("html-to-image"), import("jspdf")]);
      const image = await toPng(node, { pixelRatio: 2800 / node.offsetWidth, cacheBust: true, style: { boxShadow: "none" } });
      const pdf = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
      pdf.addImage(image, "PNG", 0, 0, 297, 210);
      pdf.save(`Certificado Bebras - ${current.name}.pdf`);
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
        setStatus("missing");
        return;
      }
      setSheets(found.flatMap((certificate) => certificate.participants.map((name) => ({ name, code: normalized, certificate }))));
      setSelected(0);
      setStatus("idle");
    } catch {
      setStatus("error");
    }
  };

  useEffect(() => {
    const fromUrl = new URLSearchParams(window.location.search).get("codigo");
    if (fromUrl) {
      setCode(normalizeCode(fromUrl));
      void search(fromUrl);
    }
  }, []);

  const submit = (event: SyntheticEvent) => {
    event.preventDefault();
    void search(code);
  };

  const sheet = sheets[selected];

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
        <div className="flex flex-col items-center gap-6">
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

          <CertificateSheet sheet={sheet} castorSrc={castorSrc} logos={logos} />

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
    foil: ["#FCEBAA", "#E0B341", "#B98A23", "#F4D77F", "#A57718"],
    ink: "#5E420B",
  },
  silver: {
    title: "Medalla de plata",
    seal: "PLATA",
    share: "el 15 % superior",
    foil: ["#FBFCFD", "#C9CFD7", "#9AA3AF", "#E9ECF0", "#8D96A2"],
    ink: "#3D4652",
  },
  bronze: {
    title: "Medalla de bronce",
    seal: "BRONCE",
    share: "el 30 % superior",
    foil: ["#F6D2AE", "#C9844C", "#9A5C2C", "#E7AE7C", "#86491C"],
    ink: "#55290B",
  },
  honor: { title: "Mención honrosa", seal: "MENCIÓN HONROSA", share: "la mitad superior", foil: null, ink: null },
  participation: { title: "Participación", seal: "PARTICIPANTE", share: null, foil: null, ink: null },
};

function sealFoil(medal: Medal, palette: Palette) {
  const level = LEVELS[medal];
  if (level.foil) return { stops: level.foil, ink: level.ink! };
  if (medal === "honor") {
    return {
      stops: [tint(palette.color, 0.75), tint(palette.color, 0.35), palette.color, tint(palette.color, 0.55), tint(palette.color, 0.2)],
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

function Seal({ medal, palette, animal, year }: { medal: Medal; palette: Palette; animal: string; year: number }) {
  const level = LEVELS[medal];
  const foil = sealFoil(medal, palette);
  const ink = foil?.ink ?? palette.dark;
  const id = `seal-${medal}`;
  const height = foil ? 250 : 202;

  return (
    <div className="relative w-[20.5cqi]">
      <svg
        viewBox={`0 0 200 ${height}`}
        className="w-full font-display drop-shadow-[0_0.35cqi_0.5cqi_rgba(43,33,28,0.22)]"
        aria-hidden="true"
      >
        <defs>
          {foil ? (
            <linearGradient id={`${id}-foil`} x1="0" y1="0" x2="1" y2="1">
              {foil.stops.map((color, index) => (
                <stop key={`${color}-${index}`} offset={index / (foil.stops.length - 1)} stopColor={color} />
              ))}
            </linearGradient>
          ) : null}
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
          fill={foil ? `url(#${id}-foil)` : "#FDFCFB"}
          stroke={foil ? "none" : palette.color}
          strokeWidth="1.8"
        />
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
          fontSize={level.seal.length > 10 ? 10.5 : 13}
          fontWeight="800"
          letterSpacing={level.seal.length > 10 ? 1.4 : 4}
        >
          <textPath href={`#${id}-bottom`} startOffset="50%" textAnchor="middle">
            {level.seal}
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
      <span className="absolute inset-[0.25cqi] rotate-45" style={{ background: color }} />
    </span>
  );
}

const TRICOLOR = "linear-gradient(90deg,#E83B3B 0 33.3%,#F8AE31 33.3% 66.6%,#1B8F60 66.6%)";

function CertificateSheet({ sheet, castorSrc, logos }: { sheet: Sheet; castorSrc: string; logos: CertificateLogo[] }) {
  const { certificate, name } = sheet;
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
      <div className="absolute bottom-[-12cqi] left-[22cqi] size-[22cqi] rounded-full bg-[#E83B3B]/[0.06]" />
      <div className="absolute top-[30cqi] left-[-9cqi] size-[16cqi] rounded-full bg-[#F8AE31]/[0.12]" />
      <div className="absolute inset-x-0 top-0 h-[1cqi]" style={{ background: TRICOLOR }} />
      <div className="absolute inset-x-0 bottom-0 h-[1cqi]" style={{ background: TRICOLOR }} />

      <div className="absolute inset-[2.6cqi] border-[0.4cqi] border-[#F8AE31]" />
      <div className="absolute inset-[3.5cqi] border-[0.1cqi] border-[#324C87]/50" />
      <Corner className="top-[1.9cqi] left-[1.9cqi]" color="#F8AE31" />
      <Corner className="top-[1.9cqi] right-[1.9cqi]" color="#F8AE31" />
      <Corner className="bottom-[1.9cqi] left-[1.9cqi]" color="#F8AE31" />
      <Corner className="right-[1.9cqi] bottom-[1.9cqi]" color="#F8AE31" />

      <div className="absolute right-[-10cqi] bottom-[-14cqi] size-[48cqi] rounded-full bg-[#F8AE31]/15" />
      <div className="absolute top-[-24cqi] left-[68cqi] size-[40cqi] rounded-full bg-[#324C87]/[0.06]" />
      {palette.slug ? (
        <img
          src={`/images/categorias/${palette.slug}.webp`}
          alt=""
          className="absolute top-[24cqi] left-[42cqi] w-[28cqi] opacity-[0.04] [filter:brightness(0)]"
        />
      ) : null}

      <div className="absolute inset-[3.6cqi] grid grid-cols-[1fr_25cqi]">
        <div className="flex flex-col justify-between py-[3.4cqi] pr-[1cqi] pl-[5cqi]">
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
              <span className="h-[0.3cqi] w-[26cqi] bg-[#F8AE31]" />
              <span className="size-[0.7cqi] rotate-45 bg-[#F8AE31]" />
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
        </div>

        <div className="relative flex flex-col items-center justify-between pt-[3.4cqi] pb-[2.6cqi]">
          <div className="flex flex-col items-center gap-[1.2cqi]">
            <Seal medal={medal} palette={palette} animal={animal} year={certificate.year} />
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
            <img src={`/images/castores/${department ?? "estandar"}.webp`} alt="" className="max-h-[21cqi] w-auto object-contain" />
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
