/* ============================================================
   The Advent Catena — client
   Vanilla JS, hash routing, no build step, no external requests.
   ============================================================ */
(function () {
  "use strict";

  const D = window.ADVENT_DATA;
  if (!D) {
    document.getElementById("main").innerHTML =
      '<div class="wrap section"><p class="empty-state">Data failed to load. Please refresh.</p></div>';
    return;
  }

  const $ = (sel, el = document) => el.querySelector(sel);
  const $$ = (sel, el = document) => Array.from(el.querySelectorAll(sel));

  const esc = (s) =>
    String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  const voices = Object.fromEntries(D.voices.map((v) => [v.id, v]));
  const readings = Object.fromEntries(D.readings.map((r) => [r.id, r]));
  const quoteById = Object.fromEntries(D.quotes.map((q) => [q.id, q]));
  const threads = Object.fromEntries(D.threads.map((t) => [t.id, t]));

  const eraLabel = (id) => (D.eras.find((e) => e.id === id) || {}).label || id;
  const readingQuotes = (id) => D.quotes.filter((q) => q.reading === id);
  const voiceQuotes = (id) => D.quotes.filter((q) => q.voice === id);

  const state = {
    era: "all",
    sort: "chrono",
    retreat: loadRetreat(),
  };

  const main = $("#main");
  const toastEl = $("#toast");
  let toastTimer = null;

  /* ---------------- utilities ---------------- */

  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add("is-visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("is-visible"), 2200);
  }

  function loadRetreat() {
    try {
      const raw = localStorage.getItem("advent-catena-retreat");
      if (!raw) return { step: 0, notes: {} };
      const parsed = JSON.parse(raw);
      return {
        step: Number(parsed.step) || 0,
        notes: parsed.notes && typeof parsed.notes === "object" ? parsed.notes : {},
      };
    } catch (e) {
      return { step: 0, notes: {} };
    }
  }

  function saveRetreat() {
    try {
      localStorage.setItem("advent-catena-retreat", JSON.stringify(state.retreat));
    } catch (e) {
      /* storage may be unavailable; the retreat still works in-session */
    }
  }

  function copyText(text, okMsg) {
    const done = () => toast(okMsg || "Copied");
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopy(text, done));
    } else {
      fallbackCopy(text, done);
    }
  }

  function fallbackCopy(text, done) {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); done(); } catch (e) { toast("Copy failed"); }
    document.body.removeChild(ta);
  }

  function truncate(s, n) {
    if (s.length <= n) return s;
    const cut = s.slice(0, n);
    const at = cut.lastIndexOf(" ");
    return (at > n * 0.6 ? cut.slice(0, at) : cut).replace(/[.,;:]$/, "") + "…";
  }

  function citationOf(q) {
    const v = voices[q.voice];
    return `“${q.text}” — ${v.name}, ${q.work}, ${q.citation}. ${q.sourceUrl}`;
  }

  /* ---------------- SVG art ---------------- */

  function wreathSVG() {
    const candle = (x, y, lit, tone) => {
      const body = tone === "rose"
        ? `<linearGradient id="cg-r-${x}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d8a0a8"/><stop offset="1" stop-color="#8e4d57"/></linearGradient>`
        : `<linearGradient id="cg-v-${x}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8d6fc9"/><stop offset="1" stop-color="#4a3275"/></linearGradient>`;
      const flame = lit
        ? `<g class="flame">
             <ellipse cx="0" cy="-18" rx="16" ry="24" fill="url(#wglow)" class="glow"/>
             <path d="M0,-30 C7,-20 10,-12 6,-5 C4,-1 1,1 0,1 C-1,1 -4,-1 -6,-5 C-10,-12 -7,-20 0,-30 Z" fill="#f6e3a1"/>
             <path d="M0,-24 C4,-17 5,-11 3,-6 C2,-3 0,-1 0,-1 C0,-1 -2,-3 -3,-6 C-5,-11 -4,-17 0,-24 Z" fill="#fff6d6"/>
           </g>`
        : `<path d="M0,-8 L0,-1" stroke="#5a4a3a" stroke-width="2" stroke-linecap="round"/>`;
      return `<g transform="translate(${x},${y})">
        <defs>${body}</defs>
        <ellipse cx="0" cy="54" rx="24" ry="6" fill="#0b0712" opacity=".55"/>
        <rect x="-14" y="-2" width="28" height="58" rx="4" fill="url(#cg-${tone === "rose" ? "r" : "v"}-${x})"/>
        <rect x="-14" y="-2" width="8" height="58" rx="4" fill="#fff" opacity=".07"/>
        <ellipse cx="0" cy="-2" rx="14" ry="4" fill="#f3e6c8" opacity=".55"/>
        <path d="M-11,-1 q-2,10 1,18" stroke="#f3e6c8" stroke-width="1.4" fill="none" opacity=".55"/>
        <path d="M0,-2 L0,4" stroke="#2a2018" stroke-width="2" stroke-linecap="round"/>
        ${flame}
      </g>`;
    };

    return `<svg viewBox="0 0 420 430" class="wreath" role="img" aria-label="An Advent wreath with four candles; the first and second are lit.">
      <defs>
        <radialGradient id="wglow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#f0d98a" stop-opacity=".62"/>
          <stop offset="100%" stop-color="#f0d98a" stop-opacity="0"/>
        </radialGradient>
        <radialGradient id="ringGlow" cx="50%" cy="50%" r="50%">
          <stop offset="60%" stop-color="#6b4f9e" stop-opacity="0"/>
          <stop offset="100%" stop-color="#6b4f9e" stop-opacity=".12"/>
        </radialGradient>
      </defs>
      <circle cx="210" cy="218" r="178" fill="url(#ringGlow)"/>
      <g fill="none" stroke-linecap="round">
        <circle cx="210" cy="222" r="138" stroke="#22382c" stroke-width="34" stroke-dasharray="2 8"/>
        <circle cx="210" cy="222" r="122" stroke="#3c5b46" stroke-width="13" stroke-dasharray="1 12" opacity=".85"/>
        <circle cx="210" cy="222" r="152" stroke="#2b4436" stroke-width="6" stroke-dasharray="1 15" opacity=".8"/>
        <circle cx="210" cy="222" r="104" stroke="#d4af37" stroke-width="1" opacity=".22"/>
      </g>
      <g fill="#d4af37" opacity=".6">
        <circle cx="210" cy="84" r="3"/><circle cx="330" cy="150" r="2.4"/>
        <circle cx="356" cy="260" r="2.8"/><circle cx="286" cy="340" r="2.4"/>
        <circle cx="132" cy="338" r="2.8"/><circle cx="66" cy="260" r="2.4"/>
        <circle cx="92" cy="150" r="2.8"/><circle cx="248" cy="92" r="2.2"/>
      </g>
      <g opacity=".9">
        ${candle(210, 58, true, "violet")}
        ${candle(326, 170, true, "violet")}
        ${candle(210, 286, false, "rose")}
        ${candle(94, 170, false, "violet")}
      </g>
      <g transform="translate(210,222)" opacity=".55">
        <path d="M0,-9 L2.6,-2.6 L9,0 L2.6,2.6 L0,9 L-2.6,2.6 L-9,0 L-2.6,-2.6 Z" fill="#d4af37"/>
      </g>
    </svg>`;
  }

  /* ---------------- shared partials ---------------- */

  function quoteCard(q, opts) {
    opts = opts || {};
    const v = voices[q.voice];
    const r = readings[q.reading];
    const isSummary = q.type === "summary";
    return `<article class="chain-item" id="q-${esc(q.id)}">
      <div class="card">
        <div class="card-top">
          ${opts.hideAuthor ? "" : `<span class="card-author">${esc(v.name)}</span>`}
          <span class="card-dates">${esc(v.dates)}</span>
          <span class="card-badges">
            <span class="badge badge-era-${esc(v.era)}">${esc(eraLabel(v.era))}</span>
            <span class="badge badge-type-${isSummary ? "summary" : "direct"}">${isSummary ? "Summary" : "Verbatim"}</span>
          </span>
        </div>
        <blockquote class="quote-text${isSummary ? " is-summary" : ""}">${esc(q.text)}</blockquote>
        <div class="card-connection"><span class="label">Why it matters</span>${esc(q.connection)}</div>
        <p class="card-cite"><span class="work">${esc(q.work)}</span> · ${esc(q.citation)}<br><span class="trans">${esc(q.translator)} · ${esc(q.license)}</span></p>
        <p class="card-source">Source: <a href="${esc(q.sourceUrl)}" target="_blank" rel="noopener">${esc(q.source)}</a></p>
        <div class="verse-tags">${q.verses.map((n) => `<span class="verse-tag">${esc(r.short)} ${esc(n)}</span>`).join("")}</div>
        <div class="card-actions"><button class="copy-btn" type="button" data-copy="${esc(q.id)}">Copy citation</button></div>
      </div>
    </article>`;
  }

  function miniQuote(q) {
    const v = voices[q.voice];
    return `<div class="mini">
      <div class="mini-top"><span class="mini-author">${esc(v.short)}</span><span class="mini-date">${esc(v.dates)}</span></div>
      <p class="mini-text">${esc(q.text)}</p>
      <p class="mini-cite">${esc(q.citation)} · <a href="${esc(q.sourceUrl)}" target="_blank" rel="noopener">${esc(q.source)}</a>${q.verses.length > 1 ? ` · <span class="mini-touch">touches vv. ${q.verses.map(esc).join(", ")}</span>` : ""}</p>
    </div>`;
  }

  function eraChips(active, counts) {
    const all = `<button class="chip" type="button" data-era="all" aria-pressed="${active === "all"}">All ${counts.all}</button>`;
    return all + D.eras.map((e) =>
      `<button class="chip" type="button" data-era="${esc(e.id)}" aria-pressed="${active === e.id}">${esc(e.label)} ${counts[e.id] || 0}</button>`
    ).join("");
  }

  function sectionHead(kicker, title, lede, tag) {
    const h = tag || "h2";
    return `<div class="section-head"><div class="eyebrow">${esc(kicker)}</div><${h} class="section-title">${esc(title)}</${h}>${lede ? `<p class="section-lede">${esc(lede)}</p>` : ""}</div>`;
  }

  function pageKicker(parts) {
    return `<div class="reading-kicker">${parts.map((p, i) => {
      const label = typeof p === "string" ? p : p.label;
      if (i === parts.length - 1) return `<span>${esc(label)}</span>`;
      const href = typeof p === "string" ? "#/" : p.href;
      return `<a href="${esc(href)}">${esc(label)}</a><span class="sep">/</span>`;
    }).join("")}</div>`;
  }

  /* ---------------- home ---------------- */

  function renderHome() {
    const quoteCount = D.stats.directQuotes;
    const voiceCount = D.stats.voices;
    return `
    <section class="hero wrap">
      <div class="hero-grid">
        <div class="hero-copy">
          <div class="hero-kicker"><span class="dot"></span> Second Sunday of Advent · Year B · 6 December 2026</div>
          <h1 class="hero-title"><span class="line">The Advent</span><span class="line"><em>Catena</em></span></h1>
          <p class="hero-sub">Forty quotations from nineteen voices, gathered across eighteen centuries, around four readings: the comfort of Isaiah, the kiss of justice and peace, the patience of Peter, and the voice in the wilderness.</p>
          <div class="hero-actions">
            <a class="btn btn-primary" href="#/retreat/1">Begin the retreat</a>
            <a class="btn btn-ghost" href="#/reading/isaiah-40">Enter the readings</a>
          </div>
          <div class="hero-meta">
            <span><strong>${quoteCount}</strong> verified quotations</span>
            <span><strong>${voiceCount}</strong> voices</span>
            <span><strong>${D.stats.readings}</strong> readings</span>
            <span><strong>${D.stats.span}</strong></span>
          </div>
        </div>
        <div class="hero-art">
          ${wreathSVG()}
          <div class="wreath-caption">Two candles lit · the Sunday of the Voice</div>
        </div>
      </div>
    </section>

    <div class="wrap">
      <div class="stats">
        <div class="stat"><span class="stat-num">${quoteCount}</span><span class="stat-label">Verbatim quotations</span></div>
        <div class="stat"><span class="stat-num">${voiceCount}</span><span class="stat-label">Voices, 2nd–21st c.</span></div>
        <div class="stat"><span class="stat-num">${D.stats.readings}</span><span class="stat-label">Readings of the day</span></div>
        <div class="stat"><span class="stat-num">${D.stats.summaries}</span><span class="stat-label">Labelled summaries</span></div>
      </div>
    </div>

    <section class="section-tight wrap">
      <figure class="home-quote">
        <span class="qmark" aria-hidden="true">“</span>
        <blockquote>Mercy and truth have met together: righteousness and peace have kissed each other.</blockquote>
        <figcaption><strong>St. Augustine of Hippo</strong> · Expositions on the Psalms 84, §9 · <a href="#/reading/psalm-85?q=aug-ps-mercy">Read the chain →</a></figcaption>
      </figure>
    </section>

    <section class="section wrap">
      ${sectionHead("The four readings", "One Sunday, four roads into the same mystery", "Each reading has its own chain. Choose one, or begin with the retreat.")}
      <div class="reading-grid">
        ${D.readings.map((r) => {
          const n = readingQuotes(r.id).length;
          return `<a class="reading-card" href="#/reading/${esc(r.id)}">
            <div class="reading-card-top">
              <span class="candle-no"><span class="flame-dot" aria-hidden="true"></span> Reading ${r.order}</span>
              <span class="pill small muted">${esc(r.slot)}</span>
            </div>
            <h3>${esc(r.title)}</h3>
            <p>${esc(r.summary)}</p>
            <div class="reading-card-foot"><span>${n} commentary cards</span><span class="arrow" aria-hidden="true">→</span></div>
          </a>`;
        }).join("")}
      </div>
    </section>

    <section class="section-tight wrap">
      ${sectionHead("A chain, not a list", "How to read a catena", "The word means ‘chain’. The point is not a pile of quotations but the link between them.")}
      <div class="how-grid">
        <div class="how-step"><span class="num">01</span><h3>Read the passage first</h3><p>The sacred text is on the left, in a public-domain Catholic translation, with the lectionary reference and the Vulgate numbering where it differs.</p></div>
        <div class="how-step"><span class="num">02</span><h3>Follow a voice</h3><p>Each card gives the author, the work, the exact citation, the translator or edition, and a direct link to the source. Verbatim and summary are marked.</p></div>
        <div class="how-step"><span class="num">03</span><h3>Look for the link</h3><p>The ‘Why it matters’ note is our own editorial application, clearly separated from the quotation. The threads trace four themes across the centuries.</p></div>
      </div>
    </section>

    <section class="section wrap">
      ${sectionHead("The witnesses", "From Irenaeus to Francis", "Nineteen voices, grouped by the era that formed them. The timeline shows both the continuity and the gap.")}
      <div class="how-grid">
        ${D.eras.map((e) => {
          const n = D.voices.filter((v) => v.era === e.id).length;
          return `<div class="how-step"><span class="num">${esc(e.range)}</span><h3>${esc(e.label)} · ${n} voices</h3><p>${esc(e.blurb)}</p><p style="margin-top:10px"><a href="#/timeline" class="small">See the timeline →</a></p></div>`;
        }).join("")}
      </div>
    </section>

    <section class="section wrap">
      <div class="cta-band">
        <div>
          <div class="eyebrow">A guided way in</div>
          <h2>Twelve stations for the four weeks</h2>
          <p>A short retreat through the readings: one quotation, one meditation, one question at a time. Your progress and notes stay in your browser.</p>
        </div>
        <a class="btn btn-primary" href="#/retreat/1">Begin</a>
      </div>
    </section>

    <section class="section-tight wrap">
      <div class="cta-band" style="background:linear-gradient(140deg,rgba(26,18,48,.9),rgba(17,11,30,.9))">
        <div>
          <div class="eyebrow">Method &amp; sources</div>
          <h2>Every quotation is checked</h2>
          <p>${quoteCount} verbatim quotations, each verified against its linked source by a script. Two summaries are labelled as summaries. The method page lists the editions, the licences, and what we could not verify.</p>
        </div>
        <a class="btn btn-ghost" href="#/method">Read the method</a>
      </div>
    </section>`;
  }

  /* ---------------- readings index ---------------- */

  function renderReadingsIndex() {
    return `<section class="section wrap">
      ${sectionHead("The readings", "Isaiah 40 · Psalm 85 · 2 Peter 3 · Mark 1", "The four readings appointed for the Second Sunday of Advent, Year B. Each page gives the text, the chain of commentary, and the editorial application.", "h1")}
      <div class="reading-grid">
        ${D.readings.map((r) => {
          const qs = readingQuotes(r.id).sort((a, b) => voices[a.voice].sortYear - voices[b.voice].sortYear);
          return `<a class="reading-card" href="#/reading/${esc(r.id)}">
            <div class="reading-card-top"><span class="candle-no"><span class="flame-dot" aria-hidden="true"></span> Candle ${r.order}</span><span class="pill small muted">${esc(r.candle)}</span></div>
            <h3>${esc(r.title)}</h3>
            <p>${esc(r.summary)}</p>
            <div class="reading-card-foot"><span>${qs.length} cards · ${new Set(qs.map((q) => q.voice)).size} voices</span><span class="arrow" aria-hidden="true">→</span></div>
          </a>`;
        }).join("")}
      </div>
    </section>`;
  }

  /* ---------------- reading page ---------------- */

  function filteredQuotes(readingId) {
    let list = readingQuotes(readingId);
    if (state.era !== "all") list = list.filter((q) => voices[q.voice].era === state.era);
    if (state.sort === "verse") {
      list = list.slice().sort((a, b) => {
        const av = Math.min(...a.verses.map(Number));
        const bv = Math.min(...b.verses.map(Number));
        if (av !== bv) return av - bv;
        return voices[a.voice].sortYear - voices[b.voice].sortYear;
      });
    } else {
      list = list.slice().sort((a, b) => voices[a.voice].sortYear - voices[b.voice].sortYear);
    }
    return list;
  }

  function renderReading(id, params) {
    const r = readings[id];
    if (!r) return renderNotFound();
    const counts = { all: readingQuotes(id).length };
    D.eras.forEach((e) => { counts[e.id] = readingQuotes(id).filter((q) => voices[q.voice].era === e.id).length; });
    const idx = D.readings.findIndex((x) => x.id === id);
    const prev = D.readings[(idx + D.readings.length - 1) % D.readings.length];
    const next = D.readings[(idx + 1) % D.readings.length];
    const focus = params.get("q");

    return `<section class="reading-hero wrap">
      ${pageKicker([{ label: "Readings", href: "#/readings" }, { label: "Candle " + r.order, href: "#/readings" }, { label: r.candle }])}
      <h1 class="reading-title">${esc(r.title)}</h1>
      <p class="reading-lede">${esc(r.summary)}</p>
      <div class="reading-meta"><span>${esc(r.slot)}</span><span>${esc(r.lectionary)}</span><span>Text: ${esc(D.meta.translation)}</span><span>${counts.all} commentary cards</span></div>
    </section>
    <div class="wrap reading-layout">
      <aside class="text-panel" aria-label="Sacred text">
        <div class="text-panel-head"><h2>The text</h2><span>${esc(r.short)}</span></div>
        ${r.verses.map((v) => `<div class="verse"><span class="verse-num">${esc(v.n)}</span><p class="verse-text">${esc(v.text)}</p></div>`).join("")}
        <p class="translation-note">${esc(D.meta.translationNote)} <a href="https://sacredbible.org/catholic/" target="_blank" rel="noopener">CPDV source</a>.</p>
      </aside>
      <section class="commentary" aria-label="Commentary">
        <div class="commentary-head">
          <h2>The chain</h2>
          <p>Chronological by default. Filter by era, or sort by verse.</p>
        </div>
        <div class="toolbar" id="toolbar">
          <span class="toolbar-label">Era</span>
          ${eraChips(state.era, counts)}
          <span class="spacer"></span>
          <button class="sort-btn" type="button" id="sort-btn">${state.sort === "chrono" ? "Sort: chronology" : "Sort: by verse"}</button>
        </div>
        <div class="chain" id="chain-list" data-reading="${esc(id)}">
          ${filteredQuotes(id).map(quoteCard).join("") || '<div class="empty-state">No quotations in this era. Try “All”.</div>'}
        </div>
      </section>
    </div>
    <div class="wrap reading-foot">
      <a href="#/reading/${esc(prev.id)}">← ${esc(prev.short)}</a>
      <a href="#/catena/${esc(id)}">Verse by verse →</a>
      <a href="#/reading/${esc(next.id)}">${esc(next.short)} →</a>
    </div>`;
  }

  function paintChain() {
    const list = $("#chain-list");
    if (!list) return;
    const id = list.dataset.reading;
    const qs = filteredQuotes(id);
    list.innerHTML = qs.map(quoteCard).join("") || '<div class="empty-state">No quotations in this era. Try “All”.</div>';
    $$("#toolbar [data-era]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.era === state.era)));
    const sb = $("#sort-btn");
    if (sb) sb.textContent = state.sort === "chrono" ? "Sort: chronology" : "Sort: by verse";
    attachCopyButtons(list);
  }

  /* ---------------- catena ---------------- */

  function renderCatena(id) {
    const r = readings[id] || D.readings[0];
    const blocks = r.verses.map((v) => {
      const qs = readingQuotes(r.id)
        .filter((q) => q.verses[0] === v.n)
        .sort((a, b) => voices[a.voice].sortYear - voices[b.voice].sortYear);
      return `<div class="verse-block" id="v-${esc(r.id)}-${esc(v.n)}">
        <div class="verse-block-head">
          <div class="vn">${esc(r.short)} ${esc(v.n)}</div>
          <h2>${esc(v.text)}</h2>
          <p>${esc(r.verseNotes[v.n] || "")}</p>
        </div>
        <div class="mini-chain">
          ${qs.length ? qs.map(miniQuote).join("") : `<div class="editor-note"><span class="label">Editor’s note</span>No verified quotation in this chain touches this verse directly. The verse note above is our own reading; it is not presented as a quotation.</div>`}
        </div>
      </div>`;
    }).join("");

    return `<section class="section-tight wrap">
      ${sectionHead("The catena", "Verse by verse, voice by voice", "The ancient catena form: the sacred text with a chain of commentators. Here the chain is ordered by century, so you can see the same verse through different ages.", "h1")}
      <div class="catena-tabs" role="navigation" aria-label="Choose a reading">
        ${D.readings.map((x) => `<a class="tab" href="#/catena/${esc(x.id)}" ${x.id === r.id ? 'aria-current="page"' : ""}>${esc(x.short)}</a>`).join("")}
      </div>
      <div>${blocks}</div>
    </section>`;
  }

  /* ---------------- timeline ---------------- */

  function renderTimeline() {
    const START = 150, END = 2030;
    const pct = (y) => ((Math.max(START, Math.min(END, y)) - START) / (END - START)) * 100;
    const unique = D.voices.filter((v) => voiceQuotes(v.id).length > 0);
    const dots = unique.map((v, i) => {
      const x = pct(v.sortYear);
      const top = 143 + ((i % 3) - 1) * 6;
      return `<span class="tl-dot" style="left:${x}%;top:${top}px" tabindex="0" role="button"
        data-voice="${esc(v.id)}" aria-label="${esc(v.name)}, ${esc(v.dates)}. ${voiceQuotes(v.id).length} quotations."></span>`;
    }).join("");
    const centuries = [200, 400, 600, 800, 1000, 1200, 1400, 1600, 1800, 2000].map((y) => {
      const label = y === 200 ? "2nd" : y === 400 ? "4th" : y === 600 ? "6th" : y === 800 ? "8th" : y === 1000 ? "10th" : y === 1200 ? "12th" : y === 1400 ? "14th" : y === 1600 ? "16th" : y === 1800 ? "18th" : "20th";
      return `<span class="tl-century" style="left:${pct(y)}%"><span>${label}</span></span>`;
    }).join("");
    const eras = [
      { label: "Patristic", from: 150, to: 700 },
      { label: "Medieval", from: 700, to: 1500 },
      { label: "Modern", from: 1800, to: 2030 },
    ].map((e) => `<span class="tl-era" style="left:${pct(e.from)}%;width:${pct(e.to) - pct(e.from)}%"><span>${e.label}</span></span>`).join("");

    return `<section class="section-tight wrap">
      ${sectionHead("The timeline", "Eighteen centuries, nineteen voices", "Each dot is a commentator with at least one quotation in the catena. The line is not a progress chart; it is a chain of witnesses. Hover or focus a dot for details; tap to open the voice.", "h1")}
      <div class="timeline-scroll" tabindex="0" aria-label="Timeline of commentators, scrollable">
        <div class="timeline-canvas" id="timeline-canvas">
          ${eras}
          <div class="tl-axis"></div>
          ${centuries}
          ${dots}
          <div class="tl-tip" id="tl-tip" hidden></div>
        </div>
      </div>
      <div class="voice-list">
        ${unique.sort((a, b) => a.sortYear - b.sortYear).map((v) => {
          const n = voiceQuotes(v.id).length;
          return `<div class="voice-row" id="voice-${esc(v.id)}">
            <div class="voice-name"><a href="#/voice/${esc(v.id)}">${esc(v.name)}</a></div>
            <div class="voice-meta">${esc(v.dates)} · ${esc(eraLabel(v.era))}</div>
            <div class="voice-bio">${esc(v.bio)}</div>
            <div class="voice-count">${n} ${n === 1 ? "quote" : "quotes"}</div>
          </div>`;
        }).join("")}
      </div>
      <p class="small muted" style="margin-top:22px">The sixteenth to eighteenth centuries are deliberately empty: no English public-domain commentary on these four readings met our verification bar. See <a href="#/method">Method</a>.</p>
    </section>`;
  }

  function attachTimeline() {
    const canvas = $("#timeline-canvas");
    const tip = $("#tl-tip");
    if (!canvas || !tip) return;
    const show = (dot) => {
      const v = voices[dot.dataset.voice];
      if (!v) return;
      tip.innerHTML = `<strong>${esc(v.name)}</strong><span>${esc(v.dates)} · ${esc(eraLabel(v.era))}</span><em>${voiceQuotes(v.id).length} quotations · click to open</em>`;
      tip.hidden = false;
      const left = dot.offsetLeft;
      tip.style.left = `${Math.max(8, Math.min(canvas.clientWidth - 8, left))}px`;
      tip.style.top = `40px`;
    };
    const hide = () => { tip.hidden = true; };
    $$(".tl-dot", canvas).forEach((dot) => {
      dot.addEventListener("mouseenter", () => show(dot));
      dot.addEventListener("focus", () => show(dot));
      dot.addEventListener("mouseleave", hide);
      dot.addEventListener("blur", hide);
      dot.addEventListener("click", () => { location.hash = `#/voice/${dot.dataset.voice}`; });
      dot.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); location.hash = `#/voice/${dot.dataset.voice}`; } });
    });
  }

  /* ---------------- voices ---------------- */

  function renderVoice(id) {
    const v = voices[id];
    if (!v) return renderNotFound();
    const qs = voiceQuotes(id).sort((a, b) => readings[a.reading].order - readings[b.reading].order);
    return `<section class="reading-hero wrap">
      ${pageKicker([{ label: "Timeline", href: "#/timeline" }, { label: eraLabel(v.era), href: "#/timeline" }, { label: v.short }])}
      <h1 class="reading-title">${esc(v.name)}</h1>
      <p class="reading-lede">${esc(v.bio)}</p>
      <div class="reading-meta"><span>${esc(v.dates)}</span><span>${esc(eraLabel(v.era))}</span><span>${esc(v.see)}</span>${v.feast ? `<span>Feast: ${esc(v.feast)}</span>` : ""}<span>${qs.length} quotations</span></div>
    </section>
    <div class="wrap" style="padding-bottom:40px">
      <div class="chain">${qs.map((q) => quoteCard(q, { hideAuthor: true })).join("")}</div>
      <p style="margin-top:28px"><a href="#/timeline">← Back to the timeline</a></p>
    </div>`;
  }

  /* ---------------- threads ---------------- */

  function renderThreads() {
    return `<section class="section wrap">
      ${sectionHead("Threads", "Four themes across the chain", "Short essays that follow a single image through the readings and the centuries. Each links back to the quotations it draws on.", "h1")}
      <div class="thread-grid">
        ${D.threads.map((t) => `<a class="thread-card" href="#/thread/${esc(t.id)}">
          <span class="kicker">${t.readings.map((id) => readings[id].short).join(" · ")}</span>
          <h3>${esc(t.title)}</h3>
          <p>${esc(t.standfirst)}</p>
          <span class="read">Read the thread →</span>
        </a>`).join("")}
      </div>
    </section>`;
  }

  function renderThread(id) {
    const t = threads[id];
    if (!t) return renderNotFound();
    const idx = D.threads.findIndex((x) => x.id === id);
    const next = D.threads[(idx + 1) % D.threads.length];
    const cited = t.quotes.map((qid) => quoteById[qid]).filter(Boolean);
    return `<article class="thread wrap">
      ${pageKicker([{ label: "Threads", href: "#/threads" }, { label: t.readings.map((rid) => readings[rid].short).join(" · ") }])}
      <header class="thread-head">
        <h1>${esc(t.title)}</h1>
        <p class="thread-standfirst">${esc(t.standfirst)}</p>
      </header>
      <div class="thread-body">
        ${t.body.map((p) => `<p>${esc(p)}</p>`).join("")}
      </div>
      <div class="thread-quotes">
        <h3>The quotations behind this thread</h3>
        ${cited.map((q) => `<div class="thread-quote"><span class="who">${esc(voices[q.voice].short)}</span><a href="#/reading/${esc(q.reading)}?q=${esc(q.id)}">${esc(truncate(q.text, 150))}</a></div>`).join("")}
      </div>
      <div class="practice"><span class="label">A practice</span><p>${esc(t.practice)}</p></div>
      <p style="margin-top:34px;display:flex;justify-content:space-between;gap:14px;flex-wrap:wrap">
        <a href="#/threads">← All threads</a>
        <a href="#/thread/${esc(next.id)}">${esc(next.title)} →</a>
      </p>
    </article>`;
  }

  /* ---------------- retreat ---------------- */

  function retreatTotal() { return D.retreat.length; }

  function renderRetreatIntro() {
    const done = Object.keys(state.retreat.notes || {}).length;
    return `<section class="retreat wrap">
      <div class="retreat-top"><span class="kicker">A guided retreat</span><span class="small muted">${retreatTotal()} stations · about 20 minutes</span></div>
      <div class="retreat-card">
        <div class="station-kicker">Before you begin</div>
        <h1 class="station-title">Twelve stations for a waiting Church</h1>
        <p class="station-meditation">This is not a performance and it is not a test. It is a way of reading slowly. Each station gives you one quotation from the chain, a short meditation, and a question to carry. You can stop at any point and come back; your place and your notes are kept in this browser.</p>
        <p class="station-meditation" style="margin-top:-8px">The retreat follows the four readings in order: Isaiah’s comfort, the psalm’s kiss of justice and peace, Peter’s patience, and Mark’s voice in the desert. It ends with the promise of the Spirit.</p>
        <div class="retreat-nav">
          <a class="btn btn-ghost" href="#/readings">Browse instead</a>
          <a class="btn btn-primary" href="#/retreat/1">${done ? "Continue" : "Begin"} →</a>
        </div>
      </div>
    </section>`;
  }

  function renderRetreatStation(n) {
    const total = retreatTotal();
    const idx = Math.max(0, Math.min(total - 1, n - 1));
    const s = D.retreat[idx];
    const q = quoteById[s.quote];
    const v = voices[q.voice];
    const pct = ((idx + 1) / total) * 100;
    const note = (state.retreat.notes && state.retreat.notes[s.id]) || "";
    return `<section class="retreat wrap">
      <div class="retreat-top"><span class="kicker">Station ${idx + 1} of ${total}</span><span class="small muted">${esc(readings[s.reading].short)}</span></div>
      <div class="progress" aria-hidden="true"><div class="progress-bar" style="width:${pct}%"></div></div>
      <div class="retreat-card">
        <div class="station-kicker">${esc(readings[s.reading].title)}</div>
        <h1 class="station-title">${esc(s.title)}</h1>
        <blockquote class="station-quote">
          <p>${esc(q.text)}</p>
          <cite>${esc(v.name)}, ${esc(q.work)} · ${esc(q.citation)} · <a href="${esc(q.sourceUrl)}" target="_blank" rel="noopener">${esc(q.source)}</a></cite>
        </blockquote>
        <p class="station-meditation">${esc(s.meditation)}</p>
        <div class="prompt">
          <label for="retreat-note">${esc(s.prompt)}</label>
          <textarea id="retreat-note" data-station="${esc(s.id)}" placeholder="A word, a line, a resolution…">${esc(note)}</textarea>
        </div>
        <div class="retreat-nav">
          ${idx === 0 ? '<span></span>' : `<a class="btn btn-ghost" href="#/retreat/${idx}">← Previous</a>`}
          <div class="retreat-dots" role="navigation" aria-label="Retreat stations">
            ${D.retreat.map((x, i) => `<a class="retreat-dot${i < idx ? " is-done" : ""}${i === idx ? " is-current" : ""}" href="#/retreat/${i + 1}" aria-label="Station ${i + 1}: ${esc(x.title)}" ${i === idx ? 'aria-current="step"' : ""}></a>`).join("")}
          </div>
          ${idx === total - 1 ? '<a class="btn btn-primary" href="#/retreat/complete">Finish →</a>' : `<a class="btn btn-primary" href="#/retreat/${idx + 2}">Next →</a>`}
        </div>
      </div>
      <p class="small muted" style="margin-top:18px;text-align:center">Your notes are stored only in this browser. <a href="#/retreat/complete">Skip to the end</a>.</p>
    </section>`;
  }

  function renderRetreatComplete() {
    const notes = Object.entries(state.retreat.notes || {}).filter(([, v]) => v && v.trim());
    return `<section class="retreat wrap">
      <div class="retreat-top"><span class="kicker">The end of the road</span><span class="small muted">Advent 2B</span></div>
      <div class="progress" aria-hidden="true"><div class="progress-bar" style="width:100%"></div></div>
      <div class="retreat-card">
        <div class="station-kicker">A closing prayer</div>
        <h1 class="station-title">Come, Lord Jesus</h1>
        <p class="station-meditation">Lord Jesus, you came once in the lowliness of our flesh; you come daily in the silence of the Spirit; you will come in the glory of the Father. Make us a people who wait without despair, who work without noise, and who recognize you in the poor, the refugee, and the child. Console what is wounded in us, straighten what is crooked, and gather us at last into the new heavens and the new earth, where justice lives and peace has kissed it. Amen.</p>
        ${notes.length ? `<div class="practice"><span class="label">Your notes</span>${notes.map(([k, val]) => {
          const st = D.retreat.find((x) => x.id === k);
          return `<p style="margin:8px 0"><strong>${esc(st ? st.title : k)}</strong><br><span class="muted">${esc(val)}</span></p>`;
        }).join("")}</div>` : ""}
        <div class="retreat-nav">
          <a class="btn btn-ghost" href="#/retreat/1">Walk it again</a>
          <a class="btn btn-primary" href="#/readings">Return to the readings</a>
        </div>
        <p class="small muted" style="margin-top:18px"><a href="#/method">How this retreat was built</a> · <button class="copy-btn" type="button" id="reset-retreat">Clear saved progress</button></p>
      </div>
    </section>`;
  }

  function attachRetreat() {
    const ta = $("#retreat-note");
    if (ta) {
      ta.addEventListener("input", () => {
        state.retreat.notes[ta.dataset.station] = ta.value;
        state.retreat.step = Math.max(state.retreat.step || 0, Number((location.hash.split("/")[2] || "1")));
        saveRetreat();
      });
    }
    const reset = $("#reset-retreat");
    if (reset) {
      reset.addEventListener("click", () => {
        state.retreat = { step: 0, notes: {} };
        try { localStorage.removeItem("advent-catena-retreat"); } catch (e) {}
        toast("Progress cleared");
        location.hash = "#/retreat";
      });
    }
    const onKey = (e) => {
      if (e.target.matches("textarea, input")) return;
      const m = location.hash.match(/^#\/retreat\/(\d+)$/);
      if (!m) return;
      const n = Number(m[1]);
      if (e.key === "ArrowRight" && n < retreatTotal()) { e.preventDefault(); location.hash = `#/retreat/${n + 1}`; }
      if (e.key === "ArrowLeft" && n > 1) { e.preventDefault(); location.hash = `#/retreat/${n - 1}`; }
    };
    document.addEventListener("keydown", onKey, { once: true });
  }

  /* ---------------- method ---------------- */

  function renderMethod() {
    const s = D.stats;
    return `<section class="reading-hero wrap">
      ${pageKicker([{ label: "Method", href: "#/method" }, { label: "Sources & limits" }])}
      <h1 class="reading-title">Method &amp; sources</h1>
      <p class="reading-lede">What this site is, how the chain was built, what was verified, and what we could not verify. The short version: every direct quotation is verbatim, attributed, and linked; every summary is labelled.</p>
      <div class="reading-meta"><span>${s.directQuotes} verbatim quotations</span><span>${s.summaries} summaries</span><span>${s.voices} voices</span><span>${s.readings} readings</span><span>${s.span}</span></div>
    </section>
    <div class="wrap method-grid">
      <div>
        <div class="method-block">
          <h2>The brief, and how this answers it</h2>
          <p>The POIDH bounty asks for a publicly accessible web app that aggregates and creatively presents historical Catholic commentary on the four readings of the Second Sunday of Advent, Year B (6 December 2026), with clear attribution, verifiable sources, a distinction between quotation and summary, and an open-source licence.</p>
          <ul class="checklist">
            <li><span class="tick">✓</span><span><strong>All four readings.</strong> Isaiah 40:1–5, 9–11; Psalm 85:9–14; 2 Peter 3:8–14; Mark 1:1–8. Each has a reading page and a verse-by-verse catena.</span></li>
            <li><span class="tick">✓</span><span><strong>Publicly accessible.</strong> Static site, no login, no tracking, no external requests. Deployed on GitHub Pages.</span></li>
            <li><span class="tick">✓</span><span><strong>Attribution and sources.</strong> Every card gives author, work, chapter or verse, translator or edition, licence note, and a direct source link.</span></li>
            <li><span class="tick">✓</span><span><strong>Quotation vs summary.</strong> Cards are badged “Verbatim” or “Summary”; the method page explains the difference.</span></li>
            <li><span class="tick">✓</span><span><strong>Open source.</strong> MIT licence for the code; the data and build script are in the repository.</span></li>
            <li><span class="tick">✓</span><span><strong>Spiritual application.</strong> Each card has an original “Why it matters” note, and four threads and a twelve-station retreat apply the readings to prayer and practice.</span></li>
          </ul>
        </div>

        <div class="method-block">
          <h2>How the chain was built</h2>
          <p>The catena is a deliberately old form: the sacred text surrounded by a chain of commentators. The selection followed four rules.</p>
          <ul>
            <li><strong>Direct engagement.</strong> A quotation must touch the passage, a verse within it, or a central image of the reading. General Advent sentiment was not enough.</li>
            <li><strong>A verifiable text.</strong> The quotation must exist in a public-domain edition or an official magisterial text, with a stable URL. No quotation was reconstructed from memory or from a secondary aggregator.</li>
            <li><strong>Historical range.</strong> At least one voice from the patristic, medieval and modern periods for the catena as a whole, and a spread of voices within each reading where the sources allow.</li>
            <li><strong>No forced fill.</strong> Where the English public-domain record is thin — notably the 16th–18th centuries, and the direct commentary on Isaiah 40:1–2 — we left the gap and said so, rather than paraphrasing a source into a quotation.</li>
          </ul>
          <p>The result is ${s.directQuotes} direct quotations from ${s.voices} voices — eighteen individual authors and the Catechism as a corporate voice — spanning c. 180 to 2023, plus ${s.summaries} summaries that are explicitly labelled.</p>
        </div>

        <div class="method-block">
          <h2>What is verified</h2>
          <p>Every direct quotation was checked mechanically against a cached copy of its source. The check normalises whitespace, quotation marks and dashes, then requires the exact text to appear in the source. The current run is <strong>${s.directQuotes}/${s.directQuotes}</strong>.</p>
          <p>Each quotation also carries a human-readable citation (work, chapter, verse or sermon) and a translator or edition. The source link goes to the page where the text can be read in context. For archive.org editions, the link goes to the scanned volume and the citation gives the page.</p>
          <p>The data file is validated by a Node test suite: unique IDs, required fields, valid reading and voice references, valid verse numbers, no duplicate quotation text, at least one quotation per reading, and at least one voice from each represented era. See <code>npm test</code>.</p>
        </div>

        <div class="method-block">
          <h2>Direct quotations and summaries</h2>
          <p>A <strong>verbatim</strong> card reproduces the source text. Punctuation and capitalisation follow the edition; obvious OCR spacing in the 1909 Bernard volume has been normalised, but no words have been added or removed. Ellipses mark omitted text.</p>
          <p>A <strong>summary</strong> card is our own prose describing a source's argument. It is not a quotation and is never placed in quotation marks. There are ${s.summaries} summaries, both from Augustine and Bede, where the source's argument is more useful than a short extract.</p>
          <p>The <strong>“Why it matters”</strong> note on each card is original editorial writing. It is not a quotation and is not attributed to the Father or pope. The same is true of the verse notes, the four threads, and the retreat meditations.</p>
        </div>

        <div class="method-block">
          <h2>Licensing</h2>
          <p>The site code, data structure and original prose are released under the MIT licence. The quotations are not relicensed. The patristic and medieval quotations come from public-domain editions: the Ante-Nicene and Nicene-Post-Nicene Fathers (1885–1894), Marcus Dods's City of God (1871), the Oxford Catena Aurea (1841–45), Newman's Parochial and Plain Sermons (1868), and the 1909 Bernard Advent volume. The reading text is the Catholic Public Domain Version.</p>
          <p>The Catechism and the papal Angelus addresses are © Libreria Editrice Vaticana. They are quoted briefly, with full attribution and a link to the official text, for commentary and teaching. The MIT licence does not extend to them. If you reuse a quotation, follow the licence of its source edition, not this site's licence.</p>
        </div>

        <div class="method-block">
          <h2>What we could not verify</h2>
          <ul class="limits">
            ${D.limits.map((x) => `<li>${esc(x)}</li>`).join("")}
          </ul>
        </div>

        <div class="method-block">
          <h2>Sources</h2>
          <table class="source-table">
            <thead><tr><th>Source</th><th>What it provides</th></tr></thead>
            <tbody>
              ${D.sources.map((x) => `<tr><td><a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.name)}</a></td><td>${esc(x.note)}</td></tr>`).join("")}
            </tbody>
          </table>
        </div>

        <div class="method-block">
          <h2>How to cite</h2>
          <div class="cite-box">The Advent Catena, “${esc(D.meta.liturgicalDay)}” (2026).<br>https://matrixneoaiagent.github.io/advent-commentary/</div>
          <p style="margin-top:12px">For a quotation, cite the original author and edition as given on the card; the card's citation is designed to be copied as-is.</p>
        </div>

        <div class="method-block">
          <h2>Disclosure</h2>
          <p>This site was researched, written and built by an AI agent (DeepSeek V4.1 Flash) working under human direction. Quotations were not generated from memory: each was extracted from the linked source and checked by script. The editorial notes, threads and retreat meditations are original prose written for this project. The human director reviewed the claim and signed the on-chain submission.</p>
          <p>The project is a work of Catholic devotional commentary, not an academic critical edition. Where the tradition is disputed — the authorship of the Pseudo-Jerome fragments, the exact chapter numbering of the Catena, the millennial reading of 2 Peter 3:8 — the site says so rather than pretending to certainty.</p>
        </div>
      </div>
      <aside class="aside-card">
        <h3>At a glance</h3>
        <p class="big">${s.directQuotes}</p>
        <p>verbatim quotations, each checked against its source.</p>
        <hr>
        <p><strong>${s.voices}</strong> voices<br><span class="muted">${s.span}</span></p>
        <p><strong>${s.readings}</strong> readings<br><span class="muted">Isaiah · Psalm · Peter · Mark</span></p>
        <p><strong>${s.summaries}</strong> labelled summaries<br><span class="muted">never presented as quotations</span></p>
        <hr>
        <p class="small"><a href="${esc(D.meta.repo)}" target="_blank" rel="noopener">Repository</a><br><a href="${esc(D.meta.repo)}/blob/main/LICENSE" target="_blank" rel="noopener">MIT licence</a><br><a href="https://poidh.xyz/base/bounty/1572" target="_blank" rel="noopener">POIDH bounty #1572</a></p>
      </aside>
    </div>`;
  }

  /* ---------------- search ---------------- */

  let searchIndex = null;
  function buildSearchIndex() {
    if (searchIndex) return searchIndex;
    searchIndex = [
      ...D.quotes.map((q) => ({
        type: "Quotation",
        title: q.text,
        sub: `${voices[q.voice].name} · ${q.citation}`,
        href: `#/reading/${q.reading}?q=${q.id}`,
        hay: `${q.text} ${voices[q.voice].name} ${voices[q.voice].short} ${q.citation} ${q.tags.join(" ")} ${q.connection}`,
      })),
      ...D.voices.map((v) => ({
        type: "Voice",
        title: v.name,
        sub: `${v.dates} · ${eraLabel(v.era)} · ${voiceQuotes(v.id).length} quotations`,
        href: `#/voice/${v.id}`,
        hay: `${v.name} ${v.short} ${v.dates} ${v.bio} ${eraLabel(v.era)}`,
      })),
      ...D.threads.map((t) => ({
        type: "Thread",
        title: t.title,
        sub: t.standfirst,
        href: `#/thread/${t.id}`,
        hay: `${t.title} ${t.standfirst} ${t.body.join(" ")}`,
      })),
      ...D.readings.map((r) => ({
        type: "Reading",
        title: r.title,
        sub: r.summary,
        href: `#/reading/${r.id}`,
        hay: `${r.title} ${r.lectionary} ${r.summary} ${Object.values(r.verseNotes).join(" ")}`,
      })),
    ];
    return searchIndex;
  }

  function escapeRegex(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }

  function highlight(text, q) {
    const safe = esc(text);
    if (!q) return safe;
    try {
      return safe.replace(new RegExp(`(${escapeRegex(esc(q))})`, "ig"), "<mark>$1</mark>");
    } catch (e) { return safe; }
  }

  function renderSearchResults(q) {
    const box = $("#search-results");
    const hint = $("#search-hint");
    const query = q.trim();
    if (query.length < 2) {
      box.innerHTML = "";
      hint.textContent = "Try “wilderness”, “mercy”, “thief”, “Augustine”, or “Mark 1:3”.";
      return;
    }
    hint.textContent = `Results for “${query}”`;
    const low = query.toLowerCase();
    const scored = buildSearchIndex()
      .map((item) => {
        const title = item.title.toLowerCase();
        const hay = item.hay.toLowerCase();
        let score = 0;
        if (title.startsWith(low)) score += 6;
        if (title.includes(low)) score += 4;
        if (item.sub.toLowerCase().includes(low)) score += 2;
        if (hay.includes(low)) score += 1;
        return { item, score };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 14);

    if (!scored.length) {
      box.innerHTML = `<div class="no-results">No results. Try a shorter word, or browse the <a href="#/readings">readings</a>.</div>`;
      return;
    }
    box.innerHTML = scored.map(({ item }) => {
      const snippet = item.title;
      return `<a class="result" href="${esc(item.href)}">
        <span class="result-type">${esc(item.type)}</span>
        <p class="result-title">${highlight(snippet, query)}</p>
        <span class="result-sub">${highlight(item.sub, query)}</span>
      </a>`;
    }).join("");
  }

  function openSearch() {
    const dlg = $("#search-dialog");
    dlg.hidden = false;
    document.body.style.overflow = "hidden";
    const input = $("#search-input");
    input.value = "";
    renderSearchResults("");
    setTimeout(() => input.focus(), 30);
  }

  function closeSearch() {
    $("#search-dialog").hidden = true;
    document.body.style.overflow = "";
    $("#search-open").focus();
  }

  function attachSearch() {
    $("#search-open").addEventListener("click", openSearch);
    $("#search-close").addEventListener("click", closeSearch);
    $("#search-dialog").addEventListener("click", (e) => { if (e.target.id === "search-dialog") closeSearch(); });
    $("#search-input").addEventListener("input", (e) => renderSearchResults(e.target.value));
    $("#search-results").addEventListener("click", (e) => {
      if (e.target.closest("a")) closeSearch();
    });
    document.addEventListener("keydown", (e) => {
      const open = !$("#search-dialog").hidden;
      if (e.key === "Escape" && open) { closeSearch(); return; }
      if (e.key === "/" && !open && !e.target.matches("input, textarea")) {
        e.preventDefault();
        openSearch();
      }
    });
  }

  /* ---------------- copy buttons ---------------- */

  function attachCopyButtons(root) {
    $$("[data-copy]", root).forEach((btn) => {
      if (btn.dataset.bound) return;
      btn.dataset.bound = "1";
      btn.addEventListener("click", () => {
        const q = quoteById[btn.dataset.copy];
        if (q) copyText(citationOf(q), "Citation copied");
      });
    });
  }

  /* ---------------- router ---------------- */

  function setNav(key) {
    $$(".nav a").forEach((a) => {
      if (a.dataset.nav === key) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
  }

  function renderNotFound() {
    return `<section class="section wrap center">
      <div class="eyebrow" style="justify-content:center">404</div>
      <h1 class="section-title">This page is not in the chain</h1>
      <p class="section-lede" style="margin:14px auto 26px">The link may be old, or the page may have moved. Begin again with the readings.</p>
      <p><a class="btn btn-primary" href="#/readings">The four readings</a></p>
    </section>`;
  }

  function route() {
    const raw = location.hash.replace(/^#\/?/, "");
    const qi = raw.indexOf("?");
    const path = (qi >= 0 ? raw.slice(0, qi) : raw).replace(/\/+$/, "");
    const params = new URLSearchParams(qi >= 0 ? raw.slice(qi + 1) : "");
    const parts = path.split("/").filter(Boolean);
    const page = parts[0] || "home";
    let html = "";
    let title = "The Advent Catena";
    let nav = "";

    if (page === "home") {
      html = renderHome();
      title = "The Advent Catena — 40 quotations, 19 voices, on the Second Sunday of Advent, Year B";
      nav = "";
    } else if (page === "readings") {
      html = renderReadingsIndex();
      title = "The readings — The Advent Catena";
      nav = "readings";
    } else if (page === "reading" && parts[1]) {
      html = renderReading(parts[1], params);
      const r = readings[parts[1]];
      title = r ? `${r.title} — The Advent Catena` : "Not found — The Advent Catena";
      nav = "readings";
    } else if (page === "catena") {
      html = renderCatena(parts[1]);
      const r = readings[parts[1]];
      title = r ? `${r.short}, verse by verse — The Advent Catena` : "The catena — The Advent Catena";
      nav = "catena";
    } else if (page === "timeline") {
      html = renderTimeline();
      title = "Timeline — The Advent Catena";
      nav = "timeline";
    } else if (page === "threads") {
      html = renderThreads();
      title = "Threads — The Advent Catena";
      nav = "threads";
    } else if (page === "thread" && parts[1]) {
      html = renderThread(parts[1]);
      const t = threads[parts[1]];
      title = t ? `${t.title} — The Advent Catena` : "Not found — The Advent Catena";
      nav = "threads";
    } else if (page === "retreat") {
      if (parts[1] === "complete") html = renderRetreatComplete();
      else if (parts[1]) {
        const n = Math.max(1, Math.min(retreatTotal(), Number(parts[1]) || 1));
        state.retreat.step = n;
        saveRetreat();
        html = renderRetreatStation(n);
      } else html = state.retreat.step > 0 ? renderRetreatStation(state.retreat.step) : renderRetreatIntro();
      title = "Retreat — The Advent Catena";
      nav = "retreat";
    } else if (page === "method") {
      html = renderMethod();
      title = "Method & sources — The Advent Catena";
      nav = "method";
    } else if (page === "voice" && parts[1]) {
      html = renderVoice(parts[1]);
      const v = voices[parts[1]];
      title = v ? `${v.name} — The Advent Catena` : "Not found — The Advent Catena";
      nav = "timeline";
    } else {
      html = renderNotFound();
      title = "Not found — The Advent Catena";
    }

    document.title = title;
    setNav(nav);
    main.innerHTML = html;
    attachCopyButtons(main);
    attachSearchOnce();

    if (page === "reading") {
      $$("#toolbar [data-era]").forEach((b) => {
        b.addEventListener("click", () => { state.era = b.dataset.era; paintChain(); });
      });
      const sb = $("#sort-btn");
      if (sb) sb.addEventListener("click", () => { state.sort = state.sort === "chrono" ? "verse" : "chrono"; paintChain(); });
      const focus = params.get("q");
      if (focus && quoteById[focus]) {
        const el = document.getElementById(`q-${focus}`);
        if (el) {
          el.classList.add("is-target");
          setTimeout(() => el.scrollIntoView({ block: "center", behavior: "smooth" }), 80);
        }
      }
    }
    if (page === "timeline") attachTimeline();
    if (page === "retreat") attachRetreat();

    if (!location.hash.includes("?q=")) window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }

  let searchAttached = false;
  function attachSearchOnce() {
    if (searchAttached) return;
    searchAttached = true;
    attachSearch();
  }

  window.addEventListener("hashchange", route);
  if (document.readyState === "loading") window.addEventListener("DOMContentLoaded", route);
  else route();
})();
