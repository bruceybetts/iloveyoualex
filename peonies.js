// ASCII Peonies: Painted with vector shapes onto an offscreen canvas
// and rendered as colored ASCII characters with density mapped to luminance.
//
// Peonies bloom in lush, multi-layered spheres of ruffled petals.
// Features Pink, White, and Blue peonies with compound lobed foliage,
// eucalyptus greenery, and baby's breath.
(() => {
  'use strict';

  const RAMP = ' .:-=+*cxoaX#%&@';
  const WORLD_W = 1000;
  const WORLD_H = 1100;
  const FPS = 30;

  // Color profiles for the three peony varieties
  const FLOWER_TYPES = {
    pink: {
      name: 'Blush Rose',
      base: '#9e1e4a',
      body: '#ea598b',
      highlight: '#ffd5e5',
      inner: '#ff85ab',
      stamen: '#f5c330',
      anther: '#e09819',
      sepal: '#3d6325',
      sepalTip: '#7a223a',
    },
    white: {
      name: 'Porcelain Ivory',
      base: '#68776b',
      body: '#edf0e8',
      highlight: '#ffffff',
      inner: '#fff5d6',
      stamen: '#fad348',
      anther: '#e5a520',
      sepal: '#436928',
      sepalTip: '#5c7835',
    },
    blue: {
      name: 'Enchanted Blue',
      base: '#142d62',
      body: '#3572d4',
      highlight: '#d5e6ff',
      inner: '#70a4f5',
      stamen: '#f8d038',
      anther: '#df9c16',
      sepal: '#2b5838',
      sepalTip: '#2c4266',
    },
  };

  const PALETTES = [
    {
      name: 'Tricolor Peonies (Pink, White & Blue)',
      mode: 'tricolor', // Each flower assigned its own variety
    },
    {
      name: 'Blush & Rose Peonies',
      mode: 'pink',
    },
    {
      name: 'Porcelain White Peonies',
      mode: 'white',
    },
    {
      name: 'Sapphire & Sky Blue Peonies',
      mode: 'blue',
    },
  ];

  // ---------- Math & Geometry Helpers ----------
  function rng(seed) {
    return () => {
      seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const prog = (T, start, dur) => clamp((T - start) / dur, 0, 1);
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);
  const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const smooth = (a, b, t) => { const x = clamp((t - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  const rad = (d) => (d * Math.PI) / 180;

  function rgbOf(c) {
    if (c[0] === '#') {
      const n = parseInt(c.slice(1), 16);
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    }
    const match = c.match(/\d+/g);
    return match ? match.slice(0, 3).map(Number) : [0, 0, 0];
  }

  function mix(a, b, t) {
    const A = rgbOf(a), B = rgbOf(b);
    return `rgb(${Math.round(lerp(A[0], B[0], t))},${Math.round(lerp(A[1], B[1], t))},${Math.round(lerp(A[2], B[2], t))})`;
  }

  function bez(p, t) {
    const u = 1 - t;
    return [
      u * u * u * p[0][0] + 3 * u * u * t * p[1][0] + 3 * u * t * t * p[2][0] + t * t * t * p[3][0],
      u * u * u * p[0][1] + 3 * u * u * t * p[1][1] + 3 * u * t * t * p[2][1] + t * t * t * p[3][1],
    ];
  }

  function bezAngle(p, t) {
    const a = bez(p, Math.max(0, t - 0.01)), b = bez(p, Math.min(1, t + 0.01));
    return Math.atan2(b[1] - a[1], b[0] - a[0]);
  }

  let T = 0;
  function sway(x, y) {
    const lift = clamp((1090 - y) / 800, 0, 1);
    return [
      x + Math.sin(T * 0.85 + y * 0.005) * 7 * lift + Math.sin(T * 0.4 + x * 0.004) * 3.5 * lift,
      y + Math.cos(T * 0.6 + y * 0.004) * 2 * lift,
    ];
  }

  // ---------- Scene Setup ----------
  const STEM_START = 0, STEM_DUR = 2.6;
  const LEAF_START = 0.9;
  const BUD_START = 1.8;
  const BLUSH_START = 3.2;
  const OPEN_START = 4.6, OPEN_GAP = 0.75, OPEN_DUR = 3.8;

  function buildScene() {
    const r = rng(42);
    const S = { stems: [], leaves: [], peonies: [], eucalyptus: [], gyp: [] };

    // Peony head positions: [topX, topY, assignedVariety, rankOrder]
    // 9 prominent blooms positioned in a lush, rounded bouquet dome
    const heads = [
      [500, 290, 'white', 0], // Center top: magnificent ivory white
      [380, 360, 'pink',  1], // Upper left: vibrant blush pink
      [620, 350, 'blue',  2], // Upper right: ethereal sky/sapphire blue
      [270, 480, 'blue',  3], // Mid-left: blue
      [730, 460, 'pink',  4], // Mid-right: pink
      [430, 520, 'pink',  5], // Center-mid: pink
      [570, 500, 'white', 6], // Center-mid: white
      [330, 620, 'white', 7], // Lower left: white
      [670, 610, 'blue',  8], // Lower right: blue
      [500, 660, 'pink',  9], // Low center accent bud
    ];

    heads.forEach(([tx, ty, variety, rank]) => {
      const bx = 485 + (r() - 0.5) * 35;
      const stem = [
        [bx, 1090],
        [bx + (tx - bx) * 0.15, 870],
        [lerp(bx, tx, 0.68), ty + 190],
        [tx, ty],
      ];
      const lean = (tx - 500) * 0.09;
      const stemRef = { pts: stem, start: STEM_START + r() * 0.35 };
      S.stems.push(stemRef);

      // Peony compound foliage: 3-5 leaf clusters per stem, each having 3 leaflets
      const leafCount = 4 + Math.floor(r() * 2);
      for (let i = 0; i < leafCount; i++) {
        const t = 0.22 + (i / leafCount) * 0.52 + (r() - 0.5) * 0.05;
        const side = i % 2 ? 1 : -1;
        S.leaves.push({
          stem, t, side,
          len: 75 + r() * 35,
          w: 22 + r() * 8,
          spread: rad(35 + r() * 22),
          start: LEAF_START + t * 1.6 + r() * 0.3,
          tint: r(),
        });
      }

      // Peony flower descriptor
      const p = {
        stem, stemRef,
        variety,
        rank,
        dir: rad(-90 + lean + (r() - 0.5) * 14),
        radius: 70 + r() * 18,      // Mature bloom radius
        budRadius: 22 + r() * 5,    // Swollen bud radius
        squash: 0.82 + r() * 0.1,   // Slight perspective compression
        tilt: (r() - 0.5) * 0.3,    // Organic angle variation
        rnd: Array.from({ length: 24 }, r),
        grow: BUD_START + r() * 0.8,
      };

      if (rank < 8) {
        // Main flowers open fully into lush ruffled pom-poms
        p.maxOpen = 1.0;
        p.blush = 1.0;
        p.openAt = OPEN_START + rank * OPEN_GAP + r() * 0.3;
      } else if (rank === 8) {
        // Graceful semi-open bloom
        p.maxOpen = 0.75;
        p.blush = 0.9;
        p.openAt = OPEN_START + 5.5 + r() * 0.8;
      } else {
        // Lower accent bud remains a fat, blushing globe
        p.maxOpen = 0.2;
        p.blush = 0.85;
        p.openAt = OPEN_START + 6.0;
      }

      S.peonies.push(p);
    });

    addFillers(S);
    return S;
  }

  // ---------- Eucalyptus & Baby's Breath Fillers ----------
  function addFillers(S) {
    const r = rng(77);

    // Silver Dollar Eucalyptus sprigs (round, dusty teal-green leaves)
    const eucaSprig = (base, ang, len, start) => {
      const end = [base[0] + Math.cos(ang) * len, base[1] + Math.sin(ang) * len];
      const bend = (r() - 0.5) * len * 0.25;
      const pts = [
        base,
        [lerp(base[0], end[0], 0.33) + bend, lerp(base[1], end[1], 0.33)],
        [lerp(base[0], end[0], 0.67) + bend * 0.6, lerp(base[1], end[1], 0.67)],
        end,
      ];
      const leaves = [];
      for (let t = 0.25; t <= 1; t += 0.09 + r() * 0.03) {
        leaves.push({
          t,
          side: 1,
          size: 18 + r() * 14,
          aspect: 0.85 + r() * 0.25,
          tint: r(),
        });
        leaves.push({
          t: t + 0.015,
          side: -1,
          size: 17 + r() * 13,
          aspect: 0.85 + r() * 0.25,
          tint: r(),
        });
      }
      S.eucalyptus.push({ pts, leaves, start });
    };

    // Framing greenery tucked behind and along bouquet perimeter
    const eucaTargets = [
      [190, 520], [240, 310], [370, 190], [520, 175],
      [660, 185], [780, 290], [830, 510], [170, 680], [840, 670],
    ];
    for (const end of eucaTargets) {
      const base = [490 + (r() - 0.5) * 40, 840 - r() * 50];
      const ang = Math.atan2(end[1] - base[1], end[0] - base[0]);
      eucaSprig(base, ang, Math.hypot(end[0] - base[0], end[1] - base[1]), 0.6 + r() * 0.8);
    }

    // Baby's breath clouds (delicate white puffs softening the gaps)
    const clouds = [
      [310, 420], [680, 390], [490, 220], [230, 590], [770, 580],
      [410, 470], [600, 460], [450, 620], [560, 630], [500, 430],
    ];
    clouds.forEach(([cx, cy], ci) => {
      const base = [485 + (r() - 0.5) * 40, 990 + (r() - 0.5) * 50];
      const start = 2.0 + ci * 0.14 + r() * 0.35;
      const outward = Math.atan2(cy - 580, cx - 500);
      const segs = [], flowers = [];

      const branch = (x, y, ang, len, depth, t) => {
        const x2 = x + Math.cos(ang) * len, y2 = y + Math.sin(ang) * len;
        segs.push({ x, y, x2, y2, t, w: 1.4 + depth * 0.6 });
        const t2 = t + 0.16;
        if (depth === 0) {
          flowers.push({ x: x2, y: y2, s: 4 + r() * 3, t: t2 + r() * 0.25, puffs: 2 + Math.floor(r() * 2) });
          return;
        }
        if (depth < 3 && r() < 0.7) {
          flowers.push({ x: x2, y: y2, s: 3.2 + r() * 2.2, t: t2 + r() * 0.25, puffs: 1 });
        }
        const kids = 2 + (r() < 0.4 ? 1 : 0);
        for (let k = 0; k < kids; k++) {
          const spread = rad(lerp(-65, 65, kids === 1 ? 0.5 : k / (kids - 1)) + (r() - 0.5) * 25);
          const target = lerp(ang + spread, outward, 0.22);
          branch(x2, y2, target, len * (0.42 + r() * 0.4), depth - 1, t2);
        }
      };

      const main = [
        [base[0], base[1]],
        [lerp(base[0], cx, 0.25), lerp(base[1], cy, 0.5)],
        [lerp(base[0], cx, 0.8), cy + 50],
        [cx, cy + 30],
      ];
      branch(cx, cy + 30, outward * 0.5 - Math.PI / 4, 38 + r() * 12, 4, 0.55);
      S.gyp.push({ main, segs, flowers, start, front: ci % 2 === 1 });
    });
  }

  // ---------- Drawing Routines ----------
  function strokeCurve(g, pts, from, upto, width, color) {
    if (upto <= from) return;
    const N = 32;
    g.beginPath();
    for (let i = 0; i <= N; i++) {
      const p = bez(pts, lerp(from, upto, i / N));
      const q = sway(p[0], p[1]);
      i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]);
    }
    g.lineWidth = width;
    g.strokeStyle = color;
    g.lineCap = 'round';
    g.stroke();
  }

  function stemProgress(st) {
    return easeInOut(prog(T, st.start, STEM_DUR));
  }

  // Peony compound foliage: 3-lobed leaf cluster
  function drawPeonyLeaf(g, lf) {
    const p = easeOut(prog(T, lf.start, 1.5));
    if (!p) return;
    const a = bez(lf.stem, lf.t);
    const [x, y] = sway(a[0], a[1]);
    const ang = bezAngle(lf.stem, lf.t) + lf.side * lf.spread * (0.35 + 0.65 * p);

    g.save();
    g.translate(x, y);
    g.rotate(ang);

    // Burgundy-tinted petiole
    const stalkLen = 22 * p;
    g.strokeStyle = '#5a242c';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(stalkLen, 0);
    g.stroke();

    // 3 Leaflets: center, left, right
    const leaflets = [
      { angle: 0, scale: 1.0, lengthRatio: 1.0 },
      { angle: rad(-28), scale: 0.82, lengthRatio: 0.88 },
      { angle: rad(28), scale: 0.82, lengthRatio: 0.88 },
    ];

    leaflets.forEach(({ angle, scale, lengthRatio }) => {
      g.save();
      g.translate(stalkLen, 0);
      g.rotate(angle);

      const L = lf.len * scale * lengthRatio * p;
      const W = lf.w * scale * p;

      g.beginPath();
      g.moveTo(0, 0);
      g.bezierCurveTo(L * 0.3, -W * 0.9, L * 0.75, -W * 0.7, L, 0);
      g.bezierCurveTo(L * 0.75, W * 0.7, L * 0.3, W * 0.9, 0, 0);

      const grad = g.createLinearGradient(0, 0, L, 0);
      grad.addColorStop(0, '#214e1a');
      grad.addColorStop(0.5, lf.tint > 0.5 ? '#367a28' : '#2c6820');
      grad.addColorStop(1, '#4c9636');
      g.fillStyle = grad;
      g.fill();

      // Leaf contour outline & central vein
      g.strokeStyle = 'rgba(0,0,0,0.55)';
      g.lineWidth = 4;
      g.stroke();

      g.strokeStyle = '#6e2b34'; // Burgundy primary vein
      g.lineWidth = 2.5;
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(L * 0.9, 0);
      g.stroke();

      g.restore();
    });

    g.restore();
  }

  // Eucalyptus sprigs with rounded dusty-teal foliage
  function drawEucalyptus(g, S) {
    for (const sp of S.eucalyptus) {
      const p = easeOut(prog(T, sp.start, 2.0));
      if (!p) continue;
      strokeCurve(g, sp.pts, 0, p, 3.5, '#426252');

      for (const lf of sp.leaves) {
        const lp = easeOut(prog(p, lf.t - 0.05, 0.2));
        if (!lp) continue;
        const a = bez(sp.pts, lf.t);
        const [x, y] = sway(a[0], a[1]);

        g.save();
        g.translate(x, y);
        g.rotate(bezAngle(sp.pts, lf.t) + lf.side * rad(55));

        const sz = lf.size * lp;
        g.beginPath();
        g.ellipse(sz * 0.8, 0, sz, sz * lf.aspect, 0, 0, Math.PI * 2);

        const grad = g.createLinearGradient(0, -sz, sz * 1.6, sz);
        grad.addColorStop(0, lf.tint > 0.5 ? '#4b7565' : '#3d6354');
        grad.addColorStop(0.6, lf.tint > 0.5 ? '#679683' : '#578673');
        grad.addColorStop(1, '#7ea997');
        g.fillStyle = grad;
        g.fill();

        g.strokeStyle = 'rgba(0,0,0,0.5)';
        g.lineWidth = 3;
        g.stroke();

        g.restore();
      }
    }
  }

  function drawGyp(g, S, front) {
    for (const c of S.gyp) {
      if (c.front !== front) continue;
      const p = prog(T, c.start, 3.2);
      if (!p) continue;
      strokeCurve(g, c.main, 0, easeOut(Math.min(1, p * 3)), 3, '#627e46');

      const local = p * 3.2 - 0.55;
      g.strokeStyle = '#67864a';
      for (const sg of c.segs) {
        const k = clamp((local - sg.t) / 0.24, 0, 1);
        if (!k) continue;
        const [x, y] = sway(sg.x, sg.y), [x2, y2] = sway(sg.x2, sg.y2);
        g.lineWidth = sg.w;
        g.beginPath(); g.moveTo(x, y); g.lineTo(lerp(x, x2, k), lerp(y, y2, k)); g.stroke();
      }

      for (const f of c.flowers) {
        const k = easeOut(clamp((local - f.t) / 0.48, 0, 1));
        if (!k) continue;
        const [x, y] = sway(f.x, f.y);
        const tw = 0.88 + 0.12 * Math.sin(T * 2.4 + f.x * 0.3);
        g.fillStyle = `rgba(252,250,246,${tw})`;
        for (let i = 0; i < f.puffs; i++) {
          g.beginPath();
          g.arc(x + (i - (f.puffs - 1) / 2) * f.s * 0.88, y - (i % 2) * f.s * 0.58, f.s * k, 0, Math.PI * 2);
          g.fill();
        }
      }
    }
  }

  // ---------- Peony Petal & Bloom Geometry ----------

  // Ruffled broad peony petal: wide scalloped shell shape
  function drawPeonyPetal(g, len, width, curl, color, edgeCol, shadowCol, open, rnd) {
    const tipY = curl * width * 0.3 * open;
    const scall = 1 + (rnd[0] - 0.5) * 0.25;

    g.beginPath();
    g.moveTo(0, 0);

    // Left broad curvature
    g.bezierCurveTo(
      len * 0.2, -width * 0.7,
      len * 0.65, -width * 1.05 * scall,
      len * 0.95, -width * 0.35 + tipY
    );

    // Scalloped / ruffled top margin (signature peony ruffles)
    const notchX = len * (1.02 + (rnd[1] - 0.5) * 0.1);
    g.bezierCurveTo(
      len * 1.08, -width * 0.15 + tipY,
      notchX, 0 + tipY,
      len * 1.04, width * 0.15 + tipY
    );

    // Right broad curvature back to base
    g.bezierCurveTo(
      len * 0.95, width * 0.35 + tipY,
      len * 0.65, width * 1.05 * scall,
      0, 0
    );

    // Multistage gradient: deep shadow base -> lush petal hue -> ruffled luminous edge
    const grad = g.createLinearGradient(0, 0, len, 0);
    grad.addColorStop(0, shadowCol);
    grad.addColorStop(lerp(0.35, 0.2, open), color);
    grad.addColorStop(1, edgeCol);
    g.fillStyle = grad;
    g.fill();

    // Dark contour outline for crisp ASCII thresholding
    g.strokeStyle = 'rgba(0,0,0,0.65)';
    g.lineWidth = 5.5;
    g.stroke();

    // Subtle inner vein crease
    if (open > 0.2) {
      g.strokeStyle = shadowCol;
      g.lineWidth = 3.5;
      g.beginPath();
      g.moveTo(len * 0.08, 0);
      g.quadraticCurveTo(len * 0.55, tipY * 0.3, len * 0.88, tipY * 0.7);
      g.stroke();
    }
  }

  // Single round sepal cupping the bud
  function drawSepal(g, len, width, sepalCol, tipCol) {
    g.beginPath();
    g.moveTo(0, 0);
    g.bezierCurveTo(len * 0.3, -width * 0.85, len * 0.8, -width * 0.7, len, 0);
    g.bezierCurveTo(len * 0.8, width * 0.7, len * 0.3, width * 0.85, 0, 0);

    const grad = g.createLinearGradient(0, 0, len, 0);
    grad.addColorStop(0, '#2e501b');
    grad.addColorStop(0.65, sepalCol);
    grad.addColorStop(1, tipCol);
    g.fillStyle = grad;
    g.fill();

    g.strokeStyle = 'rgba(0,0,0,0.6)';
    g.lineWidth = 4.5;
    g.stroke();
  }

  function getFlowerProfile(p, pal) {
    if (pal.mode === 'tricolor') {
      return FLOWER_TYPES[p.variety] || FLOWER_TYPES.pink;
    }
    return FLOWER_TYPES[pal.mode] || FLOWER_TYPES.pink;
  }

  // Draw a complete peony: from tight spherical bud to majestic multi-layered pom-pom
  function drawPeony(g, p, pal) {
    const sp = stemProgress(p.stemRef);
    if (sp < 0.96) return;

    const grow = easeOut(prog(T, p.grow, 2.2));
    if (!grow) return;

    const blush = smooth(0, 1, prog(T, BLUSH_START + (p.grow - BUD_START), 2.4)) * p.blush;
    const open = easeInOut(prog(T, p.openAt, OPEN_DUR)) * p.maxOpen;

    const base = bez(p.stem, 1);
    const [x, y] = sway(base[0], base[1]);

    const prof = getFlowerProfile(p, pal);

    // Color transition: green bud -> blushing sphere -> full saturated petals
    const budGreen = '#72a832';
    const budBlush = mix(budGreen, prof.base, blush * 0.65);
    const petalColor = mix(budBlush, prof.body, smooth(0.04, 0.45, open));
    const edgeColor = mix(budGreen, prof.highlight, smooth(0.04, 0.45, open));
    const shadowColor = mix('#3b521c', prof.base, smooth(0.04, 0.45, open));

    // Dynamic dimensions: starts as spherical ball, expands into lush ruffled peony
    const curR = lerp(p.budRadius * grow, p.radius, open);

    g.save();
    g.translate(x, y);
    g.rotate(p.dir + p.tilt * open);
    g.scale(1, lerp(1, p.squash, open));

    // Base calyx receptacle
    g.fillStyle = '#3a5e20';
    g.beginPath();
    g.ellipse(0, 0, 12 * grow, 9 * grow, 0, 0, Math.PI * 2);
    g.fill();

    if (open < 0.12) {
      // PHASE 1: Closed / Swelling Spherical Peony Bud
      const budD = p.budRadius * (0.4 + 0.6 * grow) * 2;

      // Inner swelling petal sphere peeking through
      const sphereGrad = g.createRadialGradient(
        -budD * 0.15, -budD * 0.15, budD * 0.05,
        0, 0, budD * 0.55
      );
      sphereGrad.addColorStop(0, edgeColor);
      sphereGrad.addColorStop(0.6, petalColor);
      sphereGrad.addColorStop(1, shadowColor);

      g.fillStyle = sphereGrad;
      g.beginPath();
      g.arc(0, 0, budD * 0.5, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = 'rgba(0,0,0,0.6)';
      g.lineWidth = 4;
      g.stroke();

      // 5 Overlapping cupped green sepals enclosing the bud
      for (let s = 0; s < 5; s++) {
        g.save();
        const sang = rad(s * 72 + p.rnd[s] * 12);
        g.rotate(sang);
        drawSepal(g, budD * 0.58, budD * 0.32, prof.sepal, prof.sepalTip);
        g.restore();
      }
    } else {
      // PHASE 2 & 3: Opening / Fully Bloomed Peony

      // Step A: 5 Basal Calyx sepals pulled back
      const sepalSpread = smooth(0.1, 0.7, open);
      for (let s = 0; s < 5; s++) {
        g.save();
        const sang = rad(s * 72 + p.rnd[s] * 15);
        g.rotate(sang);
        g.translate(-10 * sepalSpread, 0);
        drawSepal(g, curR * 0.45, curR * 0.22, prof.sepal, prof.sepalTip);
        g.restore();
      }

      // Step B: Multi-layered concentric rings of ruffled petals
      // Layer 1: Outer guard petals (8 large broad petals forming outer bowl)
      const guardCount = 8;
      const L1 = curR * (0.8 + 0.2 * open);
      const W1 = curR * 0.52;
      for (let i = 0; i < guardCount; i++) {
        g.save();
        const ang = rad((i / guardCount) * 360 + p.rnd[i] * 18);
        g.rotate(ang);
        const rndArr = [p.rnd[i], p.rnd[(i + 4) % 24]];
        drawPeonyPetal(g, L1, W1, 0.8, petalColor, edgeColor, shadowColor, open, rndArr);
        g.restore();
      }

      // Layer 2: Mid-tier ruffled petals (10 petals overlapping)
      const midCount = 10;
      const L2 = curR * (0.65 + 0.22 * open);
      const W2 = curR * 0.44;
      for (let i = 0; i < midCount; i++) {
        g.save();
        const ang = rad((i / midCount) * 360 + 18 + p.rnd[i + 8] * 16);
        g.rotate(ang);
        const rndArr = [p.rnd[i + 8], p.rnd[(i + 2) % 24]];
        drawPeonyPetal(g, L2, W2, -0.6, petalColor, edgeColor, shadowColor, open, rndArr);
        g.restore();
      }

      // Layer 3: Inner ruffled crown petals (12 dense ruffled petals)
      const innerCount = 12;
      const L3 = curR * (0.45 + 0.22 * open);
      const W3 = curR * 0.36;
      for (let i = 0; i < innerCount; i++) {
        g.save();
        const ang = rad((i / innerCount) * 360 + 32 + p.rnd[i + 12] * 14);
        g.rotate(ang);
        const rndArr = [p.rnd[i + 12], p.rnd[(i + 5) % 24]];
        drawPeonyPetal(g, L3, W3, 0.5, prof.inner, edgeColor, prof.base, open, rndArr);
        g.restore();
      }

      // Layer 4: Center heart - golden stamens crown revealed as flower expands
      const centerOpen = smooth(0.35, 1.0, open);
      if (centerOpen > 0) {
        // Golden stamen filaments ring
        const stamenCount = 20;
        const sRadius = curR * 0.22 * centerOpen;
        for (let i = 0; i < stamenCount; i++) {
          const sang = (i / stamenCount) * Math.PI * 2 + p.rnd[i % 24] * 0.2;
          const sDist = sRadius * (0.55 + 0.45 * p.rnd[(i + 3) % 24]);
          const sx = Math.cos(sang) * sDist, sy = Math.sin(sang) * sDist;

          // Tiny golden anther
          g.fillStyle = prof.anther;
          g.beginPath();
          g.arc(sx, sy, 3.8 * centerOpen, 0, Math.PI * 2);
          g.fill();

          g.fillStyle = prof.stamen;
          g.beginPath();
          g.arc(sx - 0.8, sy - 0.8, 2.2 * centerOpen, 0, Math.PI * 2);
          g.fill();
        }

        // Innermost frilly heart petals peeking out from the stamen ring
        for (let k = 0; k < 6; k++) {
          g.save();
          g.rotate(rad(k * 60 + p.rnd[k] * 20));
          const Lc = curR * 0.26 * centerOpen;
          const Wc = curR * 0.22 * centerOpen;
          drawPeonyPetal(g, Lc, Wc, 0.3, prof.inner, edgeColor, prof.base, open, [p.rnd[k], p.rnd[k + 1]]);
          g.restore();
        }
      }
    }

    g.restore();
  }

  function drawScene(g, S, pal) {
    // 1. Background foliage & filler
    drawEucalyptus(g, S);
    drawGyp(g, S, false);

    // 2. Sturdy peony stems
    for (const st of S.stems) {
      strokeCurve(g, st.pts, 0, stemProgress(st), 10, '#4b7d28');
    }

    // 3. Peony compound leaves
    for (const lf of S.leaves) {
      drawPeonyLeaf(g, lf);
    }

    // 4. Peony blooms sorted by depth / bloom progress
    const sorted = S.peonies.slice().sort((a, b) => {
      const aState = easeInOut(prog(T, a.openAt, OPEN_DUR)) * a.maxOpen;
      const bState = easeInOut(prog(T, b.openAt, OPEN_DUR)) * b.maxOpen;
      return aState - bState || a.stem[3][1] - b.stem[3][1];
    });

    for (const p of sorted) {
      drawPeony(g, p, pal);
    }

    // 5. Foreground baby's breath overlay
    drawGyp(g, S, true);
  }

  // ---------- ASCII Renderer & Offscreen Pipeline ----------
  const screen = document.getElementById('screen');
  const sctx = screen.getContext('2d');
  const off = document.createElement('canvas');
  const octx = off.getContext('2d', { willReadFrequently: true });

  let cols = 0, rows = 0, cellW = 0, cellH = 0, fontSize = 0, dpr = 1, viewport = { w: 0, h: 0 };
  const styleCache = new Map();

  function style(r, g, b) {
    const key = (r << 16) | (g << 8) | b;
    let s = styleCache.get(key);
    if (!s) {
      s = `rgb(${r},${g},${b})`;
      styleCache.set(key, s);
    }
    return s;
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth, h = window.innerHeight;
    viewport = { w, h };
    fontSize = clamp(Math.floor(Math.min(w / 100, h / 85)), 5, 11);
    sctx.font = `bold ${fontSize}px Menlo, Consolas, "DejaVu Sans Mono", monospace`;
    cellW = sctx.measureText('M').width || fontSize * 0.6;
    cellH = fontSize;
    screen.width = Math.floor(w * dpr);
    screen.height = Math.floor(h * dpr);
    cols = Math.ceil(w / cellW);
    rows = Math.ceil(h / cellH);
    off.width = cols;
    off.height = rows;
  }

  function render(S, pal) {
    const aspect = cellH / cellW;
    const sx = Math.min(cols / WORLD_W, (rows * aspect) / WORLD_H) * 0.96;

    octx.setTransform(1, 0, 0, 1, 0, 0);
    octx.fillStyle = '#000';
    octx.fillRect(0, 0, cols, rows);
    octx.setTransform(
      sx, 0, 0, sx / aspect,
      (cols - WORLD_W * sx) / 2,
      (rows - (WORLD_H * sx) / aspect) / 2
    );

    drawScene(octx, S, pal);

    const data = octx.getImageData(0, 0, cols, rows).data;
    sctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    sctx.fillStyle = '#000';
    sctx.fillRect(0, 0, screen.width, screen.height);

    // CRT bloom glow effect
    sctx.save();
    sctx.globalAlpha = 0.44;
    sctx.filter = `blur(${Math.round(cellH * 0.42)}px)`;
    sctx.imageSmoothingEnabled = true;
    sctx.drawImage(off, 0, 0, cols * cellW, rows * cellH);
    sctx.restore();

    sctx.textBaseline = 'top';
    const n = RAMP.length - 1;
    const flick = Math.floor(T * 8);

    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const i = (y * cols + x) * 4;
        const r = data[i], g = data[i + 1], b = data[i + 2];
        const m = Math.max(r, g, b);
        if (m < 14) continue;

        const v = m / 255;
        // Subtle shimmer keeps ASCII tapestry vibrantly alive
        const h = ((x * 73856093) ^ (y * 19349663) ^ (flick * 83492791)) >>> 0;
        const j = h % 7 === 0 ? (h & 8 ? 1 : -1) : 0;
        const idx = clamp(Math.round(Math.pow(v, 0.7) * n) + j, 1, n);

        const k = Math.min(1.28, (42 + 215 * v) / m);
        sctx.fillStyle = style(
          Math.min(255, (r * k) | 0) & 0xf8,
          Math.min(255, (g * k) | 0) & 0xf8,
          Math.min(255, (b * k) | 0) & 0xf8
        );
        sctx.fillText(RAMP[idx], x * cellW, y * cellH);
      }
    }
    drawMessage(sctx, viewport.w, viewport.h);
  }

  // Dedication arcs over the bouquet, drawn one character at a time along a circle.
  const MESSAGE = 'To Alex: I will love every version of you, in every known universe.';
  function drawMessage(g, w, h) {
    const fade = smooth(1.0, 2.5, T);
    if (!fade) return;
    const fs = clamp(Math.min(w / 46, h / 40), 9, 22);
    g.save();
    g.font = `${fs}px Menlo, Consolas, "DejaVu Sans Mono", monospace`;
    const total = g.measureText(MESSAGE).width;
    const radius = w * 1.1; // gentle arch; span angle stays small
    const cx = w / 2, cy = h * 0.055;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.shadowColor = 'rgba(255,170,210,0.9)';
    g.shadowBlur = fs * 0.7;
    g.fillStyle = `rgba(255,224,238,${0.95 * fade})`;
    let acc = 0;
    for (const ch of MESSAGE) {
      const cw = g.measureText(ch).width;
      const th = (acc + cw / 2) / radius - total / radius / 2;
      acc += cw;
      g.save();
      g.translate(cx + Math.sin(th) * radius, cy + radius - Math.cos(th) * radius);
      g.rotate(th);
      g.fillText(ch, 0, 0);
      g.restore();
    }
    g.restore();
  }

  // ---------- Main Animation Loop ----------
  const S = buildScene();
  let palette = 0;
  let t0 = performance.now();
  let last = 0;

  function frame(now) {
    requestAnimationFrame(frame);
    if (now - last < 1000 / FPS) return;
    last = now;
    T = (now - t0) / 1000;
    render(S, PALETTES[palette]);
  }

  const replay = () => { t0 = performance.now(); };

  window.addEventListener('resize', resize);
  screen.addEventListener('click', replay);
  window.addEventListener('keydown', (e) => {
    if (e.key === ' ' || e.key === 'r') replay();
    if (e.key === 'p' || e.key === 'c') {
      palette = (palette + 1) % PALETTES.length;
      replay();
    }
    if (e.key === '1') { palette = 0; replay(); }
    if (e.key === '2') { palette = 1; replay(); }
    if (e.key === '3') { palette = 2; replay(); }
    if (e.key === '4') { palette = 3; replay(); }
  });

  // URL parameters: ?t=seconds, ?p=paletteIndex
  const q = new URLSearchParams(location.search);
  if (q.has('p')) palette = clamp(+q.get('p') | 0, 0, PALETTES.length - 1);
  if (q.has('t')) t0 = performance.now() - +q.get('t') * 1000;

  resize();
  requestAnimationFrame(frame);
})();
