(() => {
  const cinema = document.getElementById("cinema");
  const player = cinema.querySelector("video");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const films = document.querySelectorAll(".film-list .film");
  const error = cinema.querySelector("p");
  const updatePreview = setupPreview(films[0]);
  function setupPreview(film) {
    const clip = film.querySelector("video");
    const toggle = film.querySelector(".film-pause");
    const {src, start, end} = clip.dataset;
    let visible = false;
    let paused = reduced.matches;
    const sync = () => {
      toggle.firstElementChild.hidden = paused;
      toggle.lastElementChild.hidden = !paused;
      if (paused || !visible || document.hidden || cinema.open) {
        clip.pause();
        return;
      }
      clip.muted = true;
      if (!clip.hasAttribute("src")) {
        clip.src = src;
        clip.currentTime = Number(start);
      }
      clip.play().catch(error => {
        if (error.name === "AbortError") return;
        paused = true;
        sync();
      });
    };
    toggle.hidden = false;
    toggle.onclick = () => { paused = !paused; sync(); };
    clip.ontimeupdate = () => {
      if (clip.currentTime >= Number(end)) clip.currentTime = Number(start);
    };
    new IntersectionObserver(([entry]) => {
      visible = entry.intersectionRatio >= 0.25;
      sync();
    }, {threshold: [0, 0.25]}).observe(clip);
    reduced.addEventListener("change", () => { paused = reduced.matches; sync(); });
    return sync;
  }
  films.forEach((film, index) => {
    const open = film.querySelector(".film-open");
    const title = film.querySelector("h3");
    const clip = film.querySelector("video");
    title.id = "film-name-" + index;
    open.querySelector("span").id = "watch-" + index;
    open.setAttribute("aria-labelledby", "watch-" + index + " " + title.id);
    open.onclick = () => {
      document.getElementById("film-title").textContent = title.textContent;
      error.hidden = true;
      cinema.showModal();
      updatePreview();
      player.muted = true;
      player.poster = clip.poster;
      player.src = clip.dataset.src;
      player.play().catch(() => { /* Native controls remain available. */ });
    };
  });
  player.onerror = () => { if (cinema.open) error.hidden = false; };
  cinema.querySelector("button").onclick = () => cinema.close();
  cinema.onclick = event => { if (event.target === cinema) cinema.close(); };
  cinema.onclose = () => {
    player.pause();
    player.removeAttribute("src");
    player.load();
    updatePreview();
  };
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) player.pause();
    updatePreview();
  });
})();
