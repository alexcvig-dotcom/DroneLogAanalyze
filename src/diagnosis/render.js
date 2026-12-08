// Renders the diagnosis section as HTML.
import { t, getLang } from '../i18n.js';
import { CATEGORY, VERDICT, CONFIDENCE, SEVERITY, findingText, label } from './text.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export function renderDiagnosis(d, fmtTime) {
  const lang = getLang();
  const L = (table, key) => label(table, key, lang);
  const colon = lang === 'en' ? ': ' : '：';
  const sep = lang === 'en' ? ', ' : '、';
  const timeLink = (sec) => `<a href="#" class="jump" data-t="${sec}">${fmtTime(sec)}</a>`;

  let head = `<div class="verdict verdict-${d.verdict}">${esc(L(VERDICT, d.verdict))}</div>`;

  if (d.rootCause) {
    const rc = d.rootCause;
    const main = [...rc.findings].sort((a, b) => (a.sev === 'critical' ? 0 : 1) - (b.sev === 'critical' ? 0 : 1) || a.t - b.t)[0];
    const txt = main ? findingText(main, lang) : null;
    head += `
      <div class="rootcause">
        <div class="rc-label">${t(rc.concern ? 'diag.concern' : 'diag.rootCause')}</div>
        <div class="rc-cat">${esc(L(CATEGORY, rc.cat))}</div>
        <div class="rc-meta">${t('diag.confidence')}${colon}<span class="conf conf-${rc.confidence}">${esc(L(CONFIDENCE, rc.confidence))}</span>
          ${d.anchor ? ` · ${t('diag.crashAt')}${colon}${timeLink(d.anchor.t)}` : ''}</div>
        ${txt ? `<p class="rc-title"><strong>${esc(txt.title)}</strong>${main.inferred ? ` <span class="badge badge-info">${t('diag.inferred')}</span>` : ''} · ${timeLink(main.t)}</p>
        <p>${esc(txt.detail)}</p>
        ${txt.fixes.length ? `<p class="fix-h">${t('diag.fixes')}</p><ul class="fixes">${txt.fixes.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}` : ''}
      </div>`;
    const others = d.ranked.filter((c) => c.cat !== rc.cat).slice(0, 3);
    if (others.length) {
      head += `<p class="others"><strong>${t('diag.others')}${colon}</strong>${others.map((c) => esc(L(CATEGORY, c.cat))).join(sep)}</p>`;
    }
  }

  const list = d.findings.length
    ? `<ol class="findings">${d.findings.map((f) => {
        const x = findingText(f, lang);
        return `<li class="finding sev-${f.sev}">
          <div class="f-head"><span class="badge badge-${f.sev}">${esc(L(SEVERITY, f.sev))}</span>
            ${timeLink(f.t)} <strong>${esc(x.title)}</strong> <span class="muted small">${esc(L(CATEGORY, f.cat))}</span></div>
          <p>${esc(x.detail)}</p>
          ${x.fixes.length ? `<details><summary>${t('diag.fixes')}</summary><ul class="fixes">${x.fixes.map((y) => `<li>${esc(y)}</li>`).join('')}</ul></details>` : ''}
        </li>`;
      }).join('')}</ol>`
    : `<p class="muted">${t('diag.none')}</p>`;

  return `
    <section class="card diag">
      <h2>${t('diag.title')}</h2>
      ${head}
      <h3>${t('diag.findings')}</h3>
      ${list}
      <p class="muted small">${t('diag.disclaimer')}</p>
    </section>`;
}
