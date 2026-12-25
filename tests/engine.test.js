import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  compare, estimateText, explainShortfall, money, price, resources, specs, validResources, validateCatalog,
} from '../docs/engine.js';

const catalog = JSON.parse(readFileSync(new URL('../docs/catalog.json', import.meta.url)));
const web = { cpu: 2, ram: 4, ssd: 80 };
const run = (minimums = web, region = 'virginia', billing = 'monthly', choice = null) =>
  compare(catalog, minimums, region, billing, choice);

test('the distributed catalog loads and every workload has a match', () => {
  assert.equal(validateCatalog(catalog), catalog);
  assert.deepEqual(catalog.workloads.map(w => run(w).best.plan.id), ['nano', 'core', 'plus', 'max']);
});

test('requirements are inclusive, and RAM or disk can determine the choice independently', () => {
  for (const { key } of resources) {
    assert.equal(run({ ...web, [key]: web[key] + 1 }).best.plan.id, 'plus');
  }
  assert.equal(run().best.plan.id, 'core');
  assert.deepEqual(run().rows[0].shortfall.map(r => r.name), ['CPU', 'Memory', 'Storage']);
});

test('cheapest qualifying plan wins even if the catalog order changes', () => {
  const changed = structuredClone(catalog);
  changed.plans.reverse();
  assert.equal(compare(changed, web, 'virginia', 'monthly').best.plan.id, 'core');
  changed.plans[0].monthlyCents = 1500;
  assert.equal(compare(changed, web, 'virginia', 'monthly').best.plan.id, 'max');
});

test('an eligible manual upgrade does not move the best fit marker', () => {
  const result = run(web, 'oregon', 'annual', 'plus');
  assert.equal(result.best.plan.id, 'core');
  assert.equal(result.selected.plan.id, 'plus');
  assert.equal(result.selected.cost.due, 32640);
});

test('an undersized or unknown choice falls back to the cheapest valid plan', () => {
  for (const id of ['nano', 'unlisted']) {
    assert.equal(run(web, 'frankfurt', 'monthly', id).selected.plan.id, 'core');
  }
});

test('a valid request larger than the catalog cannot produce an estimate', () => {
  const values = { ...web, ssd: 321 };
  const result = run(values, 'oregon', 'annual', 'max');
  assert.equal(result.valid, true);
  assert.equal(result.selected, null);
  assert.equal(result.best, null);
  assert.ok(result.rows.every(r => !r.fits));
  assert.equal(estimateText(catalog, result, values, 'Custom'), null);
});

test('unavailable plans explain the limiting resources and handle mixed capacities', () => {
  const reason = explainShortfall(catalog.plans, { cpu: 9, ram: 2, ssd: 321 });
  assert.match(reason, /CPU tops out at 8 vCPU/);
  assert.match(reason, /Storage tops out at 320 GB/);
  assert.doesNotMatch(reason, /Memory/);
  const split = [{ cpu: 1, ram: 6, ssd: 80 }, { cpu: 2, ram: 3, ssd: 100 }];
  assert.match(explainShortfall(split, web), /No single server/);
});

test('invalid numbers never leave a stale price or an enabled selection', () => {
  for (const value of ['', 0, -1, 5.5, null, undefined, NaN, Infinity, 257]) {
    const minimums = { ...web, cpu: value };
    const result = run(minimums);
    assert.equal(validResources(minimums), false);
    assert.equal(result.valid, false);
    assert.equal(result.selected, null);
  }
});

test('unknown regions and billing periods are never silently charged', () => {
  assert.throws(() => run(web, 'nowhere'), RangeError);
  assert.throws(() => run(web, 'oregon', 'weekly'), RangeError);
});

test('the regional fee is part of the monthly price before any discount', () => {
  assert.equal(run(web, 'virginia').selected.cost.due, 1600);
  assert.equal(run(web, 'oregon').selected.cost.due, 1800);
  assert.equal(run(web, 'frankfurt').selected.cost.due, 2000);
  assert.equal(run(web, 'singapore').selected.cost.due, 2200);
});

test('annual invoices are exact and show an effective monthly price', () => {
  const quote = run(web, 'virginia', 'annual').selected.cost;
  assert.deepEqual(quote, { regular: 1600, monthly: 1280, due: 15360, annual: 15360, savings: 3840 });
});

test('fractional cents round on the invoice, not on each month', () => {
  const annual = price(799, 0, 20, 'annual');
  assert.equal(annual.due, 7670);
  assert.equal(annual.monthly, 639);
  assert.notEqual(annual.monthly * 12, annual.due);
  assert.equal(annual.due + annual.savings, 799 * 12);
  assert.equal(price(799, 0, 0, 'annual').due, 9588);
});

test('export distinguishes requested capacity, actual selection, region fees and renewal', () => {
  const summary = estimateText(catalog, run(web, 'frankfurt', 'annual', 'plus'), web, 'Web app');
  for (const line of [
    'Rackline — Plus estimate (USD)', 'Frankfurt, DE · Annual billing',
    'Minimum — 2 vCPU · 4 GB RAM · 80 GB SSD', 'Selected — 4 vCPU · 8 GB RAM · 160 GB SSD',
    'Base per month — $32', 'Region fee per month — $4', 'Annual discount — 20%',
    'Savings over 12 monthly payments — $86.40', 'Monthly equivalent (rounded) — $28.80',
    'Due upfront — $345.60', 'Renewal — $345.60 per year',
  ]) assert.ok(summary.includes(line), line);
});

test('monthly receipts do not claim unearned savings', () => {
  const summary = estimateText(catalog, run(), web, 'Web app');
  assert.ok(summary.includes('Renewal — $16 per month'));
  assert.equal(summary.includes('Savings'), false);
});

test('US dollar formatting and specifications are deterministic', () => {
  assert.equal(money(0), '$0');
  assert.equal(money(123401), '$1,234.01');
  assert.deepEqual(specs(web), ['2 vCPU', '4 GB RAM', '80 GB SSD']);
});

test('invalid catalogs fail before rendering', () => {
  for (const change of [
    c => { c.annualDiscount = 100; },
    c => { c.plans = []; },
    c => { c.plans[0].monthlyCents = 7.9; },
    c => { c.regions[1].id = 'virginia'; },
    c => { c.regions[0].extraCents = -20; },
    c => { c.workloads[0].id = 'custom'; },
    c => { c.workloads[0].ram = 0; },
    c => { c.defaultRegion = 'typo'; },
    c => { c.brand = 'Invalid\nlabel'; },
    c => { c.defaultWorkload = 'unset'; },
  ]) {
    const copy = structuredClone(catalog);
    change(copy);
    assert.throws(() => validateCatalog(copy), TypeError);
  }
});

test('2,916 custom combinations keep the recommendation and every price consistent', () => {
  let checked = 0;
  for (const cpu of [1, 2, 3, 4, 5, 6, 7, 8, 9]) {
    for (const ram of [1, 2, 3, 4, 5, 8, 9, 16, 17]) {
      for (const ssd of [1, 40, 41, 80, 81, 160, 161, 320, 321]) {
        for (const region of catalog.regions) {
          const request = { cpu, ram, ssd };
          const monthly = run(request, region.id);
          const annual = run(request, region.id, 'annual');
          const fits = catalog.plans.filter(p => p.cpu >= cpu && p.ram >= ram && p.ssd >= ssd);
          const expected = fits.length ? Math.min(...fits.map(p => p.monthlyCents)) : undefined;
          assert.equal(monthly.best?.plan.monthlyCents, expected);
          assert.equal(annual.best?.plan.monthlyCents, expected);
          for (const [index, row] of annual.rows.entries()) {
            const normal = monthly.rows[index].cost.due;
            assert.equal(row.cost.due, Math.round(normal * 12 * 0.8));
            assert.equal(row.cost.savings + row.cost.due, normal * 12);
          }
          checked++;
        }
      }
    }
  }
  assert.equal(checked, 2916);
});
