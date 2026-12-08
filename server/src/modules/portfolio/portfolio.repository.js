const { Op, QueryTypes, Transaction, cast } = require('sequelize');
const { AppError } = require('../../utils/AppError');

const id = (value) => cast(String(value), 'UNSIGNED');

function createPortfolioRepository({ models: { User, PortfolioPhoto, AuditLog }, staff }) {
  const whereId = (value) => ({ [Op.eq]: id(value) });
  const order = [
    ['sortOrder', 'ASC'],
    ['id', 'ASC'],
  ];
  return {
    transaction: staff.transaction,
    lockMaster: staff.lockMaster,
    profile: (masterId) =>
      User.findOne({
        attributes: ['id', 'bio'],
        where: { id: whereId(masterId), role: 'master', isActive: true },
      }),
    async updateBio(masterId, bio, tx) {
      await User.update(
        { bio },
        { where: { id: whereId(masterId), role: 'master' }, transaction: tx },
      );
    },
    list: (masterId, tx) =>
      PortfolioPhoto.findAll({ where: { masterId: whereId(masterId) }, order, transaction: tx }),
    async thumbnails(masterIds) {
      if (!masterIds.length) return new Map();
      const photos = await PortfolioPhoto.findAll({
        where: { masterId: { [Op.in]: masterIds.map(id) } },
        attributes: ['masterId', 'thumbnailPath'],
        order,
      });
      const result = new Map();
      for (const { masterId, thumbnailPath } of photos) {
        if (!result.has(String(masterId))) result.set(String(masterId), thumbnailPath);
      }
      return result;
    },
    create: (fields, tx) => PortfolioPhoto.create(fields, { transaction: tx }),
    remove: (masterId, photoId, tx) =>
      PortfolioPhoto.destroy({
        where: { masterId: whereId(masterId), id: whereId(photoId) },
        transaction: tx,
      }),
    reorder: (masterId, photoId, sortOrder, tx) =>
      PortfolioPhoto.update(
        { sortOrder },
        {
          where: { masterId: whereId(masterId), id: whereId(photoId) },
          transaction: tx,
        },
      ),
    audit: (action, entity, entityId, userId, tx) =>
      AuditLog.create({ action, entity, entityId, userId }, { transaction: tx }),
  };
}

function createPortfolioRecoveryRepository({ sequelize, PortfolioPhoto }) {
  const key = "SHA2(CONCAT(DATABASE(), ':smart-salon:portfolio-recovery'), 256)";
  return {
    withRecoveryLock: (work) =>
      sequelize.transaction(
        { isolationLevel: Transaction.ISOLATION_LEVELS.READ_COMMITTED },
        async (transaction) => {
          const options = { transaction, type: QueryTypes.SELECT, plain: true };
          const { acquired } = await sequelize.query(
            `SELECT GET_LOCK(${key}, 0) AS acquired`,
            options,
          );
          if (acquired !== 1) {
            throw new AppError(
              409,
              'PORTFOLIO_RECOVERY_ACTIVE',
              'Інший процес уже перевіряє портфоліо або блокування недоступне',
            );
          }
          try {
            return await work(transaction);
          } finally {
            await sequelize.query(`SELECT RELEASE_LOCK(${key})`, options);
          }
        },
      ),
    references: async (publicPath, transaction) =>
      Boolean(
        await PortfolioPhoto.findOne({
          attributes: ['id'],
          where: { [Op.or]: [{ filePath: publicPath }, { thumbnailPath: publicPath }] },
          transaction,
        }),
      ),
    listReferences: async (transaction) => {
      const rows = await PortfolioPhoto.findAll({
        attributes: ['filePath', 'thumbnailPath'],
        raw: true,
        transaction,
      });
      return rows.flatMap(({ filePath, thumbnailPath }) => [filePath, thumbnailPath]);
    },
  };
}

module.exports = { createPortfolioRepository, createPortfolioRecoveryRepository };
