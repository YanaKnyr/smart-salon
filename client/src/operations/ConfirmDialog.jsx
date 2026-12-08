import { useId } from 'react';
import { useModalDialog } from '../components/useModalDialog.js';

export default function ConfirmDialog({
  title,
  children,
  label,
  onClose,
  onConfirm,
  busy,
  error,
  wide,
}) {
  const dialog = useModalDialog();
  const id = useId();
  return (
    <dialog
      className={'visit-dialog' + (wide ? ' visit-dialog-wide' : '')}
      ref={dialog}
      aria-labelledby={id}
      aria-busy={busy}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
    >
      <h2 id={id}>{title}</h2>
      {children}
      {error && (
        <p className="notice notice-error" role="alert">
          {error.message}
        </p>
      )}
      <div className="button-row">
        <button
          className="button button-outline"
          type="button"
          disabled={busy}
          onClick={onClose}
          autoFocus
        >
          Назад
        </button>
        <button className="button" type="button" disabled={busy} onClick={onConfirm}>
          {busy ? 'Зберігаємо…' : label}
        </button>
      </div>
    </dialog>
  );
}
