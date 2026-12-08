const statusLabels = {
  planned: 'Заплановано',
  in_progress: 'У процесі',
  done: 'Виконано',
  no_show: 'Не з’явився',
  cancelled: 'Скасовано',
};
const money = (value) => value.replace('.', ',');
const numeric = (value) => String(value).replace('.', ',');
const day = (value) => value.split('-').reverse().join('.');
const active = (value) => (value ? 'Активний' : 'Деактивований');

function cell(value) {
  let text = String(value ?? '');
  if (/^[\p{White_Space}\p{Cc}\p{Cf}]*[=+\-@＝＋－＠]|^[\t\r\n]/u.test(text)) text = "'" + text;
  if (/[;"\r\n]/.test(text)) text = '"' + text.replaceAll('"', '""') + '"';
  return text;
}

const sections = {
  financial: (data) => [
    ['Показник', 'Дата або спосіб оплати', 'Кількість оплат', 'Виручка, грн', 'Середній чек, грн'],
    ...(data.payments
      ? [
          ['За період', '', data.payments, money(data.revenue), money(data.averageCheck)],
          ...data.byDay.map((row) => [
            'За день',
            day(row.day),
            row.payments,
            money(row.revenue),
            '',
          ]),
          ...data.byMethod.map((row) => [
            'За способом',
            row.method === 'cash' ? 'Готівка' : 'Картка',
            row.payments,
            money(row.revenue),
            '',
          ]),
        ]
      : []),
  ],
  masters: ({ items }) => [
    [
      'Майстер',
      'Стан',
      'Усього записів',
      ...Object.values(statusLabels),
      'Виручка, грн',
      'Зайнято, с',
      'Робочий час, с',
      'Завантаженість, %',
    ],
    ...items.map((row) => [
      row.name,
      active(row.isActive),
      row.total,
      ...Object.keys(statusLabels).map((status) => row.byStatus[status]),
      money(row.revenue),
      row.bookedSeconds,
      row.workingSeconds,
      numeric(row.loadPercent),
    ]),
  ],
  services: ({ items }) => [
    ['Послуга', 'Стан', 'Виконань', 'Сума цін у записах, грн'],
    ...items.map((row) => [
      row.name,
      row.isActive ? 'Активна' : 'Деактивована',
      row.completed,
      money(row.totalPrice),
    ]),
  ],
  attendance: (data) => [
    ['Показник', 'Кількість'],
    ...(data.total
      ? [
          ['Усього записів', data.total],
          ...Object.entries(statusLabels).map(([status, label]) => [label, data.byStatus[status]]),
          ['Нові клієнти', data.newClients],
          ['Повторні клієнти', data.repeatClients],
        ]
      : []),
  ],
};

function reportCsv(type, data) {
  return (
    '\uFEFF' +
    sections[type](data)
      .map((row) => row.map(cell).join(';'))
      .join('\r\n') +
    '\r\n'
  );
}

module.exports = { reportCsv };
