import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { bookingApi, catalogApi, operationsApi } from '../api.js';
import { formatMoney, formatTime, fullName } from '../booking/format.js';
import SlotPicker from '../booking/SlotPicker.jsx';
import PageHeading from '../components/PageHeading.jsx';
import RequestState from '../components/RequestState.jsx';
import { useApiQuery } from '../components/useApiQuery.js';
import ConfirmDialog from './ConfirmDialog.jsx';
import { useOperation } from './useOperation.js';
import { visitDate, visitStatuses } from './calendar.js';

const statusActions = {
  in_progress: 'Почати візит',
  done: 'Завершити візит',
  no_show: 'Клієнт не з’явився',
  cancel: 'Скасувати запис',
};
const methods = { cash: 'Готівка', card: 'Картка' };
const dateTime = (value) => (value ? visitDate(value) + ', ' + formatTime(value, true) : '—');

function PaymentAmounts({ payment }) {
  return (
    <dl className="ops-description">
      <dt>Початкова сума</dt>
      <dd>{formatMoney(payment.subtotal)}</dd>
      <dt>Персональна знижка</dt>
      <dd>{payment.discountPercent}%</dd>
      <dt>Сума знижки</dt>
      <dd>{formatMoney(payment.discountAmount)}</dd>
      <dt>Підсумок</dt>
      <dd>
        <strong>{formatMoney(payment.amount)}</strong>
      </dd>
    </dl>
  );
}

function PaymentPanel({ visit, onChange }) {
  const { hash } = useLocation();
  const heading = useRef(null);
  const [method, setMethod] = useState('cash');
  const [confirm, setConfirm] = useState(false);
  const operation = useOperation();
  const quote = useApiQuery(
    useCallback((signal) => operationsApi.previewPayment(visit.id, signal), [visit.id]),
    !visit.payment,
  );
  const paid = visit.payment;
  useEffect(() => {
    if (hash === '#payment-heading') heading.current.focus();
  }, [hash]);
  return (
    <section className="ops-section" aria-labelledby="payment-heading">
      <h2 id="payment-heading" ref={heading} tabIndex={-1}>
        {paid ? 'Оплату проведено' : 'Оплата'}
      </h2>
      {paid ? (
        <>
          <PaymentAmounts payment={paid} />
          <dl className="ops-description">
            <dt>Спосіб</dt>
            <dd>{methods[paid.method]}</dd>
            <dt>Дата оплати</dt>
            <dd>{dateTime(paid.paidAt)}</dd>
          </dl>
        </>
      ) : (
        <>
          <RequestState query={quote} loading="Розраховуємо суму…" />
          {quote.error?.code === 'ALREADY_PAID' && (
            <button className="button button-outline" onClick={onChange}>
              Оновити запис
            </button>
          )}
          {quote.data && (
            <>
              <PaymentAmounts payment={quote.data} />
              <div className="ops-inline-form">
                <div className="field">
                  <label htmlFor="payment-method">Спосіб оплати</label>
                  <select
                    id="payment-method"
                    value={method}
                    onChange={(event) => setMethod(event.target.value)}
                  >
                    {Object.entries(methods).map(([key, label]) => (
                      <option value={key} key={key}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  className="button"
                  onClick={(event) => {
                    event.currentTarget.focus({ preventScroll: true });
                    operation.clear();
                    setConfirm(true);
                  }}
                >
                  Провести оплату
                </button>
              </div>
            </>
          )}
        </>
      )}
      {confirm && quote.data && (
        <ConfirmDialog
          title="Підтвердити оплату?"
          label="Підтвердити оплату"
          busy={operation.busy}
          error={operation.error}
          onClose={() => setConfirm(false)}
          onConfirm={() =>
            operation.run(async () => {
              await operationsApi.pay(visit.id, method);
              setConfirm(false);
              onChange();
            })
          }
        >
          <p>
            {methods[method]} · {formatMoney(quote.data.amount)}
          </p>
          {operation.error?.code === 'ALREADY_PAID' && (
            <button
              className="button button-outline"
              onClick={() => {
                setConfirm(false);
                onChange();
              }}
            >
              Оновити запис
            </button>
          )}
        </ConfirmDialog>
      )}
    </section>
  );
}

function RescheduleForm({ visit, onClose, onChange }) {
  const operation = useOperation();
  const [masterId, setMasterId] = useState(String(visit.master.id));
  const [date, setDate] = useState('');
  const [startAt, setStartAt] = useState('');
  const [revision, setRevision] = useState(0);
  const key = visit.items.map(({ serviceId }) => serviceId).join(',');
  const masters = useApiQuery(
    useCallback((signal) => catalogApi.masters(key.split(','), signal), [key]),
  );
  return (
    <section className="ops-section" aria-labelledby="move-visit">
      <h2 id="move-visit">Перенести запис</h2>
      <RequestState query={masters} loading="Завантажуємо майстрів…" />
      {masters.data && (
        <div className="field">
          <label htmlFor="move-master">Майстер</label>
          <select
            id="move-master"
            value={masterId}
            onChange={(event) => {
              setMasterId(event.target.value);
              setStartAt('');
            }}
          >
            {!masters.data.some(({ id }) => String(id) === String(visit.master.id)) && (
              <option value={visit.master.id}>{fullName(visit.master)}</option>
            )}
            {masters.data.map((master) => (
              <option key={master.id} value={master.id}>
                {fullName(master)}
              </option>
            ))}
          </select>
        </div>
      )}
      <SlotPicker
        appointmentId={visit.id}
        masterId={masterId}
        date={date}
        startAt={startAt}
        onDate={(value) => {
          setDate(value);
          setStartAt('');
        }}
        onTime={setStartAt}
        revision={revision}
        excludeStart={String(visit.master.id) === masterId ? visit.startAt : undefined}
      />
      {operation.error && (
        <p className="notice notice-error" role="alert">
          {operation.error.message}
        </p>
      )}
      <div className="button-row">
        <button className="button button-outline" disabled={operation.busy} onClick={onClose}>
          Назад до деталей
        </button>
        <button
          className="button"
          disabled={operation.busy || !startAt}
          onClick={() =>
            operation.run(async () => {
              try {
                await bookingApi.reschedule(visit.id, startAt, masterId);
              } catch (error) {
                if (error.code === 'SLOT_TAKEN') {
                  setStartAt('');
                  setRevision((value) => value + 1);
                }
                throw error;
              }
              onChange();
            })
          }
        >
          Підтвердити перенесення
        </button>
      </div>
    </section>
  );
}

export default function VisitPage({ admin = false }) {
  const { id } = useParams();
  const { state } = useLocation();
  const query = useApiQuery(useCallback((signal) => operationsApi.visit(id, signal), [id]));
  const [action, setAction] = useState('');
  const [moving, setMoving] = useState(false);
  const operation = useOperation();
  const visit = query.data;
  const actions = visit?.status === 'in_progress' ? ['done'] : [];
  if (visit?.status === 'planned') {
    actions.push('in_progress');
    if (Date.parse(visit.startAt) <= Date.now()) actions.push('no_show');
    if (admin) actions.push('cancel');
  }
  function refresh() {
    setMoving(false);
    setAction('');
    query.retry();
  }
  return (
    <>
      <Link className="text-link" to={state?.back ?? (admin ? '/admin/appointments' : '/master')}>
        Назад до записів
      </Link>
      <PageHeading label={admin ? 'ЖУРНАЛ ЗАПИСІВ' : 'МІЙ РОЗКЛАД'} title="Деталі запису" />
      <RequestState query={query} loading="Завантажуємо запис…" />
      {visit && (
        <>
          <section className="ops-section">
            <h2>{fullName(visit.client)}</h2>
            <dl className="ops-description">
              <dt>Статус</dt>
              <dd>
                <span className="ops-status">{visitStatuses[visit.status]}</span>
              </dd>
              {admin && (
                <>
                  <dt>Майстер</dt>
                  <dd>{fullName(visit.master)}</dd>
                </>
              )}
              <dt>Запланований початок</dt>
              <dd>{dateTime(visit.startAt)}</dd>
              <dt>Заплановане завершення</dt>
              <dd>{dateTime(visit.endAt)}</dd>
              <dt>Фактичний початок</dt>
              <dd>{dateTime(visit.actualStartAt)}</dd>
              <dt>Фактичне завершення</dt>
              <dd>{dateTime(visit.actualEndAt)}</dd>
            </dl>
            <h3>Послуги</h3>
            <ul className="ops-line-list">
              {visit.items.map((item, i) => (
                <li key={item.serviceId ?? i}>
                  <span>{item.name}</span>
                  <span>
                    {item.durationMin} хв{admin ? ' · ' + formatMoney(item.price) : ''}
                  </span>
                </li>
              ))}
            </ul>
            {!moving && (
              <div className="button-row">
                {actions.map((key) => (
                  <button
                    className={'button' + (key === 'cancel' ? ' button-outline' : '')}
                    key={key}
                    onClick={(event) => {
                      event.currentTarget.focus({ preventScroll: true });
                      operation.clear();
                      setAction(key);
                    }}
                  >
                    {statusActions[key]}
                  </button>
                ))}
                {admin && visit.status === 'planned' && (
                  <button className="button button-outline" onClick={() => setMoving(true)}>
                    Перенести запис
                  </button>
                )}
              </div>
            )}
          </section>
          {moving && visit.status === 'planned' && (
            <RescheduleForm visit={visit} onClose={() => setMoving(false)} onChange={refresh} />
          )}
          {admin && visit.id && visit.status === 'done' && (
            <PaymentPanel visit={visit} onChange={refresh} />
          )}
          {action && (
            <ConfirmDialog
              title={statusActions[action] + '?'}
              label={statusActions[action]}
              onClose={() => setAction('')}
              busy={operation.busy}
              error={operation.error}
              onConfirm={() =>
                operation.run(async () => {
                  if (action === 'cancel') await bookingApi.cancel(id);
                  else await operationsApi.status(id, action);
                  refresh();
                })
              }
            >
              <p>
                {fullName(visit.client)} · {dateTime(visit.startAt)}
              </p>
            </ConfirmDialog>
          )}
        </>
      )}
    </>
  );
}
