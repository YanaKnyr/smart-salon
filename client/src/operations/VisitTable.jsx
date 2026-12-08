import { Link } from 'react-router-dom';
import { formatMoney, formatTime, fullName } from '../booking/format.js';
import { visitDate, visitStatuses } from './calendar.js';

export default function VisitTable({ items, showClient = true, back }) {
  if (!items.length) return <p className="notice">Записів немає.</p>;
  return (
    <div className="ops-table-wrap" role="region" aria-label="Таблиця записів" tabIndex={0}>
      <table className="ops-table">
        <caption className="ops-sr-only">Записи</caption>
        <thead>
          <tr>
            <th scope="col">Дата й час</th>
            {showClient && <th scope="col">Клієнт</th>}
            <th scope="col">Майстер</th>
            <th scope="col">Послуги</th>
            <th scope="col">Сума</th>
            <th scope="col">Статус</th>
            <th scope="col">Оплата</th>
            <th scope="col">Дії</th>
          </tr>
        </thead>
        <tbody>
          {items.map((visit) => (
            <tr key={visit.id}>
              <td>
                {visitDate(visit.startAt)}{' '}
                <time dateTime={visit.startAt}>{formatTime(visit.startAt)}</time>
              </td>
              {showClient && <td>{fullName(visit.client)}</td>}
              <td>{fullName(visit.master)}</td>
              <td>{visit.items.map(({ name }) => name).join(', ')}</td>
              <td>{formatMoney(visit.payment?.amount ?? visit.price)}</td>
              <td>
                <span className="ops-status">{visitStatuses[visit.status]}</span>
              </td>
              <td>{visit.isPaid ? 'Оплачено' : '—'}</td>
              <td>
                <div className="ops-actions">
                  <Link
                    className="text-link"
                    to={'/admin/appointments/' + visit.id}
                    state={back ? { back } : undefined}
                  >
                    Деталі
                  </Link>
                  {visit.status === 'done' && !visit.isPaid && (
                    <Link
                      className="text-link"
                      to={'/admin/appointments/' + visit.id + '#payment-heading'}
                      state={back ? { back } : undefined}
                    >
                      Оплатити
                    </Link>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
