// Opens post images on top of the page. Close with the X, Esc, Back, or a click outside the image.
(() => {
  const IMAGE_FILE = /\.(png|jpe?g|gif|webp|svg|avif)$/i;
  if (!window.HTMLDialogElement) return;

  const dialog = document.createElement("dialog");
  dialog.className = "lightbox";
  dialog.setAttribute("aria-label", "Image viewer");
  dialog.innerHTML =
    '<button type="button" class="lightbox-close" aria-label="Close image">&times;</button>' +
    '<div class="lightbox-stage"><img class="nozoom" alt=""></div>';
  document.body.append(dialog);

  // The theme's <figure> inside a linked paragraph makes browsers add an empty copy of the link
  for (const link of document.querySelectorAll(".article-content a[href]:empty")) {
    if (IMAGE_FILE.test(link.pathname)) link.remove();
  }

  const stage = dialog.querySelector(".lightbox-stage");
  const image = dialog.querySelector("img");

  function open(src, alt) {
    image.src = src;
    image.alt = alt;
    dialog.showModal();
    document.documentElement.classList.add("lightbox-open");
    history.pushState({ lightbox: true }, "");
  }

  function shrink() {
    dialog.classList.remove("is-enlarged");
    image.style.width = "";
  }

  const enlargedWidth = () => Math.min(image.naturalWidth, stage.clientWidth * 3);
  const canEnlarge = () => enlargedWidth() > image.clientWidth * 1.05;

  image.addEventListener("load", () => dialog.classList.toggle("can-enlarge", canEnlarge()));

  function clickImage(event) {
    if (dialog.classList.contains("is-enlarged")) return shrink();
    if (!canEnlarge()) return dialog.close();
    const box = image.getBoundingClientRect();
    const target = enlargedWidth();
    const x = (event.clientX - box.left) / box.width;
    const y = (event.clientY - box.top) / box.height;
    dialog.classList.add("is-enlarged");
    image.style.width = `${target}px`;
    stage.scrollLeft = x * image.offsetWidth - stage.clientWidth / 2;
    stage.scrollTop = y * image.offsetHeight - stage.clientHeight / 2;
  }

  document.addEventListener("click", (event) => {
    if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest(".article-content a[href]");
    const picture = link ? link.querySelector("img") : event.target.closest(".article-content img:not(.nozoom)");
    if (!picture || (link && !IMAGE_FILE.test(link.pathname))) return;
    event.preventDefault();
    open(link ? link.href : picture.dataset.zoomSrc || picture.currentSrc || picture.src, picture.alt);
  });

  dialog.addEventListener("click", (event) => {
    if (event.target === image) clickImage(event);
    else dialog.close();
  });

  dialog.addEventListener("close", () => {
    shrink();
    image.removeAttribute("src");
    document.documentElement.classList.remove("lightbox-open");
    if (history.state && history.state.lightbox) history.back();
  });

  window.addEventListener("popstate", () => {
    if (dialog.open) dialog.close();
  });
})();
