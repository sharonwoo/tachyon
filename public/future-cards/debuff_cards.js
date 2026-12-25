// "Debuff cards" panel: shared by the journal Support Cards page and the public tachyon one.
// The page's support_cards.js calls renderDebuffCards() with the cards left after the page filters.
(function () {
  const state = { dist: '', target: '' };
  const DISTANCES = ['Sprint', 'Mile', 'Medium', 'Long'];
  // Target styles as the activation conditions name them (running_style_count_<key>_otherself).
  const TARGETS = [['nige', 'Front Runners'], ['senko', 'Pace Chasers'], ['sashi', 'Late Surgers'], ['oikomi', 'End Closers']];
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // Which debuffs a skill puts on other runners: HP drain, speed cut, or anything else that hurts them.
  function kinds(sk) {
    const out = new Set();
    for (const e of [sk.eff1, sk.eff2]) for (const x of (e?.list || [])) {
      if (!x.others || (x.value >= 0 && x.type !== 13)) continue;   // 13 = makes them rushed; its value is positive
      out.add(x.type === 9 ? 'sta' : x.type === 21 || x.type === 27 ? 'vel' : 'other');
    }
    return out;
  }
  // Can fire at this distance: some branch of some condition doesn't require a different one.
  const atDistance = (sk, d) => [sk.cond, sk.cond2].filter(Boolean).join('@').split('@')
    .some(br => [...br.matchAll(/distance_type==(\d)/g)].every(m => +m[1] === d));
  // Skills that don't name a target style can hit anyone, so they pass every target filter.
  const hits = (sk, t) => {
    const named = [...`${sk.cond}@${sk.cond2}`.matchAll(/running_style_count_(\w+?)_otherself/g)].map(m => m[1]);
    return !named.length || named.includes(t);
  };

  function sel(label, opts, value, on) {
    const w = document.createElement('label'); w.className = 'filter-item';
    w.innerHTML = `<span>${esc(label)}</span>`;
    const s = document.createElement('select'); s.className = 'filter-select'; s.style.minWidth = '110px';
    for (const [v, t] of opts) { const o = document.createElement('option'); o.value = v; o.textContent = t; o.selected = String(v) === String(value); s.appendChild(o); }
    s.addEventListener('change', () => on(s.value)); w.appendChild(s); return w;
  }

  // columns: [[header, sc => html]] appended on the right; name: sc => html for the card cell.
  window.renderDebuffCards = function render(opts) {
    const host = document.getElementById('debuff-wrap');
    if (!host) return;
    const { cards, skills: SK, name, columns = [], openCard } = opts;
    const fits = sk => (!state.dist || atDistance(sk, +state.dist)) && (!state.target || hits(sk, state.target));
    const rows = [];
    for (const sc of cards) {
      const found = { sta: [], vel: [], other: [] };
      for (const [ids, src] of [[sc.events, 'event'], [sc.hints, 'hint']]) for (const id of ids) {
        const sk = SK[id];
        if (!fits(sk)) continue;
        for (const k of kinds(sk)) if (!found[k].some(x => x.sk.name === sk.name)) found[k].push({ sk, src });
      }
      const main = [...found.sta, ...found.vel];
      found.other = found.other.filter(x => !main.some(m => m.sk.name === x.sk.name));
      if (main.length) rows.push({ sc, found, n: new Set(main.map(x => x.sk.name)).size, ev: main.filter(x => x.src === 'event').length });
    }
    rows.sort((a, b) => b.n - a.n || b.ev - a.ev || a.sc.name.localeCompare(b.sc.name) || a.sc.title.localeCompare(b.sc.title));

    const ctl = document.getElementById('debuff-filters'); ctl.innerHTML = '';
    ctl.appendChild(sel('Distance', [['', 'Any'], ...DISTANCES.map((n, i) => [i + 1, n])], state.dist, v => { state.dist = v; render(opts); }));
    ctl.appendChild(sel('Who it hits', [['', 'Anyone'], ...TARGETS], state.target, v => { state.target = v; render(opts); }));

    const chips = (list, dim) => list.map(({ sk, src }) =>
      `<span class="chip ${sk.rarity === 2 ? 'gold' : ''} ${dim ? 'nofit' : ''}" title="${esc(sk.desc)}">${esc(sk.name)} <span class="muted">${src}</span></span>`).join('') || '<span class="muted">·</span>';
    host.innerHTML = `<div class="timeline-count" style="margin:0 0 8px">${rows.length} cards with a stamina or velocity debuff.</div>` +
      `<div class="tscroll"><table class="sc-table"><thead><tr><th>Card</th><th>Stamina debuffs</th><th>Velocity debuffs</th><th>Other debuffs</th>${columns.map(([h]) => `<th class="num">${esc(h)}</th>`).join('')}</tr></thead><tbody>` +
      rows.map(({ sc, found }) => `<tr${window.SC_FUTURE && !sc.released ? ' class="future"' : ''}><td>${name(sc)}</td>
        <td>${chips(found.sta)}</td><td>${chips(found.vel)}</td><td>${chips(found.other, true)}</td>
        ${columns.map(([, f]) => `<td class="num">${f(sc)}</td>`).join('')}</tr>`).join('') + '</tbody></table></div>';
    host.querySelectorAll('a[data-id]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); openCard(+a.dataset.id); }));
  };
})();
