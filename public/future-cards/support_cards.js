(function () {
  // Support card view. Reads window.UMA_SKILLS (supports + skills, built by scripts/build_uma_skills.py).
  const D = window.UMA_SKILLS;
  const SK = D.skills, L = D.labels;
  const CATS = [
    { label: 'Dirt', d: 1, g: 1 }, { label: 'Sprint', d: 0, g: 0 }, { label: 'Mile', d: 1, g: 0 },
    { label: 'Medium', d: 2, g: 0 }, { label: 'Long', d: 3, g: 0 },
  ];
  const OPF = { '==': (a, b) => a === b, '!=': (a, b) => a !== b, '>=': (a, b) => a >= b, '<=': (a, b) => a <= b, '>': (a, b) => a > b, '<': (a, b) => a < b };
  const passes = (brs, ctx) => brs.some(br => br.every(([v, op, x]) => !(v in ctx) || OPF[op](ctx[v], x)));
  // A skill "fits" a distance/style/surface if the game's activation condition doesn't rule it out (no scoring).
  function fits(sk, cat, st) {
    const ctx = { distance_type: cat.d + 1, running_style: st + 1, ground_type: cat.g + 1 };
    const gates = [[sk.gate.pre, sk.gate.cond], [sk.gate.pre2, sk.gate.cond2]];
    return sk.imp.some((e, i) => gates[i][1] && passes(gates[i][0], ctx) && passes(gates[i][1], ctx));
  }
  // Grand Masters base training gains at facility Lv5 (gametora.com/umamusume/grand-masters, "Base Training Values",
  // no supports, no growth rates). Per facility: [Spd, Sta, Pow, Gut, Wit, SP, Energy].
  const GM_LV5 = { Speed: [14, 0, 5, 0, 0, 5, -25], Stamina: [0, 12, 0, 8, 0, 5, -26], Power: [0, 6, 13, 0, 0, 5, -26], Guts: [3, 0, 4, 13, 0, 5, -26], Wit: [4, 0, 0, 0, 12, 5, 5] };
  const FAC_LV = 5;
  const STATS = ['Speed', 'Stamina', 'Power', 'Guts', 'Wit'];
  const TYPES = ['Speed', 'Stamina', 'Power', 'Guts', 'Wit', 'Friend', 'Group'];
  // /future-cards/: "released" means on global, and the page starts with every card, unreleased ones highlighted.
  const FUTURE = !!window.SC_FUTURE;
  const inCutoff = sc => !state.upto || sc.released || (!!sc.global_quarter && sc.global_quarter <= state.upto);
  const shown = sc => (!state.released || sc.released !== FUTURE) && inCutoff(sc);
  const state = { cat: 3, style: 2, type: '', rarity: 'SSR', released: !FUTURE, query: '', sort: 'name', osort: 'total', omode: 'expected', oscale: true, otype: '', ofac: 'Speed', open: new Set() };

  // Card type as the game's stat icon (img/type_*.png, from gametora); Friend/Group have no icon, so they stay as text.
  const typeBadge = t => ['Speed', 'Stamina', 'Power', 'Guts', 'Wit'].includes(t)
    ? `<img class="type-ico" src="img/type_${t.toLowerCase()}.png" alt="${t}" title="${t}">`
    : `<span class="muted">${esc(t)}</span>`;
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const spTotal = sk => (sk.sp || 0) + (sk.prereq && SK[sk.prereq] ? (SK[sk.prereq].sp || 0) : 0);

  function kindOf(sk) {
    const c = {};
    for (const e of sk.imp) for (const [k, x] of Object.entries(e.comp)) c[k] = (c[k] || 0) + x;
    const keys = Object.keys(c);
    if (!keys.length) return ['other', 'other'];
    const k = keys.reduce((a, b) => (Math.abs(c[b]) > Math.abs(c[a]) ? b : a));
    if (k === 'acc_l') return ['late accel', 'lateacc'];
    if (k.startsWith('acc')) return ['accel', 'acc'];
    if (k.startsWith('spd') || k.startsWith('cur')) return [k.endsWith('_l') ? 'late speed' : k.endsWith('_m') ? 'mid speed' : k.endsWith('_e') ? 'early speed' : 'speed', 'speed'];
    if (k.startsWith('heal')) return ['recovery', 'heal'];
    return ['other', 'other'];
  }

  // ---------- filters ----------
  function sel(label, opts, value, on) {
    const w = document.createElement('label'); w.className = 'filter-item';
    w.innerHTML = `<span>${esc(label)}</span>`;
    const s = document.createElement('select'); s.className = 'filter-select'; s.style.minWidth = '110px';
    for (const [v, t] of opts) { const o = document.createElement('option'); o.value = v; o.textContent = t; if (String(v) === String(value)) o.selected = true; s.appendChild(o); }
    s.addEventListener('change', () => on(s.value)); w.appendChild(s); return w;
  }
  function renderFilters() {
    // Top bar: filters shared by every section. Table bar: the ones that only change the main table below it.
    const f = document.getElementById('filters'); f.innerHTML = '';
    f.appendChild(sel('Rarity', [['', 'All'], ['SSR', 'SSR'], ['SR', 'SR'], ['R', 'R']], state.rarity, v => { state.rarity = v; render(); }));
    const cb = document.createElement('label'); cb.className = 'filter-item filter-checkbox';
    const c = document.createElement('input'); c.type = 'checkbox'; c.checked = state.released;
    c.addEventListener('change', () => { state.released = c.checked; render(); });
    cb.appendChild(c); cb.appendChild(document.createTextNode(FUTURE ? 'Not on global only' : 'Released only')); f.appendChild(cb);
    if (FUTURE) {
      const quarters = [...new Set(D.supports.filter(sc => !sc.released).map(sc => sc.global_quarter).filter(Boolean))].sort();
      f.appendChild(sel('Expected on global by', [['', 'Any time'], ['0', 'Already out']].concat(quarters.map(x => [x, x])), state.upto || '', v => { state.upto = v; render(); renderSpList(); }));
    }
    const q = document.createElement('label'); q.className = 'filter-item'; q.innerHTML = '<span>Card or skill name</span>';
    const inp = document.createElement('input'); inp.className = 'filter-input'; inp.type = 'text'; inp.placeholder = 'e.g. Nice Nature'; inp.value = state.query;
    inp.id = 'sc-q';
    inp.addEventListener('input', () => {
      state.query = inp.value.trim(); const pos = inp.selectionStart; render();
      const n = document.getElementById('sc-q'); n.focus(); n.setSelectionRange(pos, pos);   // render() rebuilds the filter bar; keep typing in the box
    });
    q.appendChild(inp); f.appendChild(q);
    const t = document.getElementById('table-filters'); t.innerHTML = '';
    t.appendChild(sel('Category', CATS.map((c, i) => [i, c.label]), state.cat, v => { state.cat = +v; render(); }));
    t.appendChild(sel('Style', L.style.map((n, i) => [i, n]), state.style, v => { state.style = +v; render(); }));
    t.appendChild(sel('Card type', [['', 'All']].concat(TYPES.map(t => [t, t])), state.type, v => { state.type = v; render(); }));
  }

  // ---------- table ----------
  const KEY_EFF = ['Hint Levels', 'Hint Frequency', 'Skill Point Bonus', 'Specialty Priority', 'Training Effectiveness', 'Friendship Bonus', 'Race Bonus'];
  const SHORT = { 'Hint Levels': 'Hint Lv', 'Hint Frequency': 'Hint %', 'Skill Point Bonus': 'SP bonus', 'Specialty Priority': 'Spec', 'Training Effectiveness': 'Train', 'Friendship Bonus': 'Friend', 'Race Bonus': 'Race' };

  // Effects at MLB = effect table (max level) + the card's unique effect. Bond-gated unique
  // effects (e.g. "+2 SP bonus at friendship 80+") are counted as reached.
  const totals = sc => {
    const t = { ...sc.effects };
    for (const [k, v] of Object.entries(sc.unique_flat || {})) t[k] = (t[k] || 0) + v;
    for (const [, k, v] of (sc.unique_bond || [])) t[k] = (t[k] || 0) + v;
    return t;
  };
  const uniqueParts = sc => {
    const m = {};
    for (const [k, v] of Object.entries(sc.unique_flat || {})) m[k] = { v, bond: 0 };
    for (const [b, k, v] of (sc.unique_bond || [])) m[k] = { v: (m[k]?.v || 0) + v, bond: b };
    return m;
  };

  // Training output of one card (alone) at Grand Masters facility Lv5, Great mood, rainbow = friendship training.
  // gain = (base + own stat bonus) x mood x (1+TE) x (1+Friendship, rainbow only) x (1 + 0.05 x cards present=1)   [umareference formula]
  //   mode 'own':      the card on its own facility with rainbow (best case).
  //   mode 'expected': average per training turn over all 5 facilities. Chance of the card landing on a facility =
  //                    weight / (sum of weights + 50), weight 100 (+ Specialty Priority on its own facility)  [umareference]. Off-type
  //                    facilities get no Friendship bonus. Friend/Group cards: equal weights, Friendship bonus assumed everywhere.
  function trainOut(sc, mode, fac) {
    const t = totals(sc), other = !GM_LV5[sc.type];
    const at = (f, rainbow) => {
      // Scaling unique effects (Maruzensky's +5 TE per facility level, Ramonu's per speed skill, ...), at facility Lv5 and at their caps.
      const x = { 'Training Effectiveness': 0, 'Friendship Bonus': 0, 'Mood Effect': 0 };
      if (state.oscale) for (const u of (sc.unique_scale || [])) {
        if ((u.when === 'offtype' && rainbow) || (u.when === 'rainbow' && !rainbow)) continue;
        x[u.effect] = (x[u.effect] || 0) + (u.when === 'level' ? u.value * FAC_LV : u.value);
      }
      const mood = 1 + 0.1 * 2 * (1 + ((t['Mood Effect'] || 0) + x['Mood Effect']) / 100);
      const te = 1 + ((t['Training Effectiveness'] || 0) + x['Training Effectiveness']) / 100;
      const fr = 1 + ((t['Friendship Bonus'] || 0) + x['Friendship Bonus']) / 100;
      const m = mood * te * (rainbow ? fr : 1) * 1.05, base = GM_LV5[f];
      return { m, g: STATS.map((st, i) => base[i] ? (base[i] + (t[st + ' Bonus'] || 0)) * m : 0), sp: (base[5] + (t['Skill Point Bonus'] || 0)) };
    };
    const g = [0, 0, 0, 0, 0]; let spMult = 0, spFlat = 0, mm = 0;
    if (mode === 'own') {
      const f = other ? fac : sc.type, r = at(f, true);
      r.g.forEach((v, i) => g[i] = v); spMult = r.sp * r.m; spFlat = r.sp; mm = r.m;
    } else {
      const w = STATS.map(f => 100 + (f === sc.type ? (t['Specialty Priority'] || 0) : 0)), T = w.reduce((a, b) => a + b, 0) + 50;
      STATS.forEach((f, fi) => { const p = w[fi] / T, r = at(f, other || f === sc.type); r.g.forEach((v, i) => g[i] += p * v); spMult += p * r.sp * r.m; spFlat += p * r.sp; mm += p * r.m; });
    }
    return { g, total: g.reduce((a, b) => a + b, 0), spFlat, spMult, mult: mm };
  }

  function chip(id, cat, st) {
    const sk = SK[id], ok = fits(sk, cat, st), [kn, kc] = kindOf(sk);
    return `<span class="chip ${sk.rarity === 2 ? 'gold' : ''} ${ok ? '' : 'nofit'}" title="${esc(sk.desc)}">${esc(sk.name)}` +
      `<span class="kind k-${kc}">${kn}</span> <span class="muted">${spTotal(sk)}sp</span></span>`;
  }

  // Card list columns: [sort key, header, effect name]. Values are MLB totals (card effect + unique effect).
  const COLS = [
    ['friend', 'Friend', 'Friendship Bonus'], ['train', 'Training Eff.', 'Training Effectiveness'], ['mood', 'Mood', 'Mood Effect'],
    ['race', 'Race', 'Race Bonus'], ['sp', 'SP bonus', 'Skill Point Bonus'], ['spec', 'Specialty', 'Specialty Priority'],
    ['hlv', 'Hint Lv', 'Hint Levels'], ['hpct', 'Hint %', 'Hint Frequency'],
  ];
  const sbOf = sc => { const t = totals(sc); return STATS.reduce((n, st) => n + (t[st + ' Bonus'] || 0), 0); };
  const RACE_TIP = "Race bonus multiplies each race's stats and SP, rounded down; payouts step up at 20/34/50/67%. Darley Arabian multiplies it by 1.35 for one turn.";

  // Card art; a thumbnail opens the full picture on gametora (unreleased cards only have one once it is listed).
  const art = sc => {
    if (!FUTURE) return '';
    const img = `<img src="img/support/s_${sc.id}.webp" alt="" width="56" loading="lazy" style="float:left;margin-right:8px">`;
    const full = sc.full_art || (sc.released ? `https://gametora.com/images/umamusume/supports/tex_support_card_${sc.id}.png` : null);
    return full ? `<a href="${esc(full)}" target="_blank" rel="noreferrer">${img}</a>` : img;
  };
  const unreleased = sc => sc.released ? '' : ` <span class="unrel">${sc.jp_quarter ? (sc.global_quarter ? 'global ≈ ' + sc.global_quarter : 'no global estimate') + ' · JP ' + sc.jp_quarter : 'unreleased'}</span>`;

  function render() {
    renderFilters();
    const cat = CATS[state.cat], st = state.style;
    const q = state.query.toLowerCase();
    const match = sc => shown(sc) && (!state.rarity || sc.rarity === state.rarity) &&
      (!q || (sc.name + ' ' + sc.title).toLowerCase().includes(q) || [...sc.events, ...sc.hints].some(id => SK[id].name.toLowerCase().includes(q)));
    const rows = D.supports.filter(sc => match(sc) && (!state.type || sc.type === state.type));
    const val = { name: null, sb: sbOf };
    for (const [k, , eff] of COLS) val[k] = sc => totals(sc)[eff] || 0;
    const f = val[state.sort];
    rows.sort(f ? (a, b) => f(b) - f(a) || a.name.localeCompare(b.name) : (a, b) => a.name.localeCompare(b.name) || a.title.localeCompare(b.title));
    renderOutput(D.supports.filter(match));
    renderDebuffCards({ cards: D.supports.filter(match), skills: SK, openCard,
      name: sc => `${art(sc)}<span class="rar-${sc.rarity}">${sc.rarity}</span> ${typeBadge(sc.type)} <a href="#card-${sc.id}" data-id="${sc.id}">${esc(sc.name)}</a> <span class="muted">${esc(sc.title)}</span>${unreleased(sc)}`,
      columns: [['Race bonus', sc => totals(sc)['Race Bonus'] ? totals(sc)['Race Bonus'] + '%' : '<span class="muted">·</span>']] });
    document.getElementById('count').textContent = `${rows.length} cards · skills dimmed if they don't fit ${cat.label} ${L.style[st]}. Click a card for its skills' conditions; click a column to sort.`;
    const th = (key, label, cls = 'num', tip = '') => `<th data-sort="${key}" class="${cls}"${tip ? ` title="${esc(tip)}"` : ''}>${label}${state.sort === key ? ' ▾' : ''}</th>`;
    let html = `<table class="sc-table"><thead><tr>${th('name', 'Card', '')}${COLS.slice(0, 5).map(([k, l]) => th(k, l, 'num', k === 'race' ? RACE_TIP : '')).join('')}${th('spec', 'Specialty')}${th('sb', 'Stat bonus')}${th('hlv', 'Hint Lv')}${th('hpct', 'Hint %')}<th>Unique effect</th><th>Event skills (dim = doesn't fit)</th></tr></thead><tbody>`;
    for (const sc of rows) {
      const tt = totals(sc), up = uniqueParts(sc);
      const cell = eff => {
        const v = tt[eff]; if (v == null) return '<span class="muted">·</span>';
        const u = up[eff];
        const mark = u ? `<span class="muted" title="includes +${u.v} from the card's unique effect${u.bond ? ` (needs friendship gauge ${u.bond}+)` : ''}">${u.bond ? '†' : '*'}</span>` : '';
        return `<b>${v}</b>${mark}`;
      };
      const sbs = STATS.filter(st => tt[st + ' Bonus']).map(st => `${st.slice(0, 3)} <b>${tt[st + ' Bonus']}</b>`).join(' · ') || '<span class="muted">·</span>';
      html += `<tr class="row${FUTURE && !sc.released ? ' future' : ''}" id="card-${sc.id}" data-id="${sc.id}"><td>${art(sc)}<span class="rar-${sc.rarity}">${sc.rarity}</span> ${typeBadge(sc.type)} ${esc(sc.name)} <span class="muted">${esc(sc.title)}</span>${unreleased(sc)}</td>
        ${COLS.slice(0, 6).map(([, , eff]) => `<td class="num">${cell(eff)}</td>`).join('')}<td class="num eff">${sbs}</td>
        ${COLS.slice(6).map(([, , eff]) => `<td class="num">${cell(eff)}</td>`).join('')}
        <td class="eff">${esc(sc.unique_text || '')}</td>
        <td>${sc.events.map(id => chip(id, cat, st)).join('') || '<span class="muted">·</span>'}</td></tr>`;
      if (state.open.has(sc.id)) html += `<tr class="detail"><td colspan="12">${detail(sc, cat, st)}</td></tr>`;
    }
    const wrap = document.getElementById('table-wrap');
    wrap.innerHTML = html + '</tbody></table>';
    wrap.querySelectorAll('th[data-sort]').forEach(el => el.addEventListener('click', () => { state.sort = el.dataset.sort; render(); }));
    wrap.querySelectorAll('tr.row').forEach(el => el.addEventListener('click', () => {
      const id = +el.dataset.id; state.open.has(id) ? state.open.delete(id) : state.open.add(id); render();
    }));
  }

  function renderOutput(cards) {
    const isOther = sc => !GM_LV5[sc.type];
    const pool = cards.filter(sc => state.otype === 'Other' ? isOther(sc) : state.otype ? sc.type === state.otype : !isOther(sc));
    const rows = pool.map(sc => ({ sc, o: trainOut(sc, state.omode, state.ofac) })).filter(r => r.o);
    const ctl = document.getElementById('out-filters'); ctl.innerHTML = '';
    ctl.appendChild(sel('Show', [['expected', 'Expected per training (all facilities)'], ['own', 'Own facility only (best case)']], state.omode, v => { state.omode = v; render(); }));
    ctl.appendChild(sel('Card type', [['', 'All stat types'], ...STATS.map(t => [t, t]), ['Other', 'Other (Friend + Group)']], state.otype, v => { state.otype = v; render(); }));
    const cb = document.createElement('label'); cb.className = 'filter-item filter-checkbox';
    const ck = document.createElement('input'); ck.type = 'checkbox'; ck.checked = state.oscale;
    ck.addEventListener('change', () => { state.oscale = ck.checked; render(); });
    cb.appendChild(ck); cb.appendChild(document.createTextNode('Count scaling unique effects (at cap)')); ctl.appendChild(cb);
    if (state.otype === 'Other' && state.omode === 'own') ctl.appendChild(sel('Trained at', STATS.map(t => [t, t + ' facility']), state.ofac, v => { state.ofac = v; render(); }));
    const keys = { total: r => r.o.total, spd: r => r.o.g[0], sta: r => r.o.g[1], pow: r => r.o.g[2], gut: r => r.o.g[3], wit: r => r.o.g[4], sp: r => r.o.spMult, race: r => totals(r.sc)['Race Bonus'] || 0, name: null };
    const k = keys[state.osort];
    rows.sort(k ? (a, b) => k(b) - k(a) : (a, b) => a.sc.name.localeCompare(b.sc.name));
    const th = (key, label, cls = 'num') => `<th data-osort="${key}" class="${cls}">${label}${state.osort === key ? ' ▾' : ''}</th>`;
    const f = v => v ? v.toFixed(1) : '<span class="muted">·</span>';
    let html = `<table class="sc-table"><thead><tr>${th('name', 'Card', '')}${th('race', 'Race bonus')}${th('spd', 'Speed')}${th('sta', 'Stamina')}${th('pow', 'Power')}${th('gut', 'Guts')}${th('wit', 'Wit')}${th('total', 'Total stats')}${th('sp', 'SP')}<th class="num">Multiplier</th></tr></thead><tbody>`;
    for (const { sc, o } of rows) {
      html += `<tr${FUTURE && !sc.released ? ' class="future"' : ''}><td><span class="rar-${sc.rarity}">${sc.rarity}</span> ${typeBadge(sc.type)} <a href="#card-${sc.id}" data-id="${sc.id}" class="card-link">${esc(sc.name)}</a> <span class="muted">${esc(sc.title)}</span></td>
        <td class="num">${totals(sc)['Race Bonus'] ? totals(sc)['Race Bonus'] + '%' : f(0)}</td>
        ${o.g.map(v => `<td class="num">${f(v)}</td>`).join('')}<td class="num"><b>${o.total.toFixed(1)}</b></td>
        <td class="num"><b>${o.spMult.toFixed(1)}</b> <span class="muted" title="without multipliers">(flat ${+o.spFlat.toFixed(1)})</span></td><td class="num muted">×${o.mult.toFixed(2)}</td></tr>`;
    }
    const wrap = document.getElementById('out-wrap');
    wrap.innerHTML = html + '</tbody></table>';
    wrap.querySelectorAll('th[data-osort]').forEach(el => el.addEventListener('click', () => { state.osort = el.dataset.osort; render(); }));
    wrap.querySelectorAll('a[data-id]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); openCard(+a.dataset.id); }));
  }

  // ---------- detail ----------
  const exprHtml = brs => brs.map(br => br.map(t => esc(t.en)).join('<span class="and">and</span>')).join('<span class="or">OR</span>');
  function skillCard(id, label, cat, st) {
    const sk = SK[id], ok = fits(sk, cat, st); const [kn, kc] = kindOf(sk);
    const pq = sk.prereq && SK[sk.prereq];
    const eff = e => e ? e.list.map(x => `${esc(x.label)} ${x.value > 0 ? '+' : ''}${x.value}${x.unit ? ' ' + esc(x.unit) : ''}${x.others ? ' (others)' : ''}`).join(', ') + (e.duration_s > 0 ? ` for ${e.duration_s}s base` : '') : '';
    return `<div class="sk ${ok ? '' : 'nofit'}"><div class="sk-head"><span class="muted">${label}</span>
      <span class="sk-name ${sk.rarity === 2 ? 'rar-SSR' : ''}">${esc(sk.name)}</span><span class="kind k-${kc}">${kn}</span>
      <span class="sk-meta">${ok ? '' : `doesn't fit ${cat.label} ${L.style[st]} · `}${sk.sp ?? '?'} SP${pq ? ` + ${esc(pq.name)} ${pq.sp} SP` : ''} · id ${id}</span></div>
      <div class="muted">${esc(sk.desc)}</div><div class="cond">
      ${sk.pre ? `<div class="lab">Precondition</div><div>${exprHtml(sk.pre_en)}<br><code>${esc(sk.pre)}</code></div>` : ''}
      ${sk.cond ? `<div class="lab">Condition</div><div>${exprHtml(sk.cond_en)}<br><code>${esc(sk.cond)}</code></div>` : ''}
      ${sk.eff1 ? `<div class="lab">Effect</div><div>${eff(sk.eff1)}</div>` : ''}
      ${sk.cond2 ? `<div class="lab">Condition 2</div><div>${exprHtml(sk.cond2_en)}<br><code>${esc(sk.cond2)}</code></div><div class="lab">Effect 2</div><div>${eff(sk.eff2)}</div>` : ''}
      </div></div>`;
  }
  function detail(sc, cat, st) {
    const up = uniqueParts(sc);
    const effs = Object.entries(totals(sc)).map(([k, v]) => `${esc(k)} <b>${v}</b>${up[k] ? ` <span class="muted">(+${up[k].v} unique${up[k].bond ? `, gauge ${up[k].bond}+` : ''})</span>` : ''}`).join(' · ')
      + (sc.unique_text ? `<br><span class="muted">Unique effect: ${esc(sc.unique_text)}</span>` : '');
    const stats = sc.hint_stats.map(([k, v]) => `${esc(k)} +${v}`).join(', ');
    return `<div class="eff" style="margin-bottom:8px">${effs}${stats ? `<br>Hint stat bonus: ${stats}` : ''}</div>` +
      sc.events.map(id => skillCard(id, 'Event', cat, st)).join('') + sc.hints.map(id => skillCard(id, 'Hint', cat, st)).join('');
  }

  function renderSummary() {
    const rel = D.supports.filter(x => x.released);
    document.getElementById('summary').innerHTML = `
      <div class="stat"><strong>${rel.length}</strong><span>released cards</span></div>
      <div class="stat"><strong>${rel.filter(x => x.rarity === 'SSR').length}</strong><span>SSR</span></div>
      <div class="stat"><strong>${D.supports.length - rel.length}</strong><span>announced, unreleased</span></div>`;
  }
  // ---------- Skill Point Bonus list ----------
  function openCard(id) {
    document.getElementById('sec-all').open = true;
    Object.assign(state, { query: '', type: '', rarity: '', released: !FUTURE });
    state.open.add(id);
    render();
    const el = document.getElementById('card-' + id);
    if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 1800); }
  }
  function renderSpList() {
    const host = document.getElementById('sp-list');
    const rows = D.supports.filter(inCutoff).map(sc => {
      const tt = totals(sc), up = uniqueParts(sc)['Skill Point Bonus'];
      return { sc, sp: tt['Skill Point Bonus'] || 0, tbl: sc.effects['Skill Point Bonus'] || 0, up, tt };
    }).filter(r => r.sp > 0 && r.sc.rarity !== 'R');
    const rarOrder = { SSR: 0, SR: 1, R: 2 };
    rows.sort((a, b) => b.sp - a.sp || rarOrder[a.sc.rarity] - rarOrder[b.sc.rarity] || (b.tt['Race Bonus'] || 0) - (a.tt['Race Bonus'] || 0) || a.sc.name.localeCompare(b.sc.name));
    const src = r => [r.tbl ? `+${r.tbl} card` : '', r.up ? `+${r.up.v} unique${r.up.bond ? ` (gauge ${r.up.bond}+)` : ''}` : ''].filter(Boolean).join(' · ');
    const OTHER = ['Race Bonus', 'Training Effectiveness', 'Friendship Bonus', 'Specialty Priority'];
    const tr = r => `<tr class="row" data-id="${r.sc.id}"><td><a href="#card-${r.sc.id}" data-id="${r.sc.id}">${esc(r.sc.name)}</a> <span class="muted">${esc(r.sc.title)}</span>${unreleased(r.sc)}</td>
      <td><span class="rar-${r.sc.rarity}">${r.sc.rarity}</span> ${typeBadge(r.sc.type)}</td>
      <td class="num"><b>+${r.sp}</b></td><td class="muted">${src(r)}</td>
      <td class="eff">${OTHER.filter(k => r.tt[k]).map(k => `${SHORT[k]} <b>${r.tt[k]}</b>`).join(' · ')}</td>
      <td class="muted">${esc(r.sc.unique_text || '')}</td></tr>`;
    const head = '<table class="sc-table"><thead><tr><th>Card</th><th>Rarity / type</th><th class="num">SP bonus</th><th>From</th><th>Also (MLB)</th><th>Unique effect</th></tr></thead><tbody>';
    const grp = (label, list, open) => list.length ? `<details ${open ? 'open' : ''}><summary><b>${label}</b> <span class="muted">(${list.length})</span></summary><div class="tscroll">${head}${list.map(tr).join('')}</tbody></table></div></details>` : '';
    const ssr = rows.filter(r => r.sc.rarity === 'SSR');
    host.innerHTML = grp('SSR, +2', ssr.filter(r => r.sp >= 2), true) + grp('SSR, +1', ssr.filter(r => r.sp === 1), false) + grp('SR, +1', rows.filter(r => r.sc.rarity !== 'SSR'), false);
    host.querySelectorAll('a[data-id]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); openCard(+a.dataset.id); }));
  }
  // ---------- page chrome: nav + collapsible sections (open state remembered) ----------
  const panels = [...document.querySelectorAll('details.sc-panel')];
  panels.forEach(d => {
    const saved = localStorage.getItem('sc-open-' + d.id);
    if (saved !== null) d.open = saved === '1';
    d.addEventListener('toggle', () => localStorage.setItem('sc-open-' + d.id, d.open ? '1' : '0'));
  });
  document.querySelectorAll('.sc-links a[data-sec]').forEach(a => a.addEventListener('click', e => {
    e.preventDefault();
    const d = document.getElementById(a.dataset.sec); d.open = true; d.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }));
  document.getElementById('sc-collapse').addEventListener('click', e => { e.preventDefault(); panels.forEach(d => d.open = false); });
  document.getElementById('sc-expand').addEventListener('click', e => { e.preventDefault(); panels.forEach(d => d.open = true); });

  renderSummary();
  renderSpList();
  render();
})();
