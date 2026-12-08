const { appointmentDateTime } = require('./appointmentView');

function createCancelForShiftService({ repository, notifications }) {
  return {
    plannedInRange: repository.plannedInRange,
    async cancel(appointments, actorId, transaction, reason = ' через зміну графіка майстра') {
      const cancelled = [];
      for (const appointment of appointments) {
        if (!(await repository.cancelPlanned(appointment.id, transaction))) continue;
        const message = `Ваш запис на ${appointmentDateTime(appointment.startAt)} скасовано${reason}.`;
        await repository.audit('appointment_cancel', appointment.id, actorId, transaction);
        await notifications.cancellation(appointment, message, transaction);
        cancelled.push(appointment.id);
      }
      return cancelled;
    },
  };
}

module.exports = { createCancelForShiftService };
