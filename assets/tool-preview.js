(() => {
  const preview = document.querySelector(".lab-preview");
  if (!preview) return;
  const toggle = document.getElementById("demo-toggle");
  const text = id => document.getElementById("demo-" + id);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  // Target and sample splits in hundredths. Only completed laps provide measurements.
  const splits = [[2100,2170], [1550,1530], [1600,1580], [1750,1680]];
  const rollout = 2.10 * 50 / 15;
  const marks = [{ time: 0, target: 0, gap: 0, distance: 0 }];
  for (const [plan, lap] of splits) {
    const prev = marks.at(-1);
    const time = prev.time + lap;
    const target = prev.target + plan;
    marks.push({ time, target, lap, gap: time - target, distance: prev.distance + 250 });
  }
  const finish = marks.at(-1).time;
  const clock = ticks => Math.floor(ticks / 6000) + ":" + ((ticks % 6000) / 100).toFixed(2).padStart(5, "0");
  const x = i => 64 + 312 * i / splits.length;
  const y = gap => 68 - gap * 0.52;
  const position = (mark, i) => x(i) + "," + y(mark.gap);
  text("target").textContent = clock(marks.at(-1).target);
  text("grid").innerHTML = [100,0,-100].map(gap =>
    `<line x1="64" x2="388" y1="${y(gap)}" y2="${y(gap)}" stroke="${gap ? "#444" : "#ffdb43"}"/>
     <text x="58" y="${y(gap)+5}" text-anchor="end">${gap>0?"+":""}${gap/100} s</text>`
  ).join("") + marks.map((mark,i) =>
    `<path d="M${x(i)} 12V126" stroke="#393939" stroke-dasharray="3 4"/>
     <text x="${x(i)}" y="147" text-anchor="middle">${mark.distance}${i===splits.length?" m":""}</text>`
  ).join("");

  let elapsed = reduced.matches ? finish : 0;
  let paused = reduced.matches;
  let visible = false;
  let timer, last, previous;
  function paint() {
    const ticks = Math.min(Math.floor(elapsed), finish);
    text("clock").textContent = clock(ticks);
    const completed = marks.findLastIndex(mark => mark.time <= ticks);
    if (previous === completed) return;
    previous = completed;
    const mark = marks[completed];
    const count = splits.length;
    text("lap").textContent = Math.min(count, completed + 1) + " / " + count;
    text("last").textContent = completed ? (mark.lap / 100).toFixed(2) + " s" : "—";
    text("speed").textContent = completed ? (mark.distance * 360 / mark.time).toFixed(2) : "—";
    text("rpm").textContent = completed ? (mark.distance * 6000 / mark.time / rollout).toFixed(2) : "—";
    text("delta").textContent = (mark.gap > 0 ? "+" : "") + (mark.gap / 100).toFixed(2) + " s";
    const measured = marks.slice(0, completed + 1);
    text("line").setAttribute("points", measured.map(position).join(" "));
    text("dots").innerHTML = measured.map(({gap},i) =>
      `<circle cx="${x(i)}" cy="${y(gap)}" r="5" fill="${gap>0?"#ff6678":gap<0?"#7edcbf":"#ffdb43"}"/>`
    ).join("");
  }

  paint();
  function sync() {
    clearInterval(timer);
    toggle.firstElementChild.hidden = paused;
    toggle.lastElementChild.hidden = !paused;
    if (!visible || document.hidden || paused) return;
    last = performance.now();
    paint();
    timer = setInterval(() => {
      const now = performance.now();
      elapsed = (elapsed + (now - last) * 0.6) % (finish + 1800);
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
