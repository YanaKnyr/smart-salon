import { useCallback, useState } from 'react';
import { shiftsApi, staffApi } from '../api.js';
import { formatTime, fullName, kyivDay } from '../booking/format.js';
import FormField from '../components/FormField.jsx';
import PageHeading from '../components/PageHeading.jsx';
import Pagination from '../components/Pagination.jsx';
import RequestState from '../components/RequestState.jsx';
import { useApiQuery } from '../components/useApiQuery.js';
import { addDays, displayDate, visitDate, weekdays, weekStart } from './calendar.js';
import ConfirmDialog from './ConfirmDialog.jsx';
import { useOperation } from './useOperation.js';

const types = {
  working: 'Робочий день',
  day_off: 'Вихідний',
  vacation: 'Відпустка',
  sick_leave: 'Лікарняний',
};
const loadMasters = (signal) => staffApi.masters(signal);
const shiftLabel = (shift) =>
  types[shift.type ?? 'working'] +
  (shift.startTime ? ' · ' + shift.startTime + '–' + shift.endTime : '');

function ConflictList({ conflicts }) {
  return conflicts.length ? (
    <ul className="ops-line-list">
      {conflicts.map((conflict) => (
        <li key={conflict.workDate}>
          <div>
            <strong>{displayDate(conflict.workDate)}</strong>
            {conflict.existingShift && <p>Поточна зміна · {shiftLabel(conflict.existingShift)}</p>}
            {conflict.appointments.length > 0 && (
              <p>
                Записи поза межами зміни ·{' '}
                {conflict.appointments.map(({ startAt }) => formatTime(startAt, true)).join(', ')}
              </p>
            )}
          </div>
        </li>
      ))}
    </ul>
  ) : (
    <p>Конфліктів не знайдено.</p>
  );
}

function ShiftEditor({ masterId, onSaved }) {
  const [type, setType] = useState('working');
  const [repeat, setRepeat] = useState('none');
  const [preview, setPreview] = useState(null);
  const [conflictMode, setConflictMode] = useState('');
  const [confirming, setConfirming] = useState(false);
  const operation = useOperation();
  const today = kyivDay();
  const working = type === 'working';

  function analyze(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const from = form.get('shift-from');
    const body = {
      masterId,
      type,
      repeat,
      from,
      to: repeat === 'none' ? from : form.get('shift-to'),
      ...(working && { startTime: form.get('startTime'), endTime: form.get('endTime') }),
      ...(repeat === 'weekly' && { weekdays: form.getAll('weekdays').map(Number) }),
    };
    setPreview(null);
    setConflictMode('');
    void operation.run(async () => {
      const data = await shiftsApi.create({ ...body, dryRun: true });
      setPreview({ body, ...data });
    });
  }

  function save() {
    return operation.run(async () => {
      try {
        const result = await shiftsApi.create({
          ...preview.body,
          conflictMode: conflictMode || undefined,
        });
        setConfirming(false);
        setPreview(null);
        onSaved(result);
      } catch (error) {
        if (error.code === 'SHIFT_CONFLICT' && error.details?.conflicts) {
          setPreview({ ...preview, conflicts: error.details.conflicts });
          setConfirming(false);
        }
        throw error;
      }
    });
  }

  return (
    <section className="ops-section">
      <h2>Запланувати зміни</h2>
      <form
        className="ops-filter"
        aria-label="Нова зміна"
        aria-busy={operation.busy}
        onSubmit={analyze}
        onChange={() => {
          setPreview(null);
          operation.clear();
        }}
      >
        <fieldset className="ops-filter ops-fields" disabled={operation.busy || confirming}>
          <legend className="ops-sr-only">Параметри зміни</legend>
          <div className="field">
            <label htmlFor="shift-type">Тип зміни</label>
            <select id="shift-type" value={type} onChange={(event) => setType(event.target.value)}>
              {Object.entries(types).map(([value, label]) => (
                <option value={value} key={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="shift-repeat">Повторення</label>
            <select
              id="shift-repeat"
              value={repeat}
              onChange={(event) => setRepeat(event.target.value)}
            >
              <option value="none">Один день</option>
              <option value="daily">Щодня</option>
              <option value="weekly">Щотижня</option>
            </select>
          </div>
          <FormField
            name="shift-from"
            label={repeat === 'none' ? 'Дата зміни' : 'Початкова дата'}
            type="date"
            defaultValue={today}
          />
          {repeat !== 'none' && (
            <FormField name="shift-to" label="Кінцева дата" type="date" defaultValue={today} />
          )}
          {working && (
            <>
              <FormField
                name="startTime"
                label="Початок зміни"
                type="time"
                defaultValue="09:00"
                error={operation.error?.fields.startTime}
              />
              <FormField
                name="endTime"
                label="Кінець зміни"
                type="time"
                defaultValue="18:00"
                error={operation.error?.fields.endTime}
              />
            </>
          )}
          {repeat === 'weekly' && (
            <fieldset className="ops-choices">
              <legend>Дні тижня</legend>
              {weekdays.map((day, i) => (
                <label key={day}>
                  <input type="checkbox" name="weekdays" value={i + 1} />
                  {day}
                </label>
              ))}
            </fieldset>
          )}
          <button className="button button-outline" type="submit">
            {operation.busy && !preview ? 'Перевіряємо…' : 'Перевірити графік'}
          </button>
        </fieldset>
      </form>
      {operation.error && !confirming && (
        <p className="notice notice-error" role="alert">
          {operation.error.message}
        </p>
      )}
      {preview && (
        <div className="ops-section">
          <h3>Попередній перегляд</h3>
          <p>
            {preview.shifts.length} змін · {shiftLabel(preview.shifts[0] ?? preview.body)}
          </p>
          <ul className="ops-dates">
            {preview.shifts.map(({ workDate }) => (
              <li key={workDate}>
                <time dateTime={workDate}>{displayDate(workDate)}</time>
              </li>
            ))}
          </ul>
          <ConflictList conflicts={preview.conflicts} />
          {preview.conflicts.length > 0 && (
            <div className="field">
              <label htmlFor="shift-conflict">Як вирішити конфлікти</label>
              <select
                id="shift-conflict"
                value={conflictMode}
                disabled={operation.busy}
                onChange={(event) => setConflictMode(event.target.value)}
              >
                <option value="">Оберіть дію</option>
                <option value="skip">Пропустити конфліктні дати</option>
                <option value="replace">Замінити, якщо записи залишаються в межах зміни</option>
                <option value="replace_and_cancel">Замінити й скасувати непокриті записи</option>
              </select>
            </div>
          )}
          <button
            className="button"
            type="button"
            disabled={
              operation.busy ||
              !preview.shifts.length ||
              (preview.conflicts.length > 0 && !conflictMode)
            }
            onClick={(event) => {
              if (conflictMode === 'replace_and_cancel') {
                event.currentTarget.focus({ preventScroll: true });
                operation.clear();
                setConfirming(true);
              } else void save();
            }}
          >
            Зберегти графік
          </button>
        </div>
      )}
      {confirming && (
        <ConfirmDialog
          title="Замінити зміни й скасувати записи?"
          label="Замінити й скасувати"
          busy={operation.busy}
          error={operation.error}
          onClose={() => setConfirming(false)}
          onConfirm={save}
        >
          <p>Записи поза межами нового графіка буде скасовано.</p>
        </ConfirmDialog>
      )}
    </section>
  );
}

function ShiftList({ masterId, filters, setFilters, revision, onRemoved }) {
  const query = useApiQuery(
    useCallback(
      (signal) => shiftsApi.list(masterId, filters, signal),
      [masterId, filters, revision],
    ),
  );
  const [removing, setRemoving] = useState(null);
  const operation = useOperation();
  const appointments = operation.error?.details?.appointments;
  const needsCancellation = operation.error?.code === 'SHIFT_HAS_APPOINTMENTS';
  const week =
    query.data &&
    weekStart(filters.from) === filters.from &&
    addDays(filters.from, 6) === filters.to;

  function moveWeek(offset) {
    const from = offset === 0 ? weekStart() : addDays(weekStart(filters.from), offset * 7);
    setFilters({ from, to: addDays(from, 6), page: 1 });
  }

  function removeButton(shift) {
    return (
      <button
        className="text-link"
        type="button"
        onClick={(event) => {
          event.currentTarget.focus({ preventScroll: true });
          operation.clear();
          setRemoving(shift);
        }}
      >
        Видалити
      </button>
    );
  }

  return (
    <section className="ops-section">
      <h2>Графік майстра</h2>
      <div className="button-row">
        <button className="button button-outline" type="button" onClick={() => moveWeek(-1)}>
          Попередній тиждень
        </button>
        <button className="button button-outline" type="button" onClick={() => moveWeek(0)}>
          Поточний тиждень
        </button>
        <button className="button button-outline" type="button" onClick={() => moveWeek(1)}>
          Наступний тиждень
        </button>
      </div>
      <form
        className="ops-inline-form"
        key={filters.from + '/' + filters.to}
        onSubmit={(event) => {
          event.preventDefault();
          const input = new FormData(event.currentTarget);
          setFilters({ from: input.get('range-from'), to: input.get('range-to'), page: 1 });
        }}
      >
        <FormField name="range-from" label="Дата від" type="date" defaultValue={filters.from} />
        <FormField name="range-to" label="Дата до" type="date" defaultValue={filters.to} />
        <button className="button button-outline" type="submit">
          Показати
        </button>
      </form>
      <RequestState query={query} loading="Завантажуємо зміни…" />
      {query.data && (
        <>
          {week ? (
            <div className="ops-week">
              {weekdays.map((day, i) => {
                const date = addDays(filters.from, i);
                const shift = query.data.items.find(({ workDate }) => workDate === date);
                return (
                  <section
                    className="ops-day"
                    key={date}
                    aria-label={day + ', ' + displayDate(date)}
                  >
                    <h3>
                      {day} <time dateTime={date}>{displayDate(date)}</time>
                    </h3>
                    {shift ? (
                      <>
                        <p>{shiftLabel(shift)}</p>
                        {removeButton(shift)}
                      </>
                    ) : (
                      <p className="muted">Зміни немає</p>
                    )}
                  </section>
                );
              })}
            </div>
          ) : query.data.items.length ? (
            <ul className="ops-line-list">
              {query.data.items.map((shift) => (
                <li key={shift.id}>
                  <span>
                    <strong>{displayDate(shift.workDate)}</strong> · {shiftLabel(shift)}
                  </span>
                  {removeButton(shift)}
                </li>
              ))}
            </ul>
          ) : (
            <p className="notice">Змін у цьому періоді немає.</p>
          )}
          <Pagination result={query.data} onPage={(page) => setFilters({ ...filters, page })} />
        </>
      )}
      {removing && (
        <ConfirmDialog
          title={needsCancellation ? 'Видалити зміну й скасувати записи?' : 'Видалити зміну?'}
          label={needsCancellation ? 'Видалити й скасувати записи' : 'Видалити зміну'}
          onClose={() => setRemoving(null)}
          busy={operation.busy}
          error={operation.error}
          onConfirm={() =>
            operation.run(async () => {
              await shiftsApi.remove(removing.id, needsCancellation);
              setRemoving(null);
              onRemoved();
            })
          }
        >
          <p>
            {displayDate(removing.workDate)} · {shiftLabel(removing)}
          </p>
          {appointments && (
            <ul>
              {appointments.map(({ id, startAt }) => (
                <li key={id}>
                  {visitDate(startAt)}, {formatTime(startAt, true)}
                </li>
              ))}
            </ul>
          )}
        </ConfirmDialog>
      )}
    </section>
  );
}

export default function ShiftsPage() {
  const masters = useApiQuery(loadMasters);
  const [masterId, setMasterId] = useState('');
  const [filters, setFilters] = useState(() => ({
    from: weekStart(),
    to: addDays(weekStart(), 6),
    page: 1,
  }));
  const [revision, setRevision] = useState(0);
  const [notice, setNotice] = useState('');
  const master = masters.data?.find(({ id }) => String(id) === masterId);

  function reload(message) {
    setNotice(message);
    setRevision((value) => value + 1);
  }

  return (
    <>
      <PageHeading label="КАБІНЕТ АДМІНІСТРАТОРА" title="Робочі зміни" />
      <RequestState query={masters} loading="Завантажуємо майстрів…" />
      {masters.data && (
        <div className="field ops-picker">
          <label htmlFor="shift-master">Майстер</label>
          <select
            id="shift-master"
            value={masterId}
            onChange={(event) => {
              setMasterId(event.target.value);
              setNotice('');
            }}
          >
            <option value="">Оберіть майстра</option>
            {masters.data.map((option) => (
              <option key={option.id} value={option.id}>
                {fullName(option)}
                {option.isActive ? '' : ' (деактивовано)'}
              </option>
            ))}
          </select>
        </div>
      )}
      {notice && (
        <p className="notice" role="status">
          {notice}
        </p>
      )}
      {master && (
        <>
          {master.isActive && (
            <ShiftEditor
              masterId={masterId}
              key={'editor-' + masterId}
              onSaved={(result) => {
                reload(
                  'Створено ' +
                    result.created.length +
                    ' · Замінено ' +
                    result.replaced.length +
                    ' · Пропущено ' +
                    result.skipped.length +
                    ' · Скасовано записів ' +
                    result.cancelledAppointmentIds.length +
                    '.',
                );
              }}
            />
          )}
          <ShiftList
            key={'list-' + masterId}
            masterId={masterId}
            filters={filters}
            setFilters={setFilters}
            revision={revision}
            onRemoved={() => reload('Зміну видалено.')}
          />
        </>
      )}
    </>
  );
}
