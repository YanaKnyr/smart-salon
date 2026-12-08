const { Op, QueryTypes, Transaction, cast } = require('sequelize');
const { AppError } = require('../../utils/AppError');
const { saveUser } = require('../../utils/userConflicts');

function createAuthRepository({ sequelize, models: { User, AuditLog } }) {
  function transaction(work) {
    return sequelize.transaction(
      { isolationLevel: Transaction.ISOLATION_LEVELS.READ_COMMITTED },
      work,
    );
  }

  async function withBootstrapLock(work) {
    return transaction(async (connection) => {
      const options = { transaction: connection, type: QueryTypes.SELECT, plain: true };
      const key = "SHA2(CONCAT(DATABASE(), ':smart-salon:bootstrap-admin'), 256)";
      const { acquired } = await sequelize.query(
        `SELECT GET_LOCK(${key}, 30) AS acquired`,
        options,
      );
      if (acquired !== 1) {
        throw new AppError(
          500,
          'INTERNAL',
          'Не вдалося отримати блокування для створення адміністратора',
        );
      }

      try {
        return await transaction(work);
      } finally {
        await sequelize.query(`SELECT RELEASE_LOCK(${key})`, options);
      }
    });
  }

  return {
    transaction,
    withBootstrapLock,
    findByPhone(phone, tx) {
      return User.findOne({ where: { phone }, transaction: tx, lock: tx.LOCK.UPDATE });
    },
    findByEmail(email, tx, lock = false) {
      return User.findOne({
        where: { email },
        transaction: tx,
        lock: lock ? tx.LOCK.UPDATE : undefined,
      });
    },
    findById(id, tx) {
      return User.findOne({
        where: { id: { [Op.eq]: cast(String(id), 'UNSIGNED') } },
        transaction: tx,
        lock: tx?.LOCK.UPDATE,
      });
    },
    findAdmin(tx) {
      return User.findOne({ where: { role: 'admin' }, transaction: tx });
    },
    createUser(values, tx) {
      return saveUser(() => User.create(values, { transaction: tx }));
    },
    async updateUser(user, values, tx) {
      await saveUser(() =>
        User.update(values, {
          where: { id: { [Op.eq]: cast(String(user.id), 'UNSIGNED') } },
          transaction: tx,
        }),
      );
      return user.set(values);
    },
    audit(action, userId = null, tx) {
      return AuditLog.create(
        { action, entity: 'user', userId, entityId: userId },
        { transaction: tx },
      );
    },
  };
}

module.exports = { createAuthRepository };
