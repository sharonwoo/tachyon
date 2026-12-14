(function () {
  // Support card view. Reads window.UMA_SKILLS (supports + skills, built by
  // scripts/build_uma_skills.py) and window.UMA_MODEL (calibrated weights from
  // scripts/calibrate_uma_skills.py). skillValue() mirrors the per-skill part of
  // featuresFor() in uma_skills.js.
  const D = window.UMA_SKILLS, MODEL = window.UMA_MODEL;
  const SK = D.skills, L = D.labels;
  const W = MODEL ? Object.fromEntries(MODEL.features.map((k, i) => [k, MODEL.weights[i]])) : {};
  const CATS = [
    { label: 'Dirt', d: 1, g: 1, len: 1600 }, { label: 'Sprint', d: 0, g: 0, len: 1200 }, { label: 'Mile', d: 1, g: 0, len: 1600 },
    { label: 'Medium', d: 2, g: 0, len: 2200 }, { label: 'Long', d: 3, g: 0, len: 3000 },
  ];
  // Grand Masters base training gains at facility Lv5 (gametora.com/umamusume/grand-masters, "Base Training Values",
  // no supports, no growth rates). Per facility: [Spd, Sta, Pow, Gut, Wit, SP, Energy].
  const GM_LV5 = { Speed: [14, 0, 5, 0, 0, 5, -25], Stamina: [0, 12, 0, 8, 0, 5, -26], Power: [0, 6, 13, 0, 0, 5, -26], Guts: [3, 0, 4, 13, 0, 5, -26], Wit: [4, 0, 0, 0, 12, 5, 5] };
  const FAC_LV = 5;
  const STATS = ['Speed', 'Stamina', 'Power', 'Guts', 'Wit'];
  const TYPES = ['Speed', 'Stamina', 'Power', 'Guts', 'Wit', 'Friend', 'Group'];
  const state = { cat: 3, style: 2, type: '', rarity: 'SSR', released: true, query: '', sort: 'vps', osort: 'total', omode: 'expected', oscale: true, otype: '', ofac: 'Speed', open: new Set() };

  // Card type as the game's stat icon (img/type_*.png, from gametora); Friend/Group have no icon, so they stay as text.
  const typeBadge = t => ['Speed', 'Stamina', 'Power', 'Guts', 'Wit'].includes(t)
    ? `<img class="type-ico" src="img/type_${t.toLowerCase()}.png" alt="${t}" title="${t}">`
    : `<span class="muted">${esc(t)}</span>`;
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const OPF = { '==': (a, b) => a === b, '!=': (a, b) => a !== b, '>=': (a, b) => a >= b, '<=': (a, b) => a <= b, '>': (a, b) => a > b, '<': (a, b) => a < b };
  const passes = (brs, ctx) => brs.some(br => br.every(([v, op, x]) => !(v in ctx) || OPF[op](ctx[v], x)));

  function skillValue(sk, cat, s) {
    const ctx = { distance_type: cat.d + 1, running_style: s + 1, ground_type: cat.g + 1 };
    const gates = [[sk.gate.pre, sk.gate.cond], [sk.gate.pre2, sk.gate.cond2]];
    const lk = cat.len / 1000;
    let best = null;
    sk.imp.forEach((e, i) => {
      const [pre, cond] = gates[i];
      if (!cond || !(passes(pre, ctx) && passes(cond, ctx))) return;
      let v = 0;
      for (let [k, x] of Object.entries(e.comp)) {
        if (k.startsWith('cur_')) { x *= (MODEL?.cur_mult ?? 0.5); k = 'spd_' + k.slice(4); }
        if (k.startsWith('spd_') || k.startsWith('acc_') || k === 'deb') x *= lk;
        else if (k.startsWith('heal')) x *= lk * lk;
        x *= e.pos[s];
        if (k === 'spd_e' || k === 'acc_e') k = s === 0 ? 'early_front' : 'early_other';
        v += (W[k] || 0) * x;
      }
      best = best === null ? v : Math.max(best, v);
    });
    return best; // null = doesn't fit
  }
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

  function evaluate(sc) {
    const cat = CATS[state.cat], s = state.style;
    let value = 0, sp = 0, lateAcc = 0;
    const evFit = [];
    for (const id of sc.events) {
      const sk = SK[id]; const v = skillValue(sk, cat, s);
      if (v === null || sk.rarity === 1) continue;  // golds only: whites are cheap filler
      evFit.push(id); value += v; sp += spTotal(sk);
      if (kindOf(sk)[1] === 'lateacc') lateAcc++;
    }
    const hintFit = sc.hints.filter(id => skillValue(SK[id], cat, s) !== null).length;
    return { value, sp, vps: sp ? value / sp * 100 : 0, evFit, lateAcc, hintFit, hintShare: sc.hints.length ? hintFit / sc.hints.length : 0 };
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
    cb.appendChild(c); cb.appendChild(document.createTextNode('Released only')); f.appendChild(cb);
    const q = document.createElement('label'); q.className = 'filter-item'; q.innerHTML = '<span>Card or skill name</span>';
    const inp = document.createElement('input'); inp.className = 'filter-input'; inp.type = 'text'; inp.placeholder = 'e.g. Nice Nature'; inp.value = state.query;
    inp.addEventListener('input', () => { state.query = inp.value.trim(); render(); }); q.appendChild(inp); f.appendChild(q);
    const t = document.getElementById('table-filters'); t.innerHTML = '';
    t.appendChild(sel('Category', CATS.map((c, i) => [i, c.label]), state.cat, v => { state.cat = +v; render(); }));
    t.appendChild(sel('Style', L.style.map((n, i) => [i, n]), state.style, v => { state.style = +v; render(); }));
    t.appendChild(sel('Card type', [['', 'All']].concat(TYPES.map(t => [t, t])), state.type, v => { state.type = v; render(); }));
    t.appendChild(sel('Sort by', [['vps', 'Value / 100 SP'], ['value', 'Event gold value'], ['hint', 'Useful hints'], ['race', 'Race bonus'], ['sp', 'SP to buy golds'], ['name', 'Name']], state.sort, v => { state.sort = v; render(); }));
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

  function chip(id, cat, s) {
    const sk = SK[id]; const v = skillValue(sk, cat, s); const [kn, kc] = kindOf(sk);
    return `<span class="chip ${sk.rarity === 2 ? 'gold' : ''} ${v === null ? 'nofit' : ''}" title="${esc(sk.desc)}">${esc(sk.name)}` +
      `<span class="kind k-${kc}">${kn}</span> <span class="muted">${spTotal(sk)}sp</span></span>`;
  }

  function render() {
    renderFilters();
    const cat = CATS[state.cat], s = state.style;
    const q = state.query.toLowerCase();
    let rows = D.supports.filter(sc => (!state.released || sc.released) && (!state.type || sc.type === state.type) && (!state.rarity || sc.rarity === state.rarity) &&
      (!q || (sc.name + ' ' + sc.title).toLowerCase().includes(q) || [...sc.events, ...sc.hints].some(id => SK[id].name.toLowerCase().includes(q))))
      .map(sc => ({ sc, r: evaluate(sc) }));
    const sorters = {
      vps: (a, b) => b.r.vps - a.r.vps || b.r.value - a.r.value, value: (a, b) => b.r.value - a.r.value,
      race: (a, b) => (totals(b.sc)['Race Bonus'] || 0) - (totals(a.sc)['Race Bonus'] || 0) || b.r.vps - a.r.vps,
      hint: (a, b) => b.r.hintShare - a.r.hintShare, sp: (a, b) => a.r.sp - b.r.sp, name: (a, b) => a.sc.name.localeCompare(b.sc.name),
    };
    rows.sort(sorters[state.sort]);
    renderOutput(D.supports.filter(sc => (!state.released || sc.released) && (!state.rarity || sc.rarity === state.rarity) &&
      (!q || (sc.name + ' ' + sc.title).toLowerCase().includes(q) || [...sc.events, ...sc.hints].some(id => SK[id].name.toLowerCase().includes(q)))));
    document.getElementById('count').textContent = `${rows.length} cards · judged for ${cat.label} ${L.style[s]}. Click a card for its skills' conditions.`;
    let html = `<table class="sc-table"><thead><tr><th>Card</th><th>Key effects (MLB)</th><th class="num">Event gold value</th>
      <th class="num">SP</th><th class="num">Value / 100 SP</th><th class="num">Useful hints</th><th>Event skills (dim = doesn't fit)</th></tr></thead><tbody>`;
    for (const { sc, r } of rows) {
      const tt = totals(sc), up = uniqueParts(sc);
      const effs = KEY_EFF.filter(k => tt[k] != null).map(k => {
        const u = up[k];
        const mark = u ? `<span class="muted" title="includes +${u.v} from the card's unique effect${u.bond ? ` (needs friendship gauge ${u.bond}+)` : ''}">${u.bond ? '†' : '*'}</span>` : '';
        const label = k === 'Race Bonus' ? `<span title="Race bonus multiplies each race's stats and SP, rounded down; payouts step up at 20/34/50/67%. Darley Arabian multiplies it by 1.35 for one turn.">${SHORT[k]}</span>` : SHORT[k];
        return `${label} <b>${tt[k]}</b>${mark}`;
      }).join(' · ');
      html += `<tr class="row" id="card-${sc.id}" data-id="${sc.id}"><td>${esc(sc.name)} <span class="muted">${esc(sc.title)}</span><br>
          <span class="rar-${sc.rarity}">${sc.rarity}</span> ${typeBadge(sc.type)}${sc.released ? '' : ' <span class="unrel">unreleased</span>'}
          ${r.lateAcc ? ` <span class="kind k-lateacc">${r.lateAcc} late-accel gold</span>` : ''}</td>
        <td class="eff">${effs}</td><td class="num">${r.value.toFixed(2)}</td><td class="num">${r.sp}</td>
        <td class="num">${r.vps.toFixed(2)}</td><td class="num">${r.hintFit}/${sc.hints.length}</td>
        <td>${sc.events.map(id => chip(id, cat, s)).join('') || '<span class="muted">none known</span>'}</td></tr>`;
      if (state.open.has(sc.id)) html += `<tr class="detail"><td colspan="7">${detail(sc, cat, s)}</td></tr>`;
    }
    const wrap = document.getElementById('table-wrap');
    wrap.innerHTML = html + '</tbody></table>';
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
    const keys = { total: r => r.o.total, spd: r => r.o.g[0], sta: r => r.o.g[1], pow: r => r.o.g[2], gut: r => r.o.g[3], wit: r => r.o.g[4], sp: r => r.o.spMult, name: null };
    const k = keys[state.osort];
    rows.sort(k ? (a, b) => k(b) - k(a) : (a, b) => a.sc.name.localeCompare(b.sc.name));
    const th = (key, label, cls = 'num') => `<th data-osort="${key}" class="${cls}">${label}${state.osort === key ? ' ▾' : ''}</th>`;
    const f = v => v ? v.toFixed(1) : '<span class="muted">·</span>';
    let html = `<table class="sc-table"><thead><tr>${th('name', 'Card', '')}${th('spd', 'Speed')}${th('sta', 'Stamina')}${th('pow', 'Power')}${th('gut', 'Guts')}${th('wit', 'Wit')}${th('total', 'Total stats')}${th('sp', 'SP')}<th class="num">Multiplier</th></tr></thead><tbody>`;
    for (const { sc, o } of rows) {
      html += `<tr><td><span class="rar-${sc.rarity}">${sc.rarity}</span> ${typeBadge(sc.type)} <a href="#card-${sc.id}" data-id="${sc.id}" class="card-link">${esc(sc.name)}</a> <span class="muted">${esc(sc.title)}</span></td>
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
  function skillCard(id, label, cat, s) {
    const sk = SK[id]; const v = skillValue(sk, cat, s); const [kn, kc] = kindOf(sk);
    const pq = sk.prereq && SK[sk.prereq];
    const eff = e => e ? e.list.map(x => `${esc(x.label)} ${x.value > 0 ? '+' : ''}${x.value}${x.unit ? ' ' + esc(x.unit) : ''}${x.others ? ' (others)' : ''}`).join(', ') + (e.duration_s > 0 ? ` for ${e.duration_s}s base` : '') : '';
    return `<div class="sk ${v === null ? 'nofit' : ''}"><div class="sk-head"><span class="muted">${label}</span>
      <span class="sk-name ${sk.rarity === 2 ? 'rar-SSR' : ''}">${esc(sk.name)}</span><span class="kind k-${kc}">${kn}</span>
      <span class="sk-meta">${v === null ? `doesn't fit ${cat.label} ${L.style[s]}` : `value ${v.toFixed(2)}`} · ${sk.sp ?? '?'} SP${pq ? ` + ${esc(pq.name)} ${pq.sp} SP` : ''} · id ${id}</span></div>
      <div class="muted">${esc(sk.desc)}</div><div class="cond">
      ${sk.pre ? `<div class="lab">Precondition</div><div>${exprHtml(sk.pre_en)}<br><code>${esc(sk.pre)}</code></div>` : ''}
      ${sk.cond ? `<div class="lab">Condition</div><div>${exprHtml(sk.cond_en)}<br><code>${esc(sk.cond)}</code></div>` : ''}
      ${sk.eff1 ? `<div class="lab">Effect</div><div>${eff(sk.eff1)}</div>` : ''}
      ${sk.cond2 ? `<div class="lab">Condition 2</div><div>${exprHtml(sk.cond2_en)}<br><code>${esc(sk.cond2)}</code></div><div class="lab">Effect 2</div><div>${eff(sk.eff2)}</div>` : ''}
      </div></div>`;
  }
  function detail(sc, cat, s) {
    const up = uniqueParts(sc);
    const effs = Object.entries(totals(sc)).map(([k, v]) => `${esc(k)} <b>${v}</b>${up[k] ? ` <span class="muted">(+${up[k].v} unique${up[k].bond ? `, gauge ${up[k].bond}+` : ''})</span>` : ''}`).join(' · ')
      + (sc.unique_text ? `<br><span class="muted">Unique effect: ${esc(sc.unique_text)}</span>` : '');
    const stats = sc.hint_stats.map(([k, v]) => `${esc(k)} +${v}`).join(', ');
    return `<div class="eff" style="margin-bottom:8px">${effs}${stats ? `<br>Hint stat bonus: ${stats}` : ''}</div>` +
      sc.events.map(id => skillCard(id, 'Event', cat, s)).join('') + sc.hints.map(id => skillCard(id, 'Hint', cat, s)).join('');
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
    Object.assign(state, { query: '', type: '', rarity: '', released: true });
    state.open.add(id);
    render();
    const el = document.getElementById('card-' + id);
    if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 1800); }
  }
  function renderSpList() {
    const host = document.getElementById('sp-list');
    const rows = D.supports.filter(sc => sc.released).map(sc => {
      const tt = totals(sc), up = uniqueParts(sc)['Skill Point Bonus'];
      return { sc, sp: tt['Skill Point Bonus'] || 0, tbl: sc.effects['Skill Point Bonus'] || 0, up, tt };
    }).filter(r => r.sp > 0 && r.sc.rarity !== 'R');
    const rarOrder = { SSR: 0, SR: 1, R: 2 };
    rows.sort((a, b) => b.sp - a.sp || rarOrder[a.sc.rarity] - rarOrder[b.sc.rarity] || (b.tt['Race Bonus'] || 0) - (a.tt['Race Bonus'] || 0) || a.sc.name.localeCompare(b.sc.name));
    const src = r => [r.tbl ? `+${r.tbl} card` : '', r.up ? `+${r.up.v} unique${r.up.bond ? ` (gauge ${r.up.bond}+)` : ''}` : ''].filter(Boolean).join(' · ');
    const OTHER = ['Race Bonus', 'Training Effectiveness', 'Friendship Bonus', 'Specialty Priority'];
    const tr = r => `<tr class="row" data-id="${r.sc.id}"><td><a href="#card-${r.sc.id}" data-id="${r.sc.id}">${esc(r.sc.name)}</a> <span class="muted">${esc(r.sc.title)}</span></td>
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
