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
  const leadIn = 4 * 600; // Four wall-clock seconds at 6x, in hundredths.
  const clock = ticks => Math.floor(ticks / 6000) + ":" + ((ticks % 6000) / 100).toFixed(2).padStart(5, "0");
  const x = i => 64 + 312 * i / splits.length;
  const y = gap => 68 - gap * 0.52;
  const position = (mark, i) => x(i) + "," + y(mark.gap);
  text("target").textContent = clock(marks.at(-1).target);
  const planGaps = marks.map((mark,i) => mark.target - marks.at(-1).target * i / splits.length);
  const peak = Math.max(1, ...planGaps.map(Math.abs));
  const planY = gap => 110 - 78 * gap / peak;
  const seconds = gap => (gap > 0 ? "+" : "") + (gap / 100).toFixed(2) + " s";
  text("plan").innerHTML = `
    <path d="M64 110H388" stroke="#888" stroke-dasharray="4 4"/>
    <text x="44" y="115">0 s</text>
    <polyline fill="none" stroke="#ffdb43" stroke-width="2.6" points="${planGaps.map((gap,i)=>x(i)+","+planY(gap)).join(" ")}"/>
  ` + planGaps.map((gap,i) =>
    `<circle cx="${x(i)}" cy="${planY(gap)}" r="4" fill="#ffdb43"/>` +
    (i ? `<text x="${x(i)}" y="${planY(gap)-19}">${seconds(gap)}</text>` : "")
  ).join("");
  text("grid").innerHTML = '<g id="demo-scale">' + [100,0,-100].map(gap =>
    `<line x1="64" x2="388" y1="${y(gap)}" y2="${y(gap)}" stroke="${gap ? "#444" : "#ffdb43"}"/>
     <text x="58" y="${y(gap)+5}" text-anchor="end">${gap>0?"+":""}${gap/100} s</text>`
  ).join("") + "</g>" + marks.map((mark,i) =>
    `<path d="M${x(i)} 12V126" stroke="#393939" stroke-dasharray="3 4"/>
     <text x="${x(i)}" y="147" text-anchor="middle">${mark.distance}${i===splits.length?" m":""}</text>`
  ).join("");

  let elapsed = reduced.matches ? finish : -leadIn;
  let paused = reduced.matches;
  let visible = false;
  let timer, last, previous;
  function paint() {
    const ticks = Math.max(0, Math.min(Math.floor(elapsed), finish));
    text("clock").textContent = clock(ticks);
    const planning = elapsed < 0;
    const completed = planning ? -1 : marks.findLastIndex(mark => mark.time <= ticks);
    if (previous === completed) return;
    previous = completed;
    text("plan-label").hidden = !planning;
    text("live-label").hidden = planning;
    text("plan").style.display = planning ? "" : "none";
    for (const id of ["scale","line","dots"]) text(id).style.display = planning ? "none" : "";
    if (planning) {
      text("lap").textContent = "0 / " + splits.length;
      text("speed").textContent = text("rpm").textContent = "—";
      return;
    }
    const mark = marks[completed];
    const count = splits.length;
    text("lap").textContent = Math.min(count, completed + 1) + " / " + count;
    text("last").textContent = completed ? (mark.lap / 100).toFixed(2) + " s" : "—";
    text("speed").textContent = completed ? (mark.distance * 360 / mark.time).toFixed(2) : "—";
    text("rpm").textContent = completed ? (mark.distance * 6000 / mark.time / rollout).toFixed(2) : "—";
    text("delta").textContent = seconds(mark.gap);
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
      elapsed = (elapsed + leadIn + (now - last) * 0.6) % (leadIn + finish + 1800) - leadIn;
      last = now;
      paint();
    }, 50);
  }

  toggle.hidden = false;
  toggle.onclick = () => {
    paused = !paused;
    if (!paused && elapsed >= finish) elapsed = -leadIn;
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
