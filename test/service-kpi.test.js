// "Service order value in period" (概览: 本期服务类订单额): the booked value of sales whose
// offering_type is service, inside the selected period and filters.
import test from 'node:test';
import assert from 'node:assert/strict';
import { computeMetrics } from '../src/core/metrics.js';
import { loadScenario } from './support/training.js';
import { setLocale, tr } from '../src/i18n/i18n.js';

const sale = (id, date, amount, offering_type, extra = {}) => ({ id, customer_id: 'C1', date, amount, offering_type, status: 'done', ...extra });

test('service order value counts only service sales in the period, after filters', () => {
  const records = {
    customers: [{ id: 'C1', owner: 'Mei' }, { id: 'C2', owner: 'Ali' }],
    sales: [
      sale('S1', '2026-08-05', 10000, 'service', { channel: 'Shop' }),
      sale('S2', '2026-08-06', 25000, 'service', { channel: 'Online' }),
      sale('S3', '2026-08-07', 40000, 'product', { channel: 'Shop' }),
      sale('S4', '2026-07-20', 90000, 'service', { channel: 'Shop' }),                       // before the period
      sale('S5', '2026-08-08', 70000, 'service', { channel: 'Shop', status: 'excluded' }),  // cancelled
      sale('S6', '2026-08-31', 50000, 'service', { channel: 'Shop' }),                       // after the reporting date
      sale('S7', '2026-08-09', 5000, 'service', { channel: 'Shop', customer_id: 'C2' }),
    ],
  };
  const m = computeMetrics(records, '2026-08-30');
  assert.equal(m.period_service_order_value, 40000);
  assert.equal(m.period_service_order_count, 3);
  assert.equal(m.period_order_value, 80000, 'the product sale is still in the total');

  const shop = computeMetrics(records, '2026-08-30', { filters: { channel: 'Shop' } });
  assert.equal(shop.period_service_order_value, 15000);
  assert.equal(shop.period_service_order_count, 2);

  const mei = computeMetrics(records, '2026-08-30', { filters: { owner: 'Mei' } });
  assert.equal(mei.period_service_order_value, 35000);

  const july = computeMetrics(records, '2026-08-30', { periodStart: '2026-07-01', periodEnd: '2026-07-31' });
  assert.equal(july.period_service_order_value, 90000);
  assert.equal(july.period_service_order_count, 1);
});

test('with no service sales the figure is zero', () => {
  const m = computeMetrics({ sales: [sale('S1', '2026-08-05', 10000, 'product')] }, '2026-08-30');
  assert.equal(m.period_service_order_value, 0);
  assert.equal(m.period_service_order_count, 0);
});

for (const business of ['b2c', 'b2b']) {
  test(`${business} day1: service order value matches the service rows of the records`, () => {
    const s = loadScenario(`betterspace-${business}`, 'day1');
    const m = computeMetrics(s.records, s.reportingDate, { historyStart: s.historyStart });
    const rows = s.records.sales.filter(x => x.offering_type === 'service' && x.status !== 'excluded' && x.date >= m.period.start && x.date <= m.period.end);
    assert.equal(m.period_service_order_value, rows.reduce((a, x) => a + x.amount, 0));
    assert.equal(m.period_service_order_count, rows.length);
    assert.ok(m.period_service_order_value <= m.period_order_value);
    if (business === 'b2b') assert.ok(m.period_service_order_count > 0, 'the B2B practice data has services this month');
  });
}

test('the new KPI is translated into Chinese', () => {
  setLocale('zh');
  try {
    assert.equal(tr('Service order value in period'), '本期服务类订单额');
    assert.equal(tr('{0} service orders · {1} of order value in period', 3, '12.5%'), '3 张服务类订单 · 占期间订单额 12.5%');
  } finally { setLocale('en'); }
});
