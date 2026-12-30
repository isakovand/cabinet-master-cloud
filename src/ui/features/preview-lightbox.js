export function renderPreviewLightboxHtml() {
  return `
      <div class="preview-lightbox-panel" role="dialog" aria-modal="true" aria-labelledby="preview-lightbox-title">
        <div class="preview-lightbox-head">
          <div id="preview-lightbox-title" class="preview-lightbox-title">Увеличенное превью</div>
          <button type="button" class="button button-light preview-lightbox-print" hidden>Печать</button>
          <button type="button" class="button button-light preview-lightbox-close">Закрыть</button>
        </div>
        <div class="preview-lightbox-body"></div>
      </div>
    `;
}

export function createPreviewLightbox({ documentRef, beforePrint }) {
  let lightbox = documentRef.querySelector("#preview-lightbox");
  if (!lightbox) {
    lightbox = documentRef.createElement("div");
    lightbox.id = "preview-lightbox";
    lightbox.className = "preview-lightbox";
    lightbox.hidden = true;
    lightbox.innerHTML = renderPreviewLightboxHtml();
    const close = () => { lightbox.hidden = true; };
    lightbox.addEventListener("click", (event) => {
      if (event.target === lightbox) close();
    });
    lightbox.querySelector(".preview-lightbox-print")?.addEventListener("click", () => {
      if (beforePrint?.() !== false) documentRef.defaultView.print();
    });
    lightbox.querySelector(".preview-lightbox-close")?.addEventListener("click", close);
    documentRef.addEventListener("keydown", (event) => {
      if (event.key === "Escape") close();
    });
    documentRef.body.appendChild(lightbox);
  }

  return {
    element: lightbox,
    open(title, markup, { printable = false } = {}) {
      lightbox.querySelector(".preview-lightbox-print").hidden = !printable;
      const titleNode = lightbox.querySelector("#preview-lightbox-title");
      const bodyNode = lightbox.querySelector(".preview-lightbox-body");
      if (titleNode) titleNode.textContent = String(title);
      if (bodyNode) bodyNode.innerHTML = String(markup);
      lightbox.hidden = false;
    },
    close() {
      lightbox.hidden = true;
    }
  };
}
