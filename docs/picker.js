import { compare, estimateText, explainShortfall, money, resources, specs, validateCatalog } from './engine.js';
import { createRow, layout } from './view.js';

const asset = name => new URL(name, import.meta.url).href;
const inter = new FontFace('Rackline Inter', 'url("' + asset('inter.woff2') + '")',
  { weight: '100 900', display: 'swap' });
document.fonts.add(inter);

async function readCatalog(host) {
  if (host.hasAttribute('data-catalog')) {
    return validateCatalog(JSON.parse(host.dataset.catalog));
  }
  const response = await fetch(asset('catalog.json'));
  if (!response.ok) throw new Error('Could not load server rates.');
  return validateCatalog(await response.json());
}

class RacklinePicker extends HTMLElement {
  connectedCallback() {
    if (this.shadowRoot) return;
    const root = this.attachShadow({ mode: 'open' });
    root.textContent = 'Loading plans…';
    this.start(root).catch(error => {
      root.textContent = 'Plans are unavailable. Please check the Rackline catalog and assets.';
      console.error(error);
    });
  }

  async start(root) {
    const catalog = await readCatalog(this);
    const demo = this.hasAttribute('data-demo');
    root.innerHTML = layout(demo);
    const get = id => root.getElementById(id);
    const page = root.querySelector('.page');
    page.hidden = true;
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = asset('picker.css');
    css.onload = () => { page.hidden = false; };
    css.onerror = () => { root.textContent = 'The plan finder stylesheet could not be loaded.'; };
    root.prepend(css);
    root.querySelector('.art img').src = asset('server.webp');
    if (demo) root.querySelector('.brand img').src = asset('mark.svg');

    const workload = get('workload');
    const region = get('region');
    const cycles = [...root.querySelectorAll('input[name=billing]')];
    const adjusters = [...root.querySelectorAll('[data-adjust]')];
    const rows = catalog.plans.map(createRow);
    root.querySelector('tbody').append(...rows.map(record => record.row));
    for (const w of catalog.workloads) workload.add(new Option(w.name, w.id));
    workload.add(new Option('Custom', 'custom'));
    for (const r of catalog.regions) {
      region.add(new Option(r.name, r.id));
      const name = document.createElement('dt');
      const fee = document.createElement('dd');
      name.textContent = r.name;
      fee.textContent = money(r.extraCents);
      get('fees').append(name, fee);
    }
    const discount = catalog.annualDiscount;
    get('discount').textContent = discount ? ' −' + discount + '%' : '';
    get('notice').textContent = catalog.notice;
    get('billing-help').textContent = 'Monthly billing charges one month in advance. ' +
      'Annual billing charges 12 months upfront' + (discount ? ' at a ' + discount + '% discount' : '') +
      '. The table shows the monthly equivalent rounded to cents. The annual invoice determines the exact amount due.';

    const preset = catalog.workloads.find(w => w.id === this.dataset.workload) ??
      catalog.workloads.find(w => w.id === catalog.defaultWorkload);
    const home = catalog.regions.find(r => r.id === this.dataset.region)?.id ?? catalog.defaultRegion;
    const initialCycle = this.dataset.billing === 'annual' ? 'annual' : 'monthly';

    let chosen = null;
    let quote = null;
    let copyTimer;
    function usePreset(w) {
      workload.value = w.id;
      for (const { key } of resources) get(key).value = w[key];
      chosen = null;
    }
    function reset() {
      usePreset(preset);
      region.value = home;
      for (const radio of cycles) radio.checked = radio.value === initialCycle;
      render();
    }

    function render() {
      window.clearTimeout(copyTimer);
      get('copy').classList.remove('copied');
      const minimums = {};
      for (const { key } of resources) {
        const input = get(key);
        input.style.width = Math.max(1, input.value.length) + 'ch';
        minimums[key] = input.valueAsNumber;
        get(key + '-error').hidden = input.validity.valid;
        input.setAttribute('aria-invalid', String(!input.validity.valid));
      }
      for (const button of adjusters) {
        const input = get(button.dataset.adjust);
        const bound = +button.dataset.delta > 0 ? +input.max : +input.min;
        button.setAttribute('aria-disabled', String(input.valueAsNumber === bound));
      }
      const cycle = cycles.find(r => r.checked).value;
      const comparison = compare(catalog, minimums, region.value, cycle, chosen);
      const { best, selected, valid } = comparison;
      for (const [index, entry] of comparison.rows.entries()) {
        const { row, radio, mark, rate } = rows[index];
        const unavailable = entry.shortfall.map(r => r.name).join(', ');
        rate.textContent = money(entry.cost.monthly);
        radio.disabled = !entry.fits;
        radio.checked = selected === entry;
        mark.hidden = best !== entry;
        row.classList.toggle('selected', radio.checked);
        row.classList.toggle('out', radio.disabled);
        row.title = valid && !entry.fits ? 'Below minimum for ' + unavailable : '';
        radio.setAttribute('aria-label', [
          entry.plan.name, best === entry ? 'Best fit' : '', ...specs(entry.plan),
          money(entry.cost.monthly) + ' per month', row.title,
        ].filter(Boolean).join(', '));
      }

      quote = estimateText(catalog, comparison, minimums, workload.selectedOptions[0].text);
      get('estimate').hidden = !selected;
      get('unavailable').hidden = Boolean(selected);
      if (!selected) {
        const issue = valid ? 'No plan fits' : 'Check your minimums';
        const reason = valid
          ? explainShortfall(catalog.plans, minimums)
          : 'Enter a whole number in each field to see an estimate.';
        get('availability').textContent = issue + '. ' + reason;
        get('issue-title').textContent = issue;
        get('reason').textContent = reason;
        get('status').textContent = issue + '. ' + reason;
        return;
      }

      get('availability').textContent = 'Plans below your minimums are unavailable.';
      const { plan, cost } = selected;
      const yearly = cycle === 'annual';
      get('plan').textContent = plan.name;
      get('location').textContent = comparison.region.name;
      get('specs').textContent = specs(plan).join('   ·   ');
      get('amount').textContent = money(cost.monthly);
      get('payment').textContent = yearly
        ? money(cost.due) + ' upfront each year' + (cost.savings ? ' · Save ' + money(cost.savings) : '')
        : money(cost.due) + ' due today, billed monthly';
      get('status').textContent = 'Best fit ' + best.plan.name + '. Selected ' + plan.name + ', ' +
        comparison.region.name + '. ' + get('payment').textContent + '.';
    }

    for (const { key } of resources) {
      get(key).addEventListener('input', () => {
        workload.value = 'custom';
        chosen = null;
        render();
      });
    }
    for (const button of adjusters) {
      button.addEventListener('click', () => {
        if (button.getAttribute('aria-disabled') === 'true') return;
        const field = get(button.dataset.adjust);
        const next = (Number.isFinite(field.valueAsNumber) ? Math.round(field.valueAsNumber) : 0) +
          Number(button.dataset.delta);
        field.value = Math.max(Number(field.min), Math.min(Number(field.max), next));
        field.dispatchEvent(new Event('input'));
      });
    }
    workload.addEventListener('change', () => {
      const w = catalog.workloads.find(item => item.id === workload.value);
      if (w) usePreset(w);
      else get('cpu').focus();
      render();
    });
    region.addEventListener('change', render);
    for (const radio of cycles) radio.addEventListener('change', render);
    for (const { radio, row } of rows) {
      radio.addEventListener('change', () => {
        chosen = radio.value;
        render();
      });
      row.addEventListener('click', event => {
        if (!radio.disabled && !event.target.closest('label')) {
          radio.focus();
          radio.click();
        }
      });
    }
    get('reset').addEventListener('click', () => {
      reset();
      workload.focus();
    });
    get('restore').addEventListener('click', () => {
      usePreset(preset);
      render();
      workload.focus();
    });
    for (const dialog of root.querySelectorAll('dialog')) {
      dialog.addEventListener('click', event => {
        if (event.target === dialog || event.target.closest('.close')) dialog.close();
      });
    }
    get('explain').addEventListener('click', () => get('guide').showModal());
    get('copy').addEventListener('click', async () => {
      const text = quote;
      if (!text) return;
      try {
        await navigator.clipboard.writeText(text);
        if (quote !== text) return;
        get('copy').classList.add('copied');
        get('status').textContent = 'Estimate copied.';
        copyTimer = setTimeout(() => get('copy').classList.remove('copied'), 2500);
      } catch {
        if (quote !== text) return;
        const field = get('manual').querySelector('textarea');
        field.value = text;
        get('manual').showModal();
        field.focus();
        field.select();
      }
    });
    get('download').addEventListener('click', () => {
      if (!quote) return;
      const url = URL.createObjectURL(new Blob([quote + '\n'], { type: 'text/plain;charset=utf-8' }));
      const link = document.createElement('a');
      link.download = 'rackline-estimate.txt';
      link.href = url;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    });
    reset();
  }
}

if (!customElements.get('rackline-picker')) customElements.define('rackline-picker', RacklinePicker);
