export function onDocumentReady(callback, root = document) {
  if (root.readyState === "loading") {
    root.addEventListener("DOMContentLoaded", callback, { once: true });
  } else {
    callback();
  }
}
