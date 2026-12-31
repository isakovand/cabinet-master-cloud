export function decodeBase64DataUrl(dataUrl, atobFn) {
  const base64 = String(dataUrl).split(",")[1] || "";
  const binary = atobFn(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

export function createBrowserIo({ windowRef, documentRef }) {
  if (!windowRef || !documentRef) throw new TypeError("Browser IO requires window and document.");
  const later = windowRef.setTimeout?.bind(windowRef) || setTimeout;

  return {
    alert(message) {
      return windowRef.alert?.(message);
    },
    confirm(message) {
      return windowRef.confirm?.(message) ?? false;
    },
    prompt(message, initialValue) {
      return windowRef.prompt?.(message, initialValue) ?? null;
    },
    scrollToTop() {
      windowRef.scrollTo?.({ top: 0, behavior: "auto" });
    },
    scrollToElement(selector) {
      documentRef.querySelector?.(selector)?.scrollIntoView?.({ behavior: "auto", block: "start" });
    },
    nextFrame(callback) {
      return (windowRef.requestAnimationFrame || ((handler) => later(handler, 0))).call(windowRef, callback);
    },
    createCanvas(width, height) {
      const canvas = documentRef.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      return canvas;
    },
    dataUrlToBytes(dataUrl) {
      return decodeBase64DataUrl(dataUrl, windowRef.atob.bind(windowRef));
    },
    downloadBlob(blob, filename) {
      const url = windowRef.URL.createObjectURL(blob);
      const link = documentRef.createElement("a");
      link.href = url;
      link.download = filename;
      documentRef.body.appendChild(link);
      link.click();
      link.remove();
      later(() => windowRef.URL.revokeObjectURL(url), 1000);
    },
    /** SVG → PNG в размере width × height точек. */
    svgToPng(svg, width, height) {
      return new Promise((resolve, reject) => {
        const image = new windowRef.Image();
        image.onerror = () => reject(new Error("SVG image failed to load."));
        image.onload = () => {
          try {
            const canvas = this.createCanvas(width, height);
            canvas.getContext("2d").drawImage(image, 0, 0, width, height);
            canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("PNG is empty.")), "image/png");
          } catch (error) { reject(error); }
        };
        image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
      });
    },
    /** Отправка файла через системное окно; null, если браузер так не умеет. */
    fileSharer(type) {
      const { navigator, File } = windowRef;
      const pack = (blob, name) => ({ files: [new File([blob], name, { type })] });
      try { if (!navigator?.share || !navigator.canShare?.(pack(new windowRef.Blob(["x"]), "x.png"))) return null; } catch { return null; }
      return (blob, name) => navigator.share(pack(blob, name));
    },
    readFileAsText(file) {
      if (typeof file.text === "function") return file.text();
      return new Promise((resolve, reject) => {
        const Reader = windowRef.FileReader;
        const reader = new Reader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = () => reject(new Error("Не удалось прочитать файл проекта."));
        reader.readAsText(file);
      });
    },
    printHtmlDocument(html, frameId = "pdf-print-frame") {
      let printFrame = documentRef.querySelector(`#${frameId}`);
      if (!printFrame) {
        printFrame = documentRef.createElement("iframe");
        printFrame.id = frameId;
        Object.assign(printFrame.style, {
          position: "fixed", right: "0", bottom: "0", width: "0", height: "0", border: "0"
        });
        printFrame.setAttribute("aria-hidden", "true");
        documentRef.body.appendChild(printFrame);
      }
      const frameWindow = printFrame.contentWindow;
      const frameDocument = printFrame.contentDocument || frameWindow?.document;
      if (!frameWindow || !frameDocument) {
        windowRef.alert?.("Не удалось подготовить печатный документ.");
        return false;
      }
      frameDocument.open();
      frameDocument.write(html);
      frameDocument.close();
      const runPrint = () => {
        frameWindow.focus();
        frameWindow.print();
      };
      if (frameDocument.readyState === "complete") later(runPrint, 50);
      else printFrame.onload = () => later(runPrint, 50);
      return true;
    }
  };
}
