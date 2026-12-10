// Diálogo de confirmación del diseño (`<dialog>` modal): título, descripción, cuerpo y botones. Mientras la acción va al
// servidor, el botón queda ocupado; si el servidor la rechaza, su mensaje se muestra aquí y el diálogo sigue abierto.
import { type FormEvent, type ReactNode, useEffect, useRef } from 'react';

import { toPanelError } from '../lib/api.ts';

export function Dialog({
  title,
  description,
  forced = false,
  children,
  confirmLabel,
  confirmClass = '',
  busy = false,
  disabled = false,
  error,
  onSubmit,
  onClose,
  onBack,
}: {
  title: string;
  description: string;
  forced?: boolean;
  children?: ReactNode;
  confirmLabel: string;
  confirmClass?: string;
  busy?: boolean;
  disabled?: boolean;
  error?: unknown;
  onSubmit: () => void;
  onClose: () => void;
  /** «Volver» al paso anterior (p. ej. de «Activar sin coincidencia» a elegir el Yape y el período). */
  onBack?: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<Element | null>(null);

  useEffect(() => {
    opener.current = document.activeElement;
    const el = dialog.current;
    if (el && !el.open) el.showModal();
    return () => {
      const back = opener.current;
      if (back instanceof HTMLElement && back.isConnected) back.focus();
    };
  }, []);

  const dismiss = () => {
    if (busy) return;
    dialog.current?.close();
    onClose();
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy || disabled) return;
    onSubmit();
  };

  const message = error ? toPanelError(error).message : null;

  return (
    <dialog
      ref={dialog}
      aria-labelledby="dialog-title"
      aria-describedby="dialog-description"
      onCancel={(event) => {
        event.preventDefault();
        dismiss();
      }}
    >
      <form onSubmit={submit} noValidate={false}>
        <div className="modal-head">
          <h2 id="dialog-title">{title}</h2>
          <button type="button" className="close" aria-label="Cerrar" onClick={dismiss}>×</button>
        </div>
        <p id="dialog-description" className={forced ? 'force-notice' : 'muted'}>{description}</p>
        <div className="modal-body">
          {children}
          {message && <p className="form-error" role="alert">{message}</p>}
        </div>
        <div className="buttons">
          {onBack
            ? <button type="button" className="btn secondary" onClick={onBack} disabled={busy}>Volver</button>
            : <button type="button" className="btn secondary" onClick={dismiss} disabled={busy}>Cancelar</button>}
          <button type="submit" className={`btn ${confirmClass}`.trim()} disabled={busy || disabled} aria-busy={busy}>
            {busy ? 'Guardando…' : confirmLabel}
          </button>
        </div>
      </form>
    </dialog>
  );
}

/** Nota del registro: opcional, u obligatoria al activar sin coincidencia. */
export function NoteField({ value, onChange, required = false }: {
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
}) {
  return (
    <label className="field">
      {required ? 'Nota obligatoria' : 'Nota (opcional)'}
      <textarea
        key={required ? 'forced' : 'optional'}
        name="note"
        rows={2}
        maxLength={500}
        required={required}
        autoFocus={required}
        value={value}
        placeholder={required ? 'Explica por qué activas el plan' : 'Escribe una nota para el registro'}
        onChange={(event) => {
          event.target.setCustomValidity(required && !event.target.value.trim() ? 'Escribe el motivo de la activación.' : '');
          onChange(event.target.value);
        }}
      />
    </label>
  );
}
