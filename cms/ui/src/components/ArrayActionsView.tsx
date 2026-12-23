import React, { useEffect, useRef, useState } from "react";
import SelectField from "./SelectField";

type Option = {
  value: string;
  label: string;
};

interface Props {
  options: Option[];
  onAdd: (selectedType: string | null) => void | Promise<unknown>;
  showSelect?: boolean;
  buttonLabel?: string;
  busyLabel?: string;
}

export default function ArrayActionsView({
  options,
  onAdd,
  showSelect = options.length > 0,
  buttonLabel,
  busyLabel,
}: Props) {
  const [selected, setSelected] = useState(options[0]?.value || "");
  const [busy, setBusy] = useState(false);
  const mounted = useRef(true);
  useEffect(() => () => {
    mounted.current = false;
  }, []);

  const add = async (selectedType: string | null) => {
    if (busy) return;
    setBusy(true);
    try {
      await onAdd(selectedType);
    } finally {
      if (mounted.current) setBusy(false);
    }
  };
  const label = busy && busyLabel ? busyLabel : buttonLabel || "Agregar";

  if (showSelect && options.length > 0) {
    return (
      <div className="editor-block-picker">
        {options.length > 1 ? (
          <SelectField
            className="type-select"
            value={selected}
            options={options}
            onChange={setSelected}
            ariaLabel="Tipo de elemento"
          />
        ) : null}
        <button className="add-item-btn" type="button" disabled={busy} aria-busy={busy} onClick={() => void add(selected)}>
          <span aria-hidden="true">+</span> {label}
          {options.length === 1 ? ` ${options[0].label.toLowerCase()}` : ""}
        </button>
      </div>
    );
  }

  return (
    <button className="add-item-btn" type="button" disabled={busy} aria-busy={busy} onClick={() => void add(null)}>
      {busy && busyLabel ? null : <span aria-hidden="true">+</span>} {label}
    </button>
  );
}
