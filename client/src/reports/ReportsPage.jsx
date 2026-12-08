import { useCallback, useState } from 'react';
import { NavLink, Navigate, useParams, useSearchParams } from 'react-router-dom';
import { reportsApi } from '../api.js';
import PageHeading from '../components/PageHeading.jsx';
import RequestState from '../components/RequestState.jsx';
import { useApiQuery } from '../components/useApiQuery.js';
import ReportPeriod, { useReportPeriod } from './ReportPeriod.jsx';
import ReportData, { emptyReportMessage } from './ReportData.jsx';
import { reportHasData, reportTitles } from './reportFormat.js';
import './reports.css';

function ExportButton({ type, from, to }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function download() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const blob = await reportsApi.csv(type, { from, to });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = type + '_' + from + '_' + to + '.csv';
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="report-export">
      <button className="button button-outline" type="button" onClick={download} disabled={busy}>
        {busy ? 'Завантажуємо CSV…' : 'Експорт CSV'}
      </button>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

function Report({ type }) {
  const { from, to, apply } = useReportPeriod();
  const [params] = useSearchParams();
  const search = params.toString();
  const load = useCallback(
    (signal) => reportsApi.report(type, { from, to }, signal),
    [type, from, to],
  );
  const query = useApiQuery(load);

  return (
    <div className="report-workspace">
      <PageHeading title="Аналітичні звіти" />
      <nav className="report-tabs" aria-label="Види звітів">
        {Object.entries(reportTitles).map(([key, label]) => (
          <NavLink key={key} to={'/admin/reports/' + key + (search ? '?' + search : '')}>
            {label}
          </NavLink>
        ))}
      </nav>
      <div className="report-toolbar">
        <ReportPeriod
          key={from + ':' + to}
          from={from}
          to={to}
          apply={apply}
          fields={query.error?.fields}
        />
        {query.data && (
          <ExportButton key={[type, from, to].join(':')} type={type} from={from} to={to} />
        )}
      </div>
      <RequestState query={query} loading="Формуємо звіт…" />
      {query.data &&
        (reportHasData(type, query.data) ? (
          <ReportData type={type} data={query.data} />
        ) : (
          <p className="notice">{emptyReportMessage}</p>
        ))}
    </div>
  );
}

export default function ReportsPage() {
  const { type } = useParams();
  if (!Object.hasOwn(reportTitles, type)) return <Navigate replace to="/admin/reports/financial" />;
  return <Report type={type} />;
}
