// Vase geometry: pure functions, no dependencies. Units: millimetres, z up.
// Works as a classic <script> (window.Vase) and in Node (module.exports).
//
// The outer surface is a grid of rows x columns. A pattern decides, for each
// grid vertex, its angle, a small height offset and a radial factor g >= 1.
// The silhouette gives the base radius at that height, never less than
// cavity radius + wall, so the minimum wall holds for every pattern.
(function (root) {
  'use strict';
  const TAU = Math.PI * 2;
  const mod = (x, m) => ((x % m) + m) % m;
  const tri = (x) => 1 - 2 * Math.abs(mod(x, 1) - 0.5); // 0 at integers, 1 at .5
  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const hash = (a, b, s) => {
    let h = Math.imul(a + 1, 374761393) ^ Math.imul(b + 7, 668265263) ^ Math.imul(s + 13, 2246822519);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };

  const SECTION_SHAPES = ['round', 'polygon', 'squircle', 'flower', 'reuleaux', 'star', 'fluted', 'pleated', 'sawtooth'];
  const EXACT_SHAPES = ['faceted', 'chevron', 'diamond', 'lattice'];
  const FIELD_SHAPES = ['swoosh', 'voronoi', 'weave', 'waves', 'honeycomb', 'scales', 'bamboo', 'rope', 'hammered',
    'wavyribs', 'bricks', 'bubbles', 'petals', 'bark', 'dunes', 'topo', 'coral', 'drips', 'pebbles', 'image'];
  const SHAPES = [...SECTION_SHAPES, ...EXACT_SHAPES, ...FIELD_SHAPES];

  // ---------- z-independent cross-sections ----------
  // f(phi) is a relative radius, normalised so its minimum is 1.
  function crossSection(shape, n, depth) {
    n = Math.max(3, Math.round(n));
    const s = TAU / n;
    const d = Math.max(0, depth);
    let f;
    const angles = [];
    const uniform = (count) => { for (let j = 0; j < count; j++) angles.push((TAU * j) / count); };

    switch (shape) {
      case 'polygon':
      case 'faceted':
        f = (p) => 1 / Math.cos(mod(p, s) - s / 2);
        uniform(n * 2 * Math.ceil(48 / n));
        break;
      case 'star': {
        const T = [1 + d, 0], V = [Math.cos(s / 2), Math.sin(s / 2)];
        const D = [V[0] - T[0], V[1] - T[1]];
        f = (p) => {
          let q = mod(p, s);
          if (q > s / 2) q = s - q;
          return (T[0] * D[1]) / (Math.cos(q) * D[1] - Math.sin(q) * D[0]);
        };
        uniform(n * 2 * Math.ceil(48 / n));
        break;
      }
      case 'fluted':
      case 'swoosh':
        f = (p) => 1 + d * (0.5 + 0.5 * Math.cos(n * p));
        uniform(n * 2 * Math.max(6, Math.ceil(96 / n)));
        break;
      case 'pleated': // sharp V ribs, flat faces
        f = (p) => 1 + d * tri((n * p) / TAU);
        uniform(n * 2);
        break;
      case 'sawtooth': {
        f = (p) => 1 + d * (mod(p, s) / s);
        const k = Math.max(4, Math.ceil(96 / n));
        for (let i = 0; i < n; i++) {
          for (let j = 0; j < k; j++) angles.push(i * s + (s * j) / k);
          angles.push(i * s + s * 0.997); // crisp drop
        }
        break;
      }
      case 'squircle': { // superellipse with n-fold symmetry (n = 4: a rounded square)
        const m = 4, k = n / 4;
        f = (p) => Math.pow(Math.abs(Math.cos(k * p)) ** m + Math.abs(Math.sin(k * p)) ** m, -1 / m);
        uniform(Math.max(192, n * 32));
        break;
      }
      case 'flower': // rounded petals with pointed joins
        f = (p) => 1 + d * Math.sqrt(Math.abs(Math.cos((n * p) / 2)));
        uniform(Math.max(192, n * 32));
        break;
      case 'reuleaux': { // curved-sided polygon of constant width (odd n)
        const no = n % 2 ? n : n + 1, so = TAU / no;
        const W = 2 * Math.cos(Math.PI / (2 * no));
        f = (p) => {
          const th = Math.round((p + Math.PI) / so) * so; // vertex opposite this direction
          const c = Math.cos(p - th);
          return c + Math.sqrt(Math.max(0, c * c - 1 + W * W));
        };
        uniform(no * 2 * Math.ceil(64 / no));
        break;
      }
      default: // round
        f = () => 1;
        uniform(192);
    }
    let min = Infinity;
    for (let i = 0; i < 4096; i++) min = Math.min(min, f((TAU * i) / 4096));
    for (const a of angles) min = Math.min(min, f(a));
    return { f: (p) => f(p) / min, angles };
  }

  // Gradient noise that repeats every P units in x (so it wraps around the
  // vase without a seam), roughly in [-1, 1].
  function gnoise(x, y, P, seed) {
    const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
    const g = (cx, cy, dx, dy) => { const a = TAU * hash(mod(cx, P), cy, seed); return Math.cos(a) * dx + Math.sin(a) * dy; };
    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    const a = g(ix, iy, fx, fy) + u * (g(ix + 1, iy, fx - 1, fy) - g(ix, iy, fx, fy));
    const b = g(ix, iy + 1, fx, fy - 1) + u * (g(ix + 1, iy + 1, fx - 1, fy - 1) - g(ix, iy + 1, fx, fy - 1));
    return 1.4 * (a + v * (b - a));
  }
  // Fractal noise: octaves double the frequency, so P stays a whole number.
  function fbm(x, y, P, seed, oct) {
    let s = 0, amp = 1, norm = 0;
    for (let o = 0; o < oct; o++) {
      s += amp * gnoise(x, y, P, seed + 17 * o); norm += amp;
      x *= 2; y *= 2; P *= 2; amp *= 0.5;
    }
    return s / norm;
  }

  // ---------- continuous relief fields: g(phi, t) >= 1 ----------
  // Every pattern has one. Patterns without an exact grid, and blends of two
  // patterns, are meshed by sampling these on a dense grid.
  function field(shape, p) {
    const n = Math.max(3, Math.round(p.sides));
    const d = Math.max(0, p.depth);
    const H = p.height, s = TAU / n;
    const pitch = Math.max(4, p.pitch || 20);
    const rowsN = Math.max(1, Math.round(H / pitch));
    switch (shape) {
      case 'chevron': {
        const N = 2 * rowsN, dzRow = H / N;
        return (phi, t) => {
          const zz = (t * H) / dzRow - 0.6 * tri(phi / s);
          return 1 + d * tri(zz / 2);
        };
      }
      case 'diamond':
      case 'lattice': {
        const K = 8, N = Math.max(2, Math.round((2 * K * H) / pitch)), P2 = (2 * K * H) / N;
        const studs = shape === 'diamond';
        return (phi, t) => {
          const x = (n * phi) / TAU, y = (t * H) / P2;
          const a = tri(x + y), b = tri(x - y);
          return 1 + d * (studs ? Math.min(a, b) : Math.max(a, b));
        };
      }
      case 'swoosh':
        return (phi, t) => {
          let mask = 1;
          if (t < 0.85) {
            const centre = -1.6 + 1.25 * Math.PI * t;
            const w = 0.08 + 0.75 * Math.sin((Math.PI * t) / 0.85);
            const dist = Math.abs(mod(phi - centre + Math.PI, TAU) - Math.PI);
            mask = smooth(w, w + 0.2, dist);
          }
          return 1 + d * (0.5 + 0.5 * Math.cos(n * phi)) * mask;
        };
      case 'voronoi': { // raised ridges between random cells
        const seed = Math.round(p.seed || 1);
        return (phi, t) => {
          const x = (n * mod(phi, TAU)) / TAU, y = t * rowsN;
          const ix = Math.floor(x), iy = Math.floor(y);
          let f1 = 9, f2 = 9;
          for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
            const cx = ix + dx, cy = iy + dy, hx = mod(cx, n);
            const px = cx + 0.12 + 0.76 * hash(hx, cy, seed), py = cy + 0.12 + 0.76 * hash(hx, cy, seed + 31);
            const dist = Math.hypot(x - px, y - py);
            if (dist < f1) { f2 = f1; f1 = dist; } else if (dist < f2) f2 = dist;
          }
          return 1 + d * (1 - smooth(0.03, 0.14, f2 - f1));
        };
      }
      case 'weave': // basket weave: strands alternate over and under
        return (phi, t) => {
          const x = (2 * n * mod(phi, TAU)) / TAU, y = 2 * t * rowsN;
          const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
          const horiz = (ix + iy) % 2 === 0;
          const across = horiz ? fy : fx, along = horiz ? fx : fy;
          const bulge = Math.sqrt(Math.max(0, Math.sin(Math.PI * across)));
          return 1 + d * bulge * (0.5 + 0.5 * Math.sin(Math.PI * along));
        };
      case 'waves': // horizontal ripples that undulate n times around
        return (phi, t) => 1 + d * (0.5 + 0.5 * Math.sin(TAU * (rowsN * t + 0.3 * Math.sin(n * phi))));
      case 'honeycomb': { // raised hexagon walls, recessed cells
        const sq = Math.sqrt(3);
        return (phi, t) => {
          const x = (n * mod(phi, TAU)) / TAU, y = t * rowsN * sq;
          const ax = mod(x, 1) - 0.5, ay = mod(y, sq) - sq / 2;
          const bx = mod(x - 0.5, 1) - 0.5, by = mod(y - sq / 2, sq) - sq / 2;
          const [qx, qy] = ax * ax + ay * ay < bx * bx + by * by ? [Math.abs(ax), Math.abs(ay)] : [Math.abs(bx), Math.abs(by)];
          const hd = Math.max(qx, 0.5 * qx + (sq / 2) * qy);
          return 1 + d * smooth(0.36, 0.48, hd);
        };
      }
      case 'scales': { // overlapping fish / pinecone scales: each rises to a sharp lower edge
        const R = 0.66;
        return (phi, t) => {
          const x = (n * mod(phi, TAU)) / TAU, y = t * rowsN;
          const jy = Math.floor(y);
          for (let j = jy + 2; j >= jy - 1; j--) { // higher rows lie on top
            const off = (j & 1) * 0.5, ix = Math.round(x - off);
            let best = Infinity; // nearest scale in this row
            for (let i = ix - 1; i <= ix + 1; i++) best = Math.min(best, Math.hypot(x - (i + off), (y - j) * 1.1));
            if (best < R) return 1 + d * (0.15 + 0.85 * Math.pow(best / R, 1.4));
          }
          return 1 + d * 0.15;
        };
      }
      case 'bamboo': // segments with raised nodes
        return (phi, t) => {
          const f = mod(t * rowsN, 1), e = Math.min(f, 1 - f);
          const ring = Math.exp(-((e / 0.035) ** 2));
          return 1 + d * Math.max(0.55 * Math.sqrt(Math.sin(Math.PI * f)), ring);
        };
      case 'rope': // round cords twisting around the vase
        return (phi, t) => {
          const u = mod((n * phi) / TAU + (t * H) / pitch, 1); // one strand width up per pitch mm
          return 1 + d * Math.sqrt(Math.max(0, 1 - (2 * u - 1) ** 2));
        };
      case 'hammered': { // random dimples
        const seed = Math.round(p.seed || 1);
        return (phi, t) => {
          const x = (n * mod(phi, TAU)) / TAU, y = t * rowsN;
          const ix = Math.floor(x), iy = Math.floor(y);
          let f1 = 9, depthHere = 1;
          for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
            const cx = ix + dx, cy = iy + dy, hx = mod(cx, n);
            const dist = Math.hypot(x - (cx + hash(hx, cy, seed)), y - (cy + hash(hx, cy, seed + 5)));
            if (dist < f1) { f1 = dist; depthHere = 0.5 + 0.5 * hash(hx, cy, seed + 9); }
          }
          return 1 + d * (1 - depthHere * (1 - smooth(0, 0.75, f1)));
        };
      }
      case 'wavyribs': // vertical ribs that sway side to side
        return (phi, t) => {
          const x = (n * phi) / TAU + 0.35 * Math.sin(TAU * t * rowsN * 0.5);
          return 1 + d * (0.5 + 0.5 * Math.cos(TAU * x));
        };
      case 'bricks': // raised bricks with recessed mortar
        return (phi, t) => {
          const y = t * rowsN, row = Math.floor(y);
          const x = (n * mod(phi, TAU)) / TAU + (row & 1) * 0.5;
          const ex = Math.min(mod(x, 1), 1 - mod(x, 1)), ey = Math.min(y - row, 1 - (y - row));
          return 1 + d * smooth(0.015, 0.06, ex) * smooth(0.03, 0.12, ey);
        };
      case 'bubbles': { // raised round domes of different sizes
        const seed = Math.round(p.seed || 1);
        return (phi, t) => {
          const x = (n * mod(phi, TAU)) / TAU, y = t * rowsN;
          const ix = Math.floor(x), iy = Math.floor(y);
          let h = 0;
          for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
            const cx = ix + dx, cy = iy + dy, hx = mod(cx, n);
            const r = 0.18 + 0.27 * hash(hx, cy, seed + 3);
            const px = cx + r + (1 - 2 * r) * hash(hx, cy, seed), py = cy + r + (1 - 2 * r) * hash(hx, cy, seed + 1);
            const dist = Math.hypot(x - px, y - py);
            if (dist < r) h = Math.max(h, Math.sqrt(1 - (dist / r) ** 2));
          }
          return 1 + d * h;
        };
      }
      case 'petals': { // pointed leaves rising up, lower rows on top
        const L = 1.7;
        return (phi, t) => {
          const x = (n * mod(phi, TAU)) / TAU, y = t * rowsN;
          for (let j = Math.floor(y - L) ; j <= Math.floor(y); j++) {
            const v = (y - j) / L;
            if (v < 0 || v > 1) continue;
            const off = (j & 1) * 0.5, half = 0.62 * Math.sin(Math.PI * Math.pow(v, 0.75));
            const i = Math.round(x - off), dx = Math.abs(x - (i + off));
            const dxw = Math.min(dx, Math.abs(x - n - (i + off)), Math.abs(x + n - (i + off)));
            if (dxw < half) return 1 + d * (0.3 + 0.7 * Math.sqrt(1 - (dxw / half) ** 2) * (0.5 + 0.5 * v));
          }
          return 1 + d * 0.3;
        };
      }
      case 'bark': { // tree bark: raised plates split by meandering vertical furrows
        const seed = Math.round(p.seed || 1);
        return (phi, t) => {
          const x = (n * mod(phi, TAU)) / TAU, y = (t * H) / pitch;
          const wx = x + 0.45 * fbm(x, y * 0.25, n, seed + 50, 2);
          const v = fbm(wx, y * 0.18, n, seed, 2);
          const grain = 0.85 + 0.15 * gnoise(2 * x, y * 1.5, 2 * n, seed + 90);
          return 1 + d * Math.sqrt(smooth(0.0, 0.22, Math.abs(v))) * grain;
        };
      }
      case 'dunes': { // wind-blown sand ripples: gentle rise, sharper fall
        const seed = Math.round(p.seed || 1);
        return (phi, t) => {
          const x = (n * mod(phi, TAU)) / TAU, y = (t * H) / pitch;
          const f = mod(y + 0.55 * fbm(x, y * 0.35, n, seed, 3), 1);
          return 1 + d * (f < 0.78 ? smooth(0, 0.78, f) : 1 - smooth(0.78, 1, f));
        };
      }
      case 'topo': { // contour lines of an imaginary landscape
        const seed = Math.round(p.seed || 1);
        return (phi, t) => {
          const x = (n * mod(phi, TAU)) / TAU, y = (t * H) / pitch;
          const v = fbm(x, y * 0.4, n, seed, 2) * 3 + y * 0.3;
          const e = Math.min(mod(v, 1), 1 - mod(v, 1));
          return 1 + d * (1 - smooth(0.05, 0.11, e));
        };
      }
      case 'coral': { // brain coral: winding parallel grooves
        const seed = Math.round(p.seed || 1);
        return (phi, t) => {
          const x = (n * mod(phi, TAU)) / TAU, y = (t * H) / pitch;
          const wx = x + 0.4 * gnoise(x, y, n, seed + 40), wy = y + 0.4 * gnoise(x, y, n, seed + 41);
          const v = gnoise(wx, wy * 0.5, n, seed) * 2.6 + 0.3 * gnoise(2 * x, y, 2 * n, seed + 7);
          return 1 + d * Math.pow(0.5 + 0.5 * Math.cos(TAU * v), 0.7);
        };
      }
      case 'drips': { // glaze running down from the rim with rounded tips
        const seed = Math.round(p.seed || 1), Yt = H / pitch;
        return (phi, t) => {
          const x = (n * mod(phi, TAU)) / TAU, y = (t * H) / pitch;
          let h = smooth(Yt - 0.7, Yt - 0.35, y); // band along the rim
          const ix = Math.floor(x);
          for (let i = ix - 1; i <= ix + 1; i++) {
            const k = mod(i, n);
            const w = 0.28 + 0.18 * hash(k, 0, seed + 2);
            const c = i + 0.5 + 0.25 * (hash(k, 0, seed + 3) - 0.5);
            const tip = Yt * (1 - (0.2 + 0.7 * hash(k, 0, seed + 4)));
            const dist = Math.hypot(x - c, Math.max(0, tip - y) * 0.6) / w;
            if (dist < 1) h = Math.max(h, Math.sqrt(1 - dist * dist));
          }
          return 1 + d * h;
        };
      }
      case 'pebbles': { // packed river stones: soft rounded cells
        const seed = Math.round(p.seed || 1);
        return (phi, t) => {
          const x = (n * mod(phi, TAU)) / TAU, y = (t * H) / pitch;
          const ix = Math.floor(x), iy = Math.floor(y);
          let f1 = 9, f2 = 9, tall = 1;
          for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
            const cx = ix + dx, cy = iy + dy, hx = mod(cx, n);
            const px = cx + 0.15 + 0.7 * hash(hx, cy, seed), py = cy + 0.15 + 0.7 * hash(hx, cy, seed + 31);
            const ex = (x - px) * 1.15, dist = Math.hypot(ex, y - py);
            if (dist < f1) { f2 = f1; f1 = dist; tall = 0.65 + 0.35 * hash(hx, cy, seed + 8); } else if (dist < f2) f2 = dist;
          }
          return 1 + d * tall * Math.sqrt(smooth(0.02, 0.45, f2 - f1));
        };
      }
      case 'image': { // grayscale picture wrapped around: light = raised (or inverted)
        const img = p.image;
        if (!img || !img.w) return () => 1;
        const rep = Math.max(1, Math.round(p.imgRepeat || 1)), inv = !!p.imgInvert;
        return (phi, t) => {
          const u = mod(((phi / TAU) * rep), 1) * img.w - 0.5, v = clamp((1 - t) * img.h - 0.5, 0, img.h - 1);
          const x0 = Math.floor(u), y0 = Math.floor(v), fx = u - x0, fy = v - y0;
          const y1 = Math.min(img.h - 1, y0 + 1);
          const at = (x, y) => img.data[y * img.w + mod(x, img.w)];
          const val = (at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx) * (1 - fy) + (at(x0, y1) * (1 - fx) + at(x0 + 1, y1) * fx) * fy;
          return 1 + d * (inv ? 1 - val : val);
        };
      }
      default: {
        const sec = crossSection(shape, n, d);
        return (phi) => sec.f(phi);
      }
    }
  }

  // ---------- silhouette ----------
  function pchip(pts, t) { // monotone cubic: no overshoot
    const n = pts.length;
    if (t <= pts[0][0]) return pts[0][1];
    if (t >= pts[n - 1][0]) return pts[n - 1][1];
    const h = [], dl = [], m = [];
    for (let i = 0; i < n - 1; i++) { h[i] = pts[i + 1][0] - pts[i][0]; dl[i] = (pts[i + 1][1] - pts[i][1]) / h[i]; }
    m[0] = dl[0]; m[n - 1] = dl[n - 2];
    for (let i = 1; i < n - 1; i++) {
      if (dl[i - 1] * dl[i] <= 0) m[i] = 0;
      else { const w1 = 2 * h[i] + h[i - 1], w2 = h[i] + 2 * h[i - 1]; m[i] = (w1 + w2) / (w1 / dl[i - 1] + w2 / dl[i]); }
    }
    let k = 0;
    while (t > pts[k + 1][0]) k++;
    const s = (t - pts[k][0]) / h[k], s2 = s * s, s3 = s2 * s;
    return (2 * s3 - 3 * s2 + 1) * pts[k][1] + (s3 - 2 * s2 + s) * h[k] * m[k] +
      (-2 * s3 + 3 * s2) * pts[k + 1][1] + (s3 - s2) * h[k] * m[k + 1];
  }
  function linear(pts, t) {
    let k = 0;
    while (k < pts.length - 2 && t > pts[k + 1][0]) k++;
    const [t0, r0] = pts[k], [t1, r1] = pts[k + 1];
    return r0 + (r1 - r0) * clamp((t - t0) / (t1 - t0), 0, 1);
  }

  // Radius at t in [0,1] (before the cavity + wall clamp).
  function silhouette(p, t) {
    const Rb = p.footprint / 2, Rt = p.topOuter / 2, Rw = (p.belly || p.footprint) / 2;
    switch (p.profile) {
      case 'flare': return Rt + (Rb - Rt) * Math.pow(1 - t, 2.5);
      case 'shoulder': return Rb + (Rt - Rb) * Math.pow(t, 2.2);
      case 'scurve': return Rb + (Rt - Rb) * (3 * t * t - 2 * t * t * t);
      case 'bottle': return pchip([[0, Rb], [0.36, Rw], [0.74, Rt], [0.9, Rt], [1, Rt * 1.14]], t);
      case 'teardrop': return pchip([[0, Rb], [0.3, Rw], [1, Rt]], t);
      case 'shouldered': return linear([[0, Rb], [0.66, Rw], [0.85, Rt], [1, Rt]], t);
      case 'stepped': {
        const steps = Math.max(2, Math.round(p.steps));
        const tier = Math.min(steps - 1, Math.floor(t * steps));
        return Rb + ((Rt - Rb) * tier) / (steps - 1);
      }
      default: return Rb + (Rt - Rb) * t;
    }
  }

  // Rows from the profile alone: [{z, rb}]. Stepped tiers get a duplicate
  // row at each step so the ledge is a flat horizontal face.
  function profileRows(p, N = 160) {
    const H = p.height, rows = [];
    if (p.profile === 'stepped') {
      const steps = Math.max(2, Math.round(p.steps));
      const sub = Math.max(1, Math.ceil(N / steps));
      const Rb = p.footprint / 2, Rt = p.topOuter / 2;
      for (let i = 0; i < steps; i++) {
        const rb = Rb + ((Rt - Rb) * i) / (steps - 1);
        for (let j = 0; j <= sub; j++) rows.push({ z: (H * (i + j / sub)) / steps, rb });
      }
      return rows;
    }
    for (let i = 0; i <= N; i++) rows.push({ z: (H * i) / N, rb: silhouette(p, i / N) });
    return rows;
  }

  // ---------- mesh grids ----------
  // Returns { M (columns), N (row count if fixed), v(r, c, t) -> {phi, dz, g} }
  function pattern(p) {
    const n = Math.max(3, Math.round(p.sides));
    const d = Math.max(0, p.depth);
    const H = p.height, s = TAU / n;
    const pitch = Math.max(4, p.pitch || 20);
    const blend = p.blend && p.blend !== 'none' && p.blend !== p.shape ? p.blend : null;

    if (blend || FIELD_SHAPES.includes(p.shape)) {
      // dense uniform grid sampling the relief field(s)
      const fa = field(p.shape, p);
      const fb = blend ? field(blend, p) : null;
      const lo = Math.min(p.blendFrom, p.blendTo) / 100, hi = Math.max(p.blendFrom, p.blendTo) / 100;
      const e = 0.03; // soft edge for bands
      const w = p.blendMode === 'band'
        ? (t) => smooth(lo - e, lo + e, t) * (1 - smooth(hi - e, hi + e, t))
        : (t) => (hi - lo < 0.01 ? (t >= lo ? 1 : 0) : smooth(lo, hi, t));
      const fine = p.shape === 'swoosh' && !blend;
      const M = fine ? crossSection('fluted', n, d).angles.length : clamp(Math.ceil((16 * n) / 8) * 8, 192, 640);
      const N = fine ? 160 : clamp(Math.ceil(H / Math.min(1.5, pitch / 14)), 160, 700);
      return {
        M, N,
        v: (r, c, t) => {
          const phi = (TAU * c) / M;
          const g = fb ? fa(phi, t) * (1 - w(t)) + fb(phi, t) * w(t) : fa(phi, t);
          return { phi, dz: 0, g };
        },
      };
    }

    switch (p.shape) {
      case 'faceted': { // low-poly: triangles between rows rotated half a side
        const N = Math.max(1, Math.round(p.rows));
        const J = clamp(p.jitter || 0, 0, 1), seed = Math.round(p.seed || 1);
        const g0 = 1 / Math.cos((s * (1 + 0.5 * J)) / 2);
        return {
          M: n, N,
          v: (r, c) => {
            const edge = r === 0 || r === N;
            return {
              phi: (c + 0.5 * r) * s + (hash(r, c, seed) - 0.5) * 0.5 * J * s,
              dz: edge ? 0 : (hash(c, r, seed + 1) - 0.5) * 0.7 * J * (H / N),
              g: g0 * (1 + 0.22 * J * hash(r + 99, c, seed + 2)),
            };
          },
        };
      }
      case 'chevron': { // origami herringbone (Miura fold)
        const N = 2 * Math.max(1, Math.round(H / pitch));
        const dzRow = H / N;
        return {
          M: 2 * n, N,
          v: (r, c) => ({ phi: (c * s) / 2, dz: c % 2 ? 0.6 * dzRow : 0, g: r % 2 ? 1 + d : 1 }),
        };
      }
      case 'diamond':
      case 'lattice': {
        // Rows are offset by half a column and spaced so that both families of
        // diagonals run along mesh edges: creases come out crisp.
        const K = 8;
        const N = Math.max(2, Math.round((2 * K * H) / pitch));
        const studs = p.shape === 'diamond';
        return {
          M: n * K, N,
          v: (r, c) => {
            const a = tri((c + r) / K), b = tri(c / K);
            return { phi: ((c + 0.5 * r) * s) / K, dz: 0, g: 1 + d * (studs ? Math.min(a, b) : Math.max(a, b)) };
          },
        };
      }
      default: {
        const sec = crossSection(p.shape, n, d);
        return { M: sec.angles.length, v: (r, c) => ({ phi: sec.angles[c], dz: 0, g: sec.f(sec.angles[c]) }) };
      }
    }
  }

  // ---------- build ----------
  function build(p) {
    const H = p.height;
    const base = clamp(p.base, 1, H - 5);
    const ri = p.innerDiameter / 2;
    const wall = p.wall;
    const rMin = ri + wall;
    const twist = ((p.twist || 0) * Math.PI) / 180;
    const lean = p.lean || 0;               // mm sideways at the top, straight slant
    const wob = (p.wobble || 0) / 100;      // organic asymmetric bulge
    const hollow = !!p.hollow;
    const cx = (z) => (lean * z) / H;       // centre line of outer and cavity
    const A = 1 + Math.max(0, p.oval || 0) / 100; // oval: wide axis / narrow axis
    const oval = A === 1 ? () => 1 : (phi) => 1 / Math.sqrt((Math.cos(phi) / A) ** 2 + Math.sin(phi) ** 2);
    const wobble = (phi, t) => 1 + wob * (0.5 + 0.5 * Math.cos(phi - 2.6 * t)) * Math.sin(Math.PI * t);
    const rbAt = (z) => Math.max(silhouette(p, clamp(z / H, 0, 1)), rMin);

    const pat = pattern(p);
    const M = pat.M, Mi = 128;
    const rowsIn = pat.N
      ? Array.from({ length: pat.N + 1 }, (_, i) => ({ z: (H * i) / pat.N, rb: silhouette(p, i / pat.N) }))
      : profileRows(p);
    const last = rowsIn.length - 1;

    const pos = [], idx = [];
    const v = (x, y, z) => (pos.push(x, y, z), pos.length / 3 - 1);
    const tri3 = (a, b, c) => idx.push(a, b, c);

    // outer grid
    const rings = [];
    const topTheta = [];
    rowsIn.forEach((row, r) => {
      let zs = 0;
      for (let c = 0; c < M; c++) {
        const q = pat.v(r, c, row.z / H);
        let z = row.z, rb = row.rb;
        if (q.dz && r !== 0 && r !== last) { z = clamp(row.z + q.dz, 0, H); rb = silhouette(p, z / H); }
        const rad = Math.max(rb, rMin) * q.g * wobble(q.phi, z / H) * oval(q.phi);
        const th = q.phi + (twist * z) / H;
        v(cx(z) + rad * Math.cos(th), rad * Math.sin(th), z);
        zs += z;
        if (r === last) topTheta.push(th);
      }
      rings.push({ z: zs / M });
    });
    for (let r = 0; r < last; r++) { // outer wall, normals out
      const s0 = r * M, s1 = (r + 1) * M;
      for (let j = 0; j < M; j++) {
        const j1 = (j + 1) % M;
        const a = s0 + j, b = s0 + j1, c = s1 + j1, d = s1 + j;
        tri3(a, b, d); tri3(b, c, d);
      }
    }
    const cb = v(0, 0, 0); // bottom, normal -z
    for (let j = 0; j < M; j++) tri3(cb, (j + 1) % M, j);

    // inner cavity. Straight mode: a cylinder (stems stand up straight).
    // Hollow mode: follows the silhouette at constant wall thickness, never
    // narrower than the opening. Uses the thinnest outer radius nearby so
    // steps and curves keep the wall.
    // Going down from the top, the cavity may widen by at most 45 degrees, so
    // the inside never has a ceiling that needs support.
    const span = H / Math.max(8, last);
    let innerR = () => ri;
    let innerZ = [base, H];
    if (hollow) {
      const nz = 240, tz = [], tr = [];
      for (let q = 0; q <= nz; q++) {
        const z = base + ((H - base) * q) / nz;
        tz.push(z); tr.push(Math.max(ri, Math.min(rbAt(z - span), rbAt(z), rbAt(z + span)) - wall));
      }
      for (let q = nz - 1; q >= 0; q--) tr[q] = Math.max(ri, Math.min(tr[q], tr[q + 1] + (tz[q + 1] - tz[q])));
      innerR = (z) => {
        const f = clamp(((z - base) / (H - base)) * nz, 0, nz), q = Math.min(nz - 1, Math.floor(f));
        return tr[q] + (tr[q + 1] - tr[q]) * (f - q);
      };
      innerZ = tz;
    }
    const off = topTheta[0];
    const innerStart = innerZ.map((z) => {
      const s = pos.length / 3, r = innerR(z);
      for (let k = 0; k < Mi; k++) {
        const th = (TAU * k) / Mi + off;
        v(cx(z) + r * Math.cos(th), r * Math.sin(th), z);
      }
      return s;
    });
    for (let q = 0; q < innerStart.length - 1; q++) { // normals toward the axis
      const s0 = innerStart[q], s1 = innerStart[q + 1];
      for (let k = 0; k < Mi; k++) {
        const k1 = (k + 1) % Mi;
        const a = s0 + k, b = s0 + k1, c = s1 + k1, d = s1 + k;
        tri3(a, d, b); tri3(b, d, c);
      }
    }
    const iFloor = innerStart[0], iTop = innerStart[innerStart.length - 1];
    const cf = v(cx(base), 0, base);
    for (let k = 0; k < Mi; k++) tri3(cf, iFloor + k, iFloor + ((k + 1) % Mi));

    // top rim: stitch outer top row to inner top ring by angle (normal +z)
    const oTop = last * M;
    const rel = topTheta.map((t) => mod(t - off, TAU));
    let i = 0, k = 0;
    while (i < M || k < Mi) {
      const aO = i + 1 < M ? rel[i + 1] : TAU;
      const aI = (TAU * (k + 1)) / Mi;
      if (i < M && (k >= Mi || aO <= aI)) { tri3(oTop + (i % M), oTop + ((i + 1) % M), iTop + (k % Mi)); i++; }
      else { tri3(iTop + (k % Mi), oTop + (i % M), iTop + ((k + 1) % Mi)); k++; }
    }

    // ballast pocket: a sealed cylinder inside the base (normals into the void)
    let pocket = null;
    if (p.pocket) {
      const z0 = clamp(p.pocketFloor ?? 3, 1, base), z1 = base - clamp(p.pocketRoof ?? 3, 1, base);
      let rp = Infinity;
      for (let q = 0; q <= 20; q++) {
        const z = z0 + ((z1 - z0) * q) / 20;
        rp = Math.min(rp, rbAt(z) - Math.abs(cx(z)) - wall);
      }
      if (z1 - z0 >= 3 && rp >= 6) {
        const Mp = 96, ring = (z) => {
          const s = pos.length / 3;
          for (let q = 0; q < Mp; q++) v(rp * Math.cos((TAU * q) / Mp), rp * Math.sin((TAU * q) / Mp), z);
          return s;
        };
        const b0 = ring(z0), b1 = ring(z1);
        for (let q = 0; q < Mp; q++) {
          const q1 = (q + 1) % Mp;
          const a = b0 + q, b = b0 + q1, c = b1 + q1, d = b1 + q;
          tri3(a, d, b); tri3(b, d, c);
        }
        const c0 = v(0, 0, z0), c1 = v(0, 0, z1);
        for (let q = 0; q < Mp; q++) {
          tri3(c0, b0 + q, b0 + ((q + 1) % Mp)); // floor of void faces up
          tri3(c1, b1 + ((q + 1) % Mp), b1 + q); // roof of void faces down
        }
        pocket = { r: rp, z0, z1 };
      }
    }

    const foot = [];
    for (let j = 0; j < M; j++) foot.push([pos[3 * j], pos[3 * j + 1]]);
    return {
      positions: new Float32Array(pos), indices: new Uint32Array(idx), foot, base, rings, Mo: M, ri, H,
      innerR, innerCx: cx, pocket, hollow, topRimWidth: rbAt(H) - innerR(H),
    };
  }

  // ---------- analysis ----------
  // Volume (mm^3), centre-of-mass height and bounding box of a closed mesh.
  function massProps(P, I) {
    let V = 0, Mz = 0;
    const box = [Infinity, Infinity, -Infinity, -Infinity];
    for (let t = 0; t < I.length; t += 3) {
      const a = 3 * I[t], b = 3 * I[t + 1], c = 3 * I[t + 2];
      const ax = P[a], ay = P[a + 1], az = P[a + 2];
      const bx = P[b], by = P[b + 1], bz = P[b + 2];
      const cx = P[c], cy = P[c + 1], cz = P[c + 2];
      const vol = (ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)) / 6;
      V += vol; Mz += (vol * (az + bz + cz)) / 4;
    }
    for (let i = 0; i < P.length; i += 3) {
      box[0] = Math.min(box[0], P[i]); box[1] = Math.min(box[1], P[i + 1]);
      box[2] = Math.max(box[2], P[i]); box[3] = Math.max(box[3], P[i + 1]);
    }
    return { volume: V, comZ: Mz / V, sizeX: box[2] - box[0], sizeY: box[3] - box[1] };
  }

  // Smallest lever arm from the centre of mass (x offset cx) to the edge of
  // the support polygon: the direction it tips most easily.
  function minSupport(foot, cx = 0) {
    let best = Infinity;
    for (let i = 0; i < 720; i++) {
      const ux = Math.cos((TAU * i) / 720), uy = Math.sin((TAU * i) / 720);
      let h = -Infinity;
      for (const [x, y] of foot) h = Math.max(h, x * ux + y * uy);
      best = Math.min(best, h - cx * ux);
    }
    return best;
  }

  // Printed mass, slicer style: every slice has perimeters of thickness
  // `shell` and the rest filled at `baseInfill` (below the cavity floor) or
  // `bodyInfill` (above). Ballast in the pocket is added at `ballast` g/cm3.
  function printedMass(g, o) {
    const P = g.positions, Mo = g.Mo;
    const sec = g.rings.map((R, k) => {
      let A = 0, L = 0, Cx = 0;
      for (let j = 0; j < Mo; j++) {
        const a = 3 * (k * Mo + j), b = 3 * (k * Mo + ((j + 1) % Mo));
        const cr = P[a] * P[b + 1] - P[b] * P[a + 1];
        A += cr; Cx += (P[a] + P[b]) * cr;
        L += Math.hypot(P[b] - P[a], P[b + 1] - P[a + 1]);
      }
      return { z: R.z, A: A / 2, L, X: Cx / 6 }; // X = first moment of area
    });
    let m = 0, mz = 0, mx = 0, mb = 0, mbz = 0, vol = 0;
    const pk = g.pocket;
    for (let k = 0; k < sec.length - 1; k++) {
      const s0 = sec[k], s1 = sec[k + 1], dzTot = s1.z - s0.z;
      if (dzTot <= 0) continue;
      const n = Math.max(1, Math.ceil(dzTot / 0.5));
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n, z = s0.z + t * dzTot, dz = dzTot / n;
        let A = s0.A + (s1.A - s0.A) * t, L = s0.L + (s1.L - s0.L) * t, X = s0.X + (s1.X - s0.X) * t;
        const inBase = z < g.base;
        if (!inBase) {
          const r = g.innerR(z), Ai = Math.PI * r * r;
          A -= Ai; L += TAU * r; X -= Ai * g.innerCx(z);
        }
        if (pk && z > pk.z0 && z < pk.z1) {
          const Ap = Math.PI * pk.r * pk.r;
          A -= Ap; L += TAU * pk.r;
          const dmb = Ap * dz * (o.ballast || 0) / 1000;
          mb += dmb; mbz += dmb * z;
        }
        const shellA = Math.min(A, L * o.shell);
        const solid = shellA + (inBase ? o.baseInfill : o.bodyInfill) * (A - shellA);
        const dm = solid * dz;
        vol += dm; m += dm; mz += dm * z; mx += (dm * X) / Math.max(A, 1e-6);
      }
    }
    const plastic = (m / 1000) * o.density;
    const grams = plastic + mb;
    return {
      grams, plastic, ballast: mb, printedVolume: vol,
      comZ: ((mz / 1000) * o.density + mbz) / grams,
      comX: ((mx / 1000) * o.density) / grams,
    };
  }

  // Water in the cavity filled to `level` (0..1): millilitres and its centre.
  function water(g, level) {
    const h = (g.H - g.base) * clamp(level, 0, 1);
    let ml = 0, mz = 0, mx = 0, cap = 0;
    const n = 200;
    for (let i = 0; i < n; i++) {
      const z = g.base + ((i + 0.5) * (g.H - g.base)) / n;
      const a = Math.PI * g.innerR(z) ** 2 * ((g.H - g.base) / n);
      cap += a;
      if (z - g.base <= h) { ml += a; mz += a * z; mx += a * g.innerCx(z); }
    }
    return { ml: ml / 1000, comZ: ml ? mz / ml : g.base, comX: ml ? mx / ml : 0, capacity: cap / 1000 };
  }

  // Overhangs: worst down-facing slope (degrees from vertical) over printed
  // surfaces, ignoring the bed face and the pocket roof (it rests on ballast).
  // Returns the angle exceeded by 1% of the overhanging area and the area
  // steeper than 50 degrees (mm^2), plus the height where that is worst.
  function overhangs(g) {
    const P = g.positions, I = g.indices;
    const bins = new Float64Array(91);
    let steep = 0, worstZ = 0, worstA = 0, total = 0;
    for (let t = 0; t < I.length; t += 3) {
      const a = 3 * I[t], b = 3 * I[t + 1], c = 3 * I[t + 2];
      const za = P[a + 2], zb = P[b + 2], zc = P[c + 2];
      if (za < 0.01 && zb < 0.01 && zc < 0.01) continue;
      if (g.pocket && Math.abs(za - g.pocket.z1) < 1e-4 && Math.abs(zb - g.pocket.z1) < 1e-4 && Math.abs(zc - g.pocket.z1) < 1e-4) continue;
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = zb - za;
      const wx = P[c] - P[a], wy = P[c + 1] - P[a + 1], wz = zc - za;
      const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
      const area2 = Math.hypot(nx, ny, nz);
      if (area2 < 1e-9 || nz >= 0) continue;
      const deg = (Math.asin(Math.min(1, -nz / area2)) * 180) / Math.PI;
      const area = area2 / 2;
      bins[Math.round(deg)] += area; total += area;
      if (deg > 50) { steep += area; if (deg > worstA) { worstA = deg; worstZ = (za + zb + zc) / 3; } }
    }
    let acc = 0, p99 = 0;
    for (let d = 90; d >= 0; d--) { acc += bins[d]; if (acc > total * 0.01) { p99 = d; break; } }
    return { angle: p99, steepArea: steep, worstZ };
  }

  // Stem insert (a grid that sits in the opening): hole layout.
  // Holes are hex-packed inside a centring collar.
  function insertLayout(ri, holeD, web) {
    const collarOut = ri - 0.4, collarIn = collarOut - 1.6;
    const limit = collarIn - 1.2 - holeD / 2;
    const pitch = holeD + web;
    const centers = [];
    if (limit >= 0) {
      const rowsN = Math.ceil(limit / (pitch * 0.866)) + 1;
      for (let j = -rowsN; j <= rowsN; j++) {
        const y = j * pitch * 0.866, shift = (j & 1) * pitch / 2;
        for (let i = -rowsN - 1; i <= rowsN + 1; i++) {
          const x = i * pitch + shift;
          if (Math.hypot(x, y) <= limit) centers.push([x, y]);
        }
      }
    }
    return { collarOut, collarIn, centers };
  }

  function toSTL(P, I) {
    const n = I.length / 3;
    const buf = new ArrayBuffer(84 + 50 * n);
    const dv = new DataView(buf);
    const head = 'vase generator';
    for (let i = 0; i < head.length; i++) dv.setUint8(i, head.charCodeAt(i));
    dv.setUint32(80, n, true);
    let o = 84;
    for (let t = 0; t < I.length; t += 3) {
      const a = 3 * I[t], b = 3 * I[t + 1], c = 3 * I[t + 2];
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2];
      const wx = P[c] - P[a], wy = P[c + 1] - P[a + 1], wz = P[c + 2] - P[a + 2];
      const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
      const l = Math.hypot(nx, ny, nz) || 1;
      for (const x of [nx / l, ny / l, nz / l]) { dv.setFloat32(o, x, true); o += 4; }
      for (const q of [a, b, c]) for (let e = 0; e < 3; e++) { dv.setFloat32(o, P[q + e], true); o += 4; }
      dv.setUint16(o, 0, true); o += 2;
    }
    return buf;
  }

  // Top-view outline for UI icons: relative radius at mid height.
  function iconOutline(shape, n = 6, depth = 0.3, samples = 240) {
    const sec = crossSection(shape === 'faceted' ? 'polygon' : shape, n, depth);
    return Array.from({ length: samples }, (_, i) => sec.f((TAU * i) / samples));
  }

  const api = {
    SHAPES, build, field, massProps, overhangs, minSupport, printedMass, water, insertLayout, toSTL,
    crossSection, iconOutline, silhouette,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Vase = api;
})(this);
