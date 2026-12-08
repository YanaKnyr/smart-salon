import { useCallback } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { staffApi } from '../api.js';
import { formatTime, kyivDay, fullName } from '../booking/format.js';
import PageHeading from '../components/PageHeading.jsx';
import RequestState from '../components/RequestState.jsx';
import { useApiQuery } from '../components/useApiQuery.js';
import { addDays, displayDate, visitStatuses, weekdays, weekStart } from './calendar.js';
const loadMasters = (signal) => staffApi.masters(signal);

export default function SchedulePage({ admin = false }) {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const requested = params.get('week');
  const validDate =
    /^[1-9]\d{3}-\d{2}-\d{2}$/.test(requested ?? '') &&
    Number.isFinite(Date.parse(requested)) &&
    addDays(requested, 0) === requested;
  const from = weekStart(validDate ? requested : undefined);
  const to = addDays(from, 6);
  const query = useApiQuery(
    useCallback((signal) => staffApi.schedule(id, { from, to }, signal), [id, from, to]),
  );
  const masters = useApiQuery(loadMasters, admin);
  const master = masters.data?.find((entry) => String(entry.id) === id);

  return (
    <>
      {admin && (
        <Link className="text-link" to="/admin/masters">
          До майстрів
        </Link>
      )}
      <PageHeading
        label={admin ? 'РОЗКЛАД МАЙСТРА' : 'КАБІНЕТ МАЙСТРА'}
        title={admin ? (master ? fullName(master) : 'Розклад майстра') : 'Мій розклад'}
      />
      <div className="ops-week-toolbar">
        <strong aria-live="polite">
          {displayDate(from)} — {displayDate(to)}
        </strong>
        <div className="button-row">
          <button
            className="button button-outline"
            type="button"
            onClick={() => setParams({ week: addDays(from, -7) })}
          >
            Попередній тиждень
          </button>
          <button className="button button-outline" type="button" onClick={() => setParams({})}>
            Поточний тиждень
          </button>
          <button
            className="button button-outline"
            type="button"
            onClick={() => setParams({ week: addDays(from, 7) })}
          >
            Наступний тиждень
          </button>
        </div>
      </div>
      <RequestState query={query} loading="Завантажуємо розклад…" />
      {query.data && (
        <div className="ops-week">
          {weekdays.map((label, i) => {
            const date = addDays(from, i);
            const visits = query.data.items.filter(
              (visit) =>
                kyivDay(visit.startAt) <= date &&
                kyivDay(new Date(visit.endAt).getTime() - 1) >= date,
            );
            return (
              <section className="ops-day" key={date} aria-label={label + ', ' + displayDate(date)}>
                <h2 aria-current={date === kyivDay() ? 'date' : undefined}>
                  {label} <time dateTime={date}>{displayDate(date)}</time>
                </h2>
                {visits.length ? (
                  <ul>
                    {visits.map((visit) => (
                      <li key={visit.id}>
                        <Link
                          to={(admin ? '/admin' : '/master') + '/appointments/' + visit.id}
                          state={{ back: locationPath(admin, id, from) }}
                        >
                          <span>
                            {formatTime(visit.startAt, true)}–{formatTime(visit.endAt, true)}
                          </span>
                          <strong>{fullName(visit.client)}</strong>
                          <small>{visit.items.map(({ name }) => name).join(', ')}</small>
                          <span className="ops-status">{visitStatuses[visit.status]}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="muted">Записів немає</p>
                )}
              </section>
            );
          })}
        </div>
      )}
    </>
  );
}

function locationPath(admin, id, from) {
  return (admin ? '/admin/masters/' + id + '/schedule' : '/master') + '?week=' + from;
}
