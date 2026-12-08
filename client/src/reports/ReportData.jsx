import { displayDate, visitStatuses } from '../operations/calendar.js';
import {
  AttendanceChart,
  MasterChart,
  PaymentChart,
  RevenueChart,
  ServiceChart,
} from './ReportCharts.jsx';
import { formatDuration, formatInteger, formatPercent, formatReportMoney } from './reportFormat.js';

export const emptyReportMessage = 'За обраний період даних немає';

export function ReportKpis({ items }) {
  return (
    <dl className="report-kpis">
      {items.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export const financialKpis = (data) => [
  ['Виручка', formatReportMoney(data.revenue)],
  ['Кількість оплат', formatInteger(data.payments)],
  ['Середній чек', formatReportMoney(data.averageCheck)],
];

const attendanceKpis = (data) => [
  ['Усього записів', formatInteger(data.total)],
  ['Нові клієнти', formatInteger(data.newClients)],
  ['Повторні клієнти', formatInteger(data.repeatClients)],
];

export function ReportTable({ title, headers, children }) {
  return (
    <div className="ops-table-wrap" role="region" aria-label={title} tabIndex={0}>
      <table className="ops-table report-table">
        <caption>{title}</caption>
        <thead>
          <tr>
            {headers.map((header) => (
              <th key={header} scope="col">
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

function FinancialData({ data }) {
  return (
    <>
      <ReportKpis items={financialKpis(data)} />
      <div className="report-charts">
        <RevenueChart byDay={data.byDay} />
        <PaymentChart items={data.byMethod} />
      </div>
      <ReportTable title="Фінансові результати" headers={['Дата', 'Оплат', 'Виручка']}>
        {data.byDay.map(({ day, payments, revenue }) => (
          <tr key={day}>
            <th scope="row">{displayDate(day)}</th>
            <td>{formatInteger(payments)}</td>
            <td>{formatReportMoney(revenue)}</td>
          </tr>
        ))}
      </ReportTable>
    </>
  );
}

function MasterData({ data }) {
  const statusKeys = Object.keys(visitStatuses);
  return (
    <>
      <MasterChart items={data.items} />
      <ReportTable
        title="Результати майстрів"
        headers={[
          'Майстер',
          'Записів',
          ...Object.values(visitStatuses),
          'Виручка',
          'Робочий час',
          'Завантаженість',
        ]}
      >
        {data.items.map((row) => (
          <tr key={row.id}>
            <th scope="row">
              {row.name}
              {!row.isActive && <small className="muted report-cell-detail">Деактивований</small>}
            </th>
            <td>{formatInteger(row.total)}</td>
            {statusKeys.map((key) => (
              <td key={key}>{formatInteger(row.byStatus[key])}</td>
            ))}
            <td>{formatReportMoney(row.revenue)}</td>
            <td>{formatDuration(row.workingSeconds)}</td>
            <td>{formatPercent(row.loadPercent)}</td>
          </tr>
        ))}
      </ReportTable>
    </>
  );
}

function ServicesData({ data }) {
  return (
    <>
      <ServiceChart items={data.items} />
      <ReportTable
        title="Послуги за популярністю"
        headers={['Послуга', 'Виконань', 'Сума цін у записах']}
      >
        {data.items.map((row) => (
          <tr key={row.id}>
            <th scope="row">
              {row.name}
              {!row.isActive && <small className="muted report-cell-detail">Деактивована</small>}
            </th>
            <td>{formatInteger(row.completed)}</td>
            <td>{formatReportMoney(row.totalPrice)}</td>
          </tr>
        ))}
      </ReportTable>
    </>
  );
}

function AttendanceData({ data }) {
  return (
    <>
      <ReportKpis items={attendanceKpis(data)} />
      <AttendanceChart byStatus={data.byStatus} />
      <ReportTable title="Статуси записів" headers={['Статус', 'Кількість']}>
        {Object.entries(data.byStatus).map(([status, value]) => (
          <tr key={status}>
            <th scope="row">{visitStatuses[status]}</th>
            <td>{formatInteger(value)}</td>
          </tr>
        ))}
      </ReportTable>
    </>
  );
}

const views = {
  financial: FinancialData,
  masters: MasterData,
  services: ServicesData,
  attendance: AttendanceData,
};

export default function ReportData({ type, data }) {
  const View = views[type];
  return <View data={data} />;
}
