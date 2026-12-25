import { resources } from './engine.js';

const drawings = {
  help: '<circle cx="12" cy="12" r="10"/><path d="M8.8 9a3.2 3.2 0 1 1 4.7 2.85Q12 12.6 12 14M12 17v.1"/>',
  open: '<path d="M11 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-6M13 3h8v8M21 3 11 13"/>',
  app: '<rect x="2" y="3" width="20" height="18" rx="1.5"/><path d="M2 8h20M5 5.5h.1M9 5.5h.1"/>',
  pin: '<path d="M20 10c0 5-5 8.5-8 12C9 18.5 4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
  chevron: '<path d="m5 9 7 7 7-7"/>',
  minus: '<path d="M5 12h14"/>',
  plus: '<path d="M5 12h14M12 5v14"/>',
  copy: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M8 16H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v3"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
  download: '<path d="M12 2v13m-5-5 5 5 5-5M3 15v4a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-4"/>',
  reset: '<path d="M3 3v6h6M3 9a9 9 0 1 1 .4 7"/>',
  close: '<path d="m5 5 14 14M19 5 5 19"/>',
};

function icon(name) {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"
    stroke-linecap="round" stroke-linejoin="round" focusable="false" aria-hidden="true">${drawings[name]}</svg>`;
}

function menu(name, id, symbol) {
  return `<div class="field">
    <label for="${id}">${name}</label>
    <div class="menu">${icon(symbol)}<select id="${id}"></select>${icon('chevron')}</div>
  </div>`;
}

function stepper({ key, name, unit, cap, step }) {
  return `<div class="field">
    <label for="${key}">${name}</label>
    <div class="stepper">
      <button type="button" data-adjust="${key}" data-delta="-${step}"
        aria-label="Decrease ${name} by ${step} ${unit}">${icon('minus')}</button>
      <label class="quantity">
        <input id="${key}" name="${key}" type="number" inputmode="numeric" min="1" max="${cap}"
          step="1" required aria-label="${name} in ${unit}" aria-describedby="${key}-error">
        <span aria-hidden="true">${unit}</span>
      </label>
      <button type="button" data-adjust="${key}" data-delta="${step}"
        aria-label="Increase ${name} by ${step} ${unit}">${icon('plus')}</button>
    </div>
    <small hidden class="validation" id="${key}-error">Use a whole number from 1 to ${cap}.</small>
  </div>`;
}

function dialog(id, heading, content) {
  return `<dialog id="${id}" aria-labelledby="${id}-title">
    <div class="sheet">
      <div class="spread">
        <h2 id="${id}-title">${heading}</h2>
        <button type="button" class="close" aria-label="Close" autofocus>${icon('close')}</button>
      </div>
      ${content}
    </div>
  </dialog>`;
}

// Only fixed application strings enter this markup. All catalog values are
// assigned as DOM text or option values, including site-supplied labels.
export function layout(demo) {
  const heading = demo ? 'h1' : 'h2';
  const section = demo ? 'h2' : 'h3';
  return `<div lang="en" dir="ltr" class="page ${demo ? 'demo' : 'embed'}">
    <div class="topbar">
      ${demo ? '<strong class="brand"><img width="52" height="44" alt="">Rackline</strong>' : ''}
      <button type="button" id="explain" aria-haspopup="dialog">${icon('help')}Pricing guide</button>
      ${demo ? `<a href="https://github.com/cobysmckinney/rackline" target="_blank"
        rel="noopener noreferrer">View source${icon('open')}</a>` : ''}
    </div>

    <div class="workspace">
      <section class="config" aria-labelledby="finder-title">
        <${heading} id="finder-title">Find your server<span>.</span></${heading}>
        <p class="subtitle">Set your minimum resources to compare plans.</p>
        <div class="menus">${menu('Workload', 'workload', 'app')}${menu('Region', 'region', 'pin')}</div>
        <div class="steppers">${resources.map(stepper).join('')}</div>

        <div class="comparison spread">
          <${section} id="compare-title">Compare plans</${section}>
          <div class="cycles" role="group" aria-label="Billing cycle">
            <label><input type="radio" name="billing" value="monthly"><span>Monthly</span></label>
            <label><input type="radio" name="billing" value="annual"><span>Annual<b id="discount"></b></span></label>
          </div>
        </div>
        <table aria-labelledby="compare-title" aria-describedby="availability">
          <thead><tr>
            <th scope="col">Plan</th><th scope="col">CPU</th><th scope="col">Memory</th>
            <th scope="col">SSD</th><th scope="col">Per month</th>
          </tr></thead>
          <tbody></tbody>
        </table>
        <p id="availability">Plans below your minimums are unavailable.</p>
      </section>

      <section class="quote" aria-label="Your estimate">
        <div class="art"><img alt="" width="1536" height="1024"></div>
        <div class="summary" id="estimate">
          <div class="spread plan-title">
            <${section} id="plan"></${section}>
            <span class="location">${icon('pin')}<span id="location"></span></span>
          </div>
          <p id="specs"></p>
          <div class="price"><strong id="amount"></strong><span>/ month</span></div>
          <p id="payment"></p>
          <button type="button" id="copy" class="primary">
            <span class="copy-label">${icon('copy')}Copy estimate</span>
            <span class="copied-label">${icon('check')}Copied</span>
          </button>
          <button type="button" id="download">${icon('download')}Download estimate</button>
        </div>
        <div class="summary" id="unavailable" hidden>
          <${section} id="issue-title"></${section}>
          <p id="reason"></p>
          <button type="button" class="primary" id="restore">Reset requirements</button>
        </div>
      </section>
    </div>

    <div class="bottom spread"><span id="notice"></span>
      <button type="button" id="reset">${icon('reset')}Reset</button>
    </div>
    <span class="sr-only" role="status" aria-live="polite" aria-atomic="true" id="status"></span>

    ${dialog('guide', 'Pricing guide', `
      <h3>Choosing a plan</h3>
      <p>Start with a workload or enter your own minimums. Best fit marks the least expensive eligible plan.
        Select any available row to compare an upgrade. Changing the minimums selects the best fit again.</p>
      <h3>Region fees</h3>
      <p>These monthly charges are included in the table before the annual discount.</p>
      <dl id="fees"></dl>
      <h3>Billing</h3>
      <p id="billing-help"></p>
      <p>Estimates are in US dollars before taxes and optional services. No order is placed.</p>
    `)}
    ${dialog('manual', 'Copy estimate', `
      <p>Clipboard access is unavailable. Copy the selected estimate using your device’s copy command.</p>
      <textarea aria-label="Estimate text" readonly rows="11"></textarea>
    `)}
  </div>`;
}

export function createRow(plan) {
  const row = document.createElement('tr');
  row.innerHTML = `<th scope="row"><label>
    <input name="plan" type="radio"><span class="plan-name"></span><span class="fit" hidden>Best fit</span>
    </label></th><td></td><td></td><td></td><td class="rate"></td>`;
  const radio = row.querySelector('input');
  radio.value = plan.id;
  row.querySelector('.plan-name').textContent = plan.name;
  resources.forEach(({ key, unit }, index) => {
    row.cells[index + 1].textContent = plan[key] + ' ' + unit;
  });
  return { row, radio, mark: row.querySelector('.fit'), rate: row.querySelector('.rate') };
}
