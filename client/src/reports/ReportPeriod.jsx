import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import FormField from '../components/FormField.jsx';
import { presetPeriod } from './reportFormat.js';

export function useReportPeriod() {
  const [params, setParams] = useSearchParams();
  const defaults = presetPeriod();
  return {
    from: params.get('from') || defaults.from,
    to: params.get('to') || defaults.to,
    apply: (period) => setParams(period),
  };
}

const presets = { month: 'Поточний місяць', week: 'Поточний тиждень', quarter: 'Поточний квартал' };

function matchingPreset({ from, to }) {
  return (
    Object.keys(presets).find((key) => {
      const period = presetPeriod(key);
      return period.from === from && period.to === to;
    }) ?? 'custom'
  );
}

export default function ReportPeriod({ from, to, apply, fields }) {
  const [draft, setDraft] = useState({ from, to });
  const [preset, setPreset] = useState(() => matchingPreset({ from, to }));
  const [error, setError] = useState('');
  function submit(event) {
    event.preventDefault();
    if (draft.from > draft.to) {
      setError('Дата завершення має бути не раніше дати початку.');
      return;
    }
    setError('');
    apply(draft);
  }

  return (
    <form className="report-filter ops-filter" onSubmit={submit} aria-label="Період звіту">
      <div className="field">
        <label htmlFor="report-preset">Період</label>
        <select
          id="report-preset"
          value={preset}
          onChange={(event) => {
            setPreset(event.target.value);
            if (event.target.value !== 'custom') setDraft(presetPeriod(event.target.value));
            setError('');
          }}
        >
          {Object.entries(presets).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
          <option value="custom">Довільний</option>
        </select>
      </div>
      <FormField
        name="from"
        label="Дата від"
        type="date"
        value={draft.from}
        onChange={(event) => {
          setError('');
          setPreset('custom');
          setDraft({ ...draft, from: event.target.value });
        }}
        error={draft.from === from ? fields?.from : undefined}
      />
      <FormField
        name="to"
        label="Дата до"
        type="date"
        value={draft.to}
        onChange={(event) => {
          setError('');
          setPreset('custom');
          setDraft({ ...draft, to: event.target.value });
        }}
        error={error || (draft.to === to ? fields?.to : undefined)}
      />
      <button className="button" type="submit">
        Сформувати
      </button>
    </form>
  );
}
