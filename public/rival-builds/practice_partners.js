(() => {
  const D = window.PARTNER_DATA;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const STYLES = ["Front", "Pace", "Late", "End"];
  const GRADES = " GFEDCBAS";
  const APTITUDES = { ground: ["Turf", "Dirt"], distance: ["Sprint", "Mile", "Medium", "Long"], running_style: STYLES };

  // badge files are numbered from 0, the game's rank ids from 1 (img/rank/)
  const badge = (rank, width) =>
    `<img src="img/rank/${String(rank - 1).padStart(2, "0")}.webp" alt="rank ${rank}" width="${width}">`;
  const chip = (text, cls = "") => `<span class="pp-chip ${cls}">${text}</span>`;
  const chips = (items) => `<div class="pp-chips">${items.join("")}</div>`;
  const sparks = (list) => chips(list.map(([name, stars, category]) =>
    `<span class="pp-chip" style="color: var(--factor-${category})">${esc(name)} ${"★".repeat(stars)}</span>`));

  const ancestor = (a) => `${badge(a.rank, 24)} <strong>${esc(a.name)}</strong>${sparks(a.sparks)}`;

  const card = (u) => `<article class="pp-card">
    <div class="pp-head">${badge(u.rank, 48)}<div><h3>${esc(u.name)}</h3>
      <div class="pp-muted">${STYLES[u.style - 1]} · score ${u.score.toLocaleString("en-US")} ·
        effective SP <strong>${u.esp.toLocaleString("en-US")}</strong> · ${u.skills.length} skills</div></div></div>
    <div class="pp-stats">${["Speed", "Stamina", "Power", "Guts", "Wit"].map((label, i) =>
      `<div><strong>${u.stats[i]}</strong><span class="pp-muted">${label}</span></div>`).join("")}</div>
    <div class="pp-muted">${Object.entries(APTITUDES).map(([group, labels]) =>
      labels.map((label, i) => `${label} ${GRADES[u.aptitudes[group][i]]}`).join(" · ")).join("<br>")}</div>
    <h4>Skills</h4>
    ${chips(u.skills.map(([name, rarity]) => chip(esc(name), rarity >= 3 ? "pp-unique" : rarity === 2 ? "pp-gold" : "")))}
    <h4>Deck</h4>
    ${chips(u.deck.map(([name, type, lb]) =>
      `<span class="pp-chip" style="color: var(--type-${type === "intelligence" ? "wisdom" : type})">${esc(name)} ${"◆".repeat(lb)}${"◇".repeat(4 - lb)}</span>`))}
    <details><summary><h4>Own sparks</h4></summary>${sparks(u.sparks)}</details>
    <details><summary><h4>Parents</h4></summary>
    ${u.parents.map((p) => `<div>${ancestor(p)}
      <details><summary class="pp-muted">Grandparents: ${p.grandparents.map((g) => esc(g.name)).join(", ")}</summary>
        ${p.grandparents.map((g) => `<div class="pp-gp">${ancestor(g)}</div>`).join("")}</details></div>`).join("")}
    </details>
  </article>`;

  const TEAMS = ["Sprint", "Mile", "Medium", "Long", "Dirt"];
  const teams = (umas) => TEAMS.map((team) => {
    const members = umas.filter((u) => u.team === team);
    if (!members.length) return "";
    const guessed = members.some((u) => u.team_guessed) ? ' <span class="pp-muted">likely</span>' : "";
    return `<h3 class="pp-team">${team}${guessed}</h3><div class="pp-grid">${members.map(card).join("")}</div>`;
  }).join("");

  const average = (umas, pick) => Math.round(umas.reduce((sum, u) => sum + pick(u), 0) / umas.length);

  $("note").textContent = "Team Trial umas of top players. Wit-maxed umas (4+ wit cards, wit over 1600, " +
    "most other stats under 1000) are left out everywhere. Effective SP is the undiscounted SP cost of all " +
    `skills, as digitan.fans calculates it. Ranks are from one leaderboard snapshot. Updated ${D.generated_at}.`;
  $("jump").innerHTML = D.players.map((p, i) => `<a href="#player-${i}">${p.standing ? `#${p.standing.rank} ` : ""}${esc(p.name)}</a>`).join("");
  $("players").innerHTML = D.players.map((p, i) => `<details id="player-${i}">
    <summary class="day-heading">${p.standing ? `#${p.standing.rank} ` : ""}${esc(p.name)}</summary>
    <p class="pp-note">${p.standing ? `Best score ${p.standing.best_point.toLocaleString("en-US")} · ` : ""}${p.umas.length} umas · average effective SP ${average(p.umas, (u) => u.esp).toLocaleString("en-US")}
      · average skills ${average(p.umas, (u) => u.skills.length)}${p.excluded ? ` · ${p.excluded} wit-maxed left out` : ""}</p>
    ${teams(p.umas)}</details>`).join("");
  // a jump link to a collapsed player opens it
  $("jump").addEventListener("click", (e) => {
    const target = e.target.closest("a");
    if (target) document.querySelector(target.getAttribute("href")).open = true;
  });
})();
