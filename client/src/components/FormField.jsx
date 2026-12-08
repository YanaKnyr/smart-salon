export default function FormField({ name, label, hint, error, ...input }) {
  const descriptions = [hint && `${name}-hint`, error && `${name}-error`].filter(Boolean);
  return (
    <div className="field">
      <label htmlFor={name}>{label}</label>
      <input
        id={name}
        name={name}
        required
        {...input}
        aria-invalid={error ? true : undefined}
        aria-describedby={descriptions.join(' ') || undefined}
      />
      {hint && <small id={`${name}-hint`}>{hint}</small>}
      {error && (
        <small id={`${name}-error`} className="error">
          {error}
        </small>
      )}
    </div>
  );
}
