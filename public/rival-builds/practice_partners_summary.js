// Top-100 overview above the players, computed from the same data as their cards.
(() => {
  const players = window.PARTNER_DATA.players.filter((p) => p.standing && p.standing.rank <= 100);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const TEAMS = ["Sprint", "Mile", "Medium", "Long", "Dirt"];
  const STYLES = ["Front", "Pace", "Late", "End"];
  const BANDS = [[1, 10], [11, 20], [21, 50], [51, 100]];
  const TYPES = { speed: "Speed", stamina: "Stamina", power: "Power", guts: "Guts", intelligence: "Wit", friend: "Pal", group: "Group" };

  // one entry per uma, with its deck as distinct card ids
  const labels = new Map();
  const builds = players.flatMap((p) => p.umas.map((u) => ({ ...u, player: p.name, rank_: p.standing.rank,
    cards: [...new Set(u.deck.map(([name, type, , id]) => {
      labels.set(id, `${name} (${TYPES[type] || "?"})`);
      return id;
    }))] })));
  const card = (id, note = "") => `<img class="pp-card-img" src="img/support/s_${id}.webp" width="48" loading="lazy" ` +
    `alt="${esc(labels.get(id))}" title="${esc(labels.get(id))}${note ? ` - ${note}` : ""}">`;

  const pct = (n, of) => Math.round((n * 100) / of);
  const average = (list, pick) => Math.round(list.reduce((sum, x) => sum + pick(x), 0) / list.length);
  // [value, count] pairs, most common first
  const tally = (values) => [...values.reduce((m, v) => m.set(v, (m.get(v) || 0) + 1), new Map())]
    .sort((a, b) => b[1] - a[1]);
  const table = (head, rows) => `<div class="pp-scroll"><table class="deck-table"><thead><tr>${
    head.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${
    rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  const section = (title, body, open, id) =>
    `<details class="pp-summary"${id ? ` id="${id}"` : ""}${open ? " open" : ""}><summary>${title}</summary>${body}</details>`;
  const top = (values, n) => tally(values).slice(0, n).map(([v, c]) => `${esc(v)} <span class="pp-muted">${c}</span>`).join("<br>");

  // players fielding each uma in a team and style: teams across, styles down
  const portraits = new Map(builds.map((b) => [b.name, b.card_id]));
  const slot = (team, style) => {
    const inSlot = builds.filter((b) => b.team === team && b.style === style);
    const names = [...new Set(inSlot.map((b) => `${b.player}\n${b.name}`))].map((k) => k.split("\n")[1]);
    if (names.length < 20) return `<span class="pp-thin">rarely run<br>only ${names.length} picks</span>`;
    const all = tally(names);
    const main = all.filter(([, n]) => n / names.length >= 0.1);
    const rest = all.slice(main.length);
    const others = rest.reduce((sum, [, n]) => sum + n, 0);
    return `<div class="pp-row">` + main.map(([name, n]) => `<figure class="pp-uma${n === main[0][1] ? " pp-top" : ""}" style="--d:${Math.round(104 * Math.sqrt(n / names.length))}px" title="${esc(name)} - ${n} of ${names.length}">` +
      `<img src="img/uma/${portraits.get(name)}.webp" alt="${esc(name)}"><figcaption>${pct(n, names.length)}%</figcaption></figure>`).join("") + `</div>` +
      (rest.length ? `<div class="pp-more" title="${esc(rest.map(([name, n]) => `${name} ${n}`).join(", "))}">+${rest.length} other${rest.length > 1 ? "s" : ""} · ${pct(others, names.length)}%</div>` : "");
  };
  // narrow screens show one team at a time, picked with these tabs (see the page's media query)
  const slots = () => `<div class="pp-tabs">${TEAMS.map((t, i) => `<button type="button" data-team="${i}" aria-pressed="${i === 0}">${t}</button>`).join("")}</div>` +
    `<div class="pp-scroll pp-gridwrap" data-team="0"><table class="pp-slots"><thead><tr><th></th>${
    TEAMS.map((t) => `<th>${t}</th>`).join("")}</tr></thead><tbody>${
    STYLES.map((style, s) => `<tr><th>${style}</th>${
      TEAMS.map((team) => `<td><div class="pp-umas">${slot(team, s + 1)}</div></td>`).join("")}</tr>`).join("")}</tbody></table></div>`;

  const share = (group, id) => (group.filter((b) => b.cards.includes(id)).length * 100) / group.length;
  const shown = (list) => `<div class="pp-cards">${list.map(([id, n]) =>
    `<figure>${card(id, `${Math.round(n)}% of builds`)}<figcaption>${Math.round(n)}%</figcaption></figure>`).join("")}</div>`;
  const ids = () => [...new Set(builds.flatMap((b) => b.cards))];
  const shares = (group) => ids().map((id) => [id, share(group, id)]).sort((a, b) => b[1] - a[1]);

  const cardPicks = () => table(["Style", "Nearly everyone (two thirds or more)", "Then usually (a quarter or more)"],
    STYLES.map((style, s) => {
      const all = shares(builds.filter((b) => b.style === s + 1));
      return [style, shown(all.filter(([, n]) => n >= 200 / 3)), shown(all.filter(([, n]) => n >= 25 && n < 200 / 3))];
    })) +
    `<p class="pp-note">What the distance adds: cards at least twice as common in that team as overall.</p>` +
    table(["Team", "Cards"], TEAMS.map((team) => [team, shown(shares(builds.filter((b) => b.team === team))
      .filter(([id, n]) => n >= 10 && n >= 2 * share(builds, id)))]));

  // cards whose use differs clearly between the top 20 and ranks 51-100
  const higherRanks = () => {
    const top = builds.filter((b) => b.rank_ <= 20);
    const low = builds.filter((b) => b.rank_ > 50);
    const rows = ids().map((id) => {
      const users = builds.filter((b) => b.cards.includes(id));
      return { id, users, top: share(top, id), low: share(low, id) };
    }).filter((c) => c.users.length >= 35 && new Set(c.users.map((b) => b.player)).size >= 20 &&
      Math.abs(c.top - c.low) >= 1.5);
    const list = (title, picked) => `<h4>${title}</h4>` + table(["Card", "Ranks 1-20", "Ranks 51-100", "Top 20 use it on"],
      picked.map((c) => [card(c.id), `${c.top.toFixed(1)}%`, `${c.low.toFixed(1)}%`,
        tally(top.filter((b) => b.cards.includes(c.id)).map((b) => b.name)).slice(0, 3).map(([n]) => esc(n)).join(", ")]));
    return `<p class="pp-note">Shows what stronger players run, not what caused their rank; they may simply own more cards.</p>` +
      list("More at the top", rows.filter((c) => c.top >= 1.5 * c.low).sort((a, b) => b.top - b.low - (a.top - a.low))) +
      list("Less at the top", rows.filter((c) => c.top <= 0.6 * c.low).sort((a, b) => a.top - a.low - (b.top - b.low)));
  };

  const allCards = () => table(["Card", "Builds", `Share of ${builds.length}`, "Players", ...STYLES, ...TEAMS],
    tally(builds.flatMap((b) => b.cards)).map(([id, n]) => {
      const users = builds.filter((b) => b.cards.includes(id));
      return [card(id), n, `${((n * 100) / builds.length).toFixed(1)}%`, new Set(users.map((b) => b.player)).size,
        ...STYLES.map((_, s) => users.filter((b) => b.style === s + 1).length || ""),
        ...TEAMS.map((t) => users.filter((b) => b.team === t).length || "")];
    }));

  // what each team and running style buys; a uma's own unique (rarity 3+) isn't a choice, so it is left out
  const gold = new Set(builds.flatMap((b) => b.skills.filter(([, rarity]) => rarity === 2).map(([name]) => name)));
  const bought = (b) => [...new Set(b.skills.filter(([, rarity]) => rarity < 3).map(([name]) => name))];
  const skillPicks = () => `<p class="pp-note">Share of the umas in each slot that have the skill. A gold skill and its white version are counted separately; each uma's own unique is left out. Slots with fewer than 20 umas are too thin to summarise.</p>` +
    TEAMS.map((team, t) => section(team, table(["Style", "Umas", "Most take (half or more)", "Often (a quarter to half)"],
      STYLES.map((style, s) => {
        const group = builds.filter((b) => b.team === team && b.style === s + 1);
        if (group.length < 20) return [style, group.length, '<span class="pp-muted">rarely run</span>', ""];
        const counts = tally(group.flatMap(bought));
        const list = (keep) => `<div class="pp-chips pp-skills">${counts.filter(([, n]) => keep(n / group.length)).map(([name, n]) =>
          `<span class="pp-chip${gold.has(name) ? " pp-gold" : ""}">${esc(name)} <span class="pp-muted">${pct(n, group.length)}%</span></span>`).join("")}</div>`;
        return [style, group.length, list((x) => x >= 0.5), list((x) => x >= 0.25 && x < 0.5)];
      })), t === 0)).join("");

  const bands = BANDS.map(([lo, hi]) => [`${lo}-${hi}`, builds.filter((b) => b.rank_ >= lo && b.rank_ <= hi)])
    .filter(([, group]) => group.length);
  const skillValue = () => table(["Ranks", "Umas", "Effective SP", "Skills", ...TEAMS.map((t) => `${t} SP`)],
    bands.map(([label, g]) => [label, g.length, average(g, (b) => b.esp).toLocaleString("en-US"),
      average(g, (b) => b.skills.length), ...TEAMS.map((t) => {
        const team = g.filter((b) => b.team === t);
        return team.length ? average(team, (b) => b.esp).toLocaleString("en-US") : "";
      })]));
  const statLine = (group) => [0, 1, 2, 3, 4].map((i) => average(group, (b) => b.stats[i]));
  const STATS = ["Speed", "Stamina", "Power", "Guts", "Wit"];
  const stats = () => TEAMS.map((t) => section(t, table(["Ranks", ...STATS], bands
      .map(([label, g]) => [label, g.filter((b) => b.team === t)])
      .filter(([, g]) => g.length).map(([label, g]) => [label, ...statLine(g)])), true)).join("");

  // deck race bonus: payouts step up at 34%; card values are multiples of 5
  const withRb = builds.filter((b) => b.race_bonus != null);
  const RB_BANDS = [["Under 34%", (v) => v < 34], ["35%", (v) => v >= 34 && v < 40], ["40%", (v) => v >= 40 && v < 45], ["45% or more", (v) => v >= 45]];
  const inBand = (group, i) => group.filter((b) => RB_BANDS[i][1](b.race_bonus));
  const percent = (n, of) => (of && n ? `${pct(n, of) || "<1"}%` : "0%");
  const splitBars = (title, groups) => `<h4>${title}</h4>` + groups.map(([label, g]) =>
    `<div class="pp-split"><span>${label}</span><div class="pp-bar">${RB_BANDS.map(([name], i) => {
      const n = inBand(g, i).length;
      return n ? `<i class="pp-rb${i}${n / g.length < 0.18 ? " pp-slim" : ""}" style="flex:${n}" title="${name}: ${n} of ${g.length} decks">${n / g.length >= 0.08 ? percent(n, g.length) : ""}</i>` : "";
    }).join("")}</div><b>${(g.reduce((sum, b) => sum + b.race_bonus, 0) / g.length).toFixed(1)}%</b></div>`).join("");
  const cardRb = window.PARTNER_DATA.card_race_bonus;
  const deckCard = (id) => `<figure>${card(id, `${cardRb[id]}% race bonus`)}<figcaption>${cardRb[id]}%</figcaption></figure>`;
  const deckKey = (b) => b.deck.map((c) => c[3]).sort((x, y) => cardRb[y] - cardRb[x] || x - y).join(",");
  const deckRow = (key) => `<div class="pp-cards pp-deckrow">${key.split(",").map((id) => deckCard(+id)).join("")}</div>`;
  // cards in deck a that deck b doesn't have
  const differs = (a, b) => { const other = b.split(","); return a.split(",").filter((id) => !other.includes(id)).length; };
  // decks at 30%+ from top-20 players that hardly anyone else runs, most unusual first: furthest from the common
  // decks above, then made of the least used cards. Five per style, each at least two cards apart.
  const rareDecks = (over) => {
    const players = new Map();
    for (const b of withRb.filter((x) => x.scenario === 5)) players.set(deckKey(b), (players.get(deckKey(b)) || new Set()).add(b.player));
    return table(["Style", "Deck", "Total", "Who runs it"], STYLES.flatMap((style, s) => {
      const inStyle = withRb.filter((x) => x.style === s + 1 && x.scenario === 5);
      const use = new Map(ids().map((id) => [String(id), share(inStyle, id)]));
      const common = commonDecks(over, s).map((d) => d.key);
      const candidates = inStyle.filter((x) => x.rank_ <= 20 && x.race_bonus >= 30).map((b) => {
        const key = deckKey(b);
        return { b, key, away: Math.min(...common.map((c) => differs(key, c))),
          usual: key.split(",").reduce((sum, id) => sum + use.get(id), 0) };
      }).filter((c) => c.away >= 2 && players.get(c.key).size <= 2)
        .sort((x, y) => y.away - x.away || x.usual - y.usual || x.b.rank_ - y.b.rank_);
      const picked = [];
      for (const c of candidates) {
        if (picked.every((p) => differs(c.key, p.key) >= 2)) picked.push(c);
        if (picked.length === 5) break;
      }
      return picked.map(({ b, key }) => [style, deckRow(key), `${b.race_bonus}%`,
        `#${b.rank_} ${esc(b.player)}<br><span class="pp-muted">${esc(b.name)}, ${esc(b.team)}</span>`]);
    }));
  };

  // the exact decks at 34%+ that the most players run, two per style
  const commonDecks = (over, s) => {
    const decks = new Map();
    for (const b of over.filter((x) => x.style === s + 1)) {
      const key = deckKey(b);
      if (!decks.has(key)) decks.set(key, { key, total: b.race_bonus, players: new Set() });
      decks.get(key).players.add(b.player);
    }
    return [...decks.values()].sort((a, b) => b.players.size - a.players.size).slice(0, 2);
  };
  const rbDecks = (over) => table(["Style", "Deck (each card's race bonus underneath)", "Total", "Players"],
    STYLES.flatMap((style, s) => commonDecks(over, s).map((d) => [style, deckRow(d.key), `${d.total}%`, d.players.size])));

  const raceBonus = () => {
    // 45 and up share one bar
    const bar = (b) => Math.min(b.race_bonus, 45);
    const values = [...new Set(withRb.map(bar))].sort((a, b) => a - b);
    const counts = values.map((v) => withRb.filter((b) => bar(b) === v).length);
    const most = Math.max(...counts);
    const [under, at35, at40, at45] = RB_BANDS.map((_, i) => inBand(withRb, i));
    const top20 = withRb.filter((b) => b.rank_ <= 20);
    const rest = withRb.filter((b) => b.rank_ > 20);
    // example decks are Grandmasters builds only (scenario 5); older scenarios' decks don't carry over
    const gmDecks = withRb.filter((b) => b.scenario === 5 && b.race_bonus >= 34);
    const reach = (g) => percent(g.filter((b) => b.race_bonus >= 34).length, g.length);
    return `<ul class="pp-takeaways">
        <li>${percent(under.length, withRb.length)} of decks fall short of the 34% step. Of the rest, ${percent(at35.length, withRb.length)} of all decks stop at 35%, ${percent(at40.length, withRb.length)} run 40% and ${percent(at45.length, withRb.length)} run 45% or more.</li>
        <li>The top 20 reach 34% more often: ${reach(top20)} of their decks, against ${reach(rest)} for ranks 21-100.</li>
        <li>The table below shows what umas in each group end up with.</li>
      </ul>
      <h4>Decks by race bonus</h4>
      <div class="pp-hist">${values.map((v, i) => `<div title="${counts[i]} decks"><span>${percent(counts[i], withRb.length)}</span>` +
        `<i class="pp-rb${RB_BANDS.findIndex(([, test]) => test(v))}" style="height:${Math.max(2, Math.round((counts[i] * 110) / most))}px"></i><b>${v}%${v === 45 ? "+" : ""}</b></div>`).join("")}</div>
      <div class="pp-key">${RB_BANDS.map(([name], i) => `<span><i class="pp-rb${i}"></i>${name}</span>`).join("")}</div>` +
      splitBars("By rank (average on the right)", BANDS.map(([lo, hi]) => [`${lo}-${hi}`, withRb.filter((b) => b.rank_ >= lo && b.rank_ <= hi)]).filter(([, g]) => g.length)) +
      splitBars("By running style", STYLES.map((s, i) => [s, withRb.filter((b) => b.style === i + 1)]).filter(([, g]) => g.length)) +
      splitBars("By team", TEAMS.map((t) => [t, withRb.filter((b) => b.team === t)]).filter(([, g]) => g.length)) +
      `<h4>What the umas end up with</h4>` + table(["Deck race bonus", "Umas", ...STATS, "Effective SP"],
        RB_BANDS.map(([name], i) => [name, inBand(withRb, i)]).filter(([, g]) => g.length)
          .map(([name, g]) => [name, g.length, ...statLine(g), average(g, (b) => b.esp).toLocaleString("en-US")])) +
      `<h4>Example decks at 34% or more</h4><p class="pp-note">Grandmasters builds only. The two exact decks the most players run in each style. Exact decks vary a lot, so these are examples rather than a standard.</p>` +
      rbDecks(gmDecks) +
      `<details class="pp-rare-decks"><summary><h4>Rarer decks from the top 20</h4></summary><p class="pp-note">Grandmasters builds at 30% or more, run by no more than two of the 100 players, and at least two cards away from the common decks above. Most unusual first; a style with none that qualify is left out.</p>` +
      rareDecks(gmDecks) + `</details>` +
      `<p class="pp-note">Race bonus is counted at max limit break, so it is slightly high for the few cards that are not. ` +
      `These are averages of what players did, not proof of what caused their rank.</p>`;
  };

  document.getElementById("overview").innerHTML = [
    section("Common umas by team and style", `<p class="pp-note">Share of each slot's picks. Every uma with 10% or more is shown, sized by its share; hover or tap for names and counts.</p>${slots()}`, true, "common-umas"),
    section("Effective SP by rank", skillValue(), true, "effective-sp"),
    section("Average stats by rank and team", stats(), true, "average-stats"),
    section("Skills by distance and style", skillPicks(), true, "skill-picks"),
    section("Card picks", cardPicks(), true, "card-picks"),
    section("Higher ranks favour", higherRanks(), true, "higher-ranks"),
    section("Race bonus", raceBonus(), true, "race-bonus"),
    section("Every card, by number of builds", allCards(), false, "every-card"),
  ].join("");

  // a link to a section (from the intro, or in the address) opens it if collapsed
  const reveal = (hash) => {
    const target = hash.length > 1 && document.getElementById(hash.slice(1));
    if (target && target.tagName === "DETAILS") { target.open = true; target.scrollIntoView(); }
  };
  document.querySelector(".pp-intro").addEventListener("click", (e) => {
    const link = e.target.closest("a");
    if (link) reveal(link.getAttribute("href"));
  });
  reveal(location.hash);

  document.querySelector(".pp-tabs").addEventListener("click", (e) => {
    const tab = e.target.closest("button");
    if (!tab) return;
    document.querySelector(".pp-gridwrap").dataset.team = tab.dataset.team;
    for (const other of tab.parentNode.children) other.setAttribute("aria-pressed", other === tab);
  });

  // Our own tooltip in place of the browser's: it shows at once, and on tap for touch screens.
  const tip = document.body.appendChild(Object.assign(document.createElement("div"), { className: "pp-tip", hidden: true }));
  const show = (e) => {
    const el = e.target.closest("[title], [data-tip]");
    if (!el) { tip.hidden = true; return; }
    if (el.title) { el.dataset.tip = el.title; el.removeAttribute("title"); }
    tip.textContent = el.dataset.tip;
    tip.hidden = false;
    const at = el.getBoundingClientRect();
    const left = at.left + (at.width - tip.offsetWidth) / 2;
    tip.style.left = `${Math.max(4, Math.min(left, document.documentElement.clientWidth - tip.offsetWidth - 4))}px`;
    tip.style.top = `${at.top >= tip.offsetHeight + 8 ? at.top - tip.offsetHeight - 6 : at.bottom + 6}px`;
  };
  document.addEventListener("pointerover", show);
  document.addEventListener("click", show);
  document.addEventListener("scroll", () => { tip.hidden = true; }, true);
})();
