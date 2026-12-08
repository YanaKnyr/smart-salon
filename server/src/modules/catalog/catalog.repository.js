const { Op, cast, col, fn, where, UniqueConstraintError } = require('sequelize');
const { AppError } = require('../../utils/AppError');

function createCatalogRepository({ sequelize, models: { Service, ServiceCategory, AuditLog } }) {
  const categoryAssociation = { association: 'category', required: true };
  const order = [
    ['name', 'ASC'],
    ['id', 'ASC'],
  ];

  async function saveCategory(write) {
    try {
      return await write();
    } catch (error) {
      if (!(error instanceof UniqueConstraintError)) throw error;
      const message = 'Категорія з такою назвою вже існує';
      throw new AppError(409, 'CATEGORY_NAME_TAKEN', message, { name: message });
    }
  }

  return {
    findActiveServices: (ids, transaction, lock = false) =>
      Service.findAll({
        attributes: ['id', 'durationMin', 'price'],
        where: { id: ids, isActive: true },
        include: [{ ...categoryAssociation, attributes: [], where: { isActive: true } }],
        transaction,
        lock: lock ? transaction.LOCK.SHARE : undefined,
      }),
    transaction: (work) => sequelize.transaction(work),
    findCategories({ includeInactive, offset, limit }) {
      return ServiceCategory.findAndCountAll({
        where: includeInactive ? {} : { isActive: true },
        order,
        offset,
        limit,
      });
    },
    findServices({ q, categoryId, durationMax, priceMax, includeInactive, offset, limit }) {
      const filters = {};
      if (!includeInactive) filters.isActive = true;
      if (categoryId !== undefined) filters.categoryId = categoryId;
      if (durationMax !== undefined) filters.durationMin = { [Op.lte]: durationMax };
      if (priceMax !== undefined) filters.price = { [Op.lte]: cast(priceMax, 'DECIMAL(10,2)') };
      if (q !== undefined) filters[Op.and] = where(fn('LOCATE', q, col('Service.name')), Op.gt, 0);

      return Service.findAndCountAll({
        where: filters,
        include: [
          { ...categoryAssociation, where: includeInactive ? undefined : { isActive: true } },
        ],
        order,
        offset,
        limit,
      });
    },
    findCategory(id, transaction, lock = false) {
      return ServiceCategory.findByPk(id, {
        transaction,
        lock: lock ? transaction.LOCK.UPDATE : undefined,
      });
    },
    findService(id, transaction, lock = false) {
      return Service.findByPk(
        id,
        lock
          ? { transaction, lock: transaction.LOCK.UPDATE }
          : { transaction, include: [categoryAssociation] },
      );
    },
    createCategory(values, transaction) {
      return saveCategory(() => ServiceCategory.create(values, { transaction }));
    },
    updateCategory(row, values, transaction) {
      return saveCategory(() => row.update(values, { transaction }));
    },
    createService: (values, transaction) => Service.create(values, { transaction }),
    updateService: (row, values, transaction) => row.update(values, { transaction }),
    audit(action, entity, entityId, userId, transaction) {
      return AuditLog.create({ action, entity, entityId, userId }, { transaction });
    },
  };
}

module.exports = { createCatalogRepository };
