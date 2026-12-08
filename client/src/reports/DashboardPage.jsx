import { useCallback } from 'react';
import { Link } from 'react-router-dom';
import { reportsApi } from '../api.js';
import { formatTime } from '../booking/format.js';
import PageHeading from '../components/PageHeading.jsx';
import RequestState from '../components/RequestState.jsx';
import { useApiQuery } from '../components/useApiQuery.js';
import { displayDate, visitStatuses } from '../operations/calendar.js';
import ReportPeriod, { useReportPeriod } from './ReportPeriod.jsx';
import { AttendanceChart, MasterChart, RevenueChart, ServiceChart } from './ReportCharts.jsx';
import { emptyReportMessage, financialKpis, ReportKpis, ReportTable } from './ReportData.jsx';
import { formatInteger, formatReportMoney } from './reportFormat.js';
import './reports.css';

function Today({ today, salon }) {
  return (
    <section className="report-section" aria-labelledby="today-heading">
      <div className="report-section-heading">
        <h2 id="today-heading">Салон сьогодні · {displayDate(today.date)}</h2>
        <Link className="text-link" to="/admin/appointments">
          Журнал записів
        </Link>
      </div>
      <ReportKpis
        items={[
          ['Записів сьогодні', formatInteger(today.appointments)],
          ['Дохід сьогодні', formatReportMoney(today.revenue)],
          ['Дохід за поточний місяць', formatReportMoney(salon.monthRevenue)],
          ['Клієнтів у базі', formatInteger(salon.clients)],
          ['Активні майстри', formatInteger(salon.activeMasters)],
        ]}
      />
      {today.visits.length ? (
        <ReportTable
          title="Записи на сьогодні"
          headers={['Час', 'Клієнт', 'Послуги', 'Майстер', 'Статус', 'Дії']}
        >
          {today.visits.map((visit) => (
            <tr key={visit.id}>
              <th scope="row">
                <time dateTime={visit.startAt}>{formatTime(visit.startAt)}</time>
              </th>
              <td>{visit.client}</td>
              <td>{visit.services.join(', ') || '—'}</td>
              <td>{visit.master}</td>
              <td>{visitStatuses[visit.status]}</td>
              <td>
                <Link
                  className="text-link"
                  to={'/admin/appointments/' + visit.id}
                  state={{ back: '/admin' }}
                >
                  Деталі
                </Link>
              </td>
            </tr>
          ))}
        </ReportTable>
      ) : (
        <p className="notice">Сьогодні записів немає.</p>
      )}
      {today.appointments > today.visits.length && (
        <Link
          className="text-link"
          to={'/admin/appointments?from=' + today.date + '&to=' + today.date}
        >
          Усі записи на сьогодні
        </Link>
      )}
    </section>
  );
}

export default function DashboardPage() {
  const { from, to, apply } = useReportPeriod();
  const load = useCallback((signal) => reportsApi.summary({ from, to }, signal), [from, to]);
  const query = useApiQuery(load);
  const data = query.data;

  return (
    <div className="report-workspace">
      <PageHeading
        title="Огляд салону"
        action={
          <Link className="button button-outline" to="/admin/reports/financial">
            Аналітичні звіти
          </Link>
        }
      />
      <ReportPeriod
        key={from + ':' + to}
        from={from}
        to={to}
        apply={apply}
        fields={query.error?.fields}
      />
      <RequestState query={query} loading="Завантажуємо показники салону…" />
      {data && (
        <>
          <section className="report-section" aria-labelledby="period-heading">
            <h2 id="period-heading">За обраний період</h2>
            <ReportKpis
              items={[
                ...financialKpis(data.financial),
                ['Виконані візити', formatInteger(data.attendance.byStatus.done ?? 0)],
                ['Нові клієнти', formatInteger(data.attendance.newClients)],
              ]}
            />
            {data.financial.payments || data.attendance.total || data.masters.items.length ? (
              <div className="report-charts">
                <RevenueChart byDay={data.financial.byDay} />
                <AttendanceChart byStatus={data.attendance.byStatus} />
                <ServiceChart items={data.services.items} />
                <MasterChart items={data.masters.items} />
              </div>
            ) : (
              <p className="notice">{emptyReportMessage}</p>
            )}
          </section>
          <Today today={data.today} salon={data.salon} />
        </>
      )}
    </div>
  );
}
