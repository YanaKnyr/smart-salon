import { LinePath } from '@visx/shape';
import { displayDate, visitStatuses } from '../operations/calendar.js';
import { formatInteger, formatPercent, formatReportMoney } from './reportFormat.js';

export function RevenueChart({ byDay }) {
  if (!byDay.length) return null;
  const maximum = Math.max(...byDay.map((row) => Number(row.revenue)), 1);
  const peak = byDay.reduce((top, day) => (Number(day.revenue) > Number(top.revenue) ? day : top));
  const x = (_day, index) => (byDay.length === 1 ? 300 : 8 + (index * 584) / (byDay.length - 1));
  const y = (day) => 142 - (130 * Number(day.revenue)) / maximum;
  return (
    <figure className="report-chart">
      <figcaption>
        <h2>Виручка за днями</h2>
      </figcaption>
      <p className="report-chart-note">
        Максимум {formatReportMoney(peak.revenue)} · {displayDate(peak.day)}
      </p>
      <svg viewBox="0 0 600 154" role="img" aria-label="Лінійний графік виручки в гривнях">
        <path className="report-gridlines" d="M8 12H592 M8 77H592 M8 142H592" />
        <LinePath data={byDay} x={x} y={y} className="report-line" />
        {byDay.length <= 45 &&
          byDay.map((row, index) => (
            <circle key={row.day} cx={x(row, index)} cy={y(row)} r="3" className="report-point">
              <title>
                {displayDate(row.day)} · {formatReportMoney(row.revenue)}
              </title>
            </circle>
          ))}
      </svg>
      <div className="report-chart-dates">
        <time dateTime={byDay[0].day}>{displayDate(byDay[0].day)}</time>
        {byDay.length > 1 && (
          <time dateTime={byDay.at(-1).day}>{displayDate(byDay.at(-1).day)}</time>
        )}
      </div>
    </figure>
  );
}

function Bars({ title, items, format = formatInteger, baseline = 1 }) {
  if (!items.length) return null;
  const maximum = Math.max(...items.map(({ value }) => Number(value)), baseline);
  return (
    <figure className="report-chart">
      <figcaption>
        <h2>{title}</h2>
      </figcaption>
      <ul className="report-bars">
        {items.map(({ id, label, value }) => (
          <li key={id}>
            <div>
              <span>{label}</span>
              <strong>{format(value)}</strong>
            </div>
            <div className="report-bar-track" aria-hidden="true">
              <span style={{ width: (Number(value) / maximum) * 100 + '%' }} />
            </div>
          </li>
        ))}
      </ul>
    </figure>
  );
}

export function PaymentChart({ items }) {
  return (
    <Bars
      title="Способи оплати"
      format={formatReportMoney}
      items={items.map(({ method, revenue }) => ({
        id: method,
        value: revenue,
        label: method === 'cash' ? 'Готівка' : 'Картка',
      }))}
    />
  );
}

export function AttendanceChart({ byStatus }) {
  return (
    <Bars
      title="Записи за статусами"
      items={Object.entries(byStatus).map(([id, value]) => ({
        id,
        label: visitStatuses[id],
        value,
      }))}
    />
  );
}

export function ServiceChart({ items }) {
  if (!items.length) return null;
  return (
    <figure className="report-chart">
      <figcaption>
        <h2>Найпопулярніші послуги</h2>
      </figcaption>
      <ul className="report-columns">
        {items.slice(0, 5).map(({ id, name, completed }) => (
          <li key={id}>
            <strong>{formatInteger(completed)}</strong>
            <div className="report-column-track" aria-hidden="true">
              <span style={{ height: (completed / items[0].completed) * 100 + '%' }} />
            </div>
            <span>{name}</span>
          </li>
        ))}
      </ul>
    </figure>
  );
}

export function MasterChart({ items }) {
  const busiest = [...items].sort((a, b) => b.loadPercent - a.loadPercent).slice(0, 5);
  return (
    <Bars
      title="Завантаженість майстрів"
      format={formatPercent}
      baseline={100}
      items={busiest.map(({ id, name, loadPercent }) => ({ id, label: name, value: loadPercent }))}
    />
  );
}
