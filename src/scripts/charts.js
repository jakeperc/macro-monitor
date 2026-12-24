// The site's charts: line charts drawn at their real pixel width, the small trend lines, and the strips
// that place a value against the rule that reads it. monitor.js hands over rows and options; nothing here
// knows about a series, a state or an edition.
//
// One rule for every chart: the axis says what it shows. Gridlines sit on round numbers, a gap in the
// source stays a gap, dates are spaced to scale, and an axis that does not start at zero is said so in the
// caption monitor.js writes under the chart.
(function (root) {
  'use strict';
  const DAY = 86400000;
  const time = (d) => Date.parse(d);
  const esc = (s) =>
    String(s).replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
    );
  const dateFull = (d) =>
    new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    });

  // ---- axes ----------------------------------------------------------------------------------------------
  // Round values inside [lo, hi], about `count` of them, at steps of 1, 2, 2.5 or 5 times a power of ten.
  function ticks(lo, hi, count = 4) {
    if (!(hi > lo)) return { values: [lo], digits: 0 };
    const raw = (hi - lo) / count,
      power = 10 ** Math.floor(Math.log10(raw)),
      step = [1, 2, 2.5, 5, 10].map((s) => s * power).find((s) => s >= raw * 0.999),
      values = [];
    for (let i = Math.ceil(lo / step - 1e-9); i * step <= hi + step * 1e-9; i++)
      values.push(Number((i * step).toPrecision(12)));
    const digits = Math.max(
      0,
      ...[step].map((s) => (String(Number(s.toPrecision(6))).split('.')[1] || '').length)
    );
    return { values, digits };
  }
  // Calendar ticks: Mondays for a few weeks, month starts beyond that. The first one carries its year, and
  // a January is written as its year.
  function timeTicks(from, to, most) {
    const start = time(from),
      end = time(to),
      days = (end - start) / DAY,
      out = [];
    if (days <= 45) {
      const step = days / 7 <= most ? 7 : 14,
        first = new Date(start);
      first.setUTCDate(first.getUTCDate() + ((8 - first.getUTCDay()) % 7));
      for (let t = first.getTime(); t <= end; t += step * DAY) {
        const d = new Date(t);
        out.push({
          t,
          label: `${d.getUTCDate()} ${d.toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' })}`,
        });
      }
      return out;
    }
    const months = days / 30.44,
      step = [1, 2, 3, 6, 12].find((s) => months / s <= most) || 12,
      a = new Date(start);
    for (let y = a.getUTCFullYear(), m = 0; Date.UTC(y, m, 1) <= end; m += step) {
      if (m > 11) {
        y++;
        m -= 12;
      }
      const t = Date.UTC(y, m, 1);
      if (t < start || t > end) continue;
      const month = new Date(t).toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' });
      out.push({ t, label: m === 0 ? String(y) : out.length ? month : `${month} ${y}` });
    }
    return out;
  }

  // ---- line chart ----------------------------------------------------------------------------------------
  const plots = [];
  const DEFAULT_WIDTH = 640;
  const heightFor = (width) => (width < 480 ? 210 : 244);
  // Returns the drawing and the scales the crosshair needs. Widths are CSS pixels, so type stays the size
  // the stylesheet gives it at every screen width.
  function draw(plot, width) {
    const { rows, opts } = plot,
      {
        divisor = 1,
        prefix = '',
        suffix = '',
        precision = 1,
        zero = false,
        zeroLabel = '',
        label = '',
      } = opts,
      height = heightFor(width),
      valid = rows.filter((r) => r[1] !== null),
      values = valid.map((r) => r[1] / divisor);
    let lo = Math.min(...values, ...(zero ? [0] : [])),
      hi = Math.max(...values, ...(zero ? [0] : []));
    const pad = (hi - lo) * 0.08 || Math.abs(hi) * 0.01 || 0.01;
    lo -= pad;
    hi += pad;
    const y0 = ticks(lo, hi, height < 230 ? 3 : 4),
      number = (v, digits) =>
        (v < 0 ? '−' : '') +
        prefix +
        Math.abs(v).toLocaleString('en-US', {
          minimumFractionDigits: digits,
          maximumFractionDigits: digits,
        }) +
        suffix,
      yLabels = y0.values.map((v) => number(v, y0.digits)),
      left = Math.ceil(Math.max(...yLabels.map((l) => l.length)) * 6.7) + 12,
      right = 10,
      top = 12,
      bottom = 28,
      t0 = time(rows[0][0]),
      t1 = time(rows.at(-1)[0]),
      x = (d) =>
        left + (((typeof d === 'number' ? d : time(d)) - t0) / (t1 - t0 || 1)) * (width - left - right),
      y = (v) => top + ((hi - v) / (hi - lo)) * (height - top - bottom),
      px = (n) => n.toFixed(1);
    const segments = [];
    let segment = [];
    for (const [d, v] of rows) {
      if (v === null) {
        if (segment.length) segments.push(segment);
        segment = [];
      } else segment.push(`${px(x(d))} ${px(y(v / divisor))}`);
    }
    if (segment.length) segments.push(segment);
    // A calendar label is dropped when it would run past the plot's edge or into the one before it.
    let edge = -Infinity;
    const dates = timeTicks(rows[0][0], rows.at(-1)[0], Math.max(2, Math.floor((width - left) / 82)))
      .map((tick) => ({ ...tick, at: x(tick.t), half: tick.label.length * 3.4 }))
      .filter(({ at, half }) => {
        if (at - half < left - 6 || at + half > width || at - half < edge + 10) return false;
        edge = at + half;
        return true;
      });
    const [lastDate, lastValue] = valid.at(-1);
    const svg = `<svg class="chart" viewBox="0 0 ${width} ${height}" height="${height}" role="img" aria-label="${esc(label)}. ${valid.length} observations, ${dateFull(rows[0][0])} to ${dateFull(rows.at(-1)[0])}. Exact values are in the evidence table.">
      ${y0.values.map((v, i) => `<line class="grid" x1="${left}" x2="${width - right}" y1="${px(y(v))}" y2="${px(y(v))}"/><text class="tick" x="${left - 8}" y="${px(y(v) + 4)}" text-anchor="end">${yLabels[i]}</text>`).join('')}
      ${dates.map((d) => `<line class="tick-mark" x1="${px(d.at)}" x2="${px(d.at)}" y1="${height - bottom}" y2="${height - bottom + 5}"/><text class="tick" x="${px(d.at)}" y="${height - 6}" text-anchor="middle">${d.label}</text>`).join('')}
      ${zero ? `<line class="zero" x1="${left}" x2="${width - right}" y1="${px(y(0))}" y2="${px(y(0))}"/>${zeroLabel ? `<text class="zero-label" x="${width - right}" y="${px(y(0) + 16)}" text-anchor="end">${esc(zeroLabel)}</text>` : ''}` : ''}
      ${segments.map((s) => (s.length === 1 ? `<circle class="line-dot" cx="${s[0].split(' ')[0]}" cy="${s[0].split(' ')[1]}" r="1.5"/>` : `<path class="line" d="M${s.join('L')}"/>`)).join('')}
      <circle class="latest" cx="${px(x(lastDate))}" cy="${px(y(lastValue / divisor))}" r="4.5"/>
      <g class="cross" hidden><line y1="${top}" y2="${height - bottom}"/><circle r="5"/><rect rx="4" height="42" y="${top}"/><text class="cross-value" y="${top + 18}"></text><text class="cross-date" y="${top + 34}"></text></g></svg>`;
    return {
      svg,
      valid,
      x,
      y: (v) => y(v / divisor),
      format: (v) => number(v / divisor, precision),
      left,
      right: width - right,
    };
  }
  // A chart and its hidden slider. The slider is how a keyboard or a screen reader steps through the
  // observations; the pointer moves the same crosshair. Charts in one group move together.
  function plot(rows, opts = {}) {
    const id = plots.push({ all: rows, rows, opts }) - 1,
      drawn = draw(plots[id], DEFAULT_WIDTH),
      last = drawn.valid.length - 1;
    return `<div class="plot" data-plot="${id}">${drawn.svg}<input class="scrub" type="range" min="0" max="${last}" value="${last}" aria-label="Step through ${esc(opts.label || 'the observations')}" aria-valuetext="${dateFull(drawn.valid[last][0])}: ${drawn.format(drawn.valid[last][1])}"></div>`;
  }
  function redraw(el) {
    const p = plots[Number(el.dataset.plot)],
      width = Math.round(el.clientWidth);
    if (!width || (p.drawn && p.width === width && p.drawnRows === p.rows)) return;
    p.width = width;
    p.drawnRows = p.rows;
    p.drawn = draw(p, width);
    el.querySelector('svg').outerHTML = p.drawn.svg;
    const slider = el.querySelector('.scrub');
    slider.max = p.drawn.valid.length - 1;
    slider.value = slider.max;
  }
  const near = (rows, t) => {
    let best = 0;
    rows.forEach((r, i) => {
      if (Math.abs(time(r[0]) - t) < Math.abs(time(rows[best][0]) - t)) best = i;
    });
    return best;
  };
  function mark(el, i) {
    const p = plots[Number(el.dataset.plot)].drawn;
    if (!p) return;
    const [date, value] = p.valid[i],
      g = el.querySelector('.cross'),
      [line, dot, box, top, foot] = ['line', 'circle', 'rect', '.cross-value', '.cross-date'].map((s) =>
        g.querySelector(s)
      ),
      cx = p.x(date);
    g.removeAttribute('hidden');
    line.setAttribute('x1', cx);
    line.setAttribute('x2', cx);
    dot.setAttribute('cx', cx);
    dot.setAttribute('cy', p.y(value));
    top.textContent = p.format(value);
    foot.textContent = dateFull(date);
    const w = Math.max(top.getComputedTextLength(), foot.getComputedTextLength()) + 20,
      at = cx + 12 + w > p.right ? Math.max(p.left, cx - 12 - w) : cx + 12;
    box.setAttribute('x', at);
    box.setAttribute('width', w);
    top.setAttribute('x', at + 10);
    foot.setAttribute('x', at + 10);
    const slider = el.querySelector('.scrub');
    slider.value = i;
    slider.setAttribute('aria-valuetext', `${dateFull(date)}: ${p.format(value)}`);
  }
  const clear = (el) => el.querySelector('.cross')?.setAttribute('hidden', '');
  const group = (el) => {
    const home = el.closest('[data-linked]');
    return home ? [...home.querySelectorAll('.plot')] : [el];
  };
  function show(el, i) {
    mark(el, i);
    const t = time(plots[Number(el.dataset.plot)].drawn.valid[i][0]);
    for (const other of group(el))
      if (other !== el) mark(other, near(plots[Number(other.dataset.plot)].drawn.valid, t));
  }

  // ---- ranges --------------------------------------------------------------------------------------------
  // One row of buttons above the charts it sets. A window is offered only when it is shorter than every
  // series and holds at least eight observations of each, so a weekly series gets no one-month view.
  const RANGES = [
    ['1 month', 31],
    ['3 months', 92],
    ['1 year', 366],
  ];
  function ranges(series, name) {
    const spans = series.map((rows) => (time(rows.at(-1)[0]) - time(rows[0][0])) / DAY),
      offered = RANGES.filter(([, days]) =>
        series.every((rows, i) => days < spans[i] - 10 && (days * rows.length) / spans[i] >= 8)
      ),
      years = Math.max(1, Math.round(Math.max(...spans) / 365)),
      all = years === 1 ? '1 year' : `${years} years`,
      button = (label, days, on) =>
        `<button type="button" data-days="${days}" aria-pressed="${on}">${label}</button>`;
    return offered.length
      ? `<div class="range" role="group" aria-label="${esc(name)}">${offered.map(([l, d]) => button(l, d, false)).join('')}${button(all, 0, true)}</div>`
      : '';
  }
  function setRange(button) {
    const home = button.closest('[data-linked]'),
      days = Number(button.dataset.days);
    home.querySelectorAll('.plot').forEach((el) => {
      const p = plots[Number(el.dataset.plot)],
        from = days ? time(p.all.at(-1)[0]) - days * DAY : -Infinity;
      p.rows = days ? p.all.filter((r) => time(r[0]) >= from) : p.all;
      redraw(el);
    });
    button.parentElement
      .querySelectorAll('button')
      .forEach((b) => b.setAttribute('aria-pressed', String(b === button)));
  }

  // ---- binding -------------------------------------------------------------------------------------------
  let watcher = null;
  function bind(page) {
    if (!watcher) {
      watcher = new ResizeObserver((entries) => entries.forEach((e) => redraw(e.target)));
      // Lifting a finger fires pointerleave, so a touch readout stays until the next tap elsewhere.
      document.addEventListener('pointerdown', (e) => {
        if (!e.target.closest?.('.plot')) document.querySelectorAll('.plot').forEach(clear);
      });
      document.addEventListener('click', (e) => {
        const button = e.target.closest?.('.range button');
        if (button && button.getAttribute('aria-pressed') !== 'true') setRange(button);
      });
    }
    page.querySelectorAll('.plot').forEach((el) => {
      redraw(el);
      watcher.observe(el);
      const slider = el.querySelector('.scrub'),
        point = (e) => {
          const p = plots[Number(el.dataset.plot)].drawn;
          if (!p) return;
          const box = el.getBoundingClientRect(),
            t0 = time(p.valid[0][0]),
            a = p.x(p.valid[0][0]),
            b = p.x(p.valid.at(-1)[0]),
            t = t0 + ((e.clientX - box.left - a) / (b - a || 1)) * (time(p.valid.at(-1)[0]) - t0);
          show(el, near(p.valid, t));
        };
      el.addEventListener('pointermove', point);
      el.addEventListener('pointerdown', point);
      el.addEventListener('pointerleave', (e) => {
        if (e.pointerType !== 'touch') group(el).forEach(clear);
      });
      slider.addEventListener('focus', () => {
        if (slider.matches(':focus-visible')) show(el, Number(slider.value));
      });
      slider.addEventListener('input', () => show(el, Number(slider.value)));
      slider.addEventListener('blur', () => group(el).forEach(clear));
    });
  }
  const reset = () => (plots.length = 0);

  // ---- small marks ---------------------------------------------------------------------------------------
  // A trend line with no axis: its caption says what it spans and that it is drawn to its own scale.
  function spark(rows) {
    const pts = rows.filter((r) => r[1] !== null),
      values = pts.map((r) => r[1]),
      lo = Math.min(...values),
      hi = Math.max(...values),
      t0 = time(pts[0][0]),
      t1 = time(pts.at(-1)[0]),
      x = (d) => ((time(d) - t0) / (t1 - t0 || 1)) * 200,
      y = (v) => 37 - ((v - lo) / (hi - lo || 1)) * 34;
    return `<span class="spark" aria-hidden="true"><svg viewBox="0 0 200 40" preserveAspectRatio="none"><path d="M${pts.map((r) => `${x(r[0]).toFixed(1)} ${y(r[1]).toFixed(1)}`).join('L')}" vector-effect="non-scaling-stroke"/></svg><i style="top:${((y(values.at(-1)) / 40) * 100).toFixed(1)}%"></i></span>`;
  }
  // Where each value sits against its rule. zones: [{ to, name, tone }] in order, the last one ending at hi;
  // marks: [{ name, value, text }], one line each, so two close values never overlap.
  function strip({ lo, hi, zones, marks }) {
    const at = (v) => Math.max(0, Math.min(100, ((v - lo) / (hi - lo)) * 100));
    let from = lo;
    const parts = zones.map((z) => {
      const part = { ...z, left: at(from), width: at(z.to ?? hi) - at(from) };
      from = z.to ?? hi;
      return part;
    });
    const track = parts
      .map(
        (p) =>
          `<i class="zone ${p.tone}" style="left:${p.left.toFixed(1)}%;width:${p.width.toFixed(1)}%"></i>`
      )
      .join('');
    return `<div class="strip">${marks
      .map(
        (m) =>
          `<div class="strip-row"><span>${esc(m.name)}</span><span class="track" aria-hidden="true">${track}<b style="left:${at(m.value).toFixed(1)}%"></b></span><strong>${esc(m.text)}</strong></div>`
      )
      .join('')}<div class="strip-row strip-names" aria-hidden="true"><span></span><span class="track">${parts
      .filter((p) => p.width >= 18)
      .map((p) => `<i style="left:${(p.left + p.width / 2).toFixed(1)}%">${esc(p.name)}</i>`)
      .join('')}</span><strong></strong></div></div>`;
  }

  const api = { plot, ranges, spark, strip, bind, reset, ticks, timeTicks };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.MonitorCharts = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
