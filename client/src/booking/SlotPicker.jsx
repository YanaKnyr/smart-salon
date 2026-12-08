import { useCallback, useId, useState } from 'react';
import { bookingApi } from '../api.js';
import RequestState from '../components/RequestState.jsx';
import { useApiQuery } from '../components/useApiQuery.js';
import { formatDay, formatTime, kyivDay } from './format.js';

const dayMs = 86_400_000;
const maxCalendarDays = 60;
const weekdays = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Нд'];
const monthLabel = new Intl.DateTimeFormat('uk-UA', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

function shiftMonth(month, increment) {
  const date = new Date(month + '-01T00:00:00Z');
  date.setUTCMonth(date.getUTCMonth() + increment);
  return date.toISOString().slice(0, 7);
}

function monthDates(month) {
  const start = Date.parse(month + '-01T00:00:00Z');
  const end = Date.parse(shiftMonth(month, 1) + '-01T00:00:00Z');
  return Array.from({ length: (end - start) / dayMs }, (_, i) =>
    new Date(start + i * dayMs).toISOString().slice(0, 10),
  );
}

async function loadMonth(dates, criteria, signal) {
  const result = {};
  let index = 0;
  async function loadDates() {
    while (index < dates.length && !signal.aborted) {
      const date = dates[index++];
      result[date] = await bookingApi.slots({ ...criteria, date }, signal);
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, dates.length) }, loadDates));
  return result;
}

export default function SlotPicker({
  serviceIds,
  masterId,
  date,
  startAt,
  onDate,
  onTime,
  revision = 0,
  appointmentId,
  excludeStart,
}) {
  const id = useId();
  const today = kyivDay();
  const lastDay = new Date(Date.parse(today) + maxCalendarDays * dayMs).toISOString().slice(0, 10);
  const [month, setMonth] = useState((date || today).slice(0, 7));
  const dates = monthDates(month);
  const serviceKey = serviceIds?.join(',');
  const load = useCallback(
    (signal) =>
      loadMonth(
        monthDates(month).filter((day) => day >= today && day <= lastDay),
        { serviceIds: serviceKey?.split(','), masterId, appointmentId },
        signal,
      ),
    [month, today, lastDay, serviceKey, masterId, appointmentId, revision],
  );
  const availability = useApiQuery(load);
  const firstWeekday = (new Date(dates[0] + 'T00:00:00Z').getUTCDay() + 6) % 7;
  const slotsFor = (day) =>
    availability.data?.[day]?.filter((slot) => slot.startAt !== excludeStart) ?? [];
  const selectedSlots = date ? slotsFor(date) : [];
  const timeLabels = selectedSlots.map(({ startAt: start }) => formatTime(start));

  function changeMonth(offset) {
    setMonth(shiftMonth(month, offset));
    onDate('');
  }

  return (
    <section className="slot-picker" aria-labelledby={id + '-title'}>
      <h3 id={id + '-title'}>Дата й час</h3>
      <div className="calendar" aria-busy={availability.loading}>
        <div className="calendar-head">
          <button
            className="button button-outline month-arrow"
            type="button"
            aria-label="Попередній місяць"
            disabled={month <= today.slice(0, 7)}
            onClick={() => changeMonth(-1)}
          >
            <span aria-hidden="true">‹</span>
          </button>
          <strong aria-live="polite">{monthLabel.format(new Date(dates[0]))}</strong>
          <button
            className="button button-outline month-arrow"
            type="button"
            aria-label="Наступний місяць"
            disabled={month >= lastDay.slice(0, 7)}
            onClick={() => changeMonth(1)}
          >
            <span aria-hidden="true">›</span>
          </button>
        </div>
        <div className="calendar-days">
          {weekdays.map((day) => (
            <span className="weekday" key={day}>
              {day}
            </span>
          ))}
          {Array.from({ length: firstWeekday }, (_, i) => (
            <span key={'empty-' + i} aria-hidden="true" />
          ))}
          {dates.map((day) => {
            const available = slotsFor(day).length > 0;
            const status =
              availability.loading && day >= today && day <= lastDay
                ? 'перевіряємо наявність'
                : available
                  ? 'є вільний час'
                  : availability.error
                    ? 'наявність невідома'
                    : 'недоступно';
            return (
              <button
                key={day}
                className={'calendar-day' + (day === today ? ' today' : '')}
                type="button"
                disabled={!available}
                aria-label={formatDay(day + 'T12:00:00Z') + ', ' + status}
                aria-pressed={day === date}
                aria-current={day === today ? 'date' : undefined}
                onClick={() => onDate(day)}
              >
                {Number(day.slice(-2))}
              </button>
            );
          })}
        </div>
      </div>
      <RequestState query={availability} loading="Перевіряємо вільний час на цей місяць…" />
      {availability.data && !dates.some((day) => slotsFor(day).length) && (
        <p className="notice">
          У цьому місяці немає вільного часу. Перевірте інший місяць або майстра.
        </p>
      )}
      {availability.data && dates.some((day) => slotsFor(day).length) && !date && (
        <p className="muted">Оберіть доступну дату.</p>
      )}
      {availability.data && date && (
        <div className="slot-times">
          <h4>
            Вільний час <span className="muted">за Києвом</span>
          </h4>
          {selectedSlots.length === 0 && (
            <p className="notice">На цю дату більше немає вільного часу.</p>
          )}
          <div className="button-row">
            {selectedSlots.map(({ startAt: start }, index) => (
              <button
                className="button button-outline slot-time"
                key={start}
                type="button"
                aria-pressed={startAt === start}
                onClick={() => onTime(start)}
              >
                {formatTime(
                  start,
                  timeLabels.indexOf(timeLabels[index]) !==
                    timeLabels.lastIndexOf(timeLabels[index]),
                )}
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
