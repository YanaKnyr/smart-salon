import { useCallback, useState } from 'react';
import { notificationsApi } from '../api.js';
import { formatTime } from '../booking/format.js';
import PageHeading from '../components/PageHeading.jsx';
import Pagination from '../components/Pagination.jsx';
import RequestState from '../components/RequestState.jsx';
import { useApiQuery } from '../components/useApiQuery.js';
import { visitDate } from '../operations/calendar.js';
import { useOperation } from '../operations/useOperation.js';

const types = {
  reminder: 'Нагадування',
  confirmation: 'Підтвердження',
  cancellation: 'Скасування',
};

export default function NotificationsPage() {
  const [filter, setFilter] = useState({ type: '', page: 1 });
  const notices = useApiQuery(
    useCallback((signal) => notificationsApi.list(filter, signal), [filter]),
  );
  const operation = useOperation();
  const mark = (id) =>
    operation.run(async () => {
      if (id) await notificationsApi.read(id);
      else await notificationsApi.readAll();
      notices.retry();
    });

  return (
    <>
      <PageHeading title="Сповіщення" label="КАБІНЕТ КЛІЄНТА" />
      <div className="ops-heading-row">
        <div className="button-row" role="group" aria-label="Тип сповіщення">
          {Object.entries({ '': 'Усі', ...types }).map(([type, label]) => (
            <button
              key={type}
              type="button"
              className={'button' + (filter.type === type ? '' : ' button-outline')}
              aria-pressed={filter.type === type}
              onClick={() => setFilter({ type, page: 1 })}
            >
              {label}
            </button>
          ))}
        </div>
        <button
          className="button button-outline"
          type="button"
          disabled={operation.busy || !notices.data?.total}
          onClick={() => mark()}
        >
          Позначити всі прочитаними
        </button>
      </div>
      {operation.error && (
        <p className="notice notice-error" role="alert">
          {operation.error.message}
        </p>
      )}
      <RequestState query={notices} loading="Завантажуємо сповіщення…" />
      {notices.data?.items.length === 0 && (
        <p className="notice">У цьому розділі поки немає сповіщень.</p>
      )}
      {notices.data && (
        <>
          <ul className="notification-list">
            {notices.data.items.map((notice) => (
              <li key={notice.id} className={notice.isRead ? undefined : 'notification-unread'}>
                <div className="notification-meta">
                  <span className="ops-status">{types[notice.type]}</span>
                  <time dateTime={notice.createdAt}>
                    {visitDate(notice.createdAt)}, {formatTime(notice.createdAt)}
                  </time>
                  {!notice.isRead && <strong>Непрочитане</strong>}
                </div>
                <p>{notice.message}</p>
                {!notice.isRead && (
                  <button
                    className="button button-outline"
                    type="button"
                    disabled={operation.busy}
                    onClick={() => mark(notice.id)}
                  >
                    Позначити прочитаним
                  </button>
                )}
              </li>
            ))}
          </ul>
          <Pagination result={notices.data} onPage={(page) => setFilter({ ...filter, page })} />
        </>
      )}
    </>
  );
}
