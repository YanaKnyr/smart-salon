import { kyivDay } from '../booking/format.js';
import { addDays, weekStart } from '../operations/calendar.js';

export const reportTitles = {
  financial: 'Фінансовий',
  masters: 'По майстрах',
  services: 'По послугах',
  attendance: 'По відвідуваності',
};

export function presetPeriod(preset = 'month', today = kyivDay()) {
  if (preset === 'week') {
    const from = weekStart(today);
    return { from, to: addDays(from, 6) };
  }
  const [year, month] = today.split('-').map(Number);
  const firstMonth = preset === 'quarter' ? Math.floor((month - 1) / 3) * 3 : month - 1;
  const monthCount = preset === 'quarter' ? 3 : 1;
  return {
    from: new Date(Date.UTC(year, firstMonth, 1)).toISOString().slice(0, 10),
    to: new Date(Date.UTC(year, firstMonth + monthCount, 0)).toISOString().slice(0, 10),
  };
}

const integer = new Intl.NumberFormat('uk-UA');
export const formatInteger = (value) => integer.format(value);
export function formatReportMoney(value) {
  const [whole, fraction = '00'] = String(value).split('.');
  return integer.format(BigInt(whole)) + ',' + fraction + ' грн';
}

export const formatPercent = (value) =>
  value.toLocaleString('uk-UA', { maximumFractionDigits: 2 }) + ' %';

export function formatDuration(seconds) {
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  return (hours ? formatInteger(hours) + ' год ' : '') + (minutes % 60) + ' хв';
}

export function reportHasData(type, data) {
  if (type === 'financial') return data.payments > 0;
  if (type === 'attendance') return data.total > 0;
  return data.items.length > 0;
}
