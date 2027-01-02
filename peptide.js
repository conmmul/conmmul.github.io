// A 13-residue alpha helix, one residue per letter of the name, drawn like a PDB cartoon:
// a flat ribbon with a lit outer face and a darker inner face, and a thin coil at each end.
// Click it: it spins on its axis, unfolds and zips back up, or turns to show its helical wheel.
const N = 13; // helical residues
const SUB = 8; // curve points per residue
const M = N * SUB;
const TAIL = 12; // coil points at each end
const L = M + 1 + 2 * TAIL; // points in the whole chain
const R = 8; // helix radius (viewBox units)
const RISE = 3.4; // rise per residue
const TURN = (100 * Math.PI) / 180; // 3.6 residues per turn
const WIDTH = 5.8; // ribbon width
const TUBE = 1.3; // coil thickness
const BASE = { spin: 0.5, tilt: 0.28, roll: -0.78 };
const LIGHT = (() => { const v = [-0.45, 0.55, 1]; const l = Math.hypot(...v); return v.map((x) => x / l); })();

const add = (a, b, s = 1) => a.map((v, i) => v + b[i] * s);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
const lerp = (a, b, t) => add(a, add(b, a, -1), t);
const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

// Right-handed helix about the y axis, with a coil leaving each end and bending toward the axis
const { chain, guide, width } = (() => {
  const core = [], radial = [];
  for (let k = 0; k <= M; k++) {
    const a = (k / SUB) * TURN;
    core.push([R * Math.sin(a), (k / SUB - N / 2) * RISE, R * Math.cos(a)]);
    radial.push([Math.sin(a), 0, Math.cos(a)]);
  }
  const tail = (end, prev, axis) => {
    const t = unit(add(end, prev, -1));
    return Array.from({ length: TAIL }, (_, j) => { const s = (j + 1) / TAIL; return add(add(end, t, 2.5 * s), axis, 11 * s ** 1.5); });
  };
  const start = tail(core[0], core[1], [0, -1, 0]).reverse();
  const end = tail(core[M], core[M - 1], [0, 1, 0]);
  return {
    chain: [...start, ...core, ...end],
    guide: [...start.map(() => radial[0]), ...radial, ...end.map(() => radial[M])],
    // The ribbon narrows into the coil over the last half residue at each end
    width: [...start.map(() => 0), ...core.map((_, k) => WIDTH * smooth(Math.min(k, M - k) / (0.6 * SUB))), ...end.map(() => 0)],
  };
})();

// A random coil: a persistent random walk through the residues, smoothed between them
function randomCoil() {
  const n = (L - 1) / SUB + 1;
  const res = [[0, 0, 0]];
  let dir = [0, 1, 0];
  for (let i = 1; i < n; i++) {
    dir = unit(dir.map((v) => v + (Math.random() - 0.5) * 1.6));
    res.push(add(res[i - 1], dir, 5.4));
  }
  const mid = res.reduce((s, p) => add(s, p, 1 / n), [0, 0, 0]);
  const pts = res.map((p) => add(p, mid, -1));
  const at = (i) => pts[Math.max(0, Math.min(n - 1, i))];
  // Catmull-Rom so the chain stays smooth between residues
  return Array.from({ length: L }, (_, k) => {
    const i = Math.min(n - 2, Math.floor(k / SUB)), t = k / SUB - i;
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    return p1.map((_, j) => 0.5 * (2 * p1[j] + (p2[j] - p0[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t * t + (3 * p1[j] - p0[j] - 3 * p2[j] + p3[j]) * t * t * t));
  });
}

// Spin about the helix axis, tilt toward the viewer, then roll in the screen plane
function rotate([x, y, z], { spin, tilt, roll }) {
  const x1 = x * Math.cos(spin) + z * Math.sin(spin);
  const z1 = -x * Math.sin(spin) + z * Math.cos(spin);
  const y2 = y * Math.cos(tilt) - z1 * Math.sin(tilt);
  const z2 = y * Math.sin(tilt) + z1 * Math.cos(tilt);
  return [x1 * Math.cos(roll) - y2 * Math.sin(roll), x1 * Math.sin(roll) + y2 * Math.cos(roll), z2];
}
// Screen position (viewBox units) and depth; dx, dy and scale place it within the 64-unit box
const project = (p, view) => {
  const [x, y, z] = rotate(p, view), k = view.scale ?? 1;
  return [32 + (view.dx ?? 0) + x * k, 32 + (view.dy ?? 0) - y * k, z];
};

// Ribbon quads and coil segments for one chain, each tagged with its depth.
// `shade(p)` turns a brightness from 0 (background) to 1 (full colour) into a fill.
function ribbon(pos, wid, view, shade) {
  const n = pos.length, k = view.scale ?? 1;
  const pts = pos.map((p) => project(p, view));
  // Ribbon frame: across the ribbon (in screen space) and the outward face normal
  const across = [], face = [];
  pos.forEach((p, i) => {
    const t = unit(add(pos[Math.min(n - 1, i + 1)], pos[Math.max(0, i - 1)], -1));
    const w = unit(cross(t, guide[i]));
    const a = rotate(w, view);
    across.push([a[0] * k, -a[1] * k]);
    face.push(rotate(cross(w, t), view));
  });
  const f = (v) => +v.toFixed(2);
  const q = (p) => shade(Math.round(p * 30) / 30);
  const items = [];
  for (let i = 0; i < n - 1; i++) {
    const [p, r] = [pts[i], pts[i + 1]];
    const z = (p[2] + r[2]) / 2;
    const depth = smooth((z / R + 1) / 2);
    if (wid[i] + wid[i + 1] < 2 * TUBE) {
      items.push({ z, s: `<path d="M${f(p[0])} ${f(p[1])}L${f(r[0])} ${f(r[1])}" stroke="${q(0.3 + 0.35 * depth)}" stroke-width="${f(TUBE * k)}" stroke-linecap="round"/>` });
      continue;
    }
    const nn = unit(add(face[i], face[i + 1]));
    const out = nn[2] >= 0;
    const lit = Math.max(0, dot(out ? nn : nn.map((v) => -v), LIGHT));
    const c = q(out ? 0.3 + 0.7 * lit ** 1.6 : 0.16 + 0.26 * lit);
    const e = (pt, j, sg) => `${f(pt[0] + across[j][0] * sg * wid[j] / 2)} ${f(pt[1] + across[j][1] * sg * wid[j] / 2)}`;
    // The stroke gives the ribbon its thickness where it turns edge-on
    items.push({ z, s: `<path d="M${e(p, i, 1)}L${e(r, i + 1, 1)}L${e(r, i + 1, -1)}L${e(p, i, -1)}Z" fill="${c}" stroke="${c}" stroke-width="${f(1.3 * k)}"/>` });
  }
  return items;
}

// Several chains drawn together, back to front. Each is { pos, wid, view }.
const scene = (chains, shade) => chains.flatMap((c) => ribbon(c.pos, c.wid, c.view, shade)).sort((a, b) => a.z - b.z).map((i) => i.s).join("");

// The helix, optionally part way to a coil (unfold[k] = 0 helix, 1 coil)
function markup(view, shade, coil, unfold) {
  const pos = chain.map((p, k) => (coil ? lerp(p, coil[k], unfold[k]) : p));
  const wid = width.map((w, k) => (coil ? w * (1 - unfold[k]) : w));
  return scene([{ pos, wid, view }], shade);
}

const Helix = { N, SUB, M, TAIL, L, R, RISE, TURN, BASE, chain, width, lerp, add, rotate, project, randomCoil, scene, markup };
if (typeof document === "undefined") {
  module.exports = Helix;
} else if (document.querySelector(".peptide")) {
  (() => {
    const button = document.querySelector(".peptide");
    const svg = button.querySelector("svg");
    const tube = svg.querySelector(".tube");
    const dots = svg.querySelector(".dots");
    const row = document.querySelector(".seq");
    const letters = row ? [...row.children] : [];
    const still = matchMedia("(prefers-reduced-motion: reduce)");
    const shade = (p) => `color-mix(in srgb, currentColor ${Math.round(p * 100)}%, #0b0b0c)`;
    const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
    const clamp = (t) => Math.max(0, Math.min(1, t));
    const wait = (ms) => new Promise((done) => setTimeout(done, ms));

    const draw = (view, coil, unfold) => (tube.innerHTML = markup({ ...BASE, ...view }, shade, coil, unfold));
    // Calls step(t) each frame for t from 0 to 1
    const tween = (ms, step) =>
      new Promise((done) => {
        const start = performance.now();
        const frame = (now) => {
          const t = clamp((now - start) / ms);
          step(t);
          t < 1 ? requestAnimationFrame(frame) : done();
        };
        requestAnimationFrame(frame);
      });

    draw({});

    // Two full turns about the helix axis, like a screw
    const spin = () => tween(1500, (t) => draw({ spin: BASE.spin + 4 * Math.PI * ease(t) }));

    // Melt into a random coil, then zip back into a helix from the N-terminus
    const fold = async () => {
      const coil = randomCoil();
      const all = (v) => Array(L).fill(v);
      await tween(650, (t) => draw({ spin: BASE.spin - 0.6 * t }, coil, all(ease(t))));
      await tween(350, (t) => draw({ spin: BASE.spin - 0.6 - 0.2 * t }, coil, all(1)));
      const front = 0.35; // width of the folding front, as a fraction of the chain
      await tween(1400, (t) =>
        draw(
          { spin: BASE.spin - 0.8 + 0.8 * ease(t) },
          coil,
          chain.map((_, k) => 1 - ease(clamp((t * (1 + front) - k / L) / front)))
        )
      );
    };

    // Look straight down the axis: the residues land 100 degrees apart and light up the name in order
    const wheel = async () => {
      const lit = (i, on) => letters[i] && letters[i].classList.toggle("lit", on);
      const down = { spin: -TURN * 1.5, tilt: Math.PI / 2, roll: 0 };
      const to = (t) => ({
        spin: BASE.spin + (down.spin - BASE.spin) * t,
        tilt: BASE.tilt + (down.tilt - BASE.tilt) * t,
        roll: BASE.roll + (down.roll - BASE.roll) * t,
      });
      const place = (view) => {
        draw(view);
        [...dots.children].forEach((c, i) => {
          const [x, y] = project(chain[TAIL + i * SUB], { ...BASE, ...view });
          c.setAttribute("cx", x.toFixed(2));
          c.setAttribute("cy", y.toFixed(2));
        });
      };
      if (!still.matches) await tween(900, (t) => place(to(ease(t))));
      else place(down);
      row && row.classList.add("bound");
      for (let i = 0; i < N; i++) {
        dots.children[i].classList.add("on");
        lit(i, true);
        await wait(110);
      }
      await wait(1100);
      [...dots.children].forEach((c) => c.classList.remove("on"));
      letters.forEach((_, i) => lit(i, false));
      row && row.classList.remove("bound");
      if (!still.matches) await tween(900, (t) => place(to(1 - ease(t))));
      else draw({});
    };

    dots.innerHTML = '<circle r="2.6"/>'.repeat(N);
    const moves = still.matches ? [wheel] : [spin, fold, wheel];
    let next = 0, busy = false;
    button.addEventListener("click", async () => {
      if (busy) return;
      busy = true;
      await moves[next++ % moves.length]();
      busy = false;
    });
  })();
}
