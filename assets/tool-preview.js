(() => {
  const preview = document.querySelector(".lab-preview");
  if (!preview) return;
  const toggle = document.getElementById("demo-toggle");
  const text = id => document.getElementById("demo-" + id);
  const dots = [...text("dots").children];
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  // Illustrative 1 km TT, 250 m splits, 7 m rollout, 70 s target.
  const times = [0, 20.7, 36, 52.2, 69.6];
  const rival = [0, 21, 36.5, 52.5, 70];
  const finish = times.at(-1);
  let elapsed = reduced.matches ? finish : 0;
  let paused = reduced.matches;
  let visible = false;
  let timer, last;

  function paint() {
    const seconds = Math.min(elapsed, finish);
    const lap = Math.min(4, times.filter(time => time <= seconds).length);
    const start = times[lap - 1];
    const progress = (seconds - start) / (times[lap] - start);
    const laps = lap - 1 + progress;
    const gap = seconds - (rival[lap-1] + progress * (rival[lap] - rival[lap-1]));
    const speed = seconds ? laps * 900 / seconds : 0;
    const ticks = Math.round(seconds * 100);
    text("clock").textContent = Math.floor(ticks / 6000) + ":" + ((ticks % 6000) / 100).toFixed(2).padStart(5, "0");
    text("lap").textContent = lap + " / 4";
    const completed = seconds === finish ? 4 : lap - 1;
    text("last").textContent = completed ? (times[completed] - times[completed - 1]).toFixed(2) + " s" : "—";
    text("speed").textContent = speed.toFixed(2);
    text("rpm").textContent = (speed / 3.6 * 60 / 7).toFixed(2);
    text("delta").textContent = (gap > 0 ? "+" : "") + gap.toFixed(2) + " s";
    const points = times.slice(0, lap).map((time, i) => [8 + i * 96, 56 - (time - rival[i]) * 75]);
    points.push([8 + laps * 96, 56 - gap * 75]);
    text("line").setAttribute("points", points.join(" "));
    dots.forEach((dot, i) => dot.style.display = times[i + 1] <= seconds ? "" : "none");
  }

  function sync() {
    clearInterval(timer);
    toggle.firstElementChild.hidden = paused;
    toggle.lastElementChild.hidden = !paused;
    if (!visible || document.hidden || paused) return;
    last = performance.now();
    paint();
    timer = setInterval(() => {
      const now = performance.now();
      elapsed = (elapsed + (now - last) * 0.006) % (finish + 18);
      last = now;
      paint();
    }, 50);
  }

  toggle.hidden = false;
  toggle.onclick = () => {
    paused = !paused;
    if (!paused && elapsed >= finish) elapsed = 0;
    sync();
  };
  reduced.addEventListener("change", () => {
    if (reduced.matches) {
      paused = true;
      elapsed = finish;
      paint();
      sync();
    }
  });
  document.addEventListener("visibilitychange", sync);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  }).observe(preview);
  sync();
})();
