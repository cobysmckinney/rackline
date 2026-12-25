// Price every plan in integer US cents. Round once for an annual invoice,
// then derive its monthly equivalent for the comparison table.
export const resources = [
  { key: 'cpu', name: 'CPU', unit: 'vCPU', cap: 256, step: 1 },
  { key: 'ram', name: 'Memory', unit: 'GB', cap: 4096, step: 1 },
  { key: 'ssd', name: 'Storage', unit: 'GB', cap: 65536, step: 10 },
];

const integer = (value, min, max) =>
  Number.isSafeInteger(value) && value >= min && value <= max;
const shortText = (value, length) =>
  typeof value === 'string' && value.trim().length > 0 &&
  value.length <= length && !/[\x00-\x1f\x7f]/.test(value);

export function validResources(values) {
  return resources.every(({ key, cap }) => integer(values?.[key], 1, cap));
}

function check(condition, field) {
  if (!condition) throw new TypeError('Invalid Rackline catalog field: ' + field);
}

export function validateCatalog(catalog) {
  check(shortText(catalog?.brand, 45), 'brand');
  check(shortText(catalog.notice, 150), 'notice');
  check(integer(catalog.annualDiscount, 0, 99), 'annualDiscount');
  for (const key of ['plans', 'regions', 'workloads']) {
    const items = catalog[key];
    check(Array.isArray(items) && items.length > 0, key);
    const ids = new Set();
    for (const item of items) {
      const id = item?.id;
      check(typeof id === 'string' && /^[a-z][a-z0-9-]{0,30}$/.test(id) &&
        id !== 'custom' && !ids.has(id), key + '.id');
      ids.add(id);
      check(shortText(item.name, 48), key + '.name');
      if (key !== 'regions') check(validResources(item), key + '.resources');
      if (key === 'plans') check(integer(item.monthlyCents, 1, 100000000), 'monthlyCents');
      if (key === 'regions') check(integer(item.extraCents, 0, 100000000), 'extraCents');
    }
  }
  check(catalog.regions.some(r => r.id === catalog.defaultRegion), 'defaultRegion');
  check(catalog.workloads.some(w => w.id === catalog.defaultWorkload), 'defaultWorkload');
  return catalog;
}

export function price(monthlyCents, extraCents, discount, cycle) {
  const regular = monthlyCents + extraCents;
  const annual = Math.round(regular * 12 * (100 - discount) / 100);
  const due = cycle === 'annual' ? annual : regular;
  return {
    regular,
    due,
    annual,
    monthly: cycle === 'annual' ? Math.round(annual / 12) : regular,
    savings: regular * 12 - annual,
  };
}

export function compare(catalog, minimums, regionId, cycle, choice) {
  const region = catalog.regions.find(r => r.id === regionId);
  if (!region || !['annual', 'monthly'].includes(cycle)) {
    throw new RangeError('Choose a listed region and billing cycle.');
  }

  const valid = validResources(minimums);
  let best = null;
  const rows = catalog.plans.map(plan => {
    const shortfall = valid ? resources.filter(r => plan[r.key] < minimums[r.key]) : [];
    const row = {
      plan,
      shortfall,
      fits: valid && shortfall.length === 0,
      cost: price(plan.monthlyCents, region.extraCents, catalog.annualDiscount, cycle),
    };
    if (row.fits && (!best || row.cost.regular < best.cost.regular)) best = row;
    return row;
  });
  const selected = rows.find(r => r.fits && r.plan.id === choice) ?? best;
  return { valid, region, cycle, rows, selected, best };
}

export function explainShortfall(plans, minimums) {
  const limits = resources.flatMap(({ key, name, unit }) => {
    const max = plans.reduce((largest, p) => Math.max(largest, p[key]), 0);
    return minimums[key] > max ? [name + ' tops out at ' + max + ' ' + unit + '.'] : [];
  });
  return limits.length ? limits.join(' ') + ' Lower the requested minimums to see a match.'
    : 'No single server meets all three minimums. Lower a requirement to see a match.';
}

export function money(cents) {
  return (cents / 100).toLocaleString('en-US', {
    style: 'currency', currency: 'USD', minimumFractionDigits: cents % 100 ? 2 : 0,
  });
}

export function specs(values) {
  return [values.cpu + ' vCPU', values.ram + ' GB RAM', values.ssd + ' GB SSD'];
}

export function estimateText(catalog, comparison, requirement, workload) {
  if (!comparison.selected) return null;
  const { region, cycle, selected: { plan, cost } } = comparison;
  const annual = cycle === 'annual';
  return [
    catalog.brand + ' — ' + plan.name + ' estimate (USD)',
    region.name + ' · ' + (annual ? 'Annual' : 'Monthly') + ' billing',
    '',
    'Workload — ' + workload,
    'Minimum — ' + specs(requirement).join(' · '),
    'Selected — ' + specs(plan).join(' · '),
    '',
    'Base per month — ' + money(plan.monthlyCents),
    'Region fee per month — ' + money(region.extraCents),
    ...(annual ? [
      'Annual discount — ' + catalog.annualDiscount + '%',
      'Savings over 12 monthly payments — ' + money(cost.savings),
      'Monthly equivalent (rounded) — ' + money(cost.monthly),
    ] : []),
    'Due upfront — ' + money(cost.due),
    'Renewal — ' + money(cost.due) + (annual ? ' per year' : ' per month'),
    '',
    'Estimated before taxes and optional services. No order has been placed.',
    catalog.notice,
  ].join('\n');
}
