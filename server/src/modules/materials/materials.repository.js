const { Op, Transaction, cast, col, fn, where } = require('sequelize');

function createMaterialsRepository({ sequelize, models }) {
  const { Material, ServiceMaterial, MaterialMovement, AppointmentItem, Service, AuditLog } =
    models;
  return {
    transaction: (work) =>
      sequelize.transaction({ isolationLevel: Transaction.ISOLATION_LEVELS.READ_COMMITTED }, work),
    list: (q, offset, limit) =>
      Material.findAndCountAll({
        where: q ? where(fn('LOCATE', q, col('name')), Op.gt, 0) : {},
        order: [
          ['name', 'ASC'],
          ['id', 'ASC'],
        ],
        offset,
        limit,
      }),
    material: (id, tx) => Material.findByPk(id, { transaction: tx, lock: tx?.LOCK.UPDATE }),
    create: (fields, tx) => Material.create(fields, { transaction: tx }),
    update: (material, values, tx) => material.update(values, { transaction: tx }),
    history: (materialId, offset, limit) =>
      MaterialMovement.findAndCountAll({
        where: { materialId },
        order: [
          ['createdAt', 'DESC'],
          ['id', 'DESC'],
        ],
        offset,
        limit,
      }),
    movement: (fields, tx) => MaterialMovement.create(fields, { transaction: tx }),
    service: (id, tx) =>
      Service.findByPk(id, { attributes: ['id'], transaction: tx, lock: tx?.LOCK.UPDATE }),
    norms: (serviceId, tx) =>
      ServiceMaterial.findAll({
        where: { serviceId },
        include: [{ association: 'material' }],
        order: [['materialId', 'ASC']],
        transaction: tx,
      }),
    async replaceNorms(serviceId, entries, tx) {
      await ServiceMaterial.destroy({ where: { serviceId }, transaction: tx });
      await ServiceMaterial.bulkCreate(
        entries.map((entry) => ({ serviceId, ...entry })),
        { transaction: tx },
      );
    },
    async visitNorms(appointmentId, tx) {
      const items = await AppointmentItem.findAll({
        where: { appointmentId: { [Op.eq]: cast(String(appointmentId), 'UNSIGNED') } },
        attributes: ['serviceId'],
        transaction: tx,
      });
      if (!items.length) return [];
      return ServiceMaterial.findAll({
        where: { serviceId: items.map(({ serviceId }) => serviceId) },
        attributes: ['materialId', 'quantityPerService'],
        transaction: tx,
      });
    },
    audit: (action, entity, entityId, userId, tx) =>
      AuditLog.create({ action, entity, entityId, userId }, { transaction: tx }),
  };
}

module.exports = { createMaterialsRepository };
