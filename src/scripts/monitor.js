(() => {
  'use strict';
  const main = document.querySelector('main');
  let data, m;
  const BASE = '__BASE__';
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
  // Kept on one line: a browser may break between a minus sign and a dollar sign.
  const signedBn = (n) => `<i class="nb">${n < 0 ? '−' : '+'}${bn(Math.abs(n))}</i>`;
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
  // Links that leave the site open in a new tab; the stylesheet marks them.
  const link = (url, label) =>
    /^https?:/.test(url)
      ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`
      : `<a href="${esc(url)}">${esc(label)}</a>`;
  const detail = (title, body) => `<details><summary>${title}</summary><div>${body}</div></details>`;
  const top = () =>
    `<p class="stamp"><strong>Edition ${data.edition}</strong><span>Checked ${dateFull(data.reviewedAt)}</span><span>${ReadingCopy.stamp(APPROVED_AT, dateFull)}</span></p>`;
  const lead = (title, why = '') => `<div class="page-lead">
    <h1>${title}</h1>
    ${why ? `<p class="intro">${why}</p>` : ''}</div>`;
  // Every page ends the same way: what it means, what would change our view, then the limits.
  // Takes one paragraph or a list of them. On the overview each paragraph is a [subject, text] pair, so a
  // reader can go straight to one reading.
  const meaning = (body) => `<section class="so-what" aria-labelledby="meaning-title">
    <h2 id="meaning-title">What it means</h2>
    <div class="so-what-body">${[]
      .concat(body)
      .map((p) =>
        Array.isArray(p) ? `<div class="point"><h3>${p[0]}</h3><p>${p[1]}</p></div>` : `<p>${p}</p>`
      )
      .join('')}</div></section>`;
  const triggers = (up, down) => `<section class="view-change" aria-labelledby="view-title">
    <h2 id="view-title">What would change our view?</h2>
    <div class="view-triggers">
    <div class="trigger tailwind"><h3>We would turn more positive if</h3>
    <p>${up}</p></div>
    <div class="trigger headwind"><h3>We would turn more cautious if</h3>
    <p>${down}</p></div></div></section>`;
  const limitations = () => `<div class="limitations">
    ${detail('Limitations', '<p>Liquidity can support risk-taking without causing a price increase. Bank reserves and the two-token stablecoin proxy each cover only part of the funding system. Price volatility does not measure leverage, executable depth or counterparty risk. Sources can be revised; policy judgments are interpretive. Each edition is drafted by Claude and approved by Jake Percy before publication; it is not a live feed.</p>')}</div>`;
  const closing = (body, up, down) =>
    `<div class="closing">${meaning(body)}${up ? triggers(up, down) : ''}</div>${limitations()}`;
  // ---- Reading model ------------------------------------------------------------------
  // One chain, four readings. Hand-written text lives in CHAIN, GAUGES and CHANGES and is
  // reread every edition. Short card explanations come from ReadingCopy for each state.
  // States, directions, answers and numbers are computed.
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
  // Reserves fell for two weeks, then rose for two, the second gain smaller than the first.
  const twoDownThenUp = () => {
    const last = data.series.WRESBAL.observations.slice(-5).map((r) => r[1]);
    if (last.length < 5 || !last.every(Number.isFinite)) return false;
    const steps = last.slice(1).map((v, i) => v - last[i]);
    return steps[0] < 0 && steps[1] < 0 && steps[2] > 0 && steps[3] > 0 && steps[3] < steps[2];
  };
  // "Credit has eased for three weeks": the Chicago Fed index is below zero and fell in each of the last
  // three weeks, after a week in which it did not.
  const creditEasedThreeWeeks = () => {
    const last = data.series.NFCI.observations.slice(-5).map((r) => r[1]);
    if (last.length < 5 || !last.every(Number.isFinite)) return false;
    const steps = last.slice(1).map((v, i) => v - last[i]);
    return last.at(-1) < 0 && steps[0] >= 0 && steps.slice(1).every((v) => v < 0);
  };
  // The thin Improving reading: reserves rose over the week and the four weeks, by under 0.25% in the week,
  // while the Treasury's account fell by more than twice as much as reserves rose.
  const thinReserveGain = () =>
    m.states.dollar === 'Improving' &&
    m.reserveWeekPct < 0.25 &&
    m.tgaWeek < 0 &&
    Math.abs(m.tgaWeek) > 2 * m.reserveWeek;
  // ---- Figures behind the typed size and position words; the ranges are in ReadingCopy.sizes ----
  // BTC meets the 1.5 times test and ETH, whose swings also widened, does not. The rule needs both.
  const onlyBtcMeetsTest = () => {
    const [btc, eth] = m.prices;
    return m.states.risk === 'Mixed' && volRatio(btc) >= 1.5 && swingSign(eth) > 0 && volRatio(eth) < 1.5;
  };
  // "ETH's widened much less": ETH's widening is under half of BTC's, each as printed (1.9x is 0.9).
  const ethWidenedMuchLess = () => {
    const [b, e] = m.prices.map((p) => Number(volRatio(p).toFixed(1)) - 1);
    return e > 0 && e < b / 2;
  };
  // "The break came between 3 December and 6 December; BTC has recovered part of it since": the fall between
  // those dates is at least the whole 30-day fall, and the latest price is above the later date's.
  const btcBreak = () => {
    const [btc] = m.prices,
      rows = data.market.assets[0].observations,
      [from, to] = ['2026-12-03', '2026-12-06'].map((d) => MonitorMetrics.at(rows, d)),
      start = MonitorMetrics.at(rows, MonitorMetrics.shift(btc.date, -30));
    return start - btc.value > 0 && from - to >= start - btc.value && btc.value > to && btc.value < from;
  };
  // "Prices fell further" since the last edition, checked 28 November 2026.
  const lowerThanLastEdition = () =>
    m.prices.every(
      (p) =>
        p.value <
        MonitorMetrics.at(data.market.assets.find((a) => a.symbol === p.symbol).observations, '2026-11-28')
    );
  // "more than half of it in the latest week": the seven-day dollar change over the 30-day one.
  const weekShareOfMonth = () => {
    const at = (days) => MonitorMetrics.at(m.supply, MonitorMetrics.shift(m.stableDate, -days));
    return (m.supplyNow - at(7)) / (m.supplyNow - at(30));
  };
  const supplyFellFaster = () =>
    m.stable7 < 0 && m.stable30 < 0 && weekShareOfMonth() > 0.5 && weekShareOfMonth() < 1;
  // "it was positive between 10 December and 15 December, and supply has since fallen to its lowest level in
  // the year of data shown": the seven-day change on each of those days, and the latest value as the minimum.
  const floorSignalFailed = () => {
    const days = ['10', '11', '12', '13', '14', '15'].map((d) => `2026-12-${d}`),
      at = (d) => MonitorMetrics.at(m.supply, d);
    return (
      days.every((d) => at(d) > at(MonitorMetrics.shift(d, -7))) &&
      m.supplyNow === Math.min(...m.supply.map((r) => r[1])) &&
      m.supply.length >= 360
    );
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
  // How many proposals are listed, and how many of them closed for comment before the edition was checked.
  const proposalsClosed = () => {
    const proposals = data.policy.filter((x) => x.status !== 'Final');
    return {
      closed: proposals.filter((x) => x.commentDeadline < data.reviewedAt).length,
      of: proposals.length,
    };
  };
  // On the overview's chain and the Macro page.
  const pricesTitle = (where) => {
    const [btc, eth] = m.prices;
    premise(
      sign(btc.change30) !== 0 && sign(btc.change30) === sign(eth.change30) && ethWidenedMuchLess(),
      `${where}: "Prices fell. BTC got much jumpier and ETH a little." (BTC and ETH must move the same way over 30 days, and ETH's swings must widen by under half as much as BTC's)`
    );
    return `Prices ${word('were', btc.change30)}. BTC got much ${word('jumpier', swingSign(btc), 0)} and ETH a little.`;
  };
  const CHANGES = [
    {
      gauge: 'risk',
      headline: () => {
        const [btc, eth] = m.prices,
          [b, e] = pair('moved', [btc.change30, eth.change30], [size(btc.change30), size(eth.change30)]);
        premise(
          btc.change7 > 0 && eth.change7 > 0,
          'Week line 1: "...though both rose in the latest week" (BTC and ETH must both be up over seven days)'
        );
        return `BTC ${b} in 30 days and ETH ${e}, though both rose in the latest week. Daily swings are ${swingRatio(btc)} and ${swingRatio(eth)} as wide as in the 30 days before.`;
      },
      href: BASE + 'macro/#market-risk',
    },
    {
      gauge: 'stablecoin',
      headline: () => {
        premise(
          supplyFellFaster(),
          'Week line 2: "USDT and USDC supply fell ... in 30 days, more than half of it in the latest week." (needs a 30-day fall with over half of it in the last seven days)'
        );
        return `USDT and USDC supply ${change('moved', billions(supplyDelta()), bn(Math.abs(supplyDelta())))} in 30 days, more than half of it in the latest week.`;
      },
      href: BASE + 'stablecoins/#onchain',
    },
    {
      gauge: 'dollar',
      headline: () => {
        premise(
          m.reserveWeek > 0 && m.reserve4w > 0,
          'Week line 3: "Bank reserves rose ... and are 0.5% higher than four weeks earlier." (the week and the four weeks must both be up)'
        );
        return `Bank reserves ${change('were', fredBillions(m.reserveWeek), bn(Math.abs(m.reserveWeek) * 1e6))} in the week to ${dateLabel(m.reserveDate)} and are ${size(m.reserve4w)} ${word('than', m.reserve4w)} four weeks earlier.`;
      },
      href: BASE + 'macro/#money',
    },
  ];
  const TONE = { Tailwind: 'tailwind', Neutral: 'neutral', Headwind: 'headwind' };
  const minus = (n, digits) => (n < 0 ? '−' : '') + Math.abs(n).toFixed(digits);
  let gauges = {};
  // Where each computed reading sits against its own rule. The bands are the ones in metrics.js, drawn from
  // the least to the most supportive side for the two supply readings and from calm to jumpy for volatility.
  // Policy has no formula, so it has no strip.
  function ruleStrips() {
    const reach = (least, ...values) => Math.max(least, ...values.map((v) => Math.abs(v) * 1.15)),
      money = reach(1, m.reserveWeekPct, m.reserve4w),
      supply = reach(2.25, m.stable30),
      swings = m.prices.map((p) => p.currentVol / p.previousVol),
      widest = Math.max(2.25, ...swings.map((v) => v * 1.08));
    return {
      dollar: {
        note: 'Improving needs both above zero, Restrictive both below.',
        html: MonitorCharts.strip({
          lo: -money,
          hi: money,
          zones: [
            { to: 0, name: 'Restrictive', tone: 'headwind' },
            { name: 'Improving', tone: 'tailwind' },
          ],
          marks: [
            { name: 'One week', value: m.reserveWeekPct, text: pct(m.reserveWeekPct) },
            { name: 'Four weeks', value: m.reserve4w, text: pct(m.reserve4w) },
          ],
        }),
      },
      stablecoin: {
        note: 'Within 0.5% either way reads Stable.',
        html: MonitorCharts.strip({
          lo: -supply,
          hi: supply,
          zones: [
            { to: -0.5, name: 'Contracting', tone: 'headwind' },
            { to: 0.5, name: 'Stable', tone: 'neutral' },
            { name: 'Expanding', tone: 'tailwind' },
          ],
          marks: [{ name: '30 days', value: m.stable30, text: pct(m.stable30, 2) }],
        }),
      },
      risk: {
        note: 'Elevated needs both at 1.5× or more, Easing both at 0.75× or less.',
        html: MonitorCharts.strip({
          lo: 0,
          hi: widest,
          zones: [
            { to: 0.75, name: 'Easing', tone: 'tailwind' },
            { to: 1.5, name: 'Mixed', tone: 'neutral' },
            { name: 'Elevated', tone: 'headwind' },
          ],
          marks: m.prices.map((p, i) => ({
            name: p.symbol,
            value: swings[i],
            text: swings[i].toFixed(1) + '×',
          })),
        }),
      },
    };
  }
  function buildGauges() {
    const p = m.prices,
      vol = (v) => v.toFixed(0) + '%',
      open = data.policy
        .filter((x) => x.commentDeadline >= data.reviewedAt)
        .map((x) => x.commentDeadline)
        .sort(),
      finals = data.policy.filter((x) => x.status === 'Final').length,
      proposed = data.policy.length - finals,
      strips = ruleStrips();
    // The number each reading leads with and the line under it.
    const figure = {
      dollar: [
        '$' + (m.reserve / 1e6).toFixed(3) + 'tn',
        `Bank reserves, week to ${dateLabel(m.reserveDate)}`,
      ],
      stablecoin: [bn(m.supplyNow), `USDT + USDC, ${pct(m.stable7, 2)} in the latest 7 days`],
      risk: [
        `BTC ${vol(p[0].currentVol)}, ETH ${vol(p[1].currentVol)}`,
        `30-day volatility, was ${vol(p[0].previousVol)} and ${vol(p[1].previousVol)}`,
      ],
      policy: [
        `${finals} final, ${proposed} proposed`,
        open.length
          ? `${open.length} open for comment, next deadline ${dateLabel(open[0])}`
          : 'No comment periods open',
      ],
    };
    // The series behind each trend line, and the caption that says what it spans.
    const trend = {
      dollar: [data.series.WRESBAL.observations.slice(-26), 'Bank reserves, 26 weeks'],
      stablecoin: [m.supply.slice(-90), 'Supply, 90 days'],
      risk: [data.market.assets[0].observations.slice(-90), 'BTC price, 90 days'],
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
        strip: strips[g.id],
      };
    });
  }
  // A direction is always an icon, a word and a color together; the icon is drawn by the stylesheet.
  const chip = (g, { short = false } = {}) =>
    `<span class="chip ${g.tone}">${short ? '' : g.state + ': '}${g.direction}${g.editorial ? ', our judgment' : ''}</span>`;
  const noReading = (label) => `<span class="chip none">${label}</span>`;
  function tallyText() {
    const t = MonitorMetrics.tally(m.directions);
    return ['Tailwind', 'Neutral', 'Headwind']
      .filter((k) => t[k])
      .map((k) => `${t[k]} ${k.toLowerCase()}${t[k] === 1 ? '' : 's'}`)
      .join(', ');
  }
  const ringSpot = (tone) => `<span class="ring-spot" data-tone="${tone}" aria-hidden="true"></span>`;
  const linkTone = (s) => (s.gauge ? gauges[s.gauge].tone : 'none');
  // ---- The board ------------------------------------------------------------------------------------------
  // The overview's first screen: the six links in order, each under its ring on the ribbon, with the four
  // answers where they sit in the chain. The three links with no reading say so and show what is watched.
  function board() {
    const nfci = data.series.NFCI.observations.at(-1)[1],
      yl = data.series.DFII10.observations.filter((r) => r[1] !== null).at(-1)[1],
      watched = {
        1: `<p class="figure"><b>${bn(m.tga * 1e6)}</b> <span>Treasury’s account at the Fed, ${signedBn(m.tgaWeek * 1e6)} in a week</span></p>`,
        3: `<p class="figure"><b>${minus(nfci, 3)}</b> <span>Chicago Fed index; below zero is looser than average</span></p>
        <p class="figure"><b>${yl.toFixed(2)}%</b> <span>10-year yield after inflation</span></p>`,
        6: '<p class="figure"><span>Holdings and leverage decide this, and this site cannot see them.</span></p>',
      };
    const cells = CHAIN.map((s) => {
      const g = s.gauge ? gauges[s.gauge] : null,
        name = `<a class="link-name" href="#chain-${s.n}">${s.name}</a>`;
      if (!g)
        return `<li class="link watched" data-link="${s.n - 1}">${ringSpot('none')}
        <div class="link-body">${name}
        ${noReading(s.watch)}
        ${watched[s.n]}</div></li>`;
      return `<li class="link ${g.tone}" data-link="${s.n - 1}" id="gauge-${g.id}">${ringSpot(g.tone)}
        <div class="link-body">${name}
        <h3><a href="${g.href}">${g.question}</a></h3>
        <p class="answer">${g.answer}</p>
        ${chip(g)}
        <p class="figure"><b>${g.figure[0]}</b><span>${g.figure[1]}</span></p>
        <div class="against">${g.strip.html}<p class="fine">${g.strip.note}</p></div>
        <div class="trend">${MonitorCharts.spark(g.trend[0])}<span class="fine">${g.trend[1]}, own scale</span></div></div></li>`;
    }).join('');
    const p = gauges.policy;
    return `<section class="board" id="readings" aria-labelledby="gauges-title">
      <div class="board-head">
      <h2 id="gauges-title">Four questions, answered along the chain</h2>
      <p class="map-note"><span>Ring color shows a reading’s direction. The ribbon is an illustration, not measured money flows.</span><button class="motion-control" type="button" hidden>Pause motion</button></p></div>
      <div class="route">
      <div class="ribbon" data-ribbon aria-hidden="true"></div>
      <ol class="links">${cells}</ol></div>
      <div class="rulebook ${p.tone}" id="gauge-policy">
      <div><h3><a href="${p.href}">${p.question}</a></h3>
      <p class="answer">${p.answer}</p>
      ${chip(p)}</div>
      <p class="figure"><b>${p.figure[0]}</b><span>${p.figure[1]}</span></p>
      <div class="stages">${pips()}<span class="fine">One mark per item: filled is final, ringed is open for comment, faint has closed.</span></div>
      <p class="rulebook-why">${p.why} The rulebook applies to every link.</p></div>
      <p class="legend"><strong>Measured readings: ${tallyText()}.</strong> <span class="chip tailwind">Tailwind</span> <span class="chip neutral">Neutral</span> <span class="chip headwind">Headwind</span> describe the backdrop for crypto, not advice; the rulebook is our judgment. ${link(BASE + 'methodology/#gauges', 'How readings work')}</p></section>`;
  }
  // The rulebook has no series to draw, so it shows one mark per item by stage.
  const pips = () =>
    `<span class="pips" aria-hidden="true">${data.policy.map((x) => `<i class="${x.status === 'Final' ? 'final' : x.commentDeadline >= data.reviewedAt ? 'open' : 'closed'}"></i>`).join('')}</span>`;
  // The full chain: every link's text is in the list, and the pinned ribbon beside it on wide screens only
  // lights the link being read. Other pages use a short locator.
  function chainSection() {
    const stages = stageContent();
    const steps = CHAIN.map((s, i) => {
      const g = s.gauge ? gauges[s.gauge] : null,
        t = stages[i];
      return `<li class="chain-step ${linkTone(s)}" data-step="${s.n}" id="chain-${s.n}">
      <div class="step-head">
      <h3 class="chain-name">${s.name}</h3>
      ${g ? chip(g) : noReading(s.watch)}</div>
      <p class="chain-story">${s.story}</p>
      <p class="step-title">${t.title}</p>
      <p class="step-what">${t.what}</p>
      <a class="step-link" href="${s.href}">Read the evidence<span class="sr-only"> for ${s.name.toLowerCase()}</span></a>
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
      <h2 id="chain-title">Follow the dollar. Question each link.</h2>
      <p>This maps possible routes, not proof that money takes them. Money can stay in dollars or reach crypto another way.</p></div>
      <div class="chain-layout">
      <nav class="chain-map" aria-label="Links of the chain">
      <div class="ribbon" data-ribbon aria-hidden="true"></div>
      <ol>${CHAIN.map((s, i) => `<li><a href="#chain-${s.n}" data-node="${i}">${ringSpot(linkTone(s))}<span>${s.name}</span></a></li>`).join('')}</ol></nav>
      <ol class="chain" aria-label="Six links from Washington to a crypto portfolio">${steps}</ol></div></section>`;
  }
  function locator(here) {
    return here.includes('policy')
      ? `<p class="locator-note">The rulebook applies to every link of ${link(BASE + '#chain', 'the chain')}.</p>`
      : `<nav class="locator" aria-label="Where this page fits in the chain">
      <ol>${CHAIN.map((s) => `<li class="${here.includes(s.n) ? 'here' : ''}"><a href="${here.includes(s.n) ? s.href : `${BASE}#chain-${s.n}`}">${s.name}</a></li>`).join('')}</ol></nav>`;
  }
  const weekStrip = () => `<section class="week" aria-labelledby="week-title">
    <h2 id="week-title">What changed this week</h2>
    <p class="fine">Ranked by relevance</p>
    <ol class="week-list">
    ${CHANGES.map((c) => `<li><a href="${c.href}">${c.headline()}</a>${chip(gauges[c.gauge], { short: true })}</li>`).join('')}</ol></section>`;
  // Each source has its own clock. Say where each one stops, next to the headline that relies on it.
  const freshness = () => {
    const dates = [
      m.reserveDate,
      data.series.NFCI.observations.at(-1)[0],
      data.series.DFII10.observations.filter((r) => r[1] !== null).at(-1)[0],
      m.stableDate,
      m.prices[0].date,
    ].sort();
    return `<p class="freshness"><span class="freshness-label">Data through</span> <span class="freshness-range">${dateLabel(dates[0])} to ${dateLabel(dates.at(-1))}, by source</span>${[
      ['Reserves', m.reserveDate],
      ['Financial conditions', data.series.NFCI.observations.at(-1)[0]],
      ['Real yield', data.series.DFII10.observations.filter((r) => r[1] !== null).at(-1)[0]],
      ['Stablecoins', m.stableDate],
      ['Prices', m.prices[0].date],
    ]
      .map(([k, d]) => `<span>${k} <b>${dateLabel(d)}</b></span>`)
      .join('')}</p>`;
  };
  // Opens a question section on the sub-pages: the question, its answer, this edition's sentence and, for a
  // computed reading, where it sits against its rule. Callers wrap it in <section class="question-block">.
  const questionHead = (g, question, statement = '', note = '') => `<div class="question-head">
    <div><h2>${question}</h2>
    <p class="question-answer ${g ? g.tone : 'none'}">${g ? `<strong>${g.answer}</strong>${chip(g)}` : noReading('No reading, watched')}</p>
    ${statement ? `<p class="statement">${statement}</p>` : ''}
    ${note ? `<p class="fine">${note}</p>` : ''}</div>
    ${g?.strip ? `<div class="against question-rule">${g.strip.html}<p class="fine">${g.strip.note}</p></div>` : ''}</div>`;
  // Written for this edition and reread before it is approved. Numbers are filled from the data and
  // direction words follow their signs; comparisons and judgments were typed for this edition's readings.
  const overviewMeaning = () => {
    const [btc, eth] = m.prices,
      [usdt, usdc] = m.contributions,
      { closed, of } = proposalsClosed(),
      finals = data.policy.filter((x) => x.status === 'Final').length;
    premise(
      onlyBtcMeetsTest() && lowerThanLastEdition(),
      'What it means, paragraph 1: "BTC has met that test and ETH has not... so market risk moves from Elevated to Mixed." (needs both prices below their 28 November level, BTC swings at 1.5 times or more, ETH swings wider but under 1.5 times, and market risk Mixed)'
    );
    premise(
      eth.previousVol > btc.previousVol &&
        eth.currentVol > eth.previousVol &&
        btc.change7 > 0 &&
        eth.change7 > 0,
      'What it means, paragraph 2: "ETH was already volatile in the earlier 30 days... Both have risen in the past week" (needs a wider earlier window for ETH than for BTC, a wider latest one, and both prices up over seven days)'
    );
    premise(
      supplyFellFaster() && usdt.change7 < 0 && usdc.change7 < 0,
      'What it means, paragraph 3: "The flat week noted in the last edition did not last... in the latest week both were lower" (needs a 30-day fall with over half of it in the last week, and both tokens lower over seven days)'
    );
    premise(
      thinReserveGain(),
      'What it means, paragraph 4: "Dollar liquidity moves from Neutral to Improving on a thin margin... far less than the Treasury’s account fell" (needs Improving, a weekly gain under 0.25% and a Treasury fall more than twice the reserve gain)'
    );
    premise(
      finals === 2 && of === 5 && closed === 4,
      `What it means, paragraph 5: "...two final rules... The four older proposals have closed for comment" (needs two final rules and five proposals, four of them closed; ${finals} final, ${closed} of ${of} closed)`
    );
    return [
      [
        'Market risk',
        `The last edition said we would grow more cautious if prices fell further while swings stayed at least 1.5 times their previous level. BTC has met that test and ETH has not: BTC now swings ${swingRatio(btc)} as much as in the previous 30 days and ETH ${swingRatio(eth)}. The rule needs both, so market risk moves from Elevated to Mixed.`,
      ],
      [
        'Volatility',
        `Mixed does not mean calm here. ETH was already volatile in the earlier 30 days, at ${eth.previousVol.toFixed(0)}%, which makes the 1.5 times test harder to reach, and it now stands at ${eth.currentVol.toFixed(0)}%. BTC went from ${btc.previousVol.toFixed(0)}% to ${btc.currentVol.toFixed(0)}%. Both have risen in the past week, BTC ${pct(btc.change7)} and ETH ${pct(eth.change7)}, and sharp rises count toward volatility as much as falls do.`,
      ],
      [
        'Stablecoins',
        `The flat week noted in the last edition did not last. USDT and USDC together ${word('were', billions(supplyDelta()))} from ${bn(m.supplyNow - supplyDelta())} to ${bn(m.supplyNow)} in 30 days, with more than half of the change in the latest week. Over the month USDT ${change('moved', billions(usdt.delta30), bn(Math.abs(usdt.delta30)))} and USDC ${change('moved', billions(usdc.delta30), bn(Math.abs(usdc.delta30)))}; in the latest week both were lower, USDT ${pct(usdt.change7)} and USDC ${pct(usdc.change7)}.`,
      ],
      [
        'Dollar liquidity',
        `Dollar liquidity moves from Neutral to Improving on a thin margin. Reserves ${change('were', fredBillions(m.reserveWeek), bn(Math.abs(m.reserveWeek) * 1e6))} in the week to ${dateLabel(m.reserveDate)}, or ${size(m.reserveWeekPct)}, which is far less than the ${bn(Math.abs(m.tgaWeek) * 1e6)} by which the Treasury’s account ${word('moved', fredBillions(m.tgaWeek))}. One falling week would end it: the reading would be Neutral if the four-week change stayed positive and Restrictive if it did not.`,
      ],
      [
        'Policy',
        'The FDIC published its final GENIUS Act rule on 14 December, which makes two final rules on the list, both effective 18 January 2027. The SEC’s proposal of 8 December on how broker-dealers would hold crypto for customers was published on 17 December, with comments due 16 February. The four older proposals have closed for comment without a final text.',
      ],
    ];
  };
  // Lead with the four readings as instruments, then the week's changes, then the six-link chain.
  function overview() {
    const [btc, eth] = m.prices;
    premise(
      sign(btc.change30) * sign(m.reserve4w) < 0,
      'Overview headline: "BTC fell ... in a month while bank reserves rose." (BTC over 30 days and reserves over four weeks must move in opposite directions)'
    );
    premise(
      onlyBtcMeetsTest() && ethWidenedMuchLess(),
      'Overview intro: "...ETH’s widened much less, so market risk reads Mixed rather than Elevated." (needs BTC at 1.5 times or more, ETH wider by under half as much, and market risk Mixed)'
    );
    premise(
      supplyFellFaster(),
      'Overview intro: "USDT and USDC supply ... fell faster in the latest week." (needs a 30-day fall with over half of it in the last seven days)'
    );
    premise(
      twoDownThenUp() && m.states.dollar === 'Improving',
      'Overview intro: "Bank reserves rose for a second week and are ... higher than four weeks earlier, which moves dollar liquidity from Neutral to Improving." (needs two weekly rises after two falls, and Improving)'
    );
    sized('nearly doubled', { BTC: volRatio(btc) }, 'Overview intro: "BTC’s daily swings nearly doubled"');
    return `${top()}
      <div class="hero">
      ${lead(`BTC ${change('moved', btc.change30, size(btc.change30))} in a month while bank reserves ${word('were', m.reserve4w)}.`, `BTC’s daily swings nearly doubled and ETH’s widened much less, so market risk reads Mixed rather than Elevated.<span class="intro-more"> USDT and USDC supply is ${size(m.stable30)} ${word('than', m.stable30, 2)} a month ago and fell faster in the latest week. Bank reserves ${word('were', m.reserveWeek)} for a second week and are ${size(m.reserve4w)} ${word('than', m.reserve4w)} four weeks earlier, which moves dollar liquidity from Neutral to Improving.</span>`)}
      ${freshness()}</div>
      ${board()}
      <div class="digest">${weekStrip()}
      ${meaning(overviewMeaning())}
      ${triggers('BTC and ETH swings both narrow against the previous 30 days while prices hold, and USDT and USDC supply is higher over 30 days as well as seven.', 'ETH joins BTC in swinging at least 1.5 times as much as before, which would return market risk to Elevated, or reserves slip below their level of four weeks earlier while stablecoin supply keeps falling.')}</div>
      ${chainSection()}
      ${limitations()}`;
  }
  // The detail under each of the six links. Keep each stage to what is unique to it; point to the
  // sub-pages for evidence and method instead of restating them.
  function stageContent() {
    const p = m.prices,
      nfci = data.series.NFCI.observations.at(-1)[1],
      yl = data.series.DFII10.observations.filter((r) => r[1] !== null).at(-1)[1],
      realYield = realYieldRange(),
      [usdt, usdc] = m.contributions,
      [usdt30, usdc30] = pair(
        'moved',
        [billions(usdt.delta30), billions(usdc.delta30)],
        [bn(Math.abs(usdt.delta30)), bn(Math.abs(usdc.delta30))]
      );
    premise(
      thinReserveGain(),
      'Chain links 1 and 2: "...this week they did, though reserves rose by much less than the account fell" and "Up over the week and the month, but only just." (needs Improving, a weekly gain under 0.25% and a Treasury fall more than twice the reserve gain)'
    );
    premise(
      creditEasedThreeWeeks(),
      'Chain link 3: "Credit has eased for three weeks" and "it has fallen for three straight weeks, after rising since late August" (needs the Chicago Fed index below zero and lower in each of the last three weeks, but not the week before)'
    );
    sized(
      'high',
      { 'the real yield': realYield.position },
      'Chain link 3: "...while safe yields stay high."'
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
      supplyFellFaster(),
      'Chain link 4: "Supply fell over the month, and faster in the latest week." (needs a 30-day fall with over half of it in the last seven days)'
    );
    premise(
      onlyBtcMeetsTest(),
      'Chain link 5: "BTC does and ETH does not, so the reading is Mixed." (needs BTC at 1.5 times or more, ETH wider but under 1.5 times, and market risk Mixed)'
    );
    premise(
      btcBreak(),
      'Chain link 5: "The break came between 3 December and 6 December, and BTC has recovered part of it since." (needs the fall between those dates to be at least the 30-day fall, and the latest price between the two)'
    );
    premise(
      m.reserve4w > 0 && m.stable30 < 0 && p[0].change30 < 0 && p[1].change30 < 0,
      'Chain link 6: "Bank funding eased while crypto lost value." (needs higher reserves over four weeks, lower supply and lower prices over 30 days)'
    );
    return [
      {
        title: `The Treasury’s account ${word('moved', fredBillions(m.tgaWeek))} and bank reserves ${word('were', fredBillions(m.reserveWeek))}.`,
        confidence: 'Moderate',
        what: `The Treasury General Account, the government’s checking account at the Fed, ${change('moved', fredBillions(m.tgaWeek), bn(Math.abs(m.tgaWeek) * 1e6))} in the week to ${dateLabel(m.reserveDate)}, to ${bn(m.tga * 1e6)}. Bank reserves ${change('were', fredBillions(m.reserveWeek), bn(Math.abs(m.reserveWeek) * 1e6))} over the same week.`,
        why: 'When the Treasury pays out more than it takes in, the cash lands in bank accounts and reserves rise. The two lines usually move against each other, and this week they did, though reserves rose by much less than the account fell.',
        mechanism:
          'Treasury spending moves money out of its Fed account and into commercial banks, which adds to reserves. Tax receipts and new borrowing do the reverse.',
        caveat:
          'Other items on the Fed’s balance sheet also move reserves. One week of weekly averages cannot show which of them offset the Treasury’s cash.',
        method:
          'Compares WTREGEN and WRESBAL on the same weekly-average dates. They are two sides of one ledger, so the moves are not separate injections to add together.',
      },
      {
        title: 'Up over the week and the month, but only just.',
        confidence: 'Moderate',
        what: `Bank reserves, the cash banks hold at the Fed, stood at $${(m.reserve / 1e6).toFixed(3)}tn, ${pct(m.reserveWeekPct)} in a week and ${pct(m.reserve4w)} over four weeks.`,
        why: 'Both changes are positive, which is all the rule asks for, so the reading moves from Neutral to Improving. The rule does not say the move is large.',
        mechanism: 'Easier funding can support risk-taking, as long as lenders want to take the risk.',
        caveat:
          'A bigger total does not mean every bank can borrow more cheaply, or that crypto receives new money.',
        method: 'The Improving, Neutral and Restrictive rule is set out on the Methodology page.',
        methodLink: [BASE + 'methodology/#gauges', 'How readings work'],
      },
      {
        title: 'Credit has eased for three weeks, while safe yields stay high.',
        confidence: 'Moderate',
        what: `The Chicago Fed’s financial conditions index is ${minus(nfci, 3)}. Below zero means looser than average, and it has fallen for three straight weeks, after rising since late August. The 10-year real yield, what Treasuries pay after inflation, is ${yl.toFixed(2)}%, near the top of its three-year range.`,
        why: `Loose credit helps risk assets and a ${yl.toFixed(2)}% real yield competes with them, so this link pulls both ways.`,
        mechanism:
          'Cheap credit can fund risk. A higher safe return raises the bar for assets such as bitcoin that pay no interest.',
        caveat: 'The index partly reflects asset prices itself, so moving with crypto is not proof of cause.',
        method:
          'Reads the index level against zero separately from its direction. A real yield is an opportunity-cost signal, not a valuation formula.',
      },
      {
        title: 'Supply fell over the month, and faster in the latest week.',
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
        what: `Volatility, how much the price swings, moved from ${p[0].previousVol.toFixed(0)}% to ${p[0].currentVol.toFixed(0)}% for BTC and from ${p[1].previousVol.toFixed(0)}% to ${p[1].currentVol.toFixed(0)}% for ETH, on an annual scale. The break came between 3 December and 6 December, and BTC has recovered part of it since.`,
        why: 'The Elevated rule needs both assets to swing at least 1.5 times as much as in the previous 30 days. BTC does and ETH does not, so the reading is Mixed.',
        mechanism:
          'Falling prices with wider swings can pressure leveraged positions, but prices alone cannot show their size.',
        caveat:
          'Prices alone cannot show how much borrowed money or market depth there is. See Limitations below.',
        method: 'The Elevated, Mixed and Easing thresholds are set out on the Methodology page.',
        methodLink: [BASE + 'methodology/#gauges', 'How readings work'],
      },
      {
        title: 'Bank funding eased while crypto lost value. A portfolio is a separate question.',
        confidence: 'Low',
        what: `Reserves are ${word('level', m.reserve4w)} over four weeks, yet stablecoin supply ${word('supply', m.stable30, 2)} and crypto prices ${word('were', p[0].change30)}. Easier bank funding did not show up in either. What that does to any one portfolio depends on things this site cannot see.`,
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
  // Charts that share a range control and a crosshair: the buttons sit above all of them.
  const linked = (series, body) => `<div data-linked>${MonitorCharts.ranges(series, 'Chart range')}
    ${body}</div>`;
  function table(rows, unit) {
    return `<div class="table-wrap evidence-table">
      <table><caption>${unit}, source observations</caption>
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
    return `<article class="chart-card" id="${anchor}"><p class="chart-question">${question}</p>
      <h3>${answer}</h3>
      <p class="why">${why}</p>
      <p class="metric"><strong>${value}</strong><span>${comparison}</span></p>
      ${MonitorCharts.plot(s.observations, { ...opts, label: s.label })}
      <p class="axis-note">${s.unit === 'Millions of USD' ? 'Axis in ' + (opts.divisor === 1e6 ? '$tn' : '$bn') : s.unit}${opts.zero ? '. Zero is the historical average.' : '. The vertical axis does not start at zero.'}</p>
      <p class="source-line">${link(s.url, s.source)}<span>Observed ${dateFull(s.observations.at(-1)[0])}</span>${s.releasedAt ? `<span>Released ${dateFull(s.releasedAt)}</span>` : ''}</p>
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
      onlyBtcMeetsTest(),
      'Macro, market risk intro: "BTC’s daily swings are at least 1.5 times as wide... and ETH’s are not, so the reading is Mixed." (needs BTC at 1.5 times or more, ETH wider but under 1.5 times, and market risk Mixed)'
    );
    return `<section id="market-risk" class="risk-anchor question-block">
      ${questionHead(gauges.risk, 'Are markets calm?', pricesTitle('Macro, market risk heading'), `${n} daily prices of each`)}
      <p class="section-text">BTC ${b30} over 30 days and ETH ${e30}. BTC’s daily swings are at least 1.5 times as wide as in the previous 30 days and ETH’s are not, so the reading is Mixed. Prices alone cannot show borrowing or market depth.</p>
      <div class="risk-comparison">
      ${m.prices
        .map(
          (p) => `<article>
        <h3>${p.symbol}</h3>
        <p class="risk-change">${pct(p.change30)} over 30 days</p>
        <dl class="vol"><div><dt>Volatility, previous 30 days</dt><dd>${p.previousVol.toFixed(0)}%</dd></div><div class="latest"><dt>Volatility, latest 30 days</dt><dd>${p.currentVol.toFixed(0)}%</dd></div></dl>
        <p class="fine">${Math.abs(p.drawdown) < 0.05 ? 'At its highest daily price of the last ' + n + ' days.' : Math.abs(p.drawdown).toFixed(1) + '% below its highest daily price of the last ' + n + ' days.'}</p></article>`
        )
        .join('')}</div>
      <p class="fine">Volatility is how much the price swings, on an annual scale.</p>
      <p class="source-line">${data.market.assets.map((a) => link(a.url, 'CoinGecko, ' + a.symbol)).join('')}<span>Through ${dateFull(m.prices[0].date)}, 00:00 UTC, intraday tail excluded</span></p>
      ${detail(
        'View evidence table',
        `<div class="table-wrap">
        <table>
        <thead>
        <tr><th scope="col">Asset</th><th scope="col">USD price</th><th scope="col">7 days</th><th scope="col">30 days</th><th scope="col">30-day volatility</th></tr></thead>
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
      range = `${monthYear(firstDate)} to ${monthYear(lastDate)}`;
    const nfci = data.series.NFCI.observations.at(-1)[1],
      ys = data.series.DFII10.observations.filter((r) => r[1] !== null),
      yl = ys.at(-1)[1],
      move = yl - ys[0][1];
    premise(
      thinReserveGain(),
      'Macro, money heading, Treasury cash chart and What it means paragraph 1: "Reserves did rise this week, but by much less." and "Improving is the right label and a thin one." (needs Improving, a weekly gain under 0.25% and a Treasury fall more than twice the reserve gain)'
    );
    premise(
      twoDownThenUp() && m.reserve4w > 0,
      'Macro, bank reserves chart: "Two weekly gains after two weekly drops. The first gain was the larger..." (needs two weekly falls, then two rises, the second smaller, and higher reserves over four weeks)'
    );
    premise(
      creditEasedThreeWeeks(),
      'Macro, price-of-risk heading, financial conditions chart and What it means paragraph 2: "Credit has eased for three weeks" (needs the Chicago Fed index below zero and lower in each of the last three weeks, but not the week before)'
    );
    const realYield = realYieldRange();
    sized(
      'high',
      { 'the real yield': realYield.position },
      'Macro, price-of-risk heading: "Credit has eased for three weeks, but safe yields are high."'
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
    return `${top()}
      ${lead(`Bank reserves ${change('were', m.reserve4w, size(m.reserve4w))} in four weeks, to $${(m.reserve / 1e6).toFixed(3)}tn.`, 'Four links of the chain live on this page: government cash, bank reserves, credit conditions and crypto price swings. Each section answers one question, and the exact values sit under every chart.')}
      ${locator([1, 2, 3, 5])}
      <section class="question-block" id="money">
      ${questionHead(gauges.dollar, 'Is money getting easier?', `The Treasury’s account ${word('moved', fredBillions(m.tgaWeek))} and reserves ${word('were', fredBillions(m.reserveWeek))}.`, `Two charts, ${range}`)}
      ${linked(
        [data.series.WRESBAL.observations, data.series.WTREGEN.observations],
        `<div class="chart-grid">
      ${macroCard('WRESBAL', 'reserves', 'Bank reserves: the cash banks hold at the Fed', 'Two weekly gains after two weekly drops.', `The first gain was the larger, and together they leave reserves ${word('above', m.reserve4w)} their level four weeks ago.`, '$' + (m.reserve / 1e6).toFixed(3) + 'tn', `${signedBn(m.reserveWeek * 1e6)} (${pct(m.reserveWeekPct)}) in one week`, 'Use weekly-average balances consistently. Reserves are one bank-liquidity proxy; private credit, offshore dollars and reserve distribution also matter.', { divisor: 1e6, prefix: '$', suffix: 'tn', precision: 3 })}
      ${macroCard('WTREGEN', 'treasury', 'Treasury cash: the government’s account at the Fed', bySign(fredBillions(m.tgaWeek), 1, 'The Treasury built up its account.', 'The Treasury drew down its account.', 'The Treasury’s account held level.'), 'Cash leaving the Treasury’s account usually shows up in bank reserves. Reserves did rise this week, but by much less. The two series cannot prove the whole link.', bn(m.tga * 1e6), `${signedBn(m.tgaWeek * 1e6)} (${pct(m.tgaWeekPct)}) in one week`, 'WTREGEN measures the Treasury General Account at the Fed as a weekly average. Compare with reserve balances on the same dates. The two moves are not independent injections; this is a potential channel, not complete attribution.', { divisor: 1e3, prefix: '$', suffix: 'bn', precision: 1 })}</div>`
      )}</section>
      <section class="question-block" id="price-of-risk">
      ${questionHead(null, 'Is risk still cheap to take?', 'Credit has eased for three weeks, but safe yields are high.', `Two charts, ${range}`)}
      ${linked(
        [data.series.NFCI.observations, data.series.DFII10.observations],
        `<div class="chart-grid">
      ${macroCard('NFCI', 'conditions', 'Financial conditions index, from the Chicago Fed', 'Looser than average, and easing again since late November.', 'Below zero means borrowing is easier than usual across U.S. markets, though not equally everywhere. The index rose from late August to late November and has fallen every week since.', minus(nfci, 3), 'Below zero is looser than average', 'Distinguish the index level from its direction of change. The NFCI combines broad U.S. financial indicators, partly reflects market prices and can be revised.', { zero: true, zeroLabel: 'Historical average', precision: 3 })}
      ${macroCard('DFII10', 'real-yields', '10-year real yield: what Treasuries pay after inflation', 'Real yields sit near the top of a three-year range.', 'A higher safe return makes assets that pay no interest, such as bitcoin, less attractive to hold.', yl.toFixed(2) + '%', `${bySign(move, 2, `Up ${Math.abs(move).toFixed(2)} percentage points`, `Down ${Math.abs(move).toFixed(2)} percentage points`, 'Unchanged')} since ${dateFull(ys[0][0])}`, 'A basis point is 0.01 percentage points. The 10-year inflation-indexed constant-maturity yield is an opportunity-cost indicator. No causal coefficient or price forecast is inferred.', { precision: 2, suffix: '%' })}</div>`
      )}</section>
      ${risk()}
      ${closing([`Improving is the right label and a thin one. The rule asks for a positive week and a positive four weeks, and reserves gave it ${pct(m.reserveWeekPct)} and ${pct(m.reserve4w)}. The Treasury’s account ${change('moved', fredBillions(m.tgaWeek), bn(Math.abs(m.tgaWeek) * 1e6))} in the same week, so other items on the Fed’s balance sheet offset most of it.`, 'Credit conditions are looser than their long-run average and have eased for three weeks, while the 10-year real yield is near the top of its three-year range. None of that is a crypto signal by itself. These series describe separate channels, and nothing here establishes that they move crypto prices.'], 'Reserves keep rising by more than a fraction of a percent a week, and the real yield comes off the top of its range.', 'Reserves turn down over the week and the four weeks together, or the Chicago Fed index resumes its climb toward zero.')}`;
  }
  function stablecoins() {
    const delta = m.contributions.reduce((s, a) => s + a.delta30, 0),
      g = gauges.stablecoin,
      week = { flat: 'Broadly flat', up: 'Up', down: 'Down' }[weekMove()],
      [usdt, usdc] = m.contributions,
      cap = (w) => w[0].toUpperCase() + w.slice(1),
      w30 = word('week', m.stable30, 2),
      w90 = word('week', m.stable90),
      horizons =
        w30 === w90 && w30 === weekMove()
          ? `${cap(w30)} over 7, 30 and 90 days.`
          : `${cap(w30)} over 30 ${w30 === w90 ? 'and 90 days' : `days, ${w90} over 90 days`}, ${weekMove()} over the week.`;
    premise(
      supplyFellFaster() && m.stable90 < 0,
      'Stablecoins, headline and What it means paragraph 1: "More than half of it left in the latest week" and "Supply is lower over 30 days and over 90" (needs falls over 7, 30 and 90 days, with over half of the 30-day fall in the last seven)'
    );
    premise(
      usdt.change7 < 0 && usdc.change7 < 0,
      'Stablecoins, What it means paragraph 2: "It was a pause: both tokens were lower in the latest week" (needs both tokens lower over seven days)'
    );
    premise(
      floorSignalFailed(),
      'Stablecoins, What it means paragraph 2: "...it was positive between 10 December and 15 December, and supply has since fallen to its lowest level in the year of data shown." (needs a positive seven-day change on each of those days and the latest supply as the lowest shown)'
    );
    premise(
      m.states.stablecoin === 'Contracting',
      'Stablecoins, What would change our view: "...the 30-day change climbs back above −0.5%" (needs Contracting)'
    );
    return `${top()}
      ${lead(`${bySign(billions(delta), 1, `${bn(Math.abs(delta))} entered USDT and USDC in 30 days.`, `${bn(Math.abs(delta))} left USDT and USDC in 30 days.`, 'USDT and USDC supply was flat over 30 days.')} More than half of it in the latest week.`, 'Stablecoins are crypto tokens built to hold $1. This page follows the two largest, Tether’s USDT and Circle’s USDC, to see whether dollars are moving onto blockchains and how each token’s supply changed.')}
      ${locator([4])}
      <p class="scope-note"><strong>Scope.</strong> USDT + USDC at $1 face value. Core settlement dollars, not total stablecoin liquidity.</p>
      <section class="question-block" id="onchain">
      ${questionHead(g, 'Are dollars moving onchain?', g.why, `USDT + USDC, daily, ${dateFull(m.supply[0][0])} to ${dateFull(m.stableDate)}`)}
      <div class="stable-layout">
      <article class="chart-card" id="supply"><p class="chart-question">USDT + USDC in circulation, counted at $1 each</p>
      <h3>${horizons}</h3>
      <p class="why">Fewer tokens in circulation means fewer dollars available to use onchain. It does not show that anyone sold crypto.</p>
      <p class="metric"><strong>${bn(m.supplyNow)}</strong><span>${signedBn(delta)} over 30 days</span></p>
      ${linked([m.supply], MonitorCharts.plot(m.supply, { divisor: 1e9, prefix: '$', suffix: 'bn', precision: 1, label: 'Combined USDT and USDC circulating supply' }))}
      <p class="axis-note">Axis in $bn at face value. The vertical axis does not start at zero.</p>
      <div class="horizon-row">
      <div><span>7 days</span><strong>${pct(m.stable7, 2)}</strong><small>${week}</small></div>
      <div><span>30 days</span><strong>${pct(m.stable30, 2)}</strong><small>${m.stableState}</small></div>
      <div><span>90 days</span><strong>${pct(m.stable90)}</strong><small>${bySign(m.stable90, 1, 'Above its level 90 days earlier', 'Below its level 90 days earlier', 'Unchanged from 90 days earlier')}</small></div></div>
      <p class="source-line">${link(data.stablecoins.url, 'DefiLlama, circulating supply')}<span>Observed ${dateFull(m.stableDate)}, 00:00 UTC</span></p>
      ${detail(
        'View evidence table',
        table(m.supply, 'USDT + USDC units at $1') +
          `<p class="link-list">${data.stablecoins.assets.map((a) => link(a.url, a.symbol + ' source history')).join('')}</p>`
      )}
      ${detail('Methodology', '<p>Sum totalCirculating.peggedUSD for USDT and USDC on matching daily timestamps. Compare exact dates 7, 30 and 90 days earlier. No price adjustment, averaged percentage change, backward reconstruction or chain-level summation is used. Missing required dates withhold the result.</p><p>The 30-day change sets the state: above +0.5% Expanding, below −0.5% Contracting, otherwise Stable. The band is an editorial convention, not a forecast model.</p>')}</article>
      <aside class="callout" aria-labelledby="tokens-title"><h3 id="tokens-title">How each token changed</h3>
      <p class="statement">${ReadingCopy.contributionHeadline(m.contributions, signedBn)}</p>
      <p>Issuer changes may offset each other. Combined supply shows potential onchain dollar capacity, not where those dollars are used.</p>
      <div class="contributions">
      ${m.contributions.map((a) => `<div><span>${a.symbol}</span><strong>${signedBn(a.delta30)}</strong><small>30-day supply change</small></div>`).join('')}</div>
      <p class="source-line"><span>Matched daily histories, ${dateLabel(MonitorMetrics.shift(m.stableDate, -30))} to ${dateLabel(m.stableDate)}</span></p>
      ${detail('Why this universe?', '<p>A fixed USDT + USDC universe avoids treating every USD-tagged product as equivalent cash. Wider aggregates can include synthetic dollars and tokenized yield products. This proxy excludes those and smaller issuers, so it must not be described as the entire stablecoin market.</p>')}
      ${detail(
        'What supply cannot tell us',
        `<p>Issuance may serve payments, savings, collateral or trading. Supply counts tokens; it does not assess issuers’ reserves or redemption terms, or show cash entering risk assets. Material peg or redemption stress would invalidate the face-value liquidity interpretation.</p>
        <p>Issuer transparency pages: ${link('https://tether.to/en/transparency/', 'Tether')} and ${link('https://www.circle.com/transparency', 'Circle')}</p>`
      )}</aside></div></section>
      ${closing([`Supply is ${size(m.stable30)} ${word('than', m.stable30, 2)} 30 days ago and ${size(m.stable90)} ${word('than', m.stable90)} 90 days ago, and the latest week alone was ${pct(m.stable7)}. Over 30 days USDT ${change('moved', billions(usdt.delta30), bn(Math.abs(usdt.delta30)))} and USDC ${change('moved', billions(usdc.delta30), bn(Math.abs(usdc.delta30)))}.`, `The last edition called a flat week a pause and not yet a floor. It was a pause: both tokens were lower in the latest week, USDT ${pct(usdt.change7)} and USDC ${pct(usdc.change7)}. What the data cannot say is why. Redemptions can reflect traders leaving, treasuries moving cash, or holders switching to a token outside this two-coin universe, and supply alone does not separate them. A positive seven-day change for the two together is a first sign of a floor and not proof of one: it was positive between 10 December and 15 December, and supply has since fallen to its lowest level in the year of data shown.`], 'The seven-day change turns positive and the 30-day change climbs back above −0.5%, with redemptions still working normally.', 'Supply keeps falling over seven days as well as 30, or a peg or redemption problem makes counting tokens at $1 the wrong assumption.')}`;
  }
  // The item's Federal Register document number (npm run check-policy reads that record). sec.gov refuses
  // scripts, so for an SEC page the Federal Register is where the stage was checked; the label says so.
  const frLabel = (p) =>
    p.frDocument
      ? `<p>Federal Register document ${esc(p.frDocument)}${/^https:\/\/www\.sec\.gov\//.test(p.url) ? ', stage checked via the Federal Register' : ''}</p>`
      : '';
  // The policy items on one calendar: a bar from publication to the comment deadline or, for a final rule,
  // to the date it takes effect, with the date the edition was checked across all of them.
  function timeline() {
    const day = (d) => Date.parse(d),
      ends = data.policy.map((p) => p.effectiveDate || p.commentDeadline),
      first = data.policy.map((p) => p.publishedAt).sort()[0],
      // The check date stays on the calendar even when every item is behind it.
      last = [...ends, data.reviewedAt].sort().at(-1),
      lo = Date.UTC(Number(first.slice(0, 4)), Number(first.slice(5, 7)) - 1, 1),
      hi = Date.UTC(Number(last.slice(0, 4)), Number(last.slice(5, 7)), 1),
      at = (t) => (((t - lo) / (hi - lo)) * 100).toFixed(2),
      months = [];
    for (let d = new Date(lo); d.getTime() < hi; d.setUTCMonth(d.getUTCMonth() + 1))
      months.push([d.getTime(), d.toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' })]);
    const checked = at(day(data.reviewedAt)),
      rows = data.policy.map((p, i) => {
        const final = p.status === 'Final',
          stage = final ? 'final' : p.commentDeadline >= data.reviewedAt ? 'open' : 'closed',
          label = final
            ? `Takes effect ${dateFull(ends[i])}`
            : `Comments ${stage === 'open' ? 'close' : 'closed'} ${dateFull(ends[i])}`;
        return `<li class="${stage}"><a href="#policy-${esc(p.id)}">${esc(p.title)}</a>
        <span class="lane" aria-hidden="true"><i class="bar" style="left:${at(day(p.publishedAt))}%;width:${(at(day(ends[i])) - at(day(p.publishedAt))).toFixed(2)}%"></i><i class="now" style="left:${checked}%"></i></span>
        <span class="when">${label}</span></li>`;
      });
    return `<div class="timeline">
      <div class="timeline-months" aria-hidden="true"><span></span><span class="lane">${months.map(([t, name]) => `<i style="left:${at(t)}%">${name}</i>`).join('')}</span><span></span></div>
      <ol>${rows.join('')}</ol>
      <p class="fine">Each bar runs from Federal Register publication to the comment deadline, or to the date a final rule takes effect. The upright line is the date this edition was checked, ${dateFull(data.reviewedAt)}.</p></div>`;
  }
  function policy() {
    const { closed, of } = proposalsClosed();
    premise(
      closed === 4 && of === 5 && data.policy.filter((p) => p.status === 'Final').length === 2,
      `Policy, headline and What it means: "A second stablecoin rule is final. Both apply from 18 January." and "The other five items are proposals... the other four have closed" (needs two final rules and five proposals, four of them closed; ${closed} of ${of} closed)`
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
    return `${top()}
      ${lead('A second stablecoin rule is final. Both apply from 18 January.', `U.S. rules shape who can issue, sell and hold crypto. This page reads ${items}: who each one affects, when public comments close or a rule takes effect, and what to watch next.`)}
      ${locator(['policy'])}
      <section class="question-block" id="proposals">
      ${questionHead(g, 'Are the rules getting clearer?', `${items[0].toUpperCase() + items.slice(1)}, read by who they affect`, `${env.summary} ${env.confidence} confidence.`)}
      <p class="policy-note">A comment deadline is when public feedback closes. It is not the date a rule takes effect. A final rule shows the date it takes effect instead.</p>
      ${timeline()}
      ${data.policy
        .map(
          (p) => `<article class="policy-item" id="policy-${esc(p.id)}">
        <dl class="policy-dates"><div><dt>Status</dt><dd class="badge${final(p) ? ' final' : ''}">${p.status}</dd></div>
        <div><dt>${final(p) ? 'Issued' : 'Proposed'}</dt><dd>${dateFull(p.date)}</dd></div>
        <div><dt>${final(p) ? 'Takes effect' : `Comments ${p.commentDeadline < data.reviewedAt ? 'closed' : 'close'}`}</dt><dd><strong>${dateFull(final(p) ? p.effectiveDate : p.commentDeadline)}</strong></dd></div></dl>
        <div><p class="chart-question">${p.title}</p>
        <h3>${p.answer}</h3>
        <p>${p.why}</p>
        <dl class="policy-facts"><div><dt>Who is affected</dt><dd>${p.who}</dd></div>
        <div><dt>What to watch</dt><dd>${p.watch}</dd></div></dl>
        ${detail(
          'Evidence',
          `<p>${p.facts}</p>
          <p>${link(p.url, p.source + ', official record')}</p>
          ${frLabel(p)}
          <p>${p.date === p.publishedAt ? '' : 'Issued ' + dateFull(p.date) + '. '}Published ${dateFull(p.publishedAt)}.${final(p) ? ' Takes effect ' + dateFull(p.effectiveDate) + '.' : ''} Checked ${dateFull(data.reviewedAt)}.</p>`
        )}
        ${detail(
          'Methodology and caveat',
          `<p>${p.caveat}</p>
          <p>Legal stage and ${final(p) ? 'the effective date come' : 'deadlines come'} from the primary publication. Business implications are analysis. Assess clarity separately from permissiveness. Confidence: ${env.confidence}. ${final(p) ? 'A final rule is adopted but does not apply before its effective date.' : 'A comment deadline is neither an adoption date nor an effective date.'}</p>`
        )}</div></article>`
        )
        .join('')}
      <div class="policy-context">
      ${detail(
        'Other documents from the record',
        `<p>Four related documents have closed for comment, and none has been finalized since. The Federal Reserve’s two GENIUS Act proposals of 29 September and Treasury’s interim final rule of 30 September on reviewing state stablecoin certifications closed on 30 November. The CFTC’s advance notice of 13 October on crypto asset transactions and markets closed on 14 December. An advance notice asks for views before any rule is proposed.</p>
        <p>The Labor Department published a final rule on 10 December, effective 16 February 2027, on how retirement-plan managers choose investment options. It sets no blanket rule for or against funds that invest in digital assets. FinCEN’s order of 10 November prohibiting certain transfers involving MEXC Global, which operates outside the United States, has applied since 10 December.</p>
        <p class="link-list">${link('https://www.federalregister.gov/documents/2026/09/29/2026-19860/implementing-the-federal-reserve-boards-responsibilities-under-the-genius-act', 'Federal Reserve proposal')}${link('https://www.federalregister.gov/documents/2026/09/29/2026-19899/application-procedures-for-board-supervised-insured-depository-institutions-seeking-approval-for-a', 'Federal Reserve application procedures')}${link('https://www.federalregister.gov/documents/2026/09/30/2026-19966/forms-and-procedures-for-review-of-state-certifications-by-the-stablecoin-certification-review', 'Treasury interim final rule')}${link('https://www.federalregister.gov/documents/2026/10/13/2026-20888/regulation-crypto-asset-transactions-and-regulation-crypto-asset-markets', 'CFTC advance notice')}${link('https://www.federalregister.gov/documents/2026/12/10/2026-25049/fiduciary-duties-in-selecting-designated-investment-alternatives', 'Labor Department final rule')}${link('https://www.federalregister.gov/documents/2026/11/10/2026-22962/imposition-of-special-measure-prohibiting-the-transmittal-of-funds-involving-mexc-global', 'FinCEN order on MEXC Global')}</p>
        <p>These are noted from the Federal Register record and are not read in detail here.</p>`
      )}
      ${detail(
        'Existing baseline: what is already in place?',
        `<p>The GENIUS Act is an enacted statute. The SEC’s March crypto interpretation, with related CFTC guidance, is an interpretive release effective March 23, 2026. These are context, not new developments in this edition.</p>
        <p class="link-list">${link('https://www.congress.gov/bill/119th-congress/senate-bill/1582', 'GENIUS Act on Congress.gov')}${link('https://www.sec.gov/rules-regulations/2026/03/s7-2026-09', 'SEC interpretation and CFTC guidance')}</p>
        <p>This shortlist is not an exhaustive review of litigation, tax, state law or congressional market-structure negotiations.</p>`
      )}</div></section>
      ${closing(['Two of the federal bank regulators now have final rules for the stablecoin issuers they supervise, and both sets apply from 18 January, the day the GENIUS Act itself takes effect. A bank supervised by either can read its obligations today, which was not true in the summer. Issuers that answer to the Federal Reserve are still waiting for theirs, and Treasury’s rule on issuance, offer and sale is still a proposal.', 'The other five items are proposals. The SEC’s broker-dealer one is the newest and takes comments until 16 February; the other four have closed, the custody one on 7 December, and none has a final text. The fair reading is that clarity is improving, which is a narrower claim than saying U.S. crypto regulation has turned permissive.'], 'More proposals become final rules with workable eligibility terms and stated effective dates.', 'A proposal is withdrawn, a final rule narrows who can take part, or a court challenge puts the timetable in doubt.')}`;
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
      onlyBtcMeetsTest() && supplyFellFaster() && thinReserveGain(),
      'Methodology, How the three weekly changes are chosen: "...of which only BTC’s meets the 1.5 times test, the faster decline in USDT and USDC supply, and a small reserve gain that moves the reading to Improving" (needs the same conditions as the overview)'
    );
    const M = MonitorMetrics,
      byState = (id) =>
        Object.keys(M.DIRECTIONS[id])
          .map(
            (s) => `<span class="state-line"><b>${s}</b> ${M.ANSWERS[id][s]}, ${M.DIRECTIONS[id][s]}</span>`
          )
          .join(''),
      where = (x) => (x.step ? CHAIN[x.step - 1].name : 'Every link');
    return `${top()}
      ${lead('A small set of claims, a visible chain of evidence.', 'How each reading is made, what the colors mean, how fresh each source is, and what the words mean. The rules are simple and published, so anyone can check them.')}
      <section class="question-block" id="gauges">
      <div class="section-head">
      <h2>How the four readings work</h2>
      <p>No composite score or fitted weights</p></div>
      <div class="table-wrap">
      <table class="gauge-table">
      <thead>
      <tr><th scope="col">Question</th><th scope="col">Reading now</th><th scope="col">Link</th><th scope="col">State, answer and direction</th><th scope="col">Rule</th></tr></thead>
      <tbody>
      ${GAUGES.map((x) => `<tr><td data-label="Question">${x.question}</td><td data-label="Reading now">${x.term}<br>${chip(gauges[x.id])}<span class="fine">${gauges[x.id].why}</span></td><td data-label="Link">${where(x)}</td><td data-label="State, answer and direction">${byState(x.id)}</td><td class="rule" data-label="Rule">${x.rule}</td></tr>`).join('')}</tbody></table></div>
      <p class="legend"><span class="chip tailwind">Tailwind</span> <span class="chip neutral">Neutral</span> <span class="chip headwind">Headwind</span> describe the backdrop for crypto risk-taking, not advice. Three readings follow the rules above; the rulebook is our judgment.</p>
      <p class="reading-note">Confidence. High: direct evidence with few unresolved measurement issues. Moderate: a supported reading with incomplete scope, timing or transmission. Low: an interpretation that depends on unverified mechanisms or portfolio-specific information. Confidence is not the probability of a price increase.</p></section>
      <section>
      <div class="section-head">
      <h2>How each claim is built</h2>
      <p>Facts, readings and routes kept apart</p></div>
      <dl class="method-summary">
      <div><dt>Fact</dt><dd>A dated number or an official document.</dd></div>
      <div><dt>Reading</dt><dd>What it suggests about funding, access or risk.</dd></div>
      <div><dt>Route</dt><dd>How an effect might travel, and why it might not.</dd></div></dl></section>
      <section>
      <div class="section-head">
      <h2>Source coverage and freshness</h2>
      <p>Different sources have different clocks.</p></div>
      <div class="source-coverage">${[
        [
          'Fed reserves / Treasury cash',
          dateFull(m.reserveDate),
          'Weekly averages from ' + monthYear(data.series.WRESBAL.observations[0][0]),
        ],
        [
          'Financial conditions',
          dateFull(data.series.NFCI.observations.at(-1)[0]),
          'Weekly from ' + monthYear(data.series.NFCI.observations[0][0]),
        ],
        [
          'Real Treasury yield',
          dateFull(data.series.DFII10.observations.at(-1)[0]),
          'Daily from ' + monthYear(data.series.DFII10.observations[0][0]),
        ],
        [
          'USDT / USDC supply',
          dateFull(m.stableDate) + ', 00:00 UTC',
          m.supply.length + ' daily observations',
        ],
        [
          'BTC / ETH prices',
          dateFull(m.prices[0].date) + ', 00:00 UTC',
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
      ${detail('How the three weekly changes are chosen', `<p>Prioritize changes affecting funding, onchain dollar capacity and portfolio risk. This edition selects ${word('trend', m.prices[0].change30)} BTC and ETH prices with wider swings, which meet the 1.5 times test for BTC but not for ETH; the faster ${word('total', m.stable7)} in USDT and USDC supply; and a small weekly reserve ${word('total', fredBillions(m.reserveWeek))} that moves dollar liquidity to Improving. The FDIC’s final rule and the SEC’s broker-dealer proposal are covered on the Policy page. There is no numerical importance score.</p>`)}
      ${detail('How this edition was verified', '<p>FRED observations were reconciled with direct CSV exports. Stablecoin comparisons use circulating units on matched dates. Crypto volatility uses complete daily price windows with intraday observations excluded. Policy stages and comment deadlines were checked against primary publications.</p><p>Verification supports the observations. It does not establish that the proposed transmission mechanisms will occur.</p>')}
      ${detail('Why no composite classification?', '<p>A composite would require subjective weights and hide disagreement between funding, policy and price-risk signals. The four directions communicate more than a single Risk-On label in this edition.</p>')}
      ${detail('How to read the chain and its ribbon', '<p>The overview threads one ribbon through six rings, one for each link, in reading order. A ring with a reading takes the color of that reading’s direction; a link with no reading has a plain thin ring. On wide screens a second ribbon stays beside the list of links and lights the one you are reading.</p><p>The ribbon’s width, twist and motion are illustration. They do not encode flow amounts, signal strength, probability or speed. Every link’s text is in the list, so nothing depends on the ribbon: it stays still under reduced-motion settings and is left out where WebGL is not available.</p>')}</section>
      ${closing('Use this monitor to focus diligence, not to skip it. A reader should identify the conclusion quickly, see the mechanism in a minute and inspect the dated evidence in a few more. Its value comes from selecting relevant signals and stating their limits. When new observations arrive, revisit both the calculation and the interpretation; changing a number without reviewing the narrative is not an adequate research update.')}`;
  }
  // ---- The ribbon -----------------------------------------------------------------------------------------
  // The board's ribbon and, in two columns, the one pinned beside the chain. The page reads the same without
  // either: each ring has a plain CSS ring under it until the drawing is ready. Keep this query identical to
  // the two-column rule in style.css.
  const TWO_COLUMN = '(min-width: 1080px) and (min-height: 600px)';
  function bindRibbons() {
    const control = document.querySelector('.motion-control'),
      reduced = window.matchMedia('(prefers-reduced-motion: reduce)'),
      wide = window.matchMedia(TWO_COLUMN),
      ribbons = new Map();
    const setPaused = (paused) => {
      control.dataset.paused = String(paused);
      control.textContent = paused ? 'Play motion' : 'Pause motion';
    };
    setPaused(reduced.matches);
    control.addEventListener('click', () => setPaused(control.dataset.paused !== 'true'));
    reduced.addEventListener('change', () => setPaused(reduced.matches));
    const load = (home) =>
      import(BASE + 'transmission.js?v=__V__')
        .then(({ mountRibbon }) => {
          if (ribbons.has(home)) return;
          const ribbon = mountRibbon(
            home.querySelector('[data-ribbon]'),
            [...home.querySelectorAll('.ring-spot')],
            {
              control,
              onDispose: () => {
                ribbons.delete(home);
                home.classList.remove('ribbon-ready');
                if (!ribbons.size) control.hidden = true;
              },
            }
          );
          if (!ribbon) return;
          ribbons.set(home, ribbon);
          home.classList.add('ribbon-ready');
          control.hidden = false;
          if (home === map) follow();
        })
        .catch(() => {});
    const route = document.querySelector('.route'),
      map = document.querySelector('.chain-map'),
      steps = [...document.querySelectorAll('.chain-step')],
      nodes = [...map.querySelectorAll('[data-node]')];
    // Pointing at a link, or tabbing to it, lights its ring.
    for (const type of ['pointerover', 'focusin'])
      route.addEventListener(type, (e) => {
        const cell = e.target.closest('[data-link]');
        ribbons.get(route)?.setActive(cell ? Number(cell.dataset.link) : null);
      });
    for (const type of ['pointerleave', 'focusout'])
      route.addEventListener(type, () => ribbons.get(route)?.setActive(null));
    // The last link at or above the reading line is the one being read. At the foot of the page the last
    // link wins if it is on screen, since a tall window cannot lift it to the line.
    let frame = 0,
      active = -1;
    const pick = () => {
      frame = 0;
      if (!wide.matches) return;
      const line = 0.34 * window.innerHeight,
        doc = document.documentElement;
      let i = 0;
      steps.forEach((s, j) => {
        if (s.getBoundingClientRect().top <= line) i = j;
      });
      if (
        window.innerHeight + window.scrollY >= doc.scrollHeight - 2 &&
        steps.at(-1).getBoundingClientRect().top < window.innerHeight
      )
        i = steps.length - 1;
      ribbons.get(map)?.setActive(i);
      if (i === active) return;
      active = i;
      nodes.forEach((n, j) => {
        if (j === i) n.setAttribute('aria-current', 'step');
        else n.removeAttribute('aria-current');
      });
    };
    const follow = () => {
      if (!frame) frame = requestAnimationFrame(pick);
    };
    window.addEventListener('scroll', follow, { passive: true });
    window.addEventListener('resize', follow, { passive: true });
    const near = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          if (e.isIntersecting && !ribbons.has(e.target)) load(e.target);
        }),
      { rootMargin: '400px' }
    );
    near.observe(route);
    near.observe(map);
    // The drawings are released on pagehide; rebuild them when the page returns from the back/forward cache.
    window.addEventListener('pageshow', (e) => {
      if (e.persisted) [route, map].forEach((home) => home.offsetParent && load(home));
    });
    follow();
  }
  // The theme follows the system until the reader picks one; index.html applies a saved choice before the
  // first paint.
  function bindTheme() {
    const button = document.querySelector('.theme-toggle'),
      root = document.documentElement,
      system = window.matchMedia('(prefers-color-scheme: dark)'),
      now = () => root.dataset.theme || (system.matches ? 'dark' : 'light');
    if (!button) return;
    const label = () =>
      button.setAttribute('aria-label', `Switch to ${now() === 'dark' ? 'light' : 'dark'} theme`);
    button.hidden = false;
    label();
    button.addEventListener('click', () => {
      const next = now() === 'dark' ? 'light' : 'dark';
      root.dataset.theme = next;
      try {
        localStorage.setItem('theme', next);
      } catch {
        // Private windows can refuse storage; the choice then lasts for this page only.
      }
      document.querySelectorAll('meta[name=theme-color]').forEach((meta) => {
        meta.content = getComputedStyle(document.body).backgroundColor;
      });
      label();
      document.dispatchEvent(new Event('themechange'));
    });
    system.addEventListener('change', label);
  }
  // Deep links can point inside a collapsed section: open every enclosing <details>, then go there. A page
  // that opens on a deep link jumps; only a click inside the page glides (see style.css).
  function revealHash() {
    if (!location.hash) return;
    const target = document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (!target) return;
    for (let el = target; el; el = el.parentElement) if (el.tagName === 'DETAILS') el.open = true;
    target.scrollIntoView({ behavior: 'instant' });
  }
  // The build renders each page into its HTML (scripts/build.cjs), so the text is there before any script
  // runs. Here the page is computed again from the same data: that re-checks every premise, and it fills
  // the chart list. The markup is replaced only when the HTML is from another edition or build.
  const isStale = (checked) => Date.now() - Date.parse(checked + 'T23:59:59Z') > 7 * 86400000;
  const staleNotice = (checked) =>
    `<div class="notice" role="status">Historical edition, checked ${dateFull(checked)}. This interpretation has not been refreshed.</div>`;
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
        <p class="intro"><a href="${BASE}">Return to the Overview</a></p>`;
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
    MonitorCharts.reset();
    unfit.length = 0;
    buildGauges();
    const body = pages[page]();
    // A sentence typed for another direction or state is never shown: the page fails instead.
    if (unfit.length)
      throw new Error(`Narrative sentences no longer fit the data. Rewrite: ${unfit.join(' | ')}`);
    const html =
      (through > data.reviewedAt
        ? `<div class="notice" role="status">Observations through ${dateFull(through)} are newer than the narrative, last checked ${dateFull(data.reviewedAt)}. Conclusions have not yet been re-read against them.</div>`
        : '') + body;
    const painted = main.dataset?.checked === data.reviewedAt && main.dataset.build === '__V__';
    if (!painted) main.innerHTML = (stale ? staleNotice(data.reviewedAt) : '') + html;
    else if (stale) main.insertAdjacentHTML('afterbegin', staleNotice(data.reviewedAt));
    document.querySelectorAll('.site-nav a').forEach((a) => {
      a.removeAttribute('aria-current');
      if (a.dataset.page === page) a.setAttribute('aria-current', 'page');
    });
    MonitorCharts.bind(main);
    if (document.documentElement.dataset.page !== page)
      document.title = page[0].toUpperCase() + page.slice(1) + ' | Digital Asset Monitor · Jake Percy';
    if (page === 'overview') bindRibbons();
    setTimeout(revealHash, 50);
  }
  bindTheme();
  fetch(BASE + 'data.json?v=__V__')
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
      // The page in the HTML was checked when it was built. If only the data file failed to load, it stays,
      // with its charts still, and it can still say that it is out of date.
      if (!data && main.dataset?.checked) {
        if (isStale(main.dataset.checked))
          main.insertAdjacentHTML('afterbegin', staleNotice(main.dataset.checked));
        return;
      }
      main.innerHTML =
        '<h1>The evidence could not be verified.</h1><p class="intro">Interpretations are withheld because the source record did not load or a required comparison is missing. Reload to try again.</p><p class="source-line">' +
        link('https://fred.stlouisfed.org/', 'FRED') +
        link('https://defillama.com/stablecoins', 'DefiLlama') +
        '</p>';
    });
})();
