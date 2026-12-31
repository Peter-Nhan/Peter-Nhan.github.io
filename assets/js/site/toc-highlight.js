// Marks the heading being read in the table of contents with the "toc-active" class.
(() => {
  const links = [...document.querySelectorAll("#TableOfContents a[href^='#'], #TableOfContentsMobile a[href^='#']")];
  if (!links.length) return;

  const headings = [];
  for (const id of new Set(links.map((a) => decodeURIComponent(a.hash.slice(1))))) {
    const heading = document.getElementById(id);
    if (heading) headings.push(heading);
  }
  headings.sort((a, b) => a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1);

  // The current heading is the last one that has scrolled past this many pixels from the top.
  const OFFSET = 120;
  let current = null;

  function update() {
    let active = null;
    for (const h of headings) {
      if (h.getBoundingClientRect().top <= OFFSET) active = h;
      else break;
    }
    // At the very bottom, short last sections can never reach the offset
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) {
      active = headings[headings.length - 1];
    }
    if (active === current) return;
    current = active;
    for (const a of links) {
      const on = !!active && decodeURIComponent(a.hash.slice(1)) === active.id;
      a.classList.toggle("toc-active", on);
      if (on) a.setAttribute("aria-current", "location");
      else a.removeAttribute("aria-current");
    }
    // Keep the active entry visible when the contents list itself scrolls
    const visible = links.find((a) => a.classList.contains("toc-active") && a.offsetParent);
    const box = document.getElementById("TOCView");
    if (visible && box && box.scrollHeight > box.clientHeight) {
      const inBox = visible.getBoundingClientRect();
      const bounds = box.getBoundingClientRect();
      if (inBox.top < bounds.top || inBox.bottom > bounds.bottom) {
        visible.scrollIntoView({ block: "nearest" });
      }
    }
  }

  let queued = false;
  window.addEventListener(
    "scroll",
    () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => {
        queued = false;
        update();
      });
    },
    { passive: true }
  );
  window.addEventListener("resize", update);
  update();
})();
