const { UniqueConstraintError } = require('sequelize');
const { AppError } = require('./AppError');

function conflictError(field) {
  const phone = field === 'phone';
  const message = phone
    ? 'Цей номер телефону вже зареєстровано'
    : 'Ця електронна пошта вже зареєстрована';
  return new AppError(409, phone ? 'PHONE_TAKEN' : 'EMAIL_TAKEN', message, { [field]: message });
}

async function saveUser(operation) {
  try {
    return await operation();
  } catch (error) {
    if (error instanceof UniqueConstraintError) {
      const fields = Object.keys(error.fields ?? {});
      for (const field of ['phone', 'email']) {
        if (fields.some((key) => key === field || key.endsWith(`uq_users_${field}`))) {
          throw conflictError(field);
        }
      }
    }
    throw error;
  }
}

module.exports = { conflictError, saveUser };
