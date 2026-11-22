import React from "react";

type Signature = { id: string; src: string; name: string; role: string };

const MAX_SIGNATURES = 2;
const GOLD_LINE = "linear-gradient(90deg,#F9C24A,#F8AE31 18%,#C8861F 38%,#F9C650 52%,#F2AA26 72%,#C27C0C 88%,#F8B93A)";

function previewSrc(src: string) {
  return src.startsWith("/") ? window.App.appUrl(src) : src;
}

function isImage(file: File) {
  return /^image\/(png|webp|svg\+xml)$/.test(file.type);
}

function newSignatureId() {
  return `firma-${Date.now().toString(36)}`;
}

export default function CertificateSignaturesEditor() {
  const [saved, setSaved] = React.useState<Signature[] | null>(null);
  const [signatures, setSignatures] = React.useState<Signature[]>([]);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState<"save" | "upload" | null>(null);
  const fileInput = React.useRef<HTMLInputElement>(null);
  const target = React.useRef<string | null>(null);

  React.useEffect(() => {
    window.API.getContent("certificate.json")
      .then((data: { signatures?: Signature[] }) => {
        const list = Array.isArray(data?.signatures) ? data.signatures : [];
        setSaved(list);
        setSignatures(list);
      })
      .catch((err: Error) => setLoadError(err.message));
  }, []);

  const dirty = saved !== null && JSON.stringify(saved) !== JSON.stringify(signatures);
  const incomplete = signatures.some((signature) => !signature.name.trim());

  const update = (id: string, patch: Partial<Signature>) =>
    setSignatures((list) => list.map((signature) => (signature.id === id ? { ...signature, ...patch } : signature)));

  const pickImage = (id: string | null) => {
    target.current = id;
    fileInput.current?.click();
  };

  const onFile = async (file: File) => {
    if (!isImage(file)) {
      window.Toast.error("Elige la firma en PNG, WEBP o SVG con fondo transparente.");
      return;
    }
    setBusy("upload");
    try {
      const result = await window.API.uploadMedia(file, "sponsors");
      const src = String(result?.url || "");
      if (!src) throw new Error("No se pudo subir la imagen");
      const id = target.current;
      if (id) update(id, { src });
      else setSignatures((list) => [...list, { id: newSignatureId(), src, name: "", role: "" }].slice(0, MAX_SIGNATURES));
    } catch (err) {
      window.Toast.error(err instanceof Error ? err.message : "No se pudo subir la imagen");
    } finally {
      setBusy(null);
    }
  };

  const save = async () => {
    setBusy("save");
    try {
      const clean = signatures.map((signature) => ({ ...signature, name: signature.name.trim(), role: signature.role.trim() }));
      const current = await window.API.getContent("certificate.json");
      await window.API.saveContent("certificate.json", { ...current, signatures: clean });
      setSaved(clean);
      setSignatures(clean);
      window.Toast.success("Firmas guardadas. El sitio se publicará en unos segundos.");
    } catch (err) {
      window.Toast.error(err instanceof Error ? err.message : "No se pudieron guardar las firmas");
    } finally {
      setBusy(null);
    }
  };

  if (loadError) {
    return <p className="text-muted">No se pudieron cargar las firmas: {loadError}</p>;
  }

  if (!saved) {
    return (
      <div className="loading-state">
        <div className="spinner"></div> Cargando...
      </div>
    );
  }

  return (
    <div>
      <input
        ref={fileInput}
        type="file"
        accept="image/png,image/webp,image/svg+xml"
        style={{ display: "none" }}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void onFile(file);
        }}
      />

      <div
        style={{
          display: "flex",
          justifyContent: "center",
          alignItems: "flex-end",
          gap: "3rem",
          minHeight: "11rem",
          padding: "1.75rem 1.5rem 1.5rem",
          background: "#FDFCFB",
          color: "#2B211C",
          borderRadius: "var(--radius)",
        }}
      >
        {signatures.length === 0 ? (
          <p style={{ margin: "auto 0", color: "#7B6A5D", fontSize: "0.875rem" }}>El certificado sale sin firmas.</p>
        ) : null}
        {signatures.map((signature, index) => (
          <div key={signature.id} style={{ position: "relative", width: "17rem", display: "flex", flexDirection: "column", alignItems: "center" }}>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              aria-label={`Quitar la firma ${index + 1}`}
              title="Quitar la firma"
              disabled={busy !== null}
              onClick={() => setSignatures((list) => list.filter((item) => item.id !== signature.id))}
              style={{ position: "absolute", top: "-1rem", right: "-1rem", padding: "0.25rem", lineHeight: 0 }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
            <button
              type="button"
              onClick={() => pickImage(signature.id)}
              disabled={busy !== null}
              title="Cambiar la imagen de la firma"
              aria-label={`Cambiar la imagen de la firma ${index + 1}`}
              style={{ background: "none", border: 0, padding: 0, cursor: "pointer", position: "relative", zIndex: 1, marginBottom: "-1.1rem" }}
            >
              <img src={previewSrc(signature.src)} alt="" style={{ display: "block", height: "5rem", maxWidth: "15rem", objectFit: "contain" }} />
            </button>
            <span style={{ display: "block", width: "100%", height: 2, background: GOLD_LINE }} />
            <input
              className="form-input"
              value={signature.name}
              maxLength={80}
              placeholder="Nombre de quien firma"
              aria-label={`Nombre de la firma ${index + 1}`}
              onChange={(event) => update(signature.id, { name: event.target.value })}
              style={{ marginTop: "0.5rem", textAlign: "center", fontWeight: 600, background: "transparent", color: "#2B211C", border: "1px dashed rgba(43,33,28,0.18)" }}
            />
            <input
              className="form-input"
              value={signature.role}
              maxLength={80}
              placeholder="Cargo"
              aria-label={`Cargo de la firma ${index + 1}`}
              onChange={(event) => update(signature.id, { role: event.target.value })}
              style={{ marginTop: "0.25rem", textAlign: "center", fontSize: "0.8125rem", background: "transparent", color: "#7B6A5D", border: "1px dashed rgba(43,33,28,0.18)" }}
            />
          </div>
        ))}
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "0.75rem", marginTop: "1rem" }}>
        {signatures.length < MAX_SIGNATURES ? (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => pickImage(null)} disabled={busy !== null}>
            {busy === "upload" ? "Subiendo..." : "Agregar firma"}
          </button>
        ) : null}
        <span className="text-muted" style={{ fontSize: "0.8125rem" }}>
          {incomplete ? "Escribe el nombre de quien firma." : "Hasta dos firmas. Toca una firma para cambiar su imagen."}
        </span>

        <div style={{ display: "flex", gap: "0.5rem", marginLeft: "auto" }}>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSignatures(saved)} disabled={!dirty || busy !== null}>
            Descartar cambios
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={save} disabled={!dirty || incomplete || busy !== null}>
            {busy === "save" ? "Guardando..." : "Guardar"}
          </button>
        </div>
      </div>
    </div>
  );
}
