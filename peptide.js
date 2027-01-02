// A 13-residue alpha helix, one residue per letter of the name, drawn as a depth-shaded tube.
// Click it: it spins on its axis, unfolds and zips back up, or turns to show its helical wheel.
const N = 13; // residues
const SUB = 8; // curve points per residue
const M = N * SUB;
const R = 8; // helix radius (viewBox units)
const RISE = 3.4; // rise per residue
const TURN = (100 * Math.PI) / 180; // 3.6 residues per turn
const BASE = { spin: 0.6, tilt: 0.32, roll: -0.62 };

// Right-handed helix about the y axis, centred on the origin
const helix = Array.from({ length: M + 1 }, (_, k) => {
  const a = (k / SUB) * TURN;
  return [R * Math.sin(a), (k / SUB - N / 2) * RISE, R * Math.cos(a)];
});

const lerp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

// A random coil: a persistent random walk through the residues, smoothed between them
function randomCoil() {
  const res = [[0, 0, 0]];
  let dir = [0, 1, 0];
  for (let i = 1; i < N; i++) {
    dir = dir.map((v) => v + (Math.random() - 0.5) * 1.6);
    const len = Math.hypot(...dir);
    dir = dir.map((v) => v / len);
    res.push(res[i - 1].map((v, j) => v + dir[j] * 6.2));
  }
  const mid = res.reduce((s, p) => s.map((v, j) => v + p[j] / N), [0, 0, 0]);
  const pts = res.map((p) => p.map((v, j) => v - mid[j]));
  const at = (i) => pts[Math.max(0, Math.min(N - 1, i))];
  // Catmull-Rom so the chain stays smooth between residues
  return Array.from({ length: M + 1 }, (_, k) => {
    const i = Math.min(N - 2, Math.floor(k / SUB)), t = k / SUB - i;
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    return p1.map((_, j) => 0.5 * (2 * p1[j] + (p2[j] - p0[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t * t + (3 * p1[j] - p0[j] - 3 * p2[j] + p3[j]) * t * t * t));
  });
}

// Spin about the helix axis, tilt toward the viewer, then roll in the screen plane
function project([x, y, z], { spin, tilt, roll }) {
  const x1 = x * Math.cos(spin) + z * Math.sin(spin);
  const z1 = -x * Math.sin(spin) + z * Math.cos(spin);
  const y2 = y * Math.cos(tilt) - z1 * Math.sin(tilt);
  const z2 = y * Math.sin(tilt) + z1 * Math.cos(tilt);
  const X = x1 * Math.cos(roll) - y2 * Math.sin(roll);
  const Y = x1 * Math.sin(roll) + y2 * Math.cos(roll);
  return [32 + X, 32 - Y, z2];
}

// The chain split into runs behind and in front of the axis. Back runs are drawn dim; front runs
// get a background-coloured outline so they cut cleanly across whatever they pass over.
// `attrs` holds the attributes for each kind of stroke: back, outline and front.
function markup(view, attrs, coil, unfold, from = 0, to = M) {
  const pts = helix.slice(from, to + 1).map((h, k) => project(coil && unfold ? lerp(h, coil[k], unfold[k]) : h, view));
  const f = (n) => +n.toFixed(2);
  const runs = [];
  for (let k = 0; k < pts.length - 1; k++) {
    const z = (pts[k][2] + pts[k + 1][2]) / 2, front = z >= 0;
    const last = runs[runs.length - 1];
    if (last && last.front === front) last.pts.push(pts[k + 1]), (last.z += z), last.n++;
    else runs.push({ front, pts: [pts[k], pts[k + 1]], z, n: 1 });
  }
  const d = (pts) => "M" + pts.map((p) => `${f(p[0])} ${f(p[1])}`).join("L");
  // Outline only the middle of a front run, so it never notches the chain where it turns behind
  const trim = Math.round(SUB * 0.6);
  const sorted = runs.sort((a, b) => a.z / a.n - b.z / b.n);
  return (
    sorted.filter((r) => !r.front).map((r) => `<path d="${d(r.pts)}" ${attrs.back}/>`).join("") +
    sorted
      .filter((r) => r.front)
      .map((r) => (r.pts.length > 2 * trim + 1 ? `<path d="${d(r.pts.slice(trim, -trim))}" ${attrs.outline}/>` : "") + `<path d="${d(r.pts)}" ${attrs.front}/>`)
      .join("")
  );
}

if (typeof document === "undefined") {
  module.exports = { markup, BASE, SUB };
} else {
  (() => {
    const button = document.querySelector(".peptide");
    const svg = button.querySelector("svg");
    const tube = svg.querySelector(".tube");
    const dots = svg.querySelector(".dots");
    const row = document.querySelector(".seq");
    const letters = row ? [...row.children] : [];
    const still = matchMedia("(prefers-reduced-motion: reduce)");
    const attrs = { back: 'class="b"', outline: 'class="o"', front: 'class="f"' };
    const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
    const clamp = (t) => Math.max(0, Math.min(1, t));
    const wait = (ms) => new Promise((done) => setTimeout(done, ms));

    const draw = (view, coil, unfold) => (tube.innerHTML = markup({ ...BASE, ...view }, attrs, coil, unfold));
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
      const all = (v) => Array(M + 1).fill(v);
      await tween(650, (t) => draw({ spin: BASE.spin - 0.6 * t }, coil, all(ease(t))));
      await tween(350, (t) => draw({ spin: BASE.spin - 0.6 - 0.2 * t }, coil, all(1)));
      const front = 0.35; // width of the folding front, as a fraction of the chain
      await tween(1400, (t) =>
        draw(
          { spin: BASE.spin - 0.8 + 0.8 * ease(t) },
          coil,
          helix.map((_, k) => 1 - ease(clamp((t * (1 + front) - k / M) / front)))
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
          const [x, y] = project(helix[i * SUB], { ...BASE, ...view });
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
