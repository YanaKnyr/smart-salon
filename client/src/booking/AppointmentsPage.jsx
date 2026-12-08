import { useCallback, useEffect, useRef, useState } from 'react';
import { useModalDialog } from '../components/useModalDialog.js';
import { Link, useSearchParams } from 'react-router-dom';
import { bookingApi } from '../api.js';
import PageHeading from '../components/PageHeading.jsx';
import Pagination from '../components/Pagination.jsx';
import RequestState from '../components/RequestState.jsx';
import { useApiQuery } from '../components/useApiQuery.js';
import { formatDay, formatMoney, formatTime, fullName } from './format.js';
import SlotPicker from './SlotPicker.jsx';
import { isUpcomingVisit, loadVisitPage } from './visitQueries.js';

const statuses = {
  planned: 'Заплановано',
  in_progress: 'У процесі',
  done: 'Виконано',
  no_show: 'Не з’явився',
  cancelled: 'Скасовано',
};
const minLead = 2 * 3_600_000;
const tabs = [
  ['upcoming', 'Майбутні'],
  ['history', 'Історія'],
];

function canChange(visit, now) {
  return visit.status === 'planned' && Date.parse(visit.startAt) - now >= minLead;
}

function VisitRow({ visit, now, onAction }) {
  const changeable = canChange(visit, now);
  const start = Date.parse(visit.startAt);
  const duration = (Date.parse(visit.endAt) - start) / 60_000;

  return (
    <li className="visit-row">
      <div className="visit-time">
        <time dateTime={visit.startAt}>{formatDay(visit.startAt)}</time>
        <strong>
          {formatTime(visit.startAt)}–{formatTime(visit.endAt)}
        </strong>
      </div>
      <div>
        <h3>{visit.items.map((item) => item.name).join(', ')}</h3>
        <p>Майстер: {fullName(visit.master)}</p>
        <p className="muted">
          {duration} хв <span aria-hidden="true">·</span> {formatMoney(visit.price)}
        </p>
      </div>
      <div className="visit-actions">
        <span className={'status-chip status-' + visit.status}>
          {statuses[visit.status] || 'Статус недоступний'}
        </span>
        {visit.status === 'planned' && start >= now && (
          <>
            <div className="button-row">
              <button
                className="button button-outline"
                type="button"
                disabled={!changeable}
                onClick={(event) => onAction('move', visit, event.currentTarget)}
              >
                Перенести
              </button>
              <button
                className="button button-plain"
                type="button"
                disabled={!changeable}
                onClick={(event) => onAction('cancel', visit, event.currentTarget)}
              >
                Скасувати
              </button>
            </div>
            {!changeable && <small>Зміни доступні не пізніше ніж за 2 години до початку.</small>}
          </>
        )}
      </div>
    </li>
  );
}

function VisitDialog({ action, visit, onClose, onSuccess }) {
  const dialog = useModalDialog();
  const sending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [date, setDate] = useState('');
  const [startAt, setStartAt] = useState('');
  const [revision, setRevision] = useState(0);
  const move = action === 'move';

  async function confirm(event) {
    event.preventDefault();
    if (sending.current || (move && !startAt)) return;
    sending.current = true;
    setBusy(true);
    setError('');
    try {
      if (move) await bookingApi.reschedule(visit.id, startAt);
      else await bookingApi.cancel(visit.id);
      onSuccess(move ? 'Запис перенесено.' : 'Запис скасовано.');
    } catch (issue) {
      setError(
        issue.code === 'SLOT_TAKEN' ? 'Цей час щойно зайняли. Оберіть інший час.' : issue.message,
      );
      if (issue.code === 'SLOT_TAKEN') {
        setStartAt('');
        setRevision((value) => value + 1);
      }
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  return (
    <dialog
      ref={dialog}
      className={'visit-dialog' + (move ? ' visit-dialog-wide visit-dialog-calendar' : '')}
      aria-labelledby="visit-dialog-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!sending.current) onClose();
      }}
    >
      <h2 id="visit-dialog-title">{move ? 'Перенести запис' : 'Скасувати запис?'}</h2>
      <p>
        {formatDay(visit.startAt)}, {formatTime(visit.startAt)} за Києвом · {fullName(visit.master)}
      </p>
      {error && (
        <p className="notice notice-error" role="alert">
          {error}
        </p>
      )}
      {move && (
        <SlotPicker
          appointmentId={visit.id}
          date={date}
          startAt={startAt}
          onDate={(day) => {
            setDate(day);
            setStartAt('');
          }}
          onTime={setStartAt}
          revision={revision}
          excludeStart={visit.startAt}
        />
      )}
      <form onSubmit={confirm} aria-busy={busy}>
        {move && startAt && (
          <p>
            Новий час: {formatDay(startAt)}, {formatTime(startAt, true)}
          </p>
        )}
        <div className="button-row">
          <button className="button button-outline" type="button" disabled={busy} onClick={onClose}>
            Повернутися
          </button>
          <button className="button" type="submit" disabled={busy || (move && !startAt)}>
            {busy ? 'Зберігаємо…' : move ? 'Підтвердити перенесення' : 'Так, скасувати'}
          </button>
        </div>
      </form>
    </dialog>
  );
}

export default function AppointmentsPage() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'history' ? 'history' : 'upcoming';
  const [cursor, setCursor] = useState(null);
  const [action, setAction] = useState(null);
  const [notice, setNotice] = useState('');
  const [now, setNow] = useState(Date.now);
  const page = cursor?.tab === tab ? cursor.page : 1;
  const direction = cursor?.tab === tab ? cursor.direction : 1;
  const load = useCallback(
    (signal) => loadVisitPage({ page, direction, tab }, signal),
    [page, direction, tab],
  );
  const visits = useApiQuery(load);
  const upcoming = tab === 'upcoming';
  const items = (visits.data?.items ?? []).filter(
    (visit) => isUpcomingVisit(visit, now) === upcoming,
  );
  if (upcoming) items.reverse();

  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(interval);
  }, []);

  function open(type, visit, opener) {
    setNotice('');
    const current = Date.now();
    setNow(current);
    if (canChange(visit, current)) {
      opener.focus({ preventScroll: true });
      setAction({ type, visit });
    } else setNotice('Зміни доступні не пізніше ніж за 2 години до початку.');
  }

  function finish(message) {
    setAction(null);
    setNotice(message);
    visits.retry();
  }

  function chooseTab(next) {
    if (next === tab) return;
    setCursor(null);
    setParams(next === 'history' ? { tab: next } : {});
  }

  function onTabKey(event) {
    const key = event.key;
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(key)) return;
    event.preventDefault();
    const next = key === 'Home' ? 'upcoming' : key === 'End' || upcoming ? 'history' : 'upcoming';
    event.currentTarget.querySelector('#visit-tab-' + next)?.focus();
    chooseTab(next);
  }

  return (
    <>
      <PageHeading
        title="Мої записи"
        description="Час візитів показано за Києвом."
        action={
          <Link className="button" to="/client/book">
            Новий запис
          </Link>
        }
      />
      <div className="visit-tabs" role="tablist" aria-label="Записи" onKeyDown={onTabKey}>
        {tabs.map(([id, label]) => (
          <button
            key={id}
            id={'visit-tab-' + id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            aria-controls="visit-tab-panel"
            tabIndex={tab === id ? 0 : -1}
            onClick={() => chooseTab(id)}
          >
            {label}
          </button>
        ))}
      </div>
      {notice && (
        <p className="notice" role="status">
          {notice}
        </p>
      )}
      <section
        id="visit-tab-panel"
        className="visit-section"
        role="tabpanel"
        aria-labelledby={'visit-tab-' + tab}
        tabIndex="0"
      >
        <RequestState query={visits} loading="Завантажуємо ваші записи…" />
        {visits.data && (
          <>
            {items.length ? (
              <ul className="visit-list">
                {items.map((visit) => (
                  <VisitRow key={visit.id} visit={visit} now={now} onAction={open} />
                ))}
              </ul>
            ) : (
              <p className="muted">
                {upcoming
                  ? 'На цій сторінці немає майбутніх записів.'
                  : 'На цій сторінці історія порожня.'}
              </p>
            )}
            <Pagination
              result={visits.data}
              onPage={(next) =>
                setCursor({ tab, page: next, direction: next < visits.data.page ? -1 : 1 })
              }
            />
          </>
        )}
      </section>
      {action && (
        <VisitDialog
          action={action.type}
          visit={action.visit}
          onClose={() => setAction(null)}
          onSuccess={finish}
        />
      )}
    </>
  );
}
