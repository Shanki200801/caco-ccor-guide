/* Hearth & Anvil — CACO + CCOR crafting guide. No dependencies, no build step. */
(function () {
  "use strict";

  const $ = (sel, el = document) => el.querySelector(sel);
  const view = $("#view");
  const PAGE = 60;

  // ---------------------------------------------------------------- utils
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const norm = (s) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/['’]/g, "");
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } },
  };
  const itemHref = (name) => "#/item/" + encodeURIComponent(name);
  const isUnknown = (name) => name.startsWith("FormID ");
  const displayName = (name) => (isUnknown(name) ? "Unknown item " + name.slice(7) : name);
  const plural = (n, w) => n.toLocaleString() + " " + w + (n === 1 ? "" : "s");

  function parseHash() {
    const h = location.hash.replace(/^#/, "") || "/";
    const [path, qs] = h.split("?");
    return { parts: path.split("/").filter(Boolean).map(decodeURIComponent), params: new URLSearchParams(qs || "") };
  }
  function setParams(base, params, replace = true) {
    const qs = params.toString();
    const url = "#" + base + (qs ? "?" + qs : "");
    if (replace) history.replaceState(null, "", url);
    else location.hash = url;
  }

  // ---------------------------------------------------------------- data
  let D = null;       // recipes.json, decoded
  let A = null;       // alchemy.json
  let alchemyP = null;

  async function loadRecipes() {
    const raw = await (await fetch("data/recipes.json")).json();
    const mods = raw.mods;
    const recipes = raw.recipes.map((r, i) => {
      const inputs = [];
      for (let j = 0; j < r[5].length; j += 2) inputs.push({ name: raw.items[r[5][j]], id: r[5][j], q: r[5][j + 1] });
      const out = raw.items[r[2]];
      const rec = {
        i, mod: mods[r[0]].id, cat: raw.cats[r[1]][1], catKey: r[1], out, outId: r[2], n: r[3],
        st: raw.stations[r[4]], inputs, req: r[6].map((q) => raw.reqs[q]), edid: r[7],
      };
      rec.hayOut = norm(out);
      rec.hay = norm([out, raw.stations[r[4]], rec.cat, ...inputs.map((x) => x.name)].join(" | "));
      return rec;
    });
    const madeBy = new Map(), usedIn = new Map();
    for (const r of recipes) {
      push(madeBy, r.outId, r);
      for (const x of r.inputs) push(usedIn, x.id, r);
    }
    const cats = raw.cats.map(([mod, name], k) => ({ k, mod, name, count: 0 }));
    for (const r of recipes) cats[r.catKey].count++;
    D = { mods, recipes, items: raw.items, itemIndex: new Map(raw.items.map((n, k) => [n, k])), madeBy, usedIn, cats, stations: raw.stations };
  }
  function push(m, k, v) { const a = m.get(k); if (a) a.push(v); else m.set(k, [v]); }

  function loadAlchemy() {
    if (!alchemyP) {
      alchemyP = fetch("data/alchemy.json").then((r) => r.json()).then((raw) => {
        const best = {};
        for (const ing of raw.ingredients) for (const [e, m] of ing.fx) best[e] = Math.max(best[e] || 0, m);
        const byName = new Map(raw.ingredients.map((x) => [norm(x.name), x]));
        for (const ing of raw.ingredients) ing.hay = norm(ing.name + " " + ing.fx.map((f) => f[0]).join(" "));
        A = { ...raw, best, byName };
        return A;
      });
    }
    return alchemyP;
  }

  const HARM = /^(Damage|Drain|Lingering|Ravage|Fire Damage|Frost Damage|Shock Damage|Fear|Frenzy|Paralysis|Slow|Silence|Muddle|Ineptitude|Fatigue|Consumption|\w+ Aversion|Magic Aversion)/;
  const isHarm = (fx) => HARM.test(fx);

  // ---------------------------------------------------------------- perks
  // Requirement strings come from the plugins: "A + B" (all), "A or B" (any),
  // "Alchemy 60" (skill), or a free-text note that never locks a recipe.
  const SKILL_RE = /^(Alchemy|Smithing) (\d+)$/;
  const NOTE_RE = /\bneed\b/;
  let me = store.get("ha-me", { perks: [], skills: {} });
  const perkSet = () => new Set(me.perks);

  function reqPerks(req) {
    if (SKILL_RE.test(req) || NOTE_RE.test(req)) return [];
    return req.split(/ \+ | or /);
  }
  function reqMet(req, have) {
    const s = req.match(SKILL_RE);
    if (s) return (me.skills[s[1]] || 0) >= +s[2];
    if (NOTE_RE.test(req)) return true;
    if (req.includes(" or ")) return req.split(" or ").some((p) => have.has(p));
    return req.split(" + ").every((p) => have.has(p));
  }
  const hasPlanner = () => me.perks.length > 0 || Object.values(me.skills).some(Boolean);
  function locked(r, have) { return hasPlanner() && r.req.some((q) => !reqMet(q, have)); }

  function allPerks() {
    const groups = { caco: new Set(), ccor: new Set() };
    for (const r of D.recipes) for (const q of r.req) for (const p of reqPerks(q)) groups[r.mod].add(p);
    return groups;
  }

  function renderPerkDialog() {
    const g = allPerks();
    const have = perkSet();
    const box = (p) => `<label class="perk-opt"><input type="checkbox" value="${esc(p)}"${have.has(p) ? " checked" : ""}>${esc(p)}</label>`;
    const order = ["Steel Smithing", "Elven Smithing", "Advanced Armors", "Arcane Blacksmith", "Dwarven Smithing", "Orcish Smithing", "Glass Smithing", "Ebony Smithing", "Daedric Smithing", "Dragon Armor"];
    const smith = [...g.ccor].sort((a, b) => (order.indexOf(a) + 99) % 99 - (order.indexOf(b) + 99) % 99);
    $("#perks-body").innerHTML = `
      <div class="perk-group"><h4>Skills</h4><div class="skill-row">
        ${["Alchemy", "Smithing"].map((s) => `<label>${s} <input type="number" min="0" max="100" inputmode="numeric" data-skill="${s}" value="${me.skills[s] || ""}" placeholder="—"></label>`).join("")}
      </div></div>
      <div class="perk-group"><h4>Alchemy perks · CACO</h4><div class="perk-grid">${[...g.caco].sort().map(box).join("")}</div></div>
      <div class="perk-group"><h4>Smithing perks · CCOR</h4><div class="perk-grid">${smith.map(box).join("")}</div></div>`;
  }
  function savePerks() {
    const dlg = $("#perks-dlg");
    me = {
      perks: [...dlg.querySelectorAll("input[type=checkbox]:checked")].map((x) => x.value),
      skills: Object.fromEntries([...dlg.querySelectorAll("input[data-skill]")].map((x) => [x.dataset.skill, Math.min(100, +x.value || 0)])),
    };
    store.set("ha-me", me);
    updatePerkCount();
  }
  function updatePerkCount() {
    const n = me.perks.length;
    const el = $("#perk-count");
    el.hidden = !n;
    el.textContent = n;
  }

  // ---------------------------------------------------------------- recipe cards
  function recipeCard(r, opts = {}) {
    const have = opts.have || perkSet();
    const lock = locked(r, have);
    const hit = opts.highlight;
    const ins = r.inputs.map((x) =>
      `<a class="ing${isUnknown(x.name) ? " unknown" : ""}${hit === x.id ? " hit" : ""}" href="${itemHref(x.name)}" title="${esc(displayName(x.name))}"><b>${x.q}</b>${esc(displayName(x.name))}</a>`
    ).join("");
    const reqs = r.req.map((q) => `<span class="req${hasPlanner() && !reqMet(q, have) ? " missing" : ""}">${esc(q)}</span>`).join("");
    return `<article class="recipe${lock ? " locked" : ""}">
      <div class="r-out"><a href="${itemHref(r.out)}">${esc(displayName(r.out))}</a>${r.n > 1 ? `<span class="qty">×${r.n}</span>` : ""}</div>
      <div class="r-side"><span class="badge">${esc(r.st)}</span>${opts.hideMod ? "" : `<span class="badge ${r.mod}" title="${esc(r.cat)}">${r.mod.toUpperCase()}</span>`}</div>
      <div class="r-in">${ins}</div>
      ${reqs ? `<div class="r-req">${reqs}</div>` : ""}
    </article>`;
  }

  // Render a long list in pages; more rows load as you scroll.
  function pagedList(el, rows, render) {
    let shown = 0;
    let io = null;
    const more = () => {
      const html = rows.slice(shown, shown + PAGE).map(render).join("");
      shown += PAGE;
      const sentinel = el.querySelector(".sentinel");
      if (sentinel) sentinel.remove();
      el.insertAdjacentHTML("beforeend", html);
      if (shown < rows.length) {
        el.insertAdjacentHTML("beforeend", `<button class="btn ghost more sentinel" type="button">Show more (${(rows.length - shown).toLocaleString()} left)</button>`);
        const s = el.querySelector(".sentinel");
        s.onclick = more;
        if (io) io.observe(s);
      }
    };
    if ("IntersectionObserver" in window) {
      io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { io.unobserve(e.target); more(); } }), { rootMargin: "600px" });
    }
    el.innerHTML = rows.length ? "" : `<div class="empty">Nothing matches. Try fewer words, or clear a filter.</div>`;
    if (rows.length) more();
  }

  // ---------------------------------------------------------------- recipes view
  const SINK = new Set(["Breakdown & Recycling", "Tempering", "Learning by Breakdown"]);
  const searchIcon = `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="2"/><path d="M20 20l-3.5-3.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;

  function viewRecipes(params) {
    const st = {
      q: params.get("q") || "",
      mod: params.get("mod") || "all",
      cat: params.get("cat") || "",
      station: params.get("st") || "",
      hide: params.get("hide") === "1",
    };
    const total = D.recipes.length;
    const caco = D.recipes.filter((r) => r.mod === "caco").length;
    view.innerHTML = `
      <section class="hero">
        <h1>Every CACO &amp; CCOR recipe, in one place.</h1>
        <p>Search by what you want to make or by what's in your pack. Tap any item to see how it's made and what it's used for.</p>
        <div class="stats"><span><b>${total.toLocaleString()}</b> recipes</span><span><b>${caco.toLocaleString()}</b> CACO</span><span><b>${(total - caco).toLocaleString()}</b> CCOR</span><span><b>${D.items.length.toLocaleString()}</b> items</span></div>
      </section>
      <div class="search">${searchIcon}<input id="q" type="search" placeholder="Search recipes or ingredients — e.g. frost salts, ebony, jerky" autocomplete="off" spellcheck="false" value="${esc(st.q)}" aria-label="Search recipes"><kbd class="kbd-hint">/</kbd></div>
      <div class="filters">
        <div class="seg" role="group" aria-label="Mod">
          ${["all", "caco", "ccor"].map((m) => `<button type="button" data-mod="${m}" aria-pressed="${st.mod === m}">${m === "all" ? "All" : m.toUpperCase()}</button>`).join("")}
        </div>
        <select class="select" id="station" aria-label="Crafting station"><option value="">All stations</option>${D.stations.slice().sort().map((s) => `<option${s === st.station ? " selected" : ""}>${esc(s)}</option>`).join("")}</select>
        <label class="toggle" title="Set your perks with the ★ button"><input type="checkbox" id="hide"${st.hide ? " checked" : ""}> Only what I can craft</label>
        <span class="result-meta" id="meta"></span>
      </div>
      <div class="chips" id="cats" role="group" aria-label="Category"></div>
      <div class="list" id="list"></div>`;

    const q = $("#q");
    const list = $("#list");

    const sync = () => {
      const p = new URLSearchParams();
      if (st.q) p.set("q", st.q);
      if (st.mod !== "all") p.set("mod", st.mod);
      if (st.cat) p.set("cat", st.cat);
      if (st.station) p.set("st", st.station);
      if (st.hide) p.set("hide", "1");
      setParams("/", p);
    };

    const run = () => {
      const tokens = norm(st.q).split(/\s+/).filter(Boolean);
      const have = perkSet();
      const base = D.recipes.filter((r) =>
        (st.mod === "all" || r.mod === st.mod) &&
        (!st.station || r.st === st.station) &&
        (!st.hide || !locked(r, have)) &&
        tokens.every((t) => r.hay.includes(t)));
      // category chips reflect the other filters
      const counts = new Map();
      for (const r of base) counts.set(r.catKey, (counts.get(r.catKey) || 0) + 1);
      const catList = D.cats.filter((c) => (st.mod === "all" || c.mod === st.mod) && counts.get(c.k));
      $("#cats").innerHTML = `<button class="chip" type="button" data-cat="" aria-pressed="${!st.cat}">All <small>${base.length.toLocaleString()}</small></button>` +
        catList.map((c) => `<button class="chip ${c.mod}" type="button" data-cat="${esc(c.mod + ":" + c.name)}" aria-pressed="${st.cat === c.mod + ":" + c.name}">${esc(c.name)} <small>${counts.get(c.k)}</small></button>`).join("");
      let rows = st.cat ? base.filter((r) => r.mod + ":" + r.cat === st.cat) : base;
      if (tokens.length) {
        // names that match the query rank above recipes that only use it
        // and breakdown/tempering sink below real crafting recipes
        const qn = tokens.join(" ");
        const score = (r) => (r.hayOut === qn ? 0 : tokens.every((t) => r.hayOut.includes(t)) ? (r.hayOut.startsWith(tokens[0]) ? 2 : 4) : 6) + (SINK.has(r.cat) ? 1 : 0);
        rows = rows.map((r) => [score(r), r]).sort((a, b) => a[0] - b[0] || a[1].i - b[1].i).map((x) => x[1]);
      }
      $("#meta").textContent = plural(rows.length, "recipe");
      pagedList(list, rows, (r) => recipeCard(r, { have }));
    };

    let t = 0;
    q.addEventListener("input", () => {
      clearTimeout(t);
      t = setTimeout(() => { st.q = q.value.trim(); sync(); run(); }, 90);
    });
    view.querySelector(".seg").addEventListener("click", (e) => {
      const b = e.target.closest("button"); if (!b) return;
      st.mod = b.dataset.mod; st.cat = "";
      view.querySelectorAll(".seg button").forEach((x) => x.setAttribute("aria-pressed", x === b));
      sync(); run();
    });
    $("#cats").addEventListener("click", (e) => {
      const b = e.target.closest("button"); if (!b) return;
      st.cat = b.dataset.cat; sync(); run();
    });
    $("#station").addEventListener("change", (e) => { st.station = e.target.value; sync(); run(); });
    $("#hide").addEventListener("change", (e) => {
      st.hide = e.target.checked;
      if (st.hide && !hasPlanner()) openPerks();
      sync(); run();
    });
    run();
    rerender = run;
    if (!matchMedia("(hover: none)").matches && !st.q) q.focus({ preventScroll: true });
  }

  // ---------------------------------------------------------------- item view
  async function viewItem(name) {
    const id = D.itemIndex.get(name);
    const made = id == null ? [] : D.madeBy.get(id) || [];
    const used = id == null ? [] : D.usedIn.get(id) || [];
    await loadAlchemy();
    const ing = A.byName.get(norm(name));
    const mods = new Set([...made, ...used].map((r) => r.mod));

    const groups = (rows) => {
      const g = new Map();
      for (const r of rows) push(g, r.mod.toUpperCase() + " · " + r.cat, r);
      return [...g].map(([label, rs]) => `<div class="group-label">${esc(label)} · ${rs.length}</div><div class="list">${rs.map((r) => recipeCard(r, { highlight: id, hideMod: true })).join("")}</div>`).join("");
    };

    view.innerHTML = `
      <div class="crumbs"><a href="${esc(lastListHash || "#/")}">← Recipes</a></div>
      <div class="item-head">
        <div>
          <div class="badges">${[...mods].map((m) => `<span class="badge ${m}">${m.toUpperCase()}</span>`).join("")}${ing ? `<span class="badge caco">Ingredient</span>` : ""}</div>
          <h1>${esc(displayName(name))}</h1>
          ${isUnknown(name) ? `<p class="muted">This record lives in a master file the extractor couldn't name. In-game, use <kbd>help ${esc(name.slice(7))}</kbd> in the console to identify it.</p>` : ""}
        </div>
      </div>
      ${ing ? `<h2 class="sec-title">Alchemy effects</h2>
        <div class="fx-list">${ing.fx.map(([e, m]) => `<a class="fx${isHarm(e) ? " harm" : ""}" href="#/alchemy?fx=${encodeURIComponent(e)}" title="Strength ${Math.round((m / A.best[e]) * 100)}% of the strongest ${esc(e)} ingredient">${esc(e)}</a>`).join("")}</div>
        <p class="muted" style="font-size:13px">Tap an effect to see other ingredients that share it. <a href="#/alchemy?mix=${encodeURIComponent(ing.name)}">Brew with this →</a></p>` : ""}
      <h2 class="sec-title">How to make it <small>${plural(made.length, "recipe")}</small></h2>
      ${made.length ? groups(made) : `<p class="muted">Not crafted in either mod — it's found, bought, harvested or looted.</p>`}
      <h2 class="sec-title">Used in <small>${plural(used.length, "recipe")}</small></h2>
      ${used.length ? groups(used) : `<p class="muted">Not an input to any CACO or CCOR recipe.</p>`}`;
    document.title = displayName(name) + " — Hearth & Anvil";
    rerender = () => viewItem(name);
  }

  // ---------------------------------------------------------------- alchemy view
  async function viewAlchemy(params) {
    view.innerHTML = `<div class="loading">Loading ingredients…</div>`;
    await loadAlchemy();
    const st = {
      q: params.get("q") || "",
      fx: (params.get("fx") || "").split("|").filter((e) => A.effects.includes(e)),
      mix: (params.get("mix") || "").split("|").filter(Boolean).map((n) => A.byName.get(norm(n))).filter(Boolean).slice(0, 3),
      src: params.get("src") || "all",
    };
    const SRC = { all: "All", core: "Vanilla + CACO", cyrodiil: "Bruma", hunterborn: "Hunterborn" };

    view.innerHTML = `
      <section class="hero">
        <h1>Alchemy</h1>
        <p>CACO's ingredient effects (including Bruma &amp; Hunterborn patches). Pick up to three ingredients to preview the potion, or filter by the effects you want.</p>
      </section>
      <div class="alc">
        <div>
          <div class="search">${searchIcon}<input id="aq" type="search" placeholder="Search ingredients or effects" autocomplete="off" spellcheck="false" value="${esc(st.q)}" aria-label="Search ingredients"></div>
          <div class="filters">
            <select class="select" id="fxsel" aria-label="Filter by effect"><option value="">+ Filter by effect…</option>${A.effects.map((e) => `<option>${esc(e)}</option>`).join("")}</select>
            <div class="seg" role="group" aria-label="Source">${Object.entries(SRC).map(([k, v]) => `<button type="button" data-src="${k}" aria-pressed="${st.src === k}">${v}</button>`).join("")}</div>
            <span class="result-meta" id="ameta"></span>
          </div>
          <div class="fx-filter" id="fxchips"></div>
          <div class="list" id="alist"></div>
        </div>
        <aside class="mixer card" aria-label="Potion preview">
          <h3>Potion preview</h3>
          <div class="slots" id="slots"></div>
          <div id="potion"></div>
        </aside>
      </div>`;

    const sync = () => {
      const p = new URLSearchParams();
      if (st.q) p.set("q", st.q);
      if (st.fx.length) p.set("fx", st.fx.join("|"));
      if (st.mix.length) p.set("mix", st.mix.map((x) => x.name).join("|"));
      if (st.src !== "all") p.set("src", st.src);
      setParams("/alchemy", p);
    };
    const srcOk = (ing) => st.src === "all" || (st.src === "core" ? /vanilla|caco/.test(ing.src) : ing.src.includes(st.src));

    const renderMixer = () => {
      const slots = [0, 1, 2].map((k) => {
        const x = st.mix[k];
        return x ? `<div class="slot filled"><a href="${itemHref(x.name)}">${esc(x.name)}</a><button type="button" data-rm="${k}" aria-label="Remove ${esc(x.name)}">✕</button></div>`
                 : `<div class="slot">Ingredient ${k + 1}</div>`;
      }).join("");
      $("#slots").innerHTML = slots;
      let body;
      if (st.mix.length < 2) {
        body = `<p class="muted" style="font-size:14px;margin:0">Add at least two ingredients with <b>+ Add</b>.</p>`;
      } else {
        const seen = new Map();
        for (const x of st.mix) for (const [e, m] of x.fx) {
          const s = seen.get(e) || { n: 0, m: 0 };
          s.n++; s.m = Math.max(s.m, m); seen.set(e, s);
        }
        const fx = [...seen].filter(([, s]) => s.n >= 2).sort((a, b) => isHarm(a[0]) - isHarm(b[0]) || a[0].localeCompare(b[0]));
        body = fx.length
          ? `<div class="potion-fx">${fx.map(([e, s]) => {
              const pct = Math.round((s.m / A.best[e]) * 100);
              return `<div class="pfx${isHarm(e) ? " harm" : ""}"><span>${esc(e)}</span><small title="Strongest contributing ingredient vs. the strongest ${esc(e)} ingredient in the game">${pct}%</small><div class="bar"><i style="width:${Math.max(4, pct)}%"></i></div></div>`;
            }).join("")}</div>
            <p class="muted" style="font-size:12px;margin:12px 0 0">${fx.some(([e]) => isHarm(e)) && fx.some(([e]) => !isHarm(e)) ? "Mixed potion: CACO nerfs impure brews unless you have Purity. " : ""}Bars show relative strength for each effect.</p>`
          : `<p class="muted" style="font-size:14px;margin:0">No shared effects — this makes nothing.</p>`;
      }
      $("#potion").innerHTML = body;
      if (st.mix.length) $("#potion").insertAdjacentHTML("beforeend", `<button class="btn ghost" type="button" id="mixclear" style="margin-top:14px;width:100%">Clear</button>`);
    };

    const renderList = () => {
      const tokens = norm(st.q).split(/\s+/).filter(Boolean);
      const mixFx = new Set(st.mix.flatMap((x) => x.fx.map((f) => f[0])));
      const rows = A.ingredients.filter((ing) => srcOk(ing) &&
        st.fx.every((e) => ing.fx.some((f) => f[0] === e)) &&
        tokens.every((t) => ing.hay.includes(t)));
      // when mixing, float ingredients that share effects with the mix
      if (st.mix.length) rows.sort((a, b) => b.fx.filter((f) => mixFx.has(f[0])).length - a.fx.filter((f) => mixFx.has(f[0])).length);
      $("#ameta").textContent = plural(rows.length, "ingredient");
      $("#fxchips").innerHTML = st.fx.map((e) => `<span class="fx${isHarm(e) ? " harm" : ""}" aria-pressed="true">${esc(e)}<button type="button" data-unfx="${esc(e)}" aria-label="Remove ${esc(e)} filter">✕</button></span>`).join("");
      const inMix = new Set(st.mix.map((x) => x.name));
      pagedList($("#alist"), rows, (ing) => `<div class="ingr-row${inMix.has(ing.name) ? " sel" : ""}">
          <a class="name" href="${itemHref(ing.name)}">${esc(ing.name)}</a>
          <button class="add-btn" type="button" data-add="${esc(ing.name)}" aria-pressed="${inMix.has(ing.name)}">${inMix.has(ing.name) ? "✓ Added" : "+ Add"}</button>
          <div class="fx-list">${ing.fx.map(([e]) => `<button type="button" class="fx${isHarm(e) ? " harm" : ""}" data-fx="${esc(e)}" aria-pressed="${st.fx.includes(e) || (mixFx.has(e) && !inMix.has(ing.name))}">${esc(e)}</button>`).join("")}</div>
        </div>`);
    };
    const all = () => { sync(); renderList(); renderMixer(); };

    let t = 0;
    $("#aq").addEventListener("input", (e) => { clearTimeout(t); t = setTimeout(() => { st.q = e.target.value.trim(); sync(); renderList(); }, 90); });
    $("#fxsel").addEventListener("change", (e) => { if (e.target.value && !st.fx.includes(e.target.value)) st.fx.push(e.target.value); e.target.value = ""; all(); });
    view.querySelector(".alc .seg").addEventListener("click", (e) => {
      const b = e.target.closest("button"); if (!b) return;
      st.src = b.dataset.src;
      view.querySelectorAll(".alc .seg button").forEach((x) => x.setAttribute("aria-pressed", x === b));
      all();
    });
    view.addEventListener("click", (e) => {
      const b = e.target.closest("button"); if (!b) return;
      if (b.dataset.add) {
        const ing = A.byName.get(norm(b.dataset.add));
        const k = st.mix.indexOf(ing);
        if (k >= 0) st.mix.splice(k, 1);
        else { if (st.mix.length >= 3) st.mix.shift(); st.mix.push(ing); }
        all();
      } else if (b.dataset.rm) { st.mix.splice(+b.dataset.rm, 1); all(); }
      else if (b.dataset.fx) {
        const e2 = b.dataset.fx;
        st.fx = st.fx.includes(e2) ? st.fx.filter((x) => x !== e2) : [...st.fx, e2];
        all();
      } else if (b.dataset.unfx) { st.fx = st.fx.filter((x) => x !== b.dataset.unfx); all(); }
      else if (b.id === "mixclear") { st.mix = []; all(); }
    });
    renderList(); renderMixer();
    rerender = null;
  }

  // ---------------------------------------------------------------- guide view
  function catLinks(mod, names) {
    return `<div class="jump">${names.map((n) => {
      const c = D.cats.find((x) => x.mod === mod && x.name === n);
      return c ? `<a class="chip ${mod}" href="#/?mod=${mod}&cat=${encodeURIComponent(mod + ":" + n)}">${esc(n)} <small>${c.count}</small></a>` : "";
    }).join("")}</div>`;
  }
  function gateSummary(mod, names) {
    const tally = new Map();
    for (const r of D.recipes) if (r.mod === mod && names.includes(r.cat)) {
      const k = r.req.filter((q) => !NOTE_RE.test(q)).join(" · ") || "No perk needed";
      tally.set(k, (tally.get(k) || 0) + 1);
    }
    return [...tally].sort((a, b) => b[1] - a[1]).map(([k, n]) => `<li><b>${esc(k)}</b> — ${plural(n, "recipe")}</li>`).join("");
  }

  function viewGuide() {
    const G = window.GUIDE;
    const toc = G.map((mod) => `<div class="toc-mod">${esc(mod.title)}</div>` + mod.sections.map((s) => `<a href="#/guide/${s.id}">${esc(s.title)}</a>`).join("")).join("");
    const secs = G.map((mod) => mod.sections.map((s) => `
      <section class="gsec" id="g-${s.id}">
        <h2><span class="badge ${mod.id}">${mod.id.toUpperCase()}</span>${esc(s.title)}</h2>
        ${s.intro ? `<p>${s.intro}</p>` : ""}
        ${s.cats ? catLinks(mod.id, s.cats) : ""}
        ${s.facts ? `<ul>${s.facts.map((f) => `<li>${f}</li>`).join("")}</ul>` : ""}
        ${s.perks ? `<div class="perk-table">${s.perks.map(([n, d]) => `<div class="perk-row"><b>${esc(n)}</b><span>${d}</span></div>`).join("")}</div>` : ""}
        ${s.cats && s.gates !== false ? `<h3>What unlocks these recipes</h3><ul>${gateSummary(mod.id, s.cats)}</ul>` : ""}
      </section>`).join("")).join("");
    view.innerHTML = `
      <section class="hero"><h1>Guide</h1><p>How each system in the two mods works. Recipe counts and perk gates here come straight from the plugin data.</p></section>
      <div class="guide-grid"><nav class="toc" aria-label="Guide sections">${toc}</nav><div>${secs}</div></div>`;
    rerender = null;
  }

  // ---------------------------------------------------------------- router
  let rerender = null;
  let lastListHash = "";

  async function route() {
    const { parts, params } = parseHash();
    const top = parts[0] || "recipes";
    document.querySelectorAll("[data-nav]").forEach((a) => {
      const on = a.dataset.nav === top || (top === "item" && a.dataset.nav === "recipes");
      if (on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });
    document.title = "Hearth & Anvil — CACO + CCOR Guide";
    if (top === "item") { await viewItem(parts.slice(1).join("/")); window.scrollTo(0, 0); return; }
    if (top === "alchemy") { await viewAlchemy(params); return; }
    if (top === "guide") {
      if (!view.querySelector(".guide-grid")) viewGuide();
      const el = parts[1] && document.getElementById("g-" + parts[1]);
      if (el) el.scrollIntoView({ block: "start" }); else window.scrollTo(0, 0);
      return;
    }
    viewRecipes(params);
  }

  // Only re-route on real navigation; filter changes use replaceState.
  window.addEventListener("hashchange", (e) => {
    // remember the filtered list we came from so "← Recipes" returns to it
    const from = new URL(e.oldURL).hash;
    if (!from || from === "#/" || from.startsWith("#/?")) lastListHash = from || "#/";
    route();
  });

  function openPerks() {
    renderPerkDialog();
    $("#perks-dlg").showModal();
  }

  function initChrome() {
    $("#perks-btn").addEventListener("click", openPerks);
    $("#perks-dlg").addEventListener("change", savePerks);
    $("#perks-dlg").addEventListener("close", () => { savePerks(); if (rerender) rerender(); });
    $("#perks-clear").addEventListener("click", () => {
      $("#perks-dlg").querySelectorAll("input").forEach((x) => { if (x.type === "checkbox") x.checked = false; else x.value = ""; });
      savePerks();
    });
    $("#theme-btn").addEventListener("click", () => {
      const cur = document.documentElement.dataset.theme || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
      const next = cur === "dark" ? "light" : "dark";
      document.documentElement.dataset.theme = next;
      try { localStorage.setItem("ha-theme", next); } catch (e) { /* ignore */ }
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "/" && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) {
        const input = $("#q") || $("#aq");
        if (input) { e.preventDefault(); input.focus(); input.select(); }
        else { e.preventDefault(); location.hash = "#/"; }
      } else if (e.key === "Escape" && /INPUT/.test(document.activeElement.tagName) && document.activeElement.type === "search") {
        document.activeElement.blur();
      }
    });
    updatePerkCount();
  }

  initChrome();
  loadRecipes().then(route).catch((err) => {
    view.innerHTML = `<div class="empty">Couldn't load recipe data. ${esc(err.message)}</div>`;
  });
  // warm the alchemy data once the page is idle
  (window.requestIdleCallback || setTimeout)(() => loadAlchemy());
})();
