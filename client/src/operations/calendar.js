import { kyivDay } from '../booking/format.js';

export const weekdays = [
  'Понеділок',
  'Вівторок',
  'Середа',
  'Четвер',
  'П’ятниця',
  'Субота',
  'Неділя',
];

export function addDays(date, days) {
  const day = new Date(date + 'T00:00:00Z');
  day.setUTCDate(day.getUTCDate() + days);
  return day.toISOString().slice(0, 10);
}

export function weekStart(date = kyivDay()) {
  const weekday = new Date(date + 'T00:00:00Z').getUTCDay();
  return addDays(date, -((weekday + 6) % 7));
}

export function displayDate(date) {
  return date.split('-').reverse().join('.');
}

export function visitDate(instant) {
  return displayDate(kyivDay(instant));
}

export const visitStatuses = {
  planned: 'Заплановано',
  in_progress: 'Триває',
  done: 'Виконано',
  no_show: 'Неявка',
  cancelled: 'Скасовано',
};
