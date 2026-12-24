import * as THREE from './vendor/three.module.min.js';

// The ribbon: a band of engraved line-work that threads one ring for each link of the chain.
//
// What it encodes, and all it encodes: the order of the six links, and the direction of a reading. A ring
// with a computed or judged reading is wound in that direction's color, and the ribbon takes the color as it
// passes through; a link with no reading has a plain thin ring. Width, twist, crossings and motion are
// illustration. They never stand for an amount, a strength, a speed or a probability, and the page says so.
//
// The stylesheet decides the layout, not this file. Each ring is drawn around an element (.ring-spot) that
// sits in the page's own flow, --ribbon-axis on the host says which way the ribbon runs, and --ribbon-half
// how wide it swells. Every link's text is in the page, so nothing depends on the drawing.
const LINKS = 6;
const STRANDS = 26; // per twist direction
const STEPS = 420; // points along each strand
const WINDINGS = 34; // turns of line around each measured ring
const RING_STEPS = 1100;
const FRAME = 1000 / 30;

const vertexRibbon = `
  attribute vec3 seed; // position along the ribbon 0..1, phase, twist direction
  uniform float uLength, uHalf, uTurn, uTime, uSigma, uEnds, uReveal, uDpr;
  uniform vec2 uSize;
  uniform float uMid, uVertical;
  uniform float uAt[${LINKS}], uRing[${LINKS}], uHas[${LINKS}], uOn[${LINKS}];
  uniform vec3 uTone[${LINKS}], uInk;
  varying vec4 vColor;
  void main() {
    float s = seed.x * uLength;
    float width = uHalf;
    float held = 0.0;
    float lit = 0.0;
    vec3 ink = uInk;
    for (int i = 0; i < ${LINKS}; i++) {
      float d = (s - uAt[i]) / uSigma;
      float g = exp(-d * d);
      width = mix(width, uRing[i] * 0.56, g);
      ink = mix(ink, uTone[i], uHas[i] * smoothstep(0.02, 0.75, g));
      held = max(held, g);
      lit = max(lit, g * uOn[i]);
    }
    float a = seed.y + seed.z * s * uTurn + uTime;
    float across = (0.8 * sin(a) + 0.2 * sin(2.0 * a - seed.z * s * uTurn * 0.5)) * width;
    float depth = cos(a);
    vec2 p = uVertical > 0.5 ? vec2(uMid + across, s) : vec2(s, uMid + across);
    gl_Position = vec4(p.x / uSize.x * 2.0 - 1.0, 1.0 - p.y / uSize.y * 2.0, -depth * 0.4, 1.0);
    float fade = uEnds > 0.0 ? smoothstep(0.0, uEnds, s) * smoothstep(0.0, uEnds, uLength - s) : 1.0;
    float shown = smoothstep(seed.x - 0.06, seed.x, uReveal * 1.06);
    float alpha = mix(0.16, 0.62, (depth + 1.0) * 0.5) * mix(1.0, 1.25, held) * uDpr;
    vColor = vec4(ink, min(1.0, alpha + lit * 0.25) * fade * shown);
  }`;
const vertexRing = `
  attribute vec2 seed; // angle around the ring, link index
  uniform vec2 uSize;
  uniform float uMid, uVertical, uTime, uReveal, uLength, uDpr;
  uniform float uAt[${LINKS}], uRing[${LINKS}], uHas[${LINKS}], uOn[${LINKS}];
  uniform vec3 uTone[${LINKS}], uInk;
  varying vec4 vColor;
  void main() {
    int i = int(seed.y + 0.5);
    float at = 0.0, ring = 0.0, has = 0.0, on = 0.0;
    vec3 tone = uInk;
    for (int k = 0; k < ${LINKS}; k++) if (k == i) {
      at = uAt[k]; ring = uRing[k]; has = uHas[k]; on = uOn[k]; tone = mix(uInk, uTone[k], uHas[k]);
    }
    float wind = seed.x * ${WINDINGS}.0 - uTime * 0.8;
    float tube = has > 0.5 ? 0.2 : 0.0;
    float big = 1.0 - tube;
    // The ring's own frame: x along the ribbon, y across it, z toward the reader.
    vec3 p = vec3(tube * sin(wind), (big + tube * cos(wind)) * cos(seed.x), (big + tube * cos(wind)) * sin(seed.x));
    float tilt = 0.72;
    p = vec3(p.x * cos(tilt) + p.z * sin(tilt), p.y, -p.x * sin(tilt) + p.z * cos(tilt));
    p *= ring * (1.0 + 0.1 * on);
    vec2 q = uVertical > 0.5 ? vec2(uMid + p.y, at + p.x) : vec2(at + p.x, uMid + p.y);
    float depth = clamp(p.z / ring, -1.0, 1.0);
    gl_Position = vec4(q.x / uSize.x * 2.0 - 1.0, 1.0 - q.y / uSize.y * 2.0, -depth * 0.5, 1.0);
    float shown = smoothstep(at / uLength - 0.02, at / uLength + 0.06, uReveal * 1.08);
    float alpha = mix(0.3, 0.95, (depth + 1.0) * 0.5) * mix(0.7, 1.0, has) * uDpr;
    vColor = vec4(tone, min(1.0, alpha + 0.2 * on) * shown);
  }`;
const fragment = `
  varying vec4 vColor;
  void main() { gl_FragColor = vColor; }`;

// host: the element the canvas fills. spots: the six ring elements, in order, each with data-tone set to
// tailwind, neutral, headwind or none. control: the pause button, shared by every ribbon on the page.
export function mountRibbon(host, spots, { control = null, onDispose = () => {} } = {}) {
  if (!host || spots.length !== LINKS) return null;
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
  } catch {
    return null;
  }
  const canvas = renderer.domElement;
  canvas.setAttribute('aria-hidden', 'true');
  canvas.tabIndex = -1;
  host.prepend(canvas);
  const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
  renderer.setPixelRatio(dpr);
  renderer.setClearColor(0x000000, 0);
  // Colors come from the stylesheet as display values and are written as they are.
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;

  const floats = (n) => ({ value: Array.from({ length: n }, () => 0) });
  const uniforms = {
    uSize: { value: new THREE.Vector2(1, 1) },
    uLength: { value: 1 },
    uHalf: { value: 40 },
    uTurn: { value: 0.05 },
    uTime: { value: 0 },
    uSigma: { value: 60 },
    uEnds: { value: 0 },
    uReveal: { value: 0 },
    // A line is one device pixel wide, so it is thinner on a dense screen; a little more ink evens it out.
    uDpr: { value: dpr > 1.25 ? 1.25 : 1 },
    uMid: { value: 0 },
    uVertical: { value: 0 },
    uAt: floats(LINKS),
    uRing: floats(LINKS),
    uHas: floats(LINKS),
    uOn: floats(LINKS),
    uTone: { value: Array.from({ length: LINKS }, () => new THREE.Color()) },
    uInk: { value: new THREE.Color() },
  };
  const lines = (seeds, size, vertexShader) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('seed', new THREE.BufferAttribute(new Float32Array(seeds.flat()), size));
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(seeds.length * 3), 3));
    const material = new THREE.ShaderMaterial({
      uniforms,
      vertexShader,
      fragmentShader: fragment,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    const mesh = new THREE.LineSegments(geometry, material);
    mesh.frustumCulled = false;
    return mesh;
  };
  const strandSeeds = [],
    ringSeeds = [];
  // Even strands first, then the odd ones between them, so a narrow ribbon can draw the first half alone and
  // still be evenly spaced.
  for (const offset of [0, 1])
    for (const twist of [1, -1])
      for (let n = offset; n < STRANDS; n += 2) {
        const phase = (n / STRANDS) * Math.PI * 2;
        for (let i = 0; i < STEPS; i++)
          strandSeeds.push([i / STEPS, phase, twist], [(i + 1) / STEPS, phase, twist]);
      }
  for (let link = 0; link < LINKS; link++)
    for (let i = 0; i < RING_STEPS; i++)
      ringSeeds.push([(i / RING_STEPS) * Math.PI * 2, link], [((i + 1) / RING_STEPS) * Math.PI * 2, link]);
  const scene = new THREE.Scene(),
    camera = new THREE.Camera(),
    ribbon = lines(strandSeeds, 3, vertexRibbon),
    rings = lines(ringSeeds, 2, vertexRing);
  rings.renderOrder = 1;
  scene.add(ribbon, rings);

  let disposed = false,
    visible = true,
    raf = 0,
    last = 0,
    active = null,
    drawn = '';
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)'),
    dark = window.matchMedia('(prefers-color-scheme: dark)');
  const moving = () => control?.dataset.paused !== 'true';

  // The stylesheet's colors depend on the theme, so they are resolved through an element, not read as text.
  function color() {
    const probe = document.createElement('i');
    probe.hidden = true;
    host.append(probe);
    const resolve = (name) => {
      probe.style.color = `var(${name})`;
      const [r, g, b] = (getComputedStyle(probe).color.match(/[\d.]+/g) || [128, 128, 128]).map(Number);
      return [r / 255, g / 255, b / 255];
    };
    uniforms.uInk.value.setRGB(...resolve('--ribbon-ink'));
    spots.forEach((spot, i) => {
      const tone = spot.dataset.tone;
      uniforms.uHas.value[i] = tone === 'none' ? 0 : 1;
      uniforms.uTone.value[i].setRGB(...resolve(tone === 'none' ? '--ribbon-ink' : `--${tone}-mark`));
    });
    probe.remove();
  }
  // Reads where the page put the six spots and fits the ribbon to them. Skipped when nothing moved.
  function measure() {
    const box = host.getBoundingClientRect();
    if (!box.width || !box.height) return false;
    const style = getComputedStyle(host),
      vertical = style.getPropertyValue('--ribbon-axis').trim() === 'y',
      half = parseFloat(style.getPropertyValue('--ribbon-half')) || 40,
      at = spots.map((spot) => {
        const r = spot.getBoundingClientRect();
        return { x: r.left + r.width / 2 - box.left, y: r.top + r.height / 2 - box.top, ring: r.height / 2 };
      }),
      key = [box.width, box.height, vertical, half, ...at.flatMap((p) => [p.x, p.y, p.ring])]
        .map((n) => (typeof n === 'number' ? Math.round(n * 2) : n))
        .join();
    if (key === drawn) return false;
    drawn = key;
    const along = at.map((p) => (vertical ? p.y : p.x)),
      gap = Math.min(...along.slice(1).map((p, i) => Math.abs(p - along[i])));
    renderer.setSize(box.width, box.height, false);
    uniforms.uSize.value.set(box.width, box.height);
    uniforms.uLength.value = vertical ? box.height : box.width;
    uniforms.uVertical.value = vertical ? 1 : 0;
    uniforms.uMid.value = vertical ? at[0].x : at[0].y;
    uniforms.uHalf.value = half;
    ribbon.geometry.setDrawRange(0, half < 30 ? strandSeeds.length / 2 : strandSeeds.length);
    uniforms.uSigma.value = Math.max(at[0].ring * 1.15, Math.min(gap * 0.36, 90));
    uniforms.uTurn.value = (Math.PI * 2) / Math.max(72, Math.min(gap * 0.86, 210));
    uniforms.uEnds.value = vertical ? Math.min(48, along[0]) : 0;
    at.forEach((p, i) => {
      uniforms.uAt.value[i] = along[i];
      uniforms.uRing.value[i] = p.ring;
    });
    return true;
  }
  const paint = () => {
    if (!disposed) renderer.render(scene, camera);
  };
  function step(now) {
    raf = 0;
    if (disposed || !visible || document.hidden) return;
    const gone = last ? now - last : FRAME;
    if (gone >= FRAME - 2) {
      last = now;
      const dt = Math.min(gone, 100) / 1000,
        u = uniforms;
      if (moving()) u.uTime.value += dt * 0.32;
      u.uReveal.value = Math.min(1, u.uReveal.value + gone / 1500);
      u.uOn.value.forEach((v, i) => {
        const goal = i === active ? 1 : 0;
        u.uOn.value[i] = Math.abs(goal - v) < 0.01 ? goal : v + (goal - v) * Math.min(1, dt * 9);
      });
      paint();
    }
    const settling =
      uniforms.uReveal.value < 1 || uniforms.uOn.value.some((v, i) => v !== (i === active ? 1 : 0));
    if (moving() || settling) raf = requestAnimationFrame(step);
  }
  function wake() {
    cancelAnimationFrame(raf);
    raf = 0;
    last = 0;
    if (disposed) return;
    if (reduced.matches || document.hidden) {
      uniforms.uReveal.value = 1;
      uniforms.uOn.value.forEach((_, i) => (uniforms.uOn.value[i] = i === active ? 1 : 0));
      paint();
    }
    if (visible && !document.hidden) raf = requestAnimationFrame(step);
  }
  const refit = () => {
    if (measure()) paint();
  };
  const recolor = () => {
    color();
    paint();
  };
  // The ring for the link being read or pointed at. null lights none.
  function setActive(i) {
    if ((i ?? null) === active) return;
    active = i ?? null;
    wake();
  }

  const seen = new IntersectionObserver(
    (entries) => {
      visible = entries.at(-1).isIntersecting;
      if (visible) wake();
      else cancelAnimationFrame(raf);
    },
    { rootMargin: '80px' }
  );
  const sized = new ResizeObserver(refit);
  color();
  measure();
  seen.observe(host);
  sized.observe(host);
  spots.forEach((spot) => sized.observe(spot.closest('li') || spot));
  control?.addEventListener('click', wake);
  reduced.addEventListener('change', wake);
  dark.addEventListener('change', recolor);
  document.addEventListener('themechange', recolor);
  document.addEventListener('visibilitychange', wake);
  document.fonts?.ready.then(refit);
  wake();

  function dispose() {
    if (disposed) return;
    disposed = true;
    cancelAnimationFrame(raf);
    seen.disconnect();
    sized.disconnect();
    control?.removeEventListener('click', wake);
    reduced.removeEventListener('change', wake);
    dark.removeEventListener('change', recolor);
    document.removeEventListener('themechange', recolor);
    document.removeEventListener('visibilitychange', wake);
    for (const mesh of [ribbon, rings]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    renderer.dispose();
    canvas.remove();
    onDispose();
  }
  canvas.addEventListener(
    'webglcontextlost',
    (e) => {
      e.preventDefault();
      dispose();
    },
    { once: true }
  );
  window.addEventListener('pagehide', dispose, { once: true });
  return { setActive, dispose };
}
