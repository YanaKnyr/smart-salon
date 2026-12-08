import { useRef, useState } from 'react';
import { ApiError } from '../api.js';

export function useFormRequest() {
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function submit(event, action) {
    event.preventDefault();
    if (pending.current) return;

    const form = event.currentTarget;
    const fields = {};
    for (const field of form.elements) {
      if (!field.name || !field.willValidate || field.validity.valid) continue;
      fields[field.name] = field.validity.typeMismatch
        ? 'Перевірте формат поля.'
        : field.type === 'checkbox'
          ? 'Підтвердьте згоду, щоб зареєструватися.'
          : 'Заповніть це поле.';
    }
    if (Object.keys(fields).length) {
      setError(new ApiError(400, 'VALIDATION', 'Перевірте позначені поля.', fields));
      form.elements.namedItem(Object.keys(fields)[0])?.focus();
      return;
    }

    pending.current = true;
    setBusy(true);
    setError(null);
    try {
      await action(Object.fromEntries(new FormData(form)));
    } catch (failure) {
      setError(failure);
      const first = Object.keys(failure.fields ?? {}).find((name) => form.elements.namedItem(name));
      if (first) form.elements.namedItem(first)?.focus();
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return { busy, error, submit, fields: error?.fields ?? {} };
}
