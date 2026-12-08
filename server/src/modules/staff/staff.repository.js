const { Op, Transaction, cast, literal } = require('sequelize');
const { saveUser } = require('../../utils/userConflicts');

const publicFields = ['id', 'firstName', 'lastName', 'bio'];
const adminFields = [...publicFields, 'phone', 'email', 'isActive', 'mustChangePassword'];
const masterId = (id) => cast(String(id), 'UNSIGNED');

function createStaffRepository({
  sequelize,
  models: { User, Service, MasterService, Appointment, AuditLog },
}) {
  function listServices(ids, includeInactive, transaction) {
    if (ids.length === 0) return [];
    return MasterService.findAll({
      attributes: ['masterId', 'serviceId'],
      where: { masterId: { [Op.in]: ids.map(masterId) } },
      include: [
        {
          association: 'service',
          required: true,
          attributes: ['id', 'name', 'durationMin', 'price', 'isActive'],
          where: includeInactive ? undefined : { isActive: true },
          include: [
            {
              association: 'category',
              required: true,
              attributes: ['id', 'name', 'isActive'],
              where: includeInactive ? undefined : { isActive: true },
            },
          ],
        },
      ],
      order: [['serviceId', 'ASC']],
      transaction,
    });
  }

  function matchingServices(ids) {
    const safeIds = ids.map((id) => sequelize.escape(id)).join(', ');
    return literal(`(
      SELECT ms.master_id FROM master_services AS ms
      JOIN services AS s ON s.id = ms.service_id AND s.is_active = 1
      JOIN service_categories AS c ON c.id = s.category_id AND c.is_active = 1
      WHERE ms.service_id IN (${safeIds})
      GROUP BY ms.master_id
      HAVING COUNT(DISTINCT ms.service_id) = ${ids.length}
    )`);
  }

  return {
    findBookingMasters: (serviceIds, selectedId, transaction) =>
      User.findAll({
        attributes: ['id'],
        where: {
          role: 'master',
          isActive: true,
          id: {
            [Op.in]: matchingServices(serviceIds),
            ...(selectedId ? { [Op.eq]: masterId(selectedId) } : {}),
          },
        },
        transaction,
      }),
    transaction: (work) =>
      sequelize.transaction({ isolationLevel: Transaction.ISOLATION_LEVELS.READ_COMMITTED }, work),
    listMasters({ includeInactive, serviceIds, offset, limit }) {
      return sequelize.transaction(
        { isolationLevel: Transaction.ISOLATION_LEVELS.REPEATABLE_READ },
        async (transaction) => {
          const where = { role: 'master' };
          if (!includeInactive) where.isActive = true;
          if (serviceIds?.length) where.id = { [Op.in]: matchingServices(serviceIds) };
          const { rows, count } = await User.findAndCountAll({
            where,
            attributes: includeInactive ? adminFields : publicFields,
            order: [['id', 'ASC']],
            offset,
            limit,
            transaction,
          });
          const links = await listServices(
            rows.map(({ id }) => id),
            includeInactive,
            transaction,
          );
          return { rows, count, links };
        },
      );
    },
    findPublicMaster: (id) =>
      User.findOne({
        where: { id: { [Op.eq]: masterId(id) }, role: 'master', isActive: true },
        attributes: publicFields,
      }),
    lockMaster: (id, transaction) =>
      User.findOne({
        where: { id: { [Op.eq]: masterId(id) }, role: 'master' },
        attributes: adminFields,
        transaction,
        lock: transaction.LOCK.UPDATE,
      }),
    listServices,
    async findServicesForAssignment(ids, transaction) {
      if (ids.length === 0) return [];
      return Service.findAll({
        where: { id: ids },
        attributes: ['id', 'isActive'],
        include: [{ association: 'category', required: true, attributes: ['id', 'isActive'] }],
        order: [['id', 'ASC']],
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
    },
    assignedServiceIds: (id, transaction) =>
      MasterService.findAll({
        attributes: ['serviceId'],
        where: { masterId: { [Op.eq]: masterId(id) } },
        transaction,
      }),
    async replaceServices(id, ids, transaction) {
      await MasterService.destroy({ where: { masterId: { [Op.eq]: masterId(id) } }, transaction });
      if (ids.length) {
        await MasterService.bulkCreate(
          ids.map((serviceId) => ({ masterId: String(id), serviceId })),
          { transaction },
        );
      }
    },
    createMaster: (values, transaction) => saveUser(() => User.create(values, { transaction })),
    updateMaster: async (row, values, transaction) => {
      await saveUser(() =>
        User.update(values, {
          where: { id: { [Op.eq]: masterId(row.id) }, role: 'master' },
          transaction,
        }),
      );
      row.set(values);
    },
    async hasFutureAppointments(id, now, transaction) {
      const appointment = await Appointment.findOne({
        attributes: ['id'],
        where: {
          masterId: { [Op.eq]: masterId(id) },
          status: 'planned',
          startAt: { [Op.gt]: now },
        },
        transaction,
      });
      return Boolean(appointment);
    },
    audit: (action, master, actor, transaction) =>
      AuditLog.create(
        {
          action,
          entity: 'user',
          entityId: master,
          userId: actor,
        },
        { transaction },
      ),
  };
}

module.exports = { createStaffRepository };
