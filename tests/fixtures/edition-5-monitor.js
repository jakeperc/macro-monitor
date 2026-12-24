(() => {
  'use strict';
  const main = document.querySelector('main');
  let data, m, map;
  const BASE = '__BASE__',
    charts = [];
  // The date this edition was approved for publication, written in by the build from APPROVED_AT (the
  // date its content landed on main). Empty, or the bare token in src/, means not yet approved.
  const APPROVED_AT = '__APPROVED_AT__';
  const esc = (s) =>
    String(s).replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
    );
  const dateLabel = (d) =>
    new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
      timeZone: 'UTC',
    });
  const dateFull = (d) =>
    new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    });
  const monthYear = (d) =>
    new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    });
  const pct = (n, d = 1) => (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n).toFixed(d) + '%';
  const bn = (n) => '$' + (n / 1e9).toFixed(1) + 'bn';
  const signedBn = (n) => (n < 0 ? '−' : '+') + bn(Math.abs(n));
  // Direction words come from the sign of the figure they describe, never from the keyboard; see
  // ReadingCopy.signs. `size` prints a change without its sign, because the word beside it carries it.
  const { word, change, pair, bySign, sign } = ReadingCopy.signs;
  const size = (n) => Math.abs(n).toFixed(1) + '%';
  // Dollar changes are signed at the precision bn() prints, $0.1bn. FRED reports millions.
  const billions = (dollars) => dollars / 1e9;
  const fredBillions = (millions) => millions / 1e3;
  // Some sentences only fit one direction or one state, and a sign word cannot fix them. Each names
  // its premise here. render() refuses to show a page whose premises fail, and npm run verify renders
  // every page in Node (scripts/render-pages.cjs), so a flip stops the build with the sentence named
  // instead of publishing it. Rewrite the sentence and its premise together.
  const unfit = [];
  const premise = (holds, sentence) => {
    if (!holds) unfit.push(sentence);
  };
  // A typed size or position word ("nearly doubled", "about a fifth", "near the top of its range") must fit
  // every figure it describes, by the ranges in ReadingCopy.sizes. The message names the rule and the
  // figures that miss it.
  const sized = (phrase, figures, sentence) => {
    const misses = Object.entries(figures).filter(([, n]) => !ReadingCopy.sizes.fits(phrase, n));
    premise(
      !misses.length,
      `${sentence} (${ReadingCopy.sizes.rule(phrase)}; ${misses.map(([k, n]) => `${k} is ${Number.isFinite(n) ? +n.toFixed(3) : 'not available'}`).join(', ')})`
    );
  };
  const link = (url, label) =>
    /^https?:/.test(url)
      ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label)} ↗</a>`
      : `<a href="${esc(url)}">${esc(label)} →</a>`;
  const detail = (title, body) => `<details><summary>${title}</summary>${body}</details>`;
  const top = (label) =>
    `<div class="topline"><span class="eyebrow">Digital Asset Macro &amp; Policy Monitor / ${label}</span><span class="date">Edition ${data.edition} · ${dateFull(data.reviewedAt)} · ${ReadingCopy.stamp(APPROVED_AT, dateFull)}</span></div>`;
  const lead = (title, why = '') => `<div class="page-lead">
    <h1>${title}</h1>
    ${why ? `<p class="intro">${why}</p>` : ''}</div>`;
  // Every page ends the same way: what it means, what would change our view, then the limits.
  // Takes one paragraph or a list of them. Short paragraphs read better than one block.
  const meaning = (body) => `<section class="so-what">
    <h2 class="section-label">What it means</h2>
    <div class="so-what-body">${[]
      .concat(body)
      .map((p) => `<p>${p}</p>`)
      .join('')}</div></section>`;
  const triggers = (up, down) => `<section class="invalidation">
    <h2 class="section-label">What would change our view?</h2>
    <div class="view-triggers">
    <div><span class="teal">We would turn more positive if</span>
    <p>${up}</p></div>
    <div><span class="amber">We would turn more cautious if</span>
    <p>${down}</p></div></div></section>`;
  const limitations = () => `<div class="limitations">
    ${detail('Limitations', '<p>Liquidity can support risk-taking without causing a price increase. Bank reserves and the two-token stablecoin proxy each cover only part of the funding system. Price volatility does not measure leverage, executable depth or counterparty risk. Sources can be revised; policy judgments are interpretive. Each edition is drafted by Claude and approved by Jake Percy before publication; it is not a live feed.</p>')}</div>`;
  const closing = (body, up, down) => meaning(body) + (up ? triggers(up, down) : '') + limitations();
  // ---- Reading model ------------------------------------------------------------------
  // One chain, four readings. Hand-written text lives in CHAIN, GAUGES and CHANGES and is
  // reread every edition. Short card explanations come from ReadingCopy for each state.
  // States, directions, answers and numbers are computed. The chain
  // markup uses data-step and .chain-step only: [data-node] and .node belong to the 3D map.
  const CHAIN = [
    {
      n: 1,
      name: 'Fed and Treasury',
      watch: 'Watched, no reading',
      story: 'Fed policy and Treasury spending move cash into banks.',
      href: BASE + 'macro/#treasury',
    },
    {
      n: 2,
      name: 'Dollar liquidity',
      gauge: 'dollar',
      story: 'Cash in banks becomes reserves; more usually eases borrowing.',
      href: BASE + 'macro/#reserves',
    },
    {
      n: 3,
      name: 'Financial conditions',
      watch: 'Watched, no reading',
      story: 'Easy credit invites risk; higher inflation-adjusted yields push back.',
      href: BASE + 'macro/#price-of-risk',
    },
    {
      n: 4,
      name: 'Stablecoin capital',
      gauge: 'stablecoin',
      story: 'Some dollars move onto blockchains as stablecoins.',
      href: BASE + 'stablecoins/#onchain',
    },
    {
      n: 5,
      name: 'Crypto markets',
      gauge: 'risk',
      story: 'Stablecoins and other money meet crypto prices.',
      href: BASE + 'macro/#market-risk',
    },
    {
      n: 6,
      name: 'Portfolio risk',
      watch: 'Not measured',
      story: 'Holdings and leverage decide what reaches a portfolio.',
      href: BASE + 'methodology/#gauges',
    },
  ];
  const GAUGES = [
    {
      id: 'dollar',
      step: 2,
      question: 'Is money getting easier?',
      term: 'Dollar liquidity',
      measures: 'Bank reserves at the Fed, weekly',
      rule: 'Both weekly and four-week changes in weekly-average Fed reserves must be positive for Improving, negative for Restrictive; mixed signs mean Neutral. Treasury cash describes the same funding system and is not an independent amount to add to reserves.',
      href: BASE + 'macro/#money',
    },
    {
      id: 'stablecoin',
      step: 4,
      question: 'Are dollars moving onchain?',
      term: 'Stablecoin capital',
      measures: 'USDT + USDC supply, not the whole market',
      rule: 'USDT + USDC circulating units at $1 face value, with exact daily comparisons. Above +0.5% over 30 days is Expanding, below −0.5% Contracting, otherwise Stable. Missing dates withhold results. Peg or redemption stress can invalidate the face-value interpretation.',
      href: BASE + 'stablecoins/#onchain',
    },
    {
      id: 'risk',
      step: 5,
      question: 'Are markets calm?',
      term: 'Market risk',
      measures: 'BTC and ETH daily prices',
      rule: 'Compute sample standard deviation of 30 daily log returns, annualized by √365. Compare with the preceding non-overlapping 30-return window. Both assets ≥1.5× means Elevated; both ≤0.75× Easing; otherwise Mixed. Bands are editorial, not optimized. This does not measure leverage or market depth.',
      href: BASE + 'macro/#market-risk',
    },
    {
      id: 'policy',
      step: null,
      question: 'Are the rules getting clearer?',
      term: 'U.S. rulebook',
      measures: 'U.S. proposals and final rules, our judgment',
      rule: 'Distinguish enacted law, final rules, proposals, interpretation and staff views. Improving means selected developments specify obligations and market-access routes; Unchanged means none moved them; Deteriorating means access narrowed or uncertainty rose. This is an editorial judgment with its confidence stated, not an exhaustive legal opinion.',
      href: BASE + 'policy/#proposals',
    },
  ];
  // The week's three headlines. Written each edition; the numbers are filled from the data so a
  // headline cannot misquote them, and the direction words follow their signs. What a sign word
  // cannot fix is guarded by a premise.
  const supplyDelta = () => m.contributions.reduce((s, a) => s + a.delta30, 0);
  // How many times wider an asset's latest 30-day swings are than the 30 days before.
  const volRatio = (p) => p.currentVol / p.previousVol;
  const swingRatio = (p) => volRatio(p).toFixed(1) + '×';
  // Wider (1), narrower (-1) or the same (0), as swingRatio prints it.
  const swingSign = (p) => sign(Number(volRatio(p).toFixed(1)) - 1);
  // The Stablecoins page's own rule: a seven-day change under 0.1% either way is broadly flat.
  const weekMove = () => (Math.abs(m.stable7) < 0.1 ? 'flat' : word('week', m.stable7, 2));
  // Reserves rose in each of the three weeks before the latest one, then fell.
  const threeUpThenDown = () => {
    const last = data.series.WRESBAL.observations.slice(-5).map((r) => r[1]);
    if (last.length < 5 || !last.every(Number.isFinite)) return false;
    const steps = last.slice(1).map((v, i) => v - last[i]);
    return steps[0] > 0 && steps[1] > 0 && steps[2] > 0 && steps[3] < 0;
  };
  // "Credit is easy, though less so each week since August": the Chicago Fed index is below zero and
  // has risen in every week since its reading of 21 August 2026, where the rise began.
  const creditEasyButTightening = () => {
    const since = data.series.NFCI.observations.filter((r) => r[0] >= '2026-08-21').map((r) => r[1]);
    return (
      since.length > 1 &&
      since.every((v, i) => Number.isFinite(v) && (!i || v > since[i - 1])) &&
      since.at(-1) < 0
    );
  };
  // The weekly reserve fall the Macro page and the overview describe: reserves and the Treasury's
  // account both fell in the week, while reserves stay higher over four weeks (dollar liquidity Neutral).
  const reservesDipWithTreasury = () =>
    m.reserveWeek < 0 && m.tgaWeek < 0 && m.reserve4w > 0 && m.states.dollar === 'Neutral';
  // ---- Figures behind the typed size and position words; the ranges are in ReadingCopy.sizes ----
  // "...its swings widened by about as much": the larger widening over the smaller, each from the ratio
  // as printed (1.9× is a widening of 0.9).
  const asMuch = () => {
    const w = m.prices.map((p) => Number(volRatio(p).toFixed(1)) - 1);
    return Math.min(...w) > 0 ? Math.max(...w) / Math.min(...w) : Infinity;
  };
  // "One calmer week": the annualized volatility of the last seven daily log returns over the latest
  // 30-day volatility. Not a number when the week is missing a day.
  const weekSwings = (p) => {
    const rows = data.market.assets.find((a) => a.symbol === p.symbol).observations.slice(-8),
      returns = rows
        .slice(1)
        .map((r, i) =>
          Date.parse(r[0]) - Date.parse(rows[i][0]) === 86400000 && r[1] > 0 && rows[i][1] > 0
            ? Math.log(r[1] / rows[i][1])
            : NaN
        );
    if (returns.length !== 7 || !returns.every(Number.isFinite)) return NaN;
    const mean = returns.reduce((s, v) => s + v, 0) / 7;
    return (
      (Math.sqrt(returns.reduce((s, v) => s + (v - mean) ** 2, 0) / 6) * Math.sqrt(365) * 100) / p.currentVol
    );
  };
  // "the decline has slowed": the daily pace of the seven-day supply change over that of the 30-day change.
  const supplyPace = () => Math.abs(m.stable7) / 7 / (Math.abs(m.stable30) / 30);
  // "gave back about a fifth" (Macro) and "about N%" (the chain): the share of the three-week rise in
  // reserves that the latest week gave back, as the chain prints it, a whole percent.
  const givenBack = () => {
    const fourWeeksAgo = MonitorMetrics.at(
      data.series.WRESBAL.observations,
      MonitorMetrics.shift(m.reserveDate, -28)
    );
    return Math.round((Math.abs(m.reserveWeek) / (m.reserve - m.reserveWeek - fourWeeksAgo)) * 100);
  };
  // "near the top of its three-year range" and "safe yields are high": where the latest real yield sits
  // between the series' low (0) and high (1), and how many years the series spans.
  const realYieldRange = () => {
    const rows = data.series.DFII10.observations.filter((r) => r[1] !== null),
      lo = Math.min(...rows.map((r) => r[1])),
      hi = Math.max(...rows.map((r) => r[1]));
    return {
      position: hi > lo ? (rows.at(-1)[1] - lo) / (hi - lo) : NaN,
      years: (Date.parse(rows.at(-1)[0]) - Date.parse(rows[0][0])) / (365.25 * 86400000),
    };
  };
  // "Three of the four ... proposals have closed for comment": how many proposals are listed, and how many
  // of them closed for comment before the edition was checked.
  const proposalsClosed = () => {
    const proposals = data.policy.filter((x) => x.status !== 'Final');
    return {
      closed: proposals.filter((x) => x.commentDeadline < data.reviewedAt).length,
      of: proposals.length,
    };
  };
  // "Prices fell, and both got jumpier.", on the overview's chain and the Macro page.
  const pricesTitle = (where) => {
    const [btc, eth] = m.prices;
    premise(
      sign(btc.change30) !== 0 &&
        sign(btc.change30) === sign(eth.change30) &&
        swingSign(btc) !== 0 &&
        swingSign(btc) === swingSign(eth),
      `${where}: "Prices fell, and both got jumpier." (BTC and ETH must move the same way over 30 days, and so must their swings)`
    );
    return `Prices ${word('were', btc.change30)}, and both got ${word('jumpier', swingSign(btc), 0)}.`;
  };
  const CHANGES = [
    {
      gauge: 'risk',
      headline: () => {
        const [btc, eth] = m.prices,
          [b, e] = pair('moved', [btc.change30, eth.change30], [size(btc.change30), size(eth.change30)]),
          swings = swingSign(btc);
        premise(
          swings === swingSign(eth),
          'Week line 1: "...and their daily swings widened" (BTC and ETH swings must move the same way)'
        );
        return `BTC ${b} in 30 days and ETH ${e}, and their daily swings ${bySign(swings, 0, 'widened', 'narrowed to', 'held at')} ${swingRatio(btc)} and ${swingRatio(eth)}.`;
      },
      href: BASE + 'macro/#market-risk',
    },
    {
      gauge: 'stablecoin',
      headline: () => {
        premise(
          weekMove() === 'flat' && sign(billions(supplyDelta())) !== 0,
          'Week line 2: "...in 30 days, though the latest week was broadly flat." (needs a 30-day move and a broadly flat week)'
        );
        return `USDT and USDC supply ${change('moved', billions(supplyDelta()), bn(Math.abs(supplyDelta())))} in 30 days, though the latest week was broadly flat.`;
      },
      href: BASE + 'stablecoins/#onchain',
    },
    {
      gauge: 'dollar',
      headline: () => {
        premise(
          sign(fredBillions(m.reserveWeek)) * sign(m.reserve4w) < 0,
          'Week line 3: "Bank reserves fell ... but are still higher than four weeks earlier." (the week and the four weeks must move in opposite directions)'
        );
        return `Bank reserves ${change('were', fredBillions(m.reserveWeek), bn(Math.abs(m.reserveWeek) * 1e6))} in the week to ${dateLabel(m.reserveDate)} but are still ${word('than', m.reserve4w)} four weeks earlier.`;
      },
      href: BASE + 'macro/#money',
    },
  ];
  const TONE = { Tailwind: 'teal', Neutral: 'muted', Headwind: 'amber' };
  let gauges = {};
  function buildGauges() {
    const p = m.prices,
      vol = (v) => v.toFixed(0) + '%',
      open = data.policy
        .filter((x) => x.commentDeadline >= data.reviewedAt)
        .map((x) => x.commentDeadline)
        .sort(),
      finals = data.policy.filter((x) => x.status === 'Final').length,
      proposed = data.policy.length - finals;
    // The number each card leads with and the line under it.
    const figure = {
      dollar: [
        '$' + (m.reserve / 1e6).toFixed(3) + 'tn',
        `${pct(m.reserveWeekPct)} in a week · ${pct(m.reserve4w)} in four`,
      ],
      stablecoin: [bn(m.supplyNow), `${pct(m.stable30, 2)} in 30 days · ${pct(m.stable7, 2)} in 7`],
      risk: [
        `BTC ${vol(p[0].currentVol)} · ETH ${vol(p[1].currentVol)}`,
        `30-day price swings, annualized · were ${vol(p[0].previousVol)} and ${vol(p[1].previousVol)}`,
      ],
      policy: [
        `${finals} final · ${proposed} proposed`,
        open.length
          ? `${open.length} open for comment · next deadline ${dateLabel(open[0])}`
          : 'No comment periods open',
      ],
    };
    // The series behind each card's trend line, and the caption that says what it spans.
    const trend = {
      dollar: [data.series.WRESBAL.observations.slice(-26), 'Bank reserves · 26 weeks'],
      stablecoin: [m.supply.slice(-90), 'USDT + USDC supply · 90 days'],
      risk: [data.market.assets[0].observations.slice(-90), 'BTC price · 90 days'],
    };
    gauges = {};
    GAUGES.forEach((g) => {
      const direction = m.directions[g.id];
      gauges[g.id] = {
        ...g,
        state: m.states[g.id],
        why: ReadingCopy.why(g.id, m.states[g.id]),
        direction,
        answer: m.answers[g.id],
        tone: TONE[direction],
        editorial: g.id === 'policy',
        figure: figure[g.id],
        trend: trend[g.id],
      };
    });
  }
  const chip = (g, { short = false } = {}) =>
    `<span class="chip ${g.tone}">${short ? '' : g.state + ' · '}${g.direction}${g.editorial ? ' · our judgment' : ''}</span>`;
  const noReading = (label) => `<span class="chip muted">${label}</span>`;
  function tallyText() {
    const t = MonitorMetrics.tally(m.directions);
    return ['Tailwind', 'Neutral', 'Headwind']
      .filter((k) => t[k])
      .map((k) => `${t[k]} ${k.toLowerCase()}${t[k] === 1 ? '' : 's'}`)
      .join(' · ');
  }
  // The full chain lives on the overview as one section: every link's text is in the list, and the
  // 3D map beside it only highlights the link being read. Other pages use a short locator.
  function chainSection() {
    const stages = stageContent();
    const steps = CHAIN.map((s, i) => {
      const g = s.gauge ? gauges[s.gauge] : null,
        t = stages[i];
      return `<li class="chain-step" data-step="${s.n}" id="chain-${s.n}" tabindex="-1">
      <span class="chain-num" aria-hidden="true">0${s.n}</span>
      <div class="step-head">
      <h3 class="chain-name">${s.name}</h3>
      ${g ? chip(g) : noReading(s.watch)}</div>
      <p class="chain-story">${s.story}</p>
      <p class="step-title">${t.title}</p>
      <p class="step-what"><strong>What happened.</strong> ${t.what}</p>
      <a class="step-link" href="${s.href}">Read the evidence<span class="sr-only"> for ${s.name.toLowerCase()}</span> →</a>
      <details class="step-more">
      <summary>Why it matters and how it could travel</summary>
      <dl class="step-detail">
      <dt>Why it matters</dt>
      <dd>${t.why}</dd>
      <dt>How it could travel</dt>
      <dd>${t.mechanism}</dd>
      <dt>Caveat</dt>
      <dd>${t.caveat}</dd>
      <dt>Method</dt>
      <dd>${t.method}${t.methodLink ? ' ' + link(...t.methodLink) : ''}</dd>
      <dt>Confidence</dt>
      <dd>${t.confidence}</dd></dl></details></li>`;
    }).join('');
    return `<section class="chain-section" id="chain" aria-labelledby="chain-title">
      <div class="section-head">
      <div><span class="eyebrow">How money can reach crypto</span>
      <h2 id="chain-title">Follow the dollar. Question each link.</h2></div>
      <p class="tally">Measured readings: ${tallyText()}</p></div>
      <p class="chain-how">Read top to bottom. This maps possible routes, not proof that money takes them. Money can stay in dollars or reach crypto another way.</p>
      <div class="chain-layout">
      <div class="chain-map">
      <div class="map-toolbar"><span class="map-legend">Illustration only · not measured money flows</span><button class="motion-control" id="motion-control" hidden>Pause motion</button></div>
      <div class="map-scene" id="map-scene" aria-hidden="true">
      <div class="nodes">${CHAIN.map((s, i) => `<span class="node" data-node="${i}"><small>0${s.n}</small><span class="node-name">${s.name}</span></span>`).join('')}</div></div></div>
      <div class="chain-steps">
      <ol class="chain" aria-label="Six links from Washington to a crypto portfolio">${steps}</ol>
      <div class="chain-rules"><a class="chain-name" href="${BASE}policy/">The rulebook</a><span class="chain-story">U.S. rules shape who can issue and trade.</span>${chip(gauges.policy, { short: true })}</div></div></div></section>`;
  }
  function locator(here = []) {
    const links = here.includes('policy')
      ? [link(BASE + 'policy/#proposals', 'The rulebook · current proposals')]
      : here.length
        ? CHAIN.filter((s) => here.includes(s.n)).map((s) => link(s.href, `0${s.n} ${s.name}`))
        : [];
    return `<div class="page-locator" aria-label="Where this page fits in the chain">
      <span class="eyebrow">Where this page fits</span>
      <div class="locator-links">${links.length ? links.join('') : '<span>Methods and definitions for every reading</span>'}</div>
      <a class="locator-all" href="${BASE}#chain">Explore the full chain →</a></div>`;
  }
  const weekStrip = () => `<section class="week-strip" aria-labelledby="week-title">
    <div class="section-head">
    <h2 id="week-title">What changed this week</h2>
    <p>Ranked by relevance</p></div>
    <ol class="week-list">
    ${CHANGES.map((c, i) => `<li class="week-line"><span class="num">0${i + 1}</span><a href="${c.href}">${c.headline()}</a>${chip(gauges[c.gauge], { short: true })}</li>`).join('')}</ol></section>`;
  // A small trend line for a reading card. It has no axis, so its caption says what it spans and
  // that it is scaled to its own range; exact values are on the linked page. Dates are spaced to
  // scale and missing values are skipped, never filled.
  let sparks = 0;
  function spark(rows) {
    const pts = rows.filter((r) => r[1] !== null),
      vals = pts.map((r) => r[1]),
      lo = Math.min(...vals),
      hi = Math.max(...vals),
      t0 = Date.parse(pts[0][0]),
      t1 = Date.parse(pts.at(-1)[0]),
      x = (d) => 2 + ((Date.parse(d) - t0) / (t1 - t0 || 1)) * 236,
      y = (v) => 50 - ((v - lo) / (hi - lo || 1)) * 44,
      line = pts.map((r) => `${x(r[0]).toFixed(1)},${y(r[1]).toFixed(1)}`).join(' '),
      id = 'spark-' + sparks++;
    return `<svg class="spark" viewBox="0 0 240 56" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="currentColor" stop-opacity=".26"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs><polygon points="2,56 ${line} 238,56" fill="url(#${id})"/><polyline points="${line}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>`;
  }
  // The rulebook has no series to draw, so its card shows one mark per item by stage.
  const pips = () =>
    `<span class="pips" aria-hidden="true">${data.policy.map((x) => `<i class="${x.status === 'Final' ? 'final' : x.commentDeadline >= data.reviewedAt ? 'open' : 'closed'}"></i>`).join('')}</span>`;
  const gaugeCards = () => `<div class="signals gauges">
    ${GAUGES.map(({ id }) => {
      const g = gauges[id];
      return `<a class="signal gauge tone-${g.tone}" id="gauge-${id}" href="${g.href}"><span class="gauge-question">${g.question}</span>
      <strong class="gauge-answer ${g.tone}">${g.answer}</strong>
      <span class="gauge-figure"><b>${g.figure[0]}</b><small>${g.figure[1]}</small></span>
      ${g.trend ? spark(g.trend[0]) + `<span class="spark-note">${g.trend[1]} · scaled to its own range</span>` : pips() + '<span class="spark-note">One mark per item · filled is final, ringed is open for comment</span>'}
      <p class="gauge-why">${g.why}</p><span class="gauge-foot"><span class="gauge-term">${g.term}</span>${chip(g)}<span class="gauge-link">Read the evidence →</span></span></a>`;
    }).join('')}</div>`;
  // Each source has its own clock. Say where each one stops, next to the headline that relies on it.
  const freshness = () => {
    const dates = [
      m.reserveDate,
      data.series.NFCI.observations.at(-1)[0],
      data.series.DFII10.observations.filter((r) => r[1] !== null).at(-1)[0],
      m.stableDate,
      m.prices[0].date,
    ].sort();
    return `<p class="freshness"><span class="freshness-label">Data through</span><span class="freshness-range">${dateLabel(dates[0])} to ${dateLabel(dates.at(-1))}, by source</span>${[
      ['Reserves', m.reserveDate],
      ['Financial conditions', data.series.NFCI.observations.at(-1)[0]],
      ['Real yield', data.series.DFII10.observations.filter((r) => r[1] !== null).at(-1)[0]],
      ['Stablecoins', m.stableDate],
      ['Prices', m.prices[0].date],
    ]
      .map(([k, d]) => `<span>${k} <b>${dateLabel(d)}</b></span>`)
      .join('')}</p>`;
  };
  const legend = () =>
    `<p class="gauge-legend"><span class="chip teal">Tailwind</span> <span class="chip muted">Neutral</span> <span class="chip amber">Headwind</span> describe the backdrop for crypto, not advice; the rulebook is our judgment. ${link(BASE + 'methodology/#gauges', 'How readings work')}</p>`;
  // Opens a question section on the sub-pages. Callers wrap it in <section class="question-block">.
  const questionHead = (g, question, h2 = '', note = '') => `<div class="question-head">
    <div><span class="eyebrow">${question}</span>
    <p class="question-answer">${g ? `<strong class="${g.tone}">${g.answer}</strong>${chip(g)}` : noReading('No reading · watched')}</p>
    ${h2 ? `<h2>${h2}</h2>` : ''}</div>
    ${note ? `<p class="question-note">${note}</p>` : ''}</div>`;
  // Written for this edition and reread before it is approved. Numbers are filled from the data and
  // direction words follow their signs; comparisons and judgments were typed for this edition's readings.
  const overviewMeaning = () => {
    const [btc, eth] = m.prices,
      [b30, e30] = pair('is', [btc.change30, eth.change30], [size(btc.change30), size(eth.change30)]);
    premise(
      m.states.risk === 'Elevated' && swingSign(btc) > 0 && swingSign(eth) > 0,
      'What it means, paragraph 1: "...both now swing about twice as much... That meets the Elevated rule." (needs wider swings for both and market risk Elevated)'
    );
    premise(
      m.states.stablecoin === 'Contracting' && weekMove() === 'flat',
      'What it means, paragraph 3: "Stablecoin supply is still contracting... The latest week was broadly flat... the decline has slowed but not reversed." (needs Contracting and a broadly flat week)'
    );
    premise(
      reservesDipWithTreasury(),
      'What it means, paragraph 4: "Dollar liquidity stays Neutral... does not explain the drop." (needs Neutral, a weekly fall in reserves and in the Treasury account, and higher reserves over four weeks)'
    );
    sized(
      'about twice',
      { BTC: volRatio(btc), ETH: volRatio(eth) },
      'What it means, paragraph 1: "...both now swing about twice as much from day to day as in the previous 30 days."'
    );
    sized(
      'steadied',
      { BTC: Math.abs(btc.change7), ETH: Math.abs(eth.change7) },
      'What it means, paragraph 2: "Prices steadied in the past week"'
    );
    sized(
      'calmer',
      { BTC: weekSwings(btc), ETH: weekSwings(eth) },
      'What it means, paragraph 2: "One calmer week does not reset a 30-day volatility window"'
    );
    sized(
      'slowed',
      { 'USDT + USDC': supplyPace() },
      'What it means, paragraph 3: "...so the decline has slowed but not reversed."'
    );
    premise(
      sign(m.stable7, 2) <= 0,
      'What it means, paragraph 3: "...so the decline has slowed but not reversed." (needs a seven-day change, to 0.01%, that is not positive)'
    );
    const { closed, of } = proposalsClosed();
    premise(
      closed === 3 && of === 4,
      `What it means, paragraph 5: "Three of the four SEC and Treasury proposals have closed for comment" (needs four proposals, three of them closed; ${closed} of ${of} closed)`
    );
    return [
      `Market risk is the reading that moved. BTC ${b30} over the month and ETH ${e30}, and both now swing about twice as much from day to day as in the previous 30 days. That meets the Elevated rule. The last edition named wider swings spreading from ether to bitcoin as the sign to grow more cautious, and that has now happened.`,
      `Prices steadied in the past week, with BTC ${pct(btc.change7)} and ETH ${pct(eth.change7)} over seven days. One calmer week does not reset a 30-day volatility window: the wide days of the past month still count in the reading.`,
      `Stablecoin supply is still contracting. USDT and USDC together ${word('were', billions(supplyDelta()))} from ${bn(m.supplyNow - supplyDelta())} to ${bn(m.supplyNow)} in 30 days. The latest week was broadly flat, with USDC ${pct(m.contributions[1].change7)} and USDT ${pct(m.contributions[0].change7)}, so the decline has slowed but not reversed.`,
      `Dollar liquidity stays Neutral, for the opposite reason to last time. Reserves are ${bySign(m.reserve4w, 1, `${size(m.reserve4w)} higher than`, `${size(m.reserve4w)} lower than`, 'level with')} four weeks earlier but ${change('were', fredBillions(m.reserveWeek), bn(Math.abs(m.reserveWeek) * 1e6))} in the week to ${dateLabel(m.reserveDate)}. The Treasury’s account at the Fed ${change('moved', fredBillions(m.tgaWeek), bn(Math.abs(m.tgaWeek) * 1e6))} in the same week, so the usual see-saw in the Fed’s weekly H.4.1 release does not explain the drop.`,
      'On policy, no item changed stage. The OCC’s stablecoin rule takes effect on 18 January 2027. Three of the four SEC and Treasury proposals have closed for comment without a final text, and the SEC custody proposal closes on 7 December.',
    ];
  };
  // Lead with the four readings as instruments, then the week's changes, then the six-link chain.
  function overview() {
    const [btc, eth] = m.prices;
    premise(
      swingSign(btc) > 0,
      'Overview headline: "Its daily swings nearly doubled." (needs wider BTC swings)'
    );
    premise(
      swingSign(eth) === swingSign(btc) && m.states.risk === 'Elevated',
      'Overview intro: "...its swings widened by about as much, which turns market risk from Mixed to Elevated." (needs ETH swings moving with BTC swings and market risk Elevated)'
    );
    premise(
      weekMove() === 'flat',
      'Overview intro: "...though the latest week was flat." (needs a broadly flat week)'
    );
    premise(
      sign(fredBillions(m.reserveWeek)) * sign(m.reserve4w) < 0,
      'Overview intro: "Bank reserves rose over four weeks but fell in the latest one, so dollar liquidity gives no clear signal." (the week and the four weeks must disagree)'
    );
    sized('nearly doubled', { BTC: volRatio(btc) }, 'Overview headline: "Its daily swings nearly doubled."');
    sized(
      'about as much',
      { 'ETH against BTC': asMuch() },
      'Overview intro: "ETH ... and its swings widened by about as much"'
    );
    return `${top('Overview')}
      ${lead(`BTC ${change('moved', btc.change30, size(btc.change30))} in a month.<br><em>Its daily swings nearly doubled.</em>`, `ETH ${change('moved', eth.change30, size(eth.change30))} and its swings ${word('swings', swingSign(eth), 0)} by about as much, which turns market risk from Mixed to Elevated.<span class="intro-more"> USDT and USDC supply is still ${word('than', m.stable30, 2)} a month ago, though the latest week was flat. Bank reserves ${word('were', m.reserve4w)} over four weeks but ${word('were', fredBillions(m.reserveWeek))} in the latest one, so dollar liquidity gives no clear signal.</span>`)}
      ${freshness()}
      <section class="gauges-section" aria-labelledby="gauges-title">
      <div class="section-head">
      <h2 id="gauges-title">Four questions, answered</h2>
      <p class="tally">Measured readings: ${tallyText()}</p></div>
      ${gaugeCards()}
      ${legend()}</section>
      ${weekStrip()}
      ${meaning(overviewMeaning())}
      ${chainSection()}
      ${triggers('BTC and ETH swings fall back toward their previous levels while prices hold, and USDT and USDC supply turns up over seven days at both issuers.', 'Prices fall further while swings stay at least 1.5 times their previous level, or redemptions pick up again at both issuers after this week’s pause.')}
      ${limitations()}`;
  }
  // The detail under each of the six links. Keep each stage to what is unique to it; point to the
  // sub-pages for evidence and method instead of restating them.
  function stageContent() {
    const p = m.prices,
      nfci = data.series.NFCI.observations.at(-1)[1],
      yl = data.series.DFII10.observations.filter((r) => r[1] !== null).at(-1)[1],
      gaveBack = givenBack(),
      realYield = realYieldRange(),
      [usdt, usdc] = m.contributions,
      [usdt30, usdc30] = pair(
        'moved',
        [billions(usdt.delta30), billions(usdc.delta30)],
        [bn(Math.abs(usdt.delta30)), bn(Math.abs(usdc.delta30))]
      );
    premise(
      m.reserveWeek < 0 && m.tgaWeek < 0,
      'Chain link 1: "The Treasury’s account and bank reserves fell together... this week they did not... which of them drew reserves down." (needs both to have fallen in the week)'
    );
    premise(
      threeUpThenDown(),
      'Chain link 2: "Three better weeks, then a dip." and "Reserves rose for three straight weeks before this decline" (needs three weekly rises in reserves, then a fall)'
    );
    premise(
      creditEasyButTightening(),
      'Chain link 3: "Credit is still easy, though less so each week since August." (needs the Chicago Fed index below zero and higher every week since 21 August)'
    );
    sized(
      'near the top of its range',
      { 'the real yield': realYield.position },
      'Chain link 3: "The 10-year real yield ... is near the top of its three-year range."'
    );
    sized(
      'three-year',
      { 'the real-yield series': realYield.years },
      'Chain link 3: "...near the top of its three-year range."'
    );
    premise(
      sign(billions(usdt.delta30)) !== 0 &&
        sign(billions(usdt.delta30)) === sign(billions(usdc.delta30)) &&
        sign(billions(supplyDelta())) < 0,
      'Chain link 4: "Supply of both tokens fell over the month." and "whatever the reason holders cashed out" (needs USDT and USDC to move the same way, and supply to fall)'
    );
    premise(
      m.states.risk === 'Elevated',
      'Chain link 5: "Both assets now swing at least 1.5 times as much... which meets the Elevated rule." (needs market risk Elevated)'
    );
    premise(
      sign(p[0].change30) === sign(p[1].change30) &&
        swingSign(p[0]) === swingSign(p[1]) &&
        m.states.dollar === 'Neutral',
      'Chain link 6: "...crypto prices fell while their swings widened. Reserves are higher over four weeks but gave no clear signal." (BTC and ETH must move the same way, as must their swings, and dollar liquidity must be Neutral)'
    );
    return [
      {
        title: `The Treasury’s account and bank reserves ${word('were', fredBillions(m.reserveWeek))} together.`,
        confidence: 'Moderate',
        what: `The Treasury General Account, the government’s checking account at the Fed, ${change('moved', fredBillions(m.tgaWeek), bn(Math.abs(m.tgaWeek) * 1e6))} in the week to ${dateLabel(m.reserveDate)}, to ${bn(m.tga * 1e6)}. Bank reserves ${change('were', fredBillions(m.reserveWeek), bn(Math.abs(m.reserveWeek) * 1e6))} over the same week.`,
        why: 'When the Treasury pays out more than it takes in, the cash lands in bank accounts and reserves rise. The two lines usually move against each other, and this week they did not.',
        mechanism:
          'Treasury spending moves money out of its Fed account and into commercial banks, which adds to reserves. Tax receipts and new borrowing do the reverse.',
        caveat:
          'Other items on the Fed’s balance sheet also move reserves. One week of weekly averages cannot show which of them drew reserves down.',
        method:
          'Compares WTREGEN and WRESBAL on the same weekly-average dates. They are two sides of one ledger, so the moves are not separate injections to add together.',
      },
      {
        title: 'Three better weeks, then a dip.',
        confidence: 'Moderate',
        what: `Bank reserves, the cash banks hold at the Fed, stood at $${(m.reserve / 1e6).toFixed(3)}tn, ${pct(m.reserve4w)} over four weeks.`,
        why: `Reserves rose for three straight weeks before this decline, and the decline gave back about ${gaveBack}% of that rise.`,
        mechanism: 'Easier funding can support risk-taking, as long as lenders want to take the risk.',
        caveat:
          'A bigger total does not mean every bank can borrow more cheaply, or that crypto receives new money.',
        method: 'The Improving, Neutral and Restrictive rule is set out on the Methodology page.',
        methodLink: [BASE + 'methodology/#gauges', 'How readings work'],
      },
      {
        title: 'Credit is still easy, though less so each week since August.',
        confidence: 'Moderate',
        what: `The Chicago Fed’s financial conditions index is ${nfci.toFixed(3)}; below zero means looser than average, and it has risen every week since late August. The 10-year real yield, what Treasuries pay after inflation, is ${yl.toFixed(2)}%, near the top of its three-year range.`,
        why: `Loose credit helps risk assets and a ${yl.toFixed(2)}% real yield competes with them, so this link pulls both ways.`,
        mechanism:
          'Cheap credit can fund risk. A higher safe return raises the bar for assets such as bitcoin that pay no interest.',
        caveat: 'The index partly reflects asset prices itself, so moving with crypto is not proof of cause.',
        method:
          'Reads the index level against zero separately from its direction. A real yield is an opportunity-cost signal, not a valuation formula.',
      },
      {
        title: `Supply of both tokens ${word('tokens', billions(usdt.delta30))} over the month. The latest week was ${weekMove()}.`,
        confidence: 'Moderate',
        what: `USDT and USDC, the two largest dollar stablecoins, stood at ${bn(m.supplyNow)} in circulation, ${pct(m.stable30, 2)} over 30 days. USDT ${usdt30} and USDC ${usdc30}.`,
        why: 'Stablecoins are how dollars move and settle on blockchains. Fewer of them means less of that capacity, whatever the reason holders cashed out.',
        mechanism:
          'A falling supply means more tokens were redeemed than issued. Those dollars may leave crypto or return another way, such as ETFs or exchange deposits.',
        caveat:
          'These two tokens are not the whole stablecoin market, and supply is not money spent on crypto.',
        method:
          'Adds circulating units on the same daily dates. Token prices and chain-by-chain totals are left out to avoid double counting.',
      },
      {
        title: pricesTitle('Chain link 5'),
        confidence: 'Moderate',
        what: `Volatility, how much the price swings, moved from ${p[0].previousVol.toFixed(0)}% to ${p[0].currentVol.toFixed(0)}% for BTC and from ${p[1].previousVol.toFixed(0)}% to ${p[1].currentVol.toFixed(0)}% for ETH. Both compare the latest 30 days with the 30 before, on an annual scale.`,
        why: 'Both assets now swing at least 1.5 times as much as in the previous 30 days, which meets the Elevated rule.',
        mechanism:
          'Falling prices with wider swings can pressure leveraged positions, but prices alone cannot show their size.',
        caveat:
          'Prices alone cannot show how much borrowed money or market depth there is. See Limitations below.',
        method: 'The Elevated, Mixed and Easing thresholds are set out on the Methodology page.',
        methodLink: [BASE + 'methodology/#gauges', 'How readings work'],
      },
      {
        title: 'The backdrop got worse. A portfolio is a separate question.',
        confidence: 'Low',
        what: `Stablecoin supply ${word('supply', m.stable30, 2)}, and crypto prices ${word('were', p[0].change30)} while their swings ${word('swings', swingSign(p[0]), 0)}. Reserves are ${word('level', m.reserve4w)} over four weeks but gave no clear signal. What that does to any one portfolio depends on things this site cannot see.`,
        why: 'The backdrop and a portfolio’s ability to absorb losses are separate questions.',
        mechanism:
          'Swings, liquidity, leverage and what is held together decide losses and the cost of getting out.',
        caveat:
          'Holdings, leverage, cash needs and mandate are unknown here. Nothing on this site is a sizing instruction.',
        method:
          'Do not turn a direction label into an allocation. Check instrument-specific liquidity, counterparties and risk capacity.',
      },
    ];
  }
  function chart(
    rows,
    {
      divisor = 1,
      digits = 1,
      color = '#85c6b7',
      zero = false,
      label = 'Source observations',
      prefix = '',
      suffix = '',
      precision = digits,
    } = {}
  ) {
    const valid = rows.filter((r) => r[1] !== null),
      vals = valid.map((r) => r[1] / divisor);
    let lo = zero ? Math.min(0, ...vals) : Math.min(...vals),
      hi = zero ? Math.max(0, ...vals) : Math.max(...vals),
      pad = (hi - lo) * 0.12 || 0.01;
    lo -= pad;
    hi += pad;
    const start = Date.parse(rows[0][0]),
      end = Date.parse(rows.at(-1)[0]),
      x = (d) => 58 + ((Date.parse(d) - start) / (end - start || 1)) * 430,
      y = (v) => 176 - ((v / divisor - lo) / (hi - lo)) * 145;
    let segments = [],
      seg = [];
    rows.forEach(([d, v]) => {
      if (v === null) {
        if (seg.length) segments.push(seg);
        seg = [];
      } else seg.push(`${x(d).toFixed(2)},${y(v).toFixed(2)}`);
    });
    if (seg.length) segments.push(seg);
    const years = [];
    for (let yr = new Date(start).getUTCFullYear() + 1; yr <= new Date(end).getUTCFullYear(); yr++) {
      const d = yr + '-01-01',
        px = x(d);
      if (px > 58 && px < 488) years.push([d, px]);
    }
    const format = (v) =>
        prefix +
        (v / divisor).toLocaleString('en-US', {
          minimumFractionDigits: precision,
          maximumFractionDigits: precision,
        }) +
        suffix,
      id = charts.push({ rows: valid, x, y, format }) - 1,
      [lastDate, lastValue] = valid.at(-1),
      lx = x(lastDate),
      ly = y(lastValue),
      labelY = ly < 52 ? ly + 22 : ly - 12;
    return `<svg class="chart" data-chart="${id}" viewBox="0 0 530 217" role="img" aria-label="${esc(label)}. ${valid.length} observations, ${rows[0][0]} through ${rows.at(-1)[0]}. Exact values in the evidence table.">${[lo, (lo + hi) / 2, hi].map((v) => `<line x1="58" y1="${y(v * divisor)}" x2="488" y2="${y(v * divisor)}" stroke="#2a3847"/><text class="tick-y" x="46" y="${y(v * divisor) + 4}" text-anchor="end">${v.toFixed(digits)}</text>`).join('')}
      ${years.map(([d, px]) => `<line x1="${px.toFixed(1)}" x2="${px.toFixed(1)}" y1="31" y2="176" stroke="#2a3847" stroke-dasharray="2 4"/><text class="tick-year" x="${px.toFixed(1)}" y="204" text-anchor="middle">${d.slice(0, 4)}</text>`).join('')}${zero ? `<line x1="58" x2="488" y1="${y(0)}" y2="${y(0)}" stroke="#748594" stroke-dasharray="4 4"/><text x="488" y="${y(0) - 8}" text-anchor="end">Historical average</text>` : ''}
      ${segments.map((p) => `<polyline points="${p.join(' ')}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linejoin="round"/>`).join('')}<circle cx="${lx}" cy="${ly}" r="4" fill="${color}"/><text class="tick-last" x="${lx - 6}" y="${labelY}" text-anchor="end">${format(lastValue)}</text><text class="tick-end" x="58" y="204">${dateFull(rows[0][0])}</text><text class="tick-end" x="488" y="204" text-anchor="end">${dateFull(rows.at(-1)[0])}</text><g class="hover" style="display:none"><line y1="31" y2="176" stroke="#748594"/><circle r="4.5" fill="none" stroke="${color}" stroke-width="2"/><rect rx="3" height="22" fill="#0c131c" stroke="#354a5c"/><text y="45"></text></g></svg>`;
  }
  // A chart with range buttons. The full series is kept so a shorter window is just a slice of it,
  // redrawn with its own axis. A range is offered only when it is shorter than the series and holds
  // at least eight observations, so weekly series get no one-month view.
  const RANGES = [
    ['1M', 31],
    ['3M', 92],
    ['1Y', 366],
  ];
  const chartSources = [];
  function rangedChart(rows, opts) {
    const span = (Date.parse(rows.at(-1)[0]) - Date.parse(rows[0][0])) / 86400000,
      perDay = rows.length / span,
      options = RANGES.filter(([, days]) => days < span - 10 && days * perDay >= 8),
      key = chartSources.push({ rows, opts }) - 1,
      button = (label, days, pressed) =>
        `<button type="button" data-days="${days}" aria-pressed="${pressed}">${label}</button>`;
    return `<div class="chart-wrap" data-source="${key}">${
      options.length
        ? `<div class="range" role="group" aria-label="Chart range">${options.map(([l, d]) => button(l, d, false)).join('')}${button(Math.max(1, Math.round(span / 365)) + 'Y', 0, true)}</div>`
        : ''
    }${chart(rows, opts)}</div>`;
  }
  function setRange(btn) {
    const wrap = btn.closest('.chart-wrap'),
      src = chartSources[Number(wrap.dataset.source)],
      days = Number(btn.dataset.days),
      from = days ? MonitorMetrics.shift(src.rows.at(-1)[0], -days) : '',
      rows = days ? src.rows.filter((r) => r[0] >= from) : src.rows;
    wrap.querySelector('svg.chart').outerHTML = chart(rows, src.opts);
    bindChart(wrap.querySelector('svg.chart'));
    wrap.querySelectorAll('.range button').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
  }
  // Chart text is sized in viewBox units, so it shrinks with the chart. Keep axis labels at least
  // 11px and the readout at least 10.5px on screen, then hide any year label that collides with
  // the start or end date or with another year.
  function fitChart(svg) {
    const width = svg.getBoundingClientRect().width;
    if (!width) return;
    const scale = width / 530;
    svg.style.setProperty('--tick', Math.max(12, 11 / scale).toFixed(2) + 'px');
    svg.style.setProperty('--readout', Math.max(11, 10.5 / scale).toFixed(2) + 'px');
    const taken = [...svg.querySelectorAll('.tick-end')].map((t) => t.getBBox());
    svg.querySelectorAll('.tick-year').forEach((t) => {
      t.style.visibility = '';
      const b = t.getBBox(),
        clash = taken.some((e) => b.x < e.x + e.width + 8 && e.x < b.x + b.width + 8);
      t.style.visibility = clash ? 'hidden' : '';
      if (!clash) taken.push(b);
    });
  }
  let dismissBound = false,
    fit = null;
  function bindCharts() {
    if (!dismissBound) {
      dismissBound = true;
      // Lifting a finger fires pointerleave, so a touch readout stays until the next tap elsewhere.
      document.addEventListener('pointerdown', (e) => {
        document.querySelectorAll('svg[data-chart] .hover').forEach((g) => {
          if (!g.ownerSVGElement.contains(e.target)) g.style.display = 'none';
        });
      });
      document.addEventListener('click', (e) => {
        const btn = e.target.closest('.range button');
        if (btn && btn.getAttribute('aria-pressed') !== 'true') setRange(btn);
      });
      fit = new ResizeObserver((entries) => entries.forEach((entry) => fitChart(entry.target)));
    }
    document.querySelectorAll('svg[data-chart]').forEach(bindChart);
  }
  function bindChart(svg) {
    fitChart(svg);
    fit.observe(svg);
    const c = charts[Number(svg.dataset.chart)],
      g = svg.querySelector('.hover'),
      [line, dot, box, text] = ['line', 'circle', 'rect', 'text'].map((t) => g.querySelector(t));
    const show = (e) => {
      const r = svg.getBoundingClientRect(),
        px = ((e.clientX - r.left) / r.width) * 530;
      let best = c.rows[0],
        gap = Infinity;
      for (const row of c.rows) {
        const d = Math.abs(c.x(row[0]) - px);
        if (d < gap) {
          gap = d;
          best = row;
        }
      }
      const cx = c.x(best[0]),
        cy = c.y(best[1]);
      g.style.display = 'block';
      line.setAttribute('x1', cx);
      line.setAttribute('x2', cx);
      dot.setAttribute('cx', cx);
      dot.setAttribute('cy', cy);
      text.textContent = `${dateFull(best[0])} · ${c.format(best[1])}`;
      const size = parseFloat(getComputedStyle(text).fontSize) || 11,
        w = text.getComputedTextLength() + size * 1.4,
        h = size * 2;
      let left = cx + 10 + w > 488 ? cx - 10 - w : cx + 10;
      left = Math.max(0, Math.min(left, 530 - w));
      box.setAttribute('x', left);
      box.setAttribute('y', 30);
      box.setAttribute('width', w);
      box.setAttribute('height', h);
      text.setAttribute('x', left + size * 0.7);
      text.setAttribute('y', 30 + h / 2 + size * 0.36);
    };
    svg.addEventListener('pointermove', show);
    svg.addEventListener('pointerdown', show);
    svg.addEventListener('pointerleave', (e) => {
      if (e.pointerType !== 'touch') g.style.display = 'none';
    });
  }
  function table(rows, unit) {
    return `<div class="table-wrap evidence-table">
      <table><caption>${unit} · Source observations</caption>
      <thead>
      <tr><th scope="col">Date</th><th scope="col">Value</th></tr></thead>
      <tbody>${rows
        .slice()
        .reverse()
        .map(
          (r) =>
            `<tr><td>${r[0]}</td><td>${r[1] === null ? 'Not reported' : r[1].toLocaleString('en-US', { maximumFractionDigits: 3 })}</td></tr>`
        )
        .join('')}</tbody></table></div>`;
  }
  function macroCard(id, anchor, question, answer, why, value, comparison, method, opts) {
    const s = data.series[id];
    return `<article class="chart-card" id="${anchor}"><span class="chart-question">${question}</span>
      <h3>${answer}</h3>
      <p class="why">${why}</p>
      <div class="metric"><strong>${value}</strong><span>${comparison}</span></div>
      ${rangedChart(s.observations, { ...opts, label: s.label })}
      <p class="axis-note">${s.unit === 'Millions of USD' ? 'Axis in ' + (opts.divisor === 1e6 ? '$tn' : '$bn') : s.unit}${opts.zero ? ' · Zero = historical average' : ' · Vertical axis does not start at zero'}</p>
      <p class="source-line">${link(s.url, s.source)}<br>Observed ${dateFull(s.observations.at(-1)[0])}${s.releasedAt ? ' · Released ' + dateFull(s.releasedAt) : ''}</p>
      ${detail('View evidence table', table(s.observations, s.unit) + `<p>${link(s.downloadUrl, 'Download source series')}</p>`)}
      ${detail(
        'Methodology',
        `<p>${method}</p>
        <p>Dates are spaced to scale. Missing source values remain gaps. The retrieved history begins in ${monthYear(s.observations[0][0])}; it does not by itself represent a full economic cycle.</p>`
      )}</article>`;
  }
  function risk() {
    const n = data.market.assets[0].observations.length,
      [btc, eth] = m.prices,
      [b30, e30] = pair('is', [btc.change30, eth.change30], [size(btc.change30), size(eth.change30)]);
    premise(
      m.states.risk === 'Elevated',
      'Macro, market risk intro: "Both assets’ daily swings are at least 1.5 times as wide... which meets the Elevated threshold." (needs market risk Elevated)'
    );
    return `<section id="market-risk" class="risk-anchor question-block">
      ${questionHead(gauges.risk, 'Are markets calm?', pricesTitle('Macro, market risk heading'), `BTC and ETH · ${n} daily prices`)}
      <p class="section-intro">BTC ${b30} over 30 days and ETH ${e30}. Both assets’ daily swings are at least 1.5 times as wide as in the previous 30 days, which meets the Elevated threshold. Prices alone cannot show borrowing or market depth.</p>
      <div class="risk-comparison">
      ${m.prices
        .map(
          (p) => `<article>
        <div class="risk-title">
        <h3>${p.symbol}</h3><span>${pct(p.change30)} over 30 days</span></div>
        <p class="risk-lead">Volatility: how much the price swings, on an annual scale</p>
        <div class="vol-comparison"><span>${p.previousVol.toFixed(0)}%<small>Previous 30 days</small></span><span aria-hidden="true">→</span><strong>${p.currentVol.toFixed(0)}%<small>Latest 30 days</small></strong></div>
        <p class="risk-context">${Math.abs(p.drawdown) < 0.05 ? 'At its highest daily price of the last ' + n + ' days.' : Math.abs(p.drawdown).toFixed(1) + '% below its highest daily price of the last ' + n + ' days.'}</p></article>`
        )
        .join('')}</div>
      <p class="source-line">
      ${data.market.assets.map((a) => link(a.url, 'CoinGecko · ' + a.symbol)).join(' · ')}<br>Through ${dateFull(m.prices[0].date)}, 00:00 UTC · Intraday tail excluded</p>
      ${detail(
        'View evidence table',
        `<div class="table-wrap">
        <table>
        <thead>
        <tr><th>Asset</th><th>USD price</th><th>7 days</th><th>30 days</th><th>30-day volatility</th></tr></thead>
        <tbody>
        ${m.prices.map((p) => `<tr><th scope="row">${p.symbol}</th><td>$${p.value.toLocaleString('en-US', { maximumFractionDigits: 2 })}</td><td>${pct(p.change7)}</td><td>${pct(p.change30)}</td><td>${p.currentVol.toFixed(2)}%</td></tr>`).join('')}</tbody></table></div>
        <p>${link(BASE + 'data.json', 'Complete daily observation record')}</p>`
      )}
      ${detail('Methodology', '<p>Use sample standard deviation of 30 daily log returns, annualized by √365. Compare with the preceding non-overlapping 30-return window. Elevated means both assets’ volatility is at least 1.5× its preceding level; Easing means both are at most 0.75×; otherwise Mixed. These are editorial comparison bands, not optimized trading thresholds.</p><p>Volatility includes upward moves and is not a loss probability. Drawdown here is from the highest daily observation in this sample, not an all-time high. Leverage, liquidations, order-book depth and counterparty risk remain unverified.</p>')}</section>`;
  }
  function macro() {
    const spans = Object.values(data.series).map((s) => s.observations),
      firstDate = spans.map((o) => o[0][0]).sort()[0],
      lastDate = spans
        .map((o) => o.at(-1)[0])
        .sort()
        .at(-1),
      range = `${monthYear(firstDate)}–${monthYear(lastDate)}`;
    const nfci = data.series.NFCI.observations.at(-1)[1],
      ys = data.series.DFII10.observations.filter((r) => r[1] !== null),
      yl = ys.at(-1)[1],
      move = yl - ys[0][1];
    premise(
      m.reserveWeek < 0 && m.tgaWeek < 0,
      'Macro, money heading and Treasury cash chart: "Reserves and the Treasury’s account fell together." and "this week reserves fell too" (needs both to have fallen in the week)'
    );
    premise(
      threeUpThenDown() && m.reserve4w > 0,
      'Macro, bank reserves chart: "Down after three weekly gains. The drop gave back about a fifth of the three-week rise, so reserves are still above..." (needs three weekly rises, then a fall, and higher reserves over four weeks)'
    );
    premise(
      creditEasyButTightening(),
      'Macro, price-of-risk heading, financial conditions chart and What it means paragraph 2: "Credit is easy but tightening" (needs the Chicago Fed index below zero and higher every week since 21 August)'
    );
    premise(
      reservesDipWithTreasury() && creditEasyButTightening(),
      'Macro, What it means paragraph 1 and What would change our view: "Reserves fell ... even though the Treasury ran down its account, but they are still higher... stays Neutral" (needs Neutral, a weekly fall in reserves and in the Treasury account, and higher reserves over four weeks)'
    );
    sized(
      'about a fifth',
      { reserves: givenBack() },
      'Macro, bank reserves chart: "The drop gave back about a fifth of the three-week rise"'
    );
    const realYield = realYieldRange();
    sized(
      'high',
      { 'the real yield': realYield.position },
      'Macro, price-of-risk heading: "Credit is easy but tightening, and safe yields are high."'
    );
    sized(
      'near the top of its range',
      { 'the real yield': realYield.position },
      'Macro, real-yield chart and What it means paragraph 2: "Real yields sit near the top of a three-year range." and "...the 10-year real yield is near the top of its three-year range."'
    );
    sized(
      'three-year',
      { 'the real-yield series': realYield.years },
      'Macro, real-yield chart and What it means paragraph 2: "...a three-year range" and "...its three-year range"'
    );
    return `${top('Macro')}
      ${lead(`Reserves ${change('were', fredBillions(m.reserveWeek), bn(Math.abs(m.reserveWeek) * 1e6))} in a week.<br><em>They are still ${bySign(m.reserve4w, 1, `${size(m.reserve4w)} above`, `${size(m.reserve4w)} below`, 'level with')} four weeks ago.</em>`, 'Four links of the chain live on this page: government cash, bank reserves, credit conditions and crypto price swings. Each section answers one question, and the exact values sit under every chart.')}
      ${locator([1, 2, 3, 5])}
      <section class="question-block" id="money">
      ${questionHead(gauges.dollar, 'Is money getting easier?', `Reserves and the Treasury’s account ${word('were', fredBillions(m.reserveWeek))} together.`, `Two charts · ${range}`)}
      <div class="chart-grid">
      ${macroCard('WRESBAL', 'reserves', 'Bank reserves: the cash banks hold at the Fed', 'Down after three weekly gains.', `The drop gave back about a fifth of the three-week rise, so reserves are still ${word('above', m.reserve4w)} their level four weeks ago.`, '$' + (m.reserve / 1e6).toFixed(3) + 'tn', `${signedBn(m.reserveWeek * 1e6)} (${pct(m.reserveWeekPct)}) in one week`, 'Use weekly-average balances consistently. Reserves are one bank-liquidity proxy; private credit, offshore dollars and reserve distribution also matter.', { divisor: 1e6, digits: 2, prefix: '$', suffix: 'tn', precision: 3 })}
      ${macroCard('WTREGEN', 'treasury', 'Treasury cash: the government’s account at the Fed', bySign(fredBillions(m.tgaWeek), 1, 'The Treasury built up its account.', 'The Treasury ran down its account.', 'The Treasury’s account held level.'), 'Cash leaving the Treasury’s account usually shows up in bank reserves, but this week reserves fell too. The two series cannot prove the whole link.', bn(m.tga * 1e6), `${signedBn(m.tgaWeek * 1e6)} (${pct(m.tgaWeekPct)}) in one week`, 'WTREGEN measures the Treasury General Account at the Fed as a weekly average. Compare with reserve balances on the same dates. The two moves are not independent injections; this is a potential channel, not complete attribution.', { divisor: 1e3, digits: 0, color: '#94b9e5', prefix: '$', suffix: 'bn', precision: 1 })}</div></section>
      <section class="question-block" id="price-of-risk">
      ${questionHead(null, 'Is risk still cheap to take?', 'Credit is easy but tightening, and safe yields are high.', `Two charts · ${range}`)}
      <div class="chart-grid">
      ${macroCard('NFCI', 'conditions', 'Financial conditions index, from the Chicago Fed', 'Looser than average, and less so each week since August.', 'Below zero means borrowing is easier than usual across U.S. markets, though not equally everywhere. The index has risen every week since late August.', nfci.toFixed(3), 'Below zero = looser than average', 'Distinguish the index level from its direction of change. The NFCI combines broad U.S. financial indicators, partly reflects market prices and can be revised.', { digits: 2, zero: true, precision: 3 })}
      ${macroCard('DFII10', 'real-yields', '10-year real yield: what Treasuries pay after inflation', 'Real yields sit near the top of a three-year range.', 'A higher safe return makes assets that pay no interest, such as bitcoin, less attractive to hold.', yl.toFixed(2) + '%', `${bySign(move, 2, `Up ${Math.abs(move).toFixed(2)} percentage points`, `Down ${Math.abs(move).toFixed(2)} percentage points`, 'Unchanged')} since ${dateFull(ys[0][0])}`, 'A basis point is 0.01 percentage points. The 10-year inflation-indexed constant-maturity yield is an opportunity-cost indicator. No causal coefficient or price forecast is inferred.', { digits: 2, color: '#d6b887', suffix: '%' })}</div></section>
      ${risk()}
      ${closing([`The weekly reserve number looks worse than it is. Reserves ${word('were', fredBillions(m.reserveWeek))} in the week to ${dateLabel(m.reserveDate)} even though the Treasury ran down its account, but they are still ${word('than', m.reserve4w)} four weeks earlier, which is why the reading stays Neutral rather than Restrictive.`, 'Credit conditions remain looser than their long-run average, although the Chicago Fed index has tightened every week since late August, and the 10-year real yield is near the top of its three-year range. None of that is a crypto signal by itself. These series describe separate channels, and nothing here establishes that they move crypto prices.'], 'Reserves resume rising, so the week and the month agree, and the real yield comes off the top of its range.', 'Reserves keep falling until they are lower over four weeks as well, or the Chicago Fed index keeps tightening toward zero.')}`;
  }
  function stablecoins() {
    const delta = m.contributions.reduce((s, a) => s + a.delta30, 0),
      g = gauges.stablecoin,
      week = { flat: 'Broadly flat', up: 'Up', down: 'Down' }[weekMove()],
      [usdt, usdc] = m.contributions,
      w30 = word('week', m.stable30, 2),
      w90 = word('week', m.stable90),
      moved30 = word('moved', m.stable30, 2),
      moved90 = word('moved', m.stable90);
    premise(
      sign(billions(usdt.delta30)) !== 0 && sign(billions(usdt.delta30)) === sign(billions(usdc.delta30)),
      'Stablecoins, What it means paragraph 1: "Over 30 days it fell at both issuers, USDT by ... and USDC by ..." (needs USDT and USDC to move the same way)'
    );
    premise(
      m.stable30 < 0 && weekMove() === 'flat' && sign(m.stable7, 2) <= 0,
      'Stablecoins, What it means paragraph 2: "...which is a pause, not yet a floor... The first sign of a floor would be a positive seven-day change" (needs a 30-day fall, a broadly flat week and a seven-day change that is not positive)'
    );
    premise(
      m.states.stablecoin === 'Contracting' &&
        sign(m.stable7, 2) <= 0 &&
        usdt.delta30 < 0 &&
        usdc.delta30 < 0,
      'Stablecoins, What would change our view: "The seven-day change turns positive... Supply keeps falling at both issuers" (needs Contracting, a seven-day change that is not positive and a 30-day fall at both issuers)'
    );
    return `${top('Stablecoins')}
      ${lead(`${bySign(billions(delta), 1, `${bn(Math.abs(delta))} entered USDT and USDC in 30 days.`, `${bn(Math.abs(delta))} left USDT and USDC in 30 days.`, 'USDT and USDC supply was flat over 30 days.')}<br><em>The latest week was ${weekMove()}.</em>`, 'Stablecoins are crypto tokens built to hold $1. This page follows the two largest, Tether’s USDT and Circle’s USDC, to see whether dollars are moving onto blockchains and how each token’s supply changed.')}
      ${locator([4])}
      <div class="scope-note"><span>Scope</span> USDT + USDC at $1 face value · Core settlement dollars, not total stablecoin liquidity</div>
      <section class="question-block" id="onchain">
      ${questionHead(g, 'Are dollars moving onchain?', '', `USDT + USDC · daily · ${dateFull(m.supply[0][0])} to ${dateFull(m.stableDate)}`)}
      <div class="stable-layout">
      <article class="chart-card" id="supply"><span class="chart-question">USDT + USDC in circulation, counted at $1 each</span>
      <h3>${w30[0].toUpperCase() + w30.slice(1)} over 30 ${w30 === w90 ? 'and 90 days' : `days, ${w90} over 90 days`}, ${weekMove()} over the week.</h3>
      <p class="why">Fewer tokens in circulation means fewer dollars available to use onchain. It does not show that anyone sold crypto.</p>
      <div class="metric"><strong>${bn(m.supplyNow)}</strong><span>${signedBn(delta)} over 30 days</span></div>
      ${rangedChart(m.supply, { divisor: 1e9, digits: 0, prefix: '$', suffix: 'bn', precision: 1, label: 'Combined USDT and USDC circulating supply' })}
      <p class="axis-note">Axis in $bn at face value · Vertical axis does not start at zero</p>
      <div class="horizon-row">
      <div><span>7 days</span><strong>${pct(m.stable7, 2)}</strong><small>${week}</small></div>
      <div><span>30 days</span><strong class="${g.tone}">${pct(m.stable30, 2)}</strong><small>${m.stableState}</small></div>
      <div><span>90 days</span><strong>${pct(m.stable90)}</strong><small>${bySign(m.stable90, 1, 'Above its level 90 days earlier', 'Below its level 90 days earlier', 'Unchanged from 90 days earlier')}</small></div></div>
      <p class="source-line">${link(data.stablecoins.url, 'DefiLlama · Circulating supply')}<br>Observed ${dateFull(m.stableDate)}, 00:00 UTC</p>
      ${detail(
        'View evidence table',
        table(m.supply, 'USDT + USDC units at $1') +
          `<p>
        ${data.stablecoins.assets.map((a) => link(a.url, a.symbol + ' source history')).join(' · ')}</p>`
      )}
      ${detail('Methodology', '<p>Sum totalCirculating.peggedUSD for USDT and USDC on matching daily timestamps. Compare exact dates 7, 30 and 90 days earlier. No price adjustment, averaged percentage change, backward reconstruction or chain-level summation is used. Missing required dates withhold the result.</p><p>The 30-day change sets the state: above +0.5% Expanding, below −0.5% Contracting, otherwise Stable. The band is an editorial convention, not a forecast model.</p>')}</article>
      <aside class="callout"><span class="eyebrow">How each token changed</span>
      <h3>${ReadingCopy.contributionHeadline(m.contributions, signedBn)}</h3>
      <p>Issuer changes may offset each other. Combined supply shows potential onchain dollar capacity, not where those dollars are used.</p>
      <div class="contributions">
      ${m.contributions.map((a) => `<div><span>${a.symbol}</span><strong>${signedBn(a.delta30)}</strong><small>30-day supply change</small></div>`).join('')}</div>
      <p class="source-line">Matched daily histories · ${dateLabel(MonitorMetrics.shift(m.stableDate, -30))}–${dateLabel(m.stableDate)}</p>
      ${detail('Why this universe?', '<p>A fixed USDT + USDC universe avoids treating every USD-tagged product as equivalent cash. Wider aggregates can include synthetic dollars and tokenized yield products. This proxy excludes those and smaller issuers, so it must not be described as the entire stablecoin market.</p>')}
      ${detail(
        'What supply cannot tell us',
        `<p>Issuance may serve payments, savings, collateral or trading. Supply counts tokens; it does not assess issuers’ reserves or redemption terms, or show cash entering risk assets. Material peg or redemption stress would invalidate the face-value liquidity interpretation.</p>
        <p>Issuer transparency pages: ${link('https://tether.to/en/transparency/', 'Tether')} · ${link('https://www.circle.com/transparency', 'Circle')}</p>`
      )}</aside></div></section>
      ${closing([`Supply ${moved30} over 30 ${moved30 === moved90 ? 'and 90 days' : `days and ${moved90} over 90 days`}, and the latest week was ${weekMove() === 'flat' ? 'broadly flat' : weekMove()}. Over 30 days it ${word('moved', billions(usdt.delta30))} at both issuers, USDT by ${bn(Math.abs(usdt.delta30))} and USDC by ${bn(Math.abs(usdc.delta30))}.`, `In the latest week the two together were broadly flat (USDT ${pct(usdt.change7)}, USDC ${pct(usdc.change7)}), which is a pause, not yet a floor. What the data cannot say is why. Redemptions can reflect traders leaving, treasuries moving cash, or holders switching to a token outside this two-coin universe, and supply alone does not separate them. The first sign of a floor would be a positive seven-day change for the two together.`], 'The seven-day change turns positive and the 30-day change climbs back above −0.5%, with redemptions still working normally.', 'Supply keeps falling at both issuers, or a peg or redemption problem makes counting tokens at $1 the wrong assumption.')}`;
  }
  // The item's Federal Register document number (npm run check-policy reads that record). sec.gov refuses
  // scripts, so for an SEC page the Federal Register is where the stage was checked; the label says so.
  const frLabel = (p) =>
    p.frDocument
      ? `<p>Federal Register document ${esc(p.frDocument)}${/^https:\/\/www\.sec\.gov\//.test(p.url) ? ' · stage checked via the Federal Register' : ''}</p>`
      : '';
  function policy() {
    const { closed, of } = proposalsClosed();
    premise(
      closed === 3 && of === 4,
      `Policy, What it means paragraph 2: "Three of the four comment periods closed ... and the custody one closes" (needs four proposals, three of them closed; ${closed} of ${of} closed)`
    );
    const g = gauges.policy,
      env = m.policyEnvironment,
      word = (n) => ['no', 'one', 'two', 'three', 'four', 'five', 'six'][n] ?? String(n),
      final = (p) => p.status === 'Final',
      finals = data.policy.filter(final).length,
      proposals = data.policy.length - finals,
      items = [
        proposals ? `${word(proposals)} proposal${proposals === 1 ? '' : 's'}` : '',
        finals ? `${word(finals)} final rule${finals === 1 ? '' : 's'}` : '',
      ]
        .filter(Boolean)
        .join(' and ');
    return `${top('Policy')}
      ${lead('The OCC’s stablecoin rule is final.<br><em>It does not apply until 18 January.</em>', `U.S. rules shape who can issue, sell and hold crypto. This page reads ${items}: who each one affects, when public comments close or a rule takes effect, and what to watch next.`)}
      ${locator(['policy'])}
      <section class="question-block" id="proposals">
      ${questionHead(g, 'Are the rules getting clearer?', `${items[0].toUpperCase() + items.slice(1)}, read by who they affect`, `${env.summary} · ${env.confidence} confidence`)}
      <p class="policy-note">A comment deadline is when public feedback closes. It is not the date a rule takes effect. A final rule shows the date it takes effect instead.</p>
      ${data.policy
        .map(
          (p) => `<article class="policy-item">
        <div><span class="badge${final(p) ? ' final' : ''}">${p.status}</span>
        <div class="policy-meta">${dateFull(p.date)}</div>
        <p class="policy-deadline">${final(p) ? `Takes effect<br><strong>${dateFull(p.effectiveDate)}</strong>` : `Comments ${p.commentDeadline < data.reviewedAt ? 'closed' : 'close'}<br><strong>${dateFull(p.commentDeadline)}</strong>`}</p></div>
        <div><span class="chart-question">${p.title}</span>
        <h3>${p.answer}</h3>
        <p>${p.why}</p>
        <div class="policy-impact"><span>Who is affected</span>
        <p>${p.who}</p></div>
        <div class="policy-next"><span>What to watch</span>
        <p>${p.watch}</p></div>
        ${detail(
          'Evidence',
          `<p>${p.facts}</p>
          <p>${link(p.url, p.source + ' · official record')}</p>
          ${frLabel(p)}
          <p>${p.date === p.publishedAt ? '' : 'Issued ' + dateFull(p.date) + ' · '}Published ${dateFull(p.publishedAt)}${final(p) ? ' · Takes effect ' + dateFull(p.effectiveDate) : ''} · Checked ${dateFull(data.reviewedAt)}.</p>`
        )}
        ${detail(
          'Methodology & caveat',
          `<p>${p.caveat}</p>
          <p>Legal stage and ${final(p) ? 'the effective date come' : 'deadlines come'} from the primary publication. Business implications are analysis. Assess clarity separately from permissiveness. Confidence: ${env.confidence}. ${final(p) ? 'A final rule is adopted but does not apply before its effective date.' : 'A comment deadline is neither an adoption date nor an effective date.'}</p>`
        )}</div></article>`
        )
        .join('')}
      <div class="policy-context">
      ${detail(
        'Other open documents and one new order',
        `<p>Besides the items listed above, four more documents were open for comment when this edition was reviewed. The Federal Reserve proposed two GENIUS Act rules on 29 September, with comments due 30 November. Treasury issued an interim final rule on 30 September for reviewing state stablecoin certifications, also with comments due 30 November. The CFTC published an advance notice on crypto asset transactions and markets on 13 October, with comments due 14 December. An advance notice asks for views before any rule is proposed.</p>
        <p>Not covered in the last edition: a FinCEN order published on 10 November prohibits certain transfers of funds involving MEXC Global, which operates outside the United States, from 10 December. FinCEN’s order finds MEXC a primary money-laundering concern in connection with Russian illicit finance. It is an order against one firm, not a rule for the market.</p>
        <p>${link('https://www.federalregister.gov/documents/2026/09/29/2026-19860/implementing-the-federal-reserve-boards-responsibilities-under-the-genius-act', 'Federal Reserve proposal')} · ${link('https://www.federalregister.gov/documents/2026/09/29/2026-19899/application-procedures-for-board-supervised-insured-depository-institutions-seeking-approval-for-a', 'Federal Reserve application procedures')} · ${link('https://www.federalregister.gov/documents/2026/09/30/2026-19966/forms-and-procedures-for-review-of-state-certifications-by-the-stablecoin-certification-review', 'Treasury interim final rule')} · ${link('https://www.federalregister.gov/documents/2026/10/13/2026-20888/regulation-crypto-asset-transactions-and-regulation-crypto-asset-markets', 'CFTC advance notice')} · ${link('https://www.federalregister.gov/documents/2026/11/10/2026-22962/imposition-of-special-measure-prohibiting-the-transmittal-of-funds-involving-mexc-global', 'FinCEN order on MEXC Global')}</p>
        <p>These are noted from the Federal Register record and are not read in detail here.</p>`
      )}
      ${detail(
        'Existing baseline: what is already in place?',
        `<p>The GENIUS Act is an enacted statute. The SEC’s March crypto interpretation, with related CFTC guidance, is an interpretive release effective March 23, 2026. These are context, not new developments in this edition.</p>
        <p>${link('https://www.congress.gov/bill/119th-congress/senate-bill/1582', 'GENIUS Act · Congress.gov')} · ${link('https://www.sec.gov/rules-regulations/2026/03/s7-2026-09', 'SEC interpretation / CFTC guidance')}</p>
        <p>This shortlist is not an exhaustive review of litigation, tax, state law or congressional market-structure negotiations.</p>`
      )}</div></section>
      ${closing(['A clearer rulebook helps firms plan, but it helps some more than others. The OCC rule gives the stablecoin issuers it supervises a fixed set of requirements and a start date.', 'The fundraising, custody and transfer-agent rules are still proposals. Three of the four comment periods closed between 19 October and 3 November without a final text, and the custody one closes on 7 December, so the next move belongs to the agencies. Until more final rules and effective dates exist, the fair reading is that clarity is improving, which is a narrower claim than saying U.S. crypto regulation has turned permissive.'], 'More proposals become final rules with workable eligibility terms and stated effective dates.', 'A proposal is withdrawn, a final rule narrows who can take part, or a court challenge puts the timetable in doubt.')}`;
  }
  // Plain definitions, shown only on the Methodology page. One or two short sentences each.
  const TERMS = [
    [
      'Bank reserves',
      'Cash that banks keep in their accounts at the Federal Reserve. More reserves usually make borrowing easier.',
    ],
    [
      'Treasury General Account',
      'The U.S. government’s checking account at the Fed. When it falls, the money has usually been spent into the banking system.',
    ],
    ['Dollar liquidity', 'How easy it is to get and borrow dollars. This site reads it from bank reserves.'],
    [
      'Financial conditions',
      'How easy it is to borrow and raise money across U.S. markets. The Chicago Fed index is below zero when conditions are looser than average.',
    ],
    [
      'Real yield',
      'What a 10-year U.S. Treasury pays after inflation. A higher real yield makes assets that pay no income less attractive.',
    ],
    ['Basis point', 'One hundredth of a percentage point: 50 basis points is 0.5 percentage points.'],
    [
      'Stablecoin',
      'A crypto token designed to hold a steady $1 value, used to move and settle dollars on blockchains.',
    ],
    ['Onchain', 'Recorded on a blockchain rather than only in a bank’s own books.'],
    [
      'Circulating supply',
      'The number of stablecoin units in the market. Counted at $1 each, it is their face value in dollars.',
    ],
    [
      'Volatility',
      'How much a price swings from day to day, shown on an annual scale. It counts rises as well as falls.',
    ],
    ['Drawdown', 'How far a price sits below its highest recent level.'],
    ['Leverage', 'Using borrowed money to hold a bigger position. It magnifies both gains and losses.'],
    [
      'Comment deadline',
      'The date public feedback on a proposed rule closes. It is not when the rule takes effect.',
    ],
    ['Effective date', 'The date a final rule starts to apply.'],
    ['Safe harbor', 'A provision that protects people from liability if they meet stated conditions.'],
    ['Transfer agent', 'A firm that keeps the official record of who owns a company’s securities.'],
    [
      'Tailwind, neutral, headwind',
      'Whether a reading works for or against crypto risk-taking. They describe the backdrop, never a recommendation.',
    ],
    ['Confidence', 'How well the evidence supports a reading. It is not the probability of a price move.'],
  ];
  function methodology() {
    premise(
      sign(m.prices[0].change30) === sign(m.prices[1].change30) &&
        swingSign(m.prices[0]) > 0 &&
        swingSign(m.prices[1]) > 0 &&
        m.states.stablecoin === 'Contracting' &&
        sign(fredBillions(m.reserveWeek)) * sign(m.reserve4w) < 0,
      'Methodology, How the three weekly changes are chosen: "This edition selects falling BTC and ETH prices with both assets’ volatility close to double, the continued 30-day contraction... a weekly reserve decline that leaves reserves higher" (needs BTC and ETH moving together with wider swings, Contracting, and the reserve week and four weeks disagreeing)'
    );
    sized(
      'close to double',
      { BTC: volRatio(m.prices[0]), ETH: volRatio(m.prices[1]) },
      'Methodology, How the three weekly changes are chosen: "...with both assets’ volatility close to double"'
    );
    const M = MonitorMetrics,
      byState = (id) =>
        Object.keys(M.DIRECTIONS[id])
          .map((s) => `<span class="state-line">${s} → ${M.ANSWERS[id][s]} · ${M.DIRECTIONS[id][s]}</span>`)
          .join(''),
      where = (x) =>
        x.step ? `Link 0${x.step} · ${CHAIN[x.step - 1].name}` : 'The rulebook, across the chain';
    return `${top('Methodology')}
      ${lead('A small set of claims.<br><em>A visible chain of evidence.</em>', 'How each reading is made, what the colors mean, how fresh each source is, and what the words mean. The rules are simple and published, so anyone can check them.')}
      ${locator()}
      <section class="question-block" id="gauges">
      <div class="section-head">
      <h2>How the four readings work</h2>
      <p>No composite score or fitted weights</p></div>
      <div class="table-wrap">
      <table class="gauge-table">
      <thead>
      <tr><th scope="col">Question</th><th scope="col">Reading now</th><th scope="col">Where</th><th scope="col">State → answer · direction</th><th scope="col">Rule</th></tr></thead>
      <tbody>
      ${GAUGES.map((x) => `<tr><td data-label="Question">${x.question}</td><td data-label="Reading now">${x.term}<br>${chip(gauges[x.id])}</td><td data-label="Where">${where(x)}</td><td data-label="State → answer · direction">${byState(x.id)}</td><td class="rule" data-label="Rule">${x.rule}</td></tr>`).join('')}</tbody></table></div>
      <p class="gauge-legend"><span class="chip teal">Tailwind</span> <span class="chip muted">Neutral</span> <span class="chip amber">Headwind</span> describe the backdrop for crypto risk-taking, not advice. Three readings follow the rules above; the rulebook is our judgment.</p>
      <p class="reading-note">Confidence. High: direct evidence with few unresolved measurement issues. Moderate: a supported reading with incomplete scope, timing or transmission. Low: an interpretation that depends on unverified mechanisms or portfolio-specific information. Confidence is not the probability of a price increase.</p></section>
      <section>
      <div class="section-head">
      <h2>How each claim is built</h2>
      <p>Facts, readings and routes kept apart</p></div>
      <div class="method-summary">
      <div><span>Fact</span>
      <p>A dated number or an official document.</p></div>
      <div><span>Reading</span>
      <p>What it suggests about funding, access or risk.</p></div>
      <div><span>Route</span>
      <p>How an effect might travel, and why it might not.</p></div></div></section>
      <section>
      <div class="section-head">
      <h2>Source coverage and freshness</h2>
      <p>Different sources have different clocks.</p></div>
      <div class="source-coverage">${[
        [
          'Fed reserves / Treasury cash',
          dateFull(m.reserveDate),
          'Weekly averages · from ' + monthYear(data.series.WRESBAL.observations[0][0]),
        ],
        [
          'Financial conditions',
          dateFull(data.series.NFCI.observations.at(-1)[0]),
          'Weekly · from ' + monthYear(data.series.NFCI.observations[0][0]),
        ],
        [
          'Real Treasury yield',
          dateFull(data.series.DFII10.observations.at(-1)[0]),
          'Daily · from ' + monthYear(data.series.DFII10.observations[0][0]),
        ],
        [
          'USDT / USDC supply',
          dateFull(m.stableDate) + ' · 00:00 UTC',
          m.supply.length + ' daily observations',
        ],
        [
          'BTC / ETH prices',
          dateFull(m.prices[0].date) + ' · 00:00 UTC',
          data.market.assets[0].observations.length + ' daily observations',
        ],
        [
          'Policy',
          'Checked ' + dateFull(data.reviewedAt),
          data.policy.length + ' proposals and final rules, and legal baseline',
        ],
      ]
        .map((r) => `<div><strong>${r[0]}</strong><span>${r[1]}</span><small>${r[2]}</small></div>`)
        .join('')}</div>
      <p class="reading-note">Published in dated editions; the page does not change between them. A seven-day stale-edition notice distinguishes this research date from a live reading. Observation, release and retrieval dates are retained in the source record.</p>
      <p class="source-line">${link(BASE + 'data.json', 'Full observation record and accuracy audit')}</p></section>
      <section id="editions">
      <div class="section-head">
      <h2>How each edition is prepared</h2>
      <p>Drafted by Claude, approved by Jake Percy</p></div>
      <p class="reading-note">Claude drafts each edition: it fetches the observations from the sources above, recomputes the readings and rewrites the narrative where the evidence moved. Automated checks then run: the calculation tests, a check that every direction word matches the sign of its figure, and a check for dated wording that has gone stale. Jake Percy reads the edition and approves it by merging it into the published site; that merge date is the approval date at the top of each page. To report an error, ${link('https://github.com/jakeperc/macro-monitor/issues', 'open an issue on GitHub')}.</p></section>
      <section id="glossary">
      <div class="section-head">
      <h2>Words used on this site</h2>
      <p>Plain definitions</p></div>
      <dl class="glossary">
      ${TERMS.map(([t, d]) => `<dt>${t}</dt><dd>${d}</dd>`).join('')}</dl></section>
      <section class="method-notes">
      ${detail('How the three weekly changes are chosen', `<p>Prioritize changes affecting funding, onchain dollar capacity and portfolio risk. This edition selects ${word('trend', m.prices[0].change30)} BTC and ETH prices with both assets’ volatility close to double, the continued 30-day contraction in USDT and USDC supply, and a weekly reserve ${word('total', fredBillions(m.reserveWeek))} that leaves reserves ${word('level', m.reserve4w)} over four weeks. On policy, no listed item changed stage. There is no numerical importance score.</p>`)}
      ${detail('How this edition was verified', '<p>FRED observations were reconciled with direct CSV exports. Stablecoin comparisons use circulating units on matched dates. Crypto volatility uses complete daily price windows with intraday observations excluded. Policy stages and comment deadlines were checked against primary publications.</p><p>Verification supports the observations. It does not establish that the proposed transmission mechanisms will occur.</p>')}
      ${detail('Why no composite classification?', '<p>A composite would require subjective weights and hide disagreement between funding, policy and price-risk signals. The four directions communicate more than a single Risk-On label in this edition.</p>')}
      ${detail('How to read the chain and its 3D map', '<p>The overview lists the six links in reading order. On wide screens the 3D map stays beside the list and highlights the link you are reading; selecting a node scrolls to it. Node height, lighting, pathway motion and spacing encode reading position and order only. They do not encode flow amounts, signal strength, probability or speed. Every link’s text is in the list, so nothing depends on the map, which has reduced-motion and non-WebGL fallbacks.</p>')}</section>
      ${closing('Use this monitor to focus diligence, not to skip it. A reader should identify the conclusion quickly, see the mechanism in a minute and inspect the dated evidence in a few more. Its value comes from selecting relevant signals and stating their limits. When new observations arrive, revisit both the calculation and the interpretation; changing a number without reviewing the narrative is not an adequate research update.')}`;
  }
  // The chain's 3D map. In two columns it stays pinned and follows the link at the reading line;
  // selecting a node scrolls to its link. Nothing scrolls unless the reader asks, and every link
  // reads the same without the map. Keep this query identical to the two-column rule in style.css
  // and the column layout in transmission.js.
  const TWO_COLUMN = '(min-width: 1051px) and (min-height: 600px)';
  function bindChain() {
    const section = document.getElementById('chain'),
      host = document.getElementById('map-scene'),
      steps = [...section.querySelectorAll('.chain-step')],
      wide = window.matchMedia(TWO_COLUMN),
      reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    let active = 0,
      frame = 0;
    const headerBottom = () => Math.max(0, document.querySelector('header').getBoundingClientRect().bottom);
    const readingLine = () => {
      const top = headerBottom();
      return top + 0.3 * (window.innerHeight - top);
    };
    const show = (i) => {
      active = i;
      steps.forEach((s, j) => s.classList.toggle('is-active', j === i));
      map?.setActive(i);
    };
    // The last link at or above the reading line is the one being read. At the foot of the page,
    // the last link wins if it is on screen, since a tall window cannot lift it to the line.
    const pick = () => {
      frame = 0;
      if (!wide.matches || !map) return;
      const line = readingLine(),
        doc = document.documentElement;
      let i = 0;
      steps.forEach((s, j) => {
        if (s.getBoundingClientRect().top <= line) i = j;
      });
      if (
        window.innerHeight + window.scrollY >= doc.scrollHeight - 2 &&
        steps[5].getBoundingClientRect().top < window.innerHeight
      )
        i = 5;
      if (i !== active || !steps[i].classList.contains('is-active')) show(i);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(pick);
    };
    const mode = () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      cancelAnimationFrame(frame);
      frame = 0;
      if (wide.matches && map) {
        window.addEventListener('scroll', onScroll, { passive: true });
        window.addEventListener('resize', onScroll, { passive: true });
        pick();
      } else {
        steps.forEach((s) => s.classList.remove('is-active'));
        map?.setActive(null);
      }
    };
    const goTo = (i) => {
      const offset = wide.matches ? readingLine() - 12 : headerBottom() + 16;
      window.scrollTo({
        top: window.scrollY + steps[i].getBoundingClientRect().top - offset,
        behavior: reduced.matches ? 'auto' : 'smooth',
      });
      if (wide.matches) show(i);
      steps[i].focus({ preventScroll: true });
    };
    const off = () => {
      map = null;
      section.classList.add('map-off');
      mode();
    };
    const loadMap = () =>
      import(BASE + 'transmission.js?v=__V__')
        .then(({ mountTransmission }) => {
          section.classList.remove('map-off');
          map = mountTransmission(host, { onSelect: goTo, onDispose: off });
          if (map) mode();
          else off();
        })
        .catch(off);
    wide.addEventListener('change', mode);
    // The map is released on pagehide; rebuild it when the page comes back from the back/forward cache.
    window.addEventListener('pageshow', (e) => {
      if (e.persisted && !map) loadMap();
    });
    if ('IntersectionObserver' in window) {
      const loader = new IntersectionObserver(
        (entries) => {
          if (!entries.some((entry) => entry.isIntersecting)) return;
          loader.disconnect();
          loadMap();
        },
        { rootMargin: '300px' }
      );
      loader.observe(host);
    } else loadMap();
  }
  // Deep links can point inside a collapsed section: open every enclosing <details>, then scroll.
  function revealHash() {
    if (!location.hash) return;
    const target = document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (!target) return;
    for (let el = target.parentElement; el; el = el.parentElement)
      if (el.tagName === 'DETAILS') el.open = true;
    if (target.tagName === 'DETAILS') target.open = true;
    target.scrollIntoView();
  }
  function render() {
    const rel = location.pathname.startsWith(BASE)
      ? location.pathname.slice(BASE.length)
      : location.pathname + '/' === BASE
        ? ''
        : location.pathname;
    const page =
        document.documentElement.dataset.page === 'not-found'
          ? 'not-found'
          : rel.split('/').filter(Boolean)[0] || 'overview',
      pages = { overview, macro, stablecoins, policy, methodology };
    if (!pages[page]) {
      main.innerHTML = `<h1>Page not found.</h1>
        <p class="intro"><a href="${BASE}">Return to the Overview →</a></p>`;
      return;
    }
    // reviewedAt is the date the edition was last checked against its sources. The pages say "Checked",
    // not "Reviewed": no reviewer is named, and the approval is the stamp at the top (DECISIONS, 1 Dec 2026).
    const stale = Date.now() - Date.parse(data.reviewedAt + 'T23:59:59Z') > 7 * 86400000;
    const through = [
      ...Object.values(data.series).map((s) => s.observations.at(-1)[0]),
      ...data.stablecoins.assets.map((a) => a.observations.at(-1)[0]),
      ...data.market.assets.map((a) => a.observations.at(-1)[0]),
    ]
      .sort()
      .at(-1);
    charts.length = 0;
    chartSources.length = 0;
    unfit.length = 0;
    buildGauges();
    const body = pages[page]();
    // A sentence typed for another direction or state is never shown: the page fails instead.
    if (unfit.length)
      throw new Error(`Narrative sentences no longer fit the data. Rewrite: ${unfit.join(' | ')}`);
    main.innerHTML =
      (stale
        ? `<div class="notice" role="status">Historical edition · Checked ${dateFull(data.reviewedAt)}. This interpretation has not been refreshed.</div>`
        : '') +
      (through > data.reviewedAt
        ? `<div class="notice" role="status">Observations through ${dateFull(through)} are newer than the narrative, last checked ${dateFull(data.reviewedAt)}. Conclusions have not yet been re-read against them.</div>`
        : '') +
      body;
    document.querySelectorAll('nav a').forEach((a) => {
      a.removeAttribute('aria-current');
      if (a.dataset.page === page) a.setAttribute('aria-current', 'page');
    });
    bindCharts();
    if (document.documentElement.dataset.page !== page)
      document.title = page[0].toUpperCase() + page.slice(1) + ' | Digital Asset Monitor · Jake Percy';
    if (page === 'overview') bindChain();
    setTimeout(revealHash, 50);
  }
  window.addEventListener('hashchange', revealHash);
  fetch(BASE + 'data.json')
    .then((r) => {
      if (!r.ok) throw Error('Unavailable source');
      return r.json();
    })
    .then((d) => {
      data = d;
      m = MonitorMetrics.calculate(d);
      render();
    })
    .catch((error) => {
      console.error(error);
      main.innerHTML =
        '<h1>The evidence could not be verified.</h1><p class="intro">Interpretations are withheld because the source record did not load or a required comparison is missing. Reload to try again.</p><p class="source-line">' +
        link('https://fred.stlouisfed.org/', 'FRED') +
        ' · ' +
        link('https://defillama.com/stablecoins', 'DefiLlama') +
        '</p>';
    });
})();
