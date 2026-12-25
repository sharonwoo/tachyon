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
  const section = (title, body, open) =>
    `<details class="pp-summary"${open ? " open" : ""}><summary>${title}</summary>${body}</details>`;
  const top = (values, n) => tally(values).slice(0, n).map(([v, c]) => `${esc(v)} <span class="pp-muted">${c}</span>`).join("<br>");

  // players fielding each uma in a team and style
  const slots = () => table(["Team", ...STYLES], TEAMS.map((team) => [team, ...STYLES.map((_, s) => {
    const inSlot = builds.filter((b) => b.team === team && b.style === s + 1);
    // count a player once even if they run an uma twice
    const names = [...new Set(inSlot.map((b) => `${b.player}\n${b.name}`))].map((k) => k.split("\n")[1]);
    return names.length ? top(names, 3) : "";
  })]));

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

  document.getElementById("overview").innerHTML = [
    section("Common umas by team and style", `<p class="pp-note">Number of players running each.</p>${slots()}`, true),
    section("Effective SP by rank", skillValue(), true),
    section("Average stats by rank and team", stats(), true),
    section("Card picks", cardPicks(), true),
    section("Higher ranks favour", higherRanks(), true),
    section("Every card, by number of builds", allCards()),
  ].join("");
})();
