const zone = 'Europe/Kyiv';
const calendarDay = new Intl.DateTimeFormat('en-CA', {
  timeZone: zone,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
const date = new Intl.DateTimeFormat('uk-UA', {
  timeZone: zone,
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});
const time = new Intl.DateTimeFormat('uk-UA', {
  timeZone: zone,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});
const timeWithZone = new Intl.DateTimeFormat('uk-UA', {
  timeZone: zone,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZoneName: 'shortOffset',
});
const money = new Intl.NumberFormat('uk-UA', {
  style: 'currency',
  currency: 'UAH',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function kyivDay(value = Date.now()) {
  const parts = Object.fromEntries(
    calendarDay.formatToParts(new Date(value)).map(({ type, value: part }) => [type, part]),
  );
  return [parts.year, parts.month, parts.day].join('-');
}
export const formatDay = (value) => date.format(new Date(value));
export const formatTime = (value, showOffset = false) =>
  (showOffset ? timeWithZone : time).format(new Date(value));
export const formatMoney = (value) => money.format(value);
export const fullName = (person) => [person.firstName, person.lastName].filter(Boolean).join(' ');

export function serviceTotals(services) {
  return services.reduce(
    ({ duration, cents }, service) => ({
      duration: duration + service.durationMin,
      cents: cents + Math.round(service.price * 100),
    }),
    { duration: 0, cents: 0 },
  );
}

export function bookingLink(serviceId) {
  return serviceId ? '/client/book?service=' + serviceId : '/client/book';
}
