// Click the antibody: it binds a letter of the name, assembles into a pentamer, or tumbles.
(() => {
  const button = document.querySelector(".antibody");
  const svg = button.querySelector("svg");
  const copies = [...svg.querySelectorAll("use")];
  const row = document.querySelector(".seq");
  const letters = row ? [...row.children] : [];
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  // Frames without a start value pick up from wherever the idle sway is
  const play = (el, frames, duration, easing = "ease-in-out") => el.animate(frames, { duration, easing, fill: "forwards" }).finished;

  let lastLetter = -1;
  const bind = async () => {
    // Skip the first few letters so the antibody never covers the heading
    let i;
    do i = 5 + Math.floor(Math.random() * (letters.length - 5));
    while (i === lastLetter);
    lastLetter = i;
    const letter = letters[i];
    const light = (on) => {
      row.classList.toggle("bound", on);
      letter.classList.toggle("lit", on);
    };
    if (still.matches) {
      light(true);
      await wait(1200);
      return light(false);
    }

    // Turn one Fab to point straight down and rest its tip on the letter
    const from = button.getBoundingClientRect();
    const to = letter.getBoundingClientRect();
    const reach = (31 / 64) * from.width;
    const x = to.left + 0.3 * parseFloat(getComputedStyle(letter).fontSize) - (from.left + from.width / 2);
    const y = to.top - reach - (from.top + from.height / 2) + 2;
    const home = "translate(0, 0) rotate(0deg)";
    const docked = `translate(${x}px, ${y}px) rotate(-137.5deg)`;
    const lifted = `translate(${x}px, ${y - 7}px) rotate(-131deg)`;
    await play(svg, [{ transform: lifted, offset: 0.85 }, { transform: docked }], 950);
    light(true);
    await play(svg, [{ transform: docked }, { transform: docked.replace("-137.5", "-133") }, { transform: docked.replace("-137.5", "-141") }, { transform: docked }], 1300);
    light(false);
    await play(svg, [{ transform: docked }, { transform: home }], 850);
  };

  const pentamer = async () => {
    const apart = (i) => `rotate(${i * 72}deg) translateY(-17px) scale(0.5)`;
    const together = "rotate(0deg) translateY(0px) scale(1)";
    await Promise.all(copies.map((c, i) => play(c, [{ transform: together }, { transform: apart(i) }], 700, "cubic-bezier(.3,1.4,.5,1)")));
    await play(svg, [{ transform: "scale(1.35) rotate(180deg)", offset: 0.5 }, { transform: "scale(1) rotate(360deg)" }], 1700);
    await Promise.all(copies.map((c, i) => play(c, [{ transform: apart(i) }, { transform: together }], 550)));
  };

  const tumble = () =>
    play(svg, [
      { transform: "translateY(-20px) rotate(200deg)", easing: "ease-in", offset: 0.4 },
      { transform: "translateY(0) rotate(360deg)", easing: "ease-out", offset: 0.8 },
      { transform: "translateY(-3px) rotate(366deg)", offset: 0.9 },
      { transform: "translateY(0) rotate(360deg)" },
    ], 1000, "linear");

  const moves = still.matches ? (row ? [bind] : []) : row ? [bind, pentamer, tumble] : [pentamer, tumble];
  let next = 0, busy = false;
  button.addEventListener("click", async () => {
    if (busy || !moves.length) return;
    busy = true;
    await moves[next++ % moves.length]();
    // Hand back to the idle sway, starting from upright
    [svg, ...copies].forEach((el) => el.getAnimations().forEach((a) => (a instanceof CSSAnimation ? (a.currentTime = 0) : a.cancel())));
    busy = false;
  });
})();
