const { reportCsv } = require('./reportCsv');

function createReportsController(service) {
  return {
    report: (type) => async (req, res) => {
      const filters = req.validatedQuery;
      const data = await service.report(type, filters);
      res.set('Cache-Control', 'no-store');
      if (filters.format === 'csv') {
        res.attachment(type + '_' + filters.from + '_' + filters.to + '.csv');
        res.type('text/csv').send(reportCsv(type, data));
      } else res.json(data);
    },
    async summary(req, res) {
      const data = await service.summary(req.validatedQuery);
      res.set('Cache-Control', 'no-store').json(data);
    },
  };
}

module.exports = { createReportsController };
