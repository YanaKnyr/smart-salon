const nodemailer = require('nodemailer');
const { DateTime } = require('luxon');
const { zone } = require('../shifts/shiftDates');

const subjects = {
  confirmation: 'Запис підтверджено',
  rescheduled: 'Запис перенесено',
  cancellation: 'Запис скасовано',
  reminder: 'Нагадування про візит',
};
const escapeHtml = (value) =>
  value.replace(
    /[&<>"']/g,
    (character) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[character],
  );

function appointmentMail(event, appointment, config, hours) {
  const name = [appointment.client.firstName, appointment.client.lastName].join(' ');
  const master = [appointment.master.firstName, appointment.master.lastName].join(' ');
  const local = DateTime.fromJSDate(appointment.startAt, { zone }).setLocale('uk');
  const offset = local.getPossibleOffsets().length > 1 ? ' UTC' + local.toFormat('ZZ') : '';
  const dateTime = local.toFormat('d MMMM yyyy, HH:mm') + offset;
  const services = appointment.items.map(({ service }) => service.name).join(', ');
  const total = Number(appointment.price).toLocaleString('uk-UA', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const introduction =
    event === 'reminder'
      ? 'Нагадуємо про візит за ' + hours + (hours === 1 ? ' годину.' : ' години.')
      : subjects[event] + (event === 'rescheduled' ? ' на новий час.' : '.');
  const contact = [
    config.SALON_ADDRESS && 'Адреса: ' + config.SALON_ADDRESS,
    config.SALON_PHONE && 'Телефон: ' + config.SALON_PHONE,
    config.SALON_HOURS && 'Графік: ' + config.SALON_HOURS,
  ].filter(Boolean);
  const text = [
    'Вітаємо, ' + name + '!',
    introduction,
    'Дата й час: ' + dateTime + ' (за Києвом)',
    'Послуги: ' + services,
    'Майстер: ' + master,
    ...(event === 'cancellation' ? [] : ['Вартість: ' + total + ' грн']),
    ...contact,
    config.SALON_NAME,
  ].join('\n');
  return {
    from: config.MAIL_FROM,
    to: appointment.client.email,
    subject: subjects[event],
    text,
    html: '<p>' + escapeHtml(text).replace(/\n/g, '<br>') + '</p>',
  };
}

function createMailer(config) {
  if (!config.SMTP_HOST) return null;
  const transport = nodemailer.createTransport({
    host: config.SMTP_HOST,
    port: config.SMTP_PORT,
    secure: config.SMTP_SECURE,
    requireTLS: Boolean(config.SMTP_USER) && !config.SMTP_SECURE,
    auth: config.SMTP_USER ? { user: config.SMTP_USER, pass: config.SMTP_PASSWORD } : undefined,
    connectionTimeout: 5000,
    greetingTimeout: 5000,
    socketTimeout: 10000,
    disableFileAccess: true,
    disableUrlAccess: true,
  });
  return {
    send: (mail) => transport.sendMail(mail),
    close: () => transport.close(),
  };
}

module.exports = { appointmentMail, createMailer };
