(() => {
  const dictionary = window.altRTranslations;
  const header = document.querySelector(".site-header");
  if (!dictionary || !header) return;

  const key = "alt-r.language";
  const root = document.documentElement;
  const originalTitle = document.title;
  const normalise = value => value.trim().replace(/\s+/g, " ");
  const bilingual = [];
  const changes = [];

  // Japanese originals already have two titles. Swap them without losing word breaks.
  document.querySelectorAll(".entry-heading, .story > header").forEach(container => {
    const heading = container.querySelector("h1, h2, h3");
    const subtitle = container.querySelector('p[lang="en"]');
    if (!heading || !subtitle) return;
    const original = [...heading.childNodes];
    const japanese = heading.textContent;
    const english = subtitle.textContent;
    bilingual.push(heading, subtitle);
    changes.push(lang => {
      if (lang === "ja") heading.replaceChildren(...original);
      else heading.textContent = english;
      heading.lang = lang;
      subtitle.lang = lang === "ja" ? "en" : "ja";
      subtitle.textContent = lang === "ja" ? english : japanese;
    });
  });

  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    const parent = node.parentElement;
    if (parent.closest("script, style, time, [translate=no]") || bilingual.includes(parent)) continue;
    const source = node.data;
    const phrase = normalise(source);
    if (!phrase) continue;
    if (["Notes from the Bank", "Alternative Racing", "ALTERNATIVE RACING", "KEIRIN / ZEN / SILENCE"].includes(phrase)) {
      parent.translate = false;
    }
    if (!Object.hasOwn(dictionary.ja, phrase) && !Object.hasOwn(dictionary.en, phrase)) continue;
    changes.push(lang => {
      const target = dictionary[lang][phrase];
      node.data = target ? source.replace(source.trim(), () => target) : source;
      if (parent.hasAttribute("lang")) parent.lang = lang;
    });
  }

  for (const attr of ["aria-label", "alt"]) {
    document.querySelectorAll("[" + attr + "]").forEach(element => {
      const source = element.getAttribute(attr);
      if (dictionary.ja[source]) changes.push(lang => element.setAttribute(attr, dictionary[lang][source] || source));
    });
  }

  const picker = document.createElement("div");
  picker.className = "language-picker";
  picker.translate = false;
  picker.setAttribute("role", "group");
  picker.innerHTML = '<button type="button" lang="en" aria-label="English">EN</button><span aria-hidden="true">/</span><button type="button" lang="ja" aria-label="日本語">JP</button>';
  header.append(picker);
  const buttons = picker.querySelectorAll("button");

  function render(lang) {
    root.lang = lang;
    root.translate = false;
    document.querySelectorAll(".site-header, .site-footer").forEach(el => el.lang = lang);
    picker.setAttribute("aria-label", lang === "ja" ? "言語" : "Language");
    buttons.forEach(button => button.setAttribute("aria-pressed", String(button.lang === lang)));
    changes.forEach(change => change(lang));
    document.title = originalTitle.split(" | ").map(part => dictionary[lang][part] || part).join(" | ");
  }

  buttons.forEach(button => button.addEventListener("click", () => {
    render(button.lang);
    try { localStorage.setItem(key, button.lang); } catch { /* Storage may be blocked. */ }
  }));

  function restore() {
    let lang = "en";
    try { if (localStorage.getItem(key) === "ja") lang = "ja"; } catch { /* Use English. */ }
    render(lang);
  }
  restore();
  window.addEventListener("pageshow", event => { if (event.persisted) restore(); });
})();
