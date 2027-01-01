import { moduleThickness } from "../domain/cabinet-base.js";
import { countSectionShelves, drillingFaces, hasSectionDrilling, sectionLayout, sectionShelfProblems } from "../domain/section-shelves.js";
import { renderDrillingFacePreview } from "./shelf-side-svg.js";
import {
  DETAIL_GROUP_DRAWER,
  DETAIL_GROUP_HORIZONTAL,
  DETAIL_GROUP_OTHER,
  DETAIL_GROUP_VERTICAL,
  MODULE_TYPE_CABINET,
  MODULE_TYPE_LABELS
} from "../config.js";
import { displayMaterial, positiveInteger, round1 } from "../utils.js";

const escapeHtml = (value) => String(value)
  .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
  .replaceAll('"', "&quot;").replaceAll("'", "&#039;");
const groups = new Set([DETAIL_GROUP_HORIZONTAL, DETAIL_GROUP_VERTICAL, DETAIL_GROUP_DRAWER, DETAIL_GROUP_OTHER]);
const normalizeGroup = (value) => groups.has(value) ? value : DETAIL_GROUP_OTHER;

function groupLayouts(layouts) {
  const result = [];
  layouts.forEach((layout) => {
    const signature = JSON.stringify({
      material: layout.material,
      stripWidth_mm: layout.stripWidth_mm,
      usableLength_mm: layout.usableLength_mm,
      cuts: layout.cuts.map((cut) => ({ cutLength_mm: cut.cutLength_mm, partGroup: cut.partGroup })),
      leftover_mm: layout.leftover_mm
    });
    const existing = result.find((group) => group.signature === signature);
    if (existing) {
      existing.count += 1;
      existing.endStripNo = layout.stripNo;
    } else {
      result.push({ signature, count: 1, startStripNo: layout.stripNo, endStripNo: layout.stripNo, layout });
    }
  });
  return result;
}

const styles = `
      @page { size: A4; margin: 12mm; }
      * { box-sizing: border-box; }
      body { margin: 0; color: #221b14; font-family: Arial, sans-serif; }
      .pdf-page { page-break-after: always; break-after: page; }
      .pdf-page:last-child { page-break-after: auto; break-after: auto; }
      .pdf-page-head { display: flex; justify-content: space-between; gap: 12px; align-items: flex-start; margin-bottom: 10mm; }
      .pdf-kicker { font-size: 11px; color: #7b6f62; text-transform: uppercase; letter-spacing: .12em; margin-bottom: 2mm; }
      h1 { margin: 0; font-size: 22px; }
      h2 { margin: 0 0 4mm; font-size: 14px; }
      .pdf-side-note { font-size: 12px; color: #7b6f62; }
      .pdf-combina-drawing svg { display:block; width:100%; height:210mm; }
      .pdf-module-head { margin-bottom: 4mm; }
      .pdf-module-meta { display: flex; flex-wrap: wrap; gap: 1.5mm 5mm; margin: 0 0 5mm; font-size: 12px; }
      .pdf-module-meta span { white-space: nowrap; }
      .pdf-module-figures { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 5mm; margin-bottom: 4mm; break-inside: avoid; }
      .pdf-module-figures-single { grid-template-columns: minmax(0, 100mm); }
      .pdf-module-figures figure { margin: 0; min-width: 0; padding: 3mm; border: 1px solid #d9d0c3; border-radius: 3mm; }
      .pdf-module-figures figcaption { margin-bottom: 2mm; font-weight: 700; font-size: 12px; }
      .pdf-module-figures svg { display: block; width: 100%; height: 106mm; color: #221b14; }
      .pdf-module-figures .module-iso + * { font-size: 10px; margin: 1mm 0 0; }
      .pdf-drill-note { margin: 0 0 3mm; font-size: 11px; }
      .pdf-drill-warning { color: #a41e20; }
      .pdf-dual-table { display: grid; grid-template-columns: 1fr 1fr; gap: 5mm; align-items: start; }
      .pdf-module-tables h2 { margin: 0 0 2mm; font-size: 13px; break-after: avoid; }
      .pdf-module-tables > div { margin-bottom: 4mm; }
      .pdf-table { width: 100%; border-collapse: collapse; border: 1px solid #d9d0c3; }
      .pdf-table th, .pdf-table td { border-bottom: 1px solid #eee5d7; padding: 2.5mm 3mm; text-align: left; font-size: 11px; }
      .pdf-table th { background: #f5efe5; font-weight: 700; }
      .pdf-table tr { break-inside: avoid; }
      .pdf-table tr:last-child td { border-bottom: none; }
      .pdf-module-tables .pdf-table th, .pdf-module-tables .pdf-table td { padding: 1.4mm 2mm; }
      .pdf-strip-row { border: 1px solid #d9d0c3; border-radius: 4mm; padding: 4mm; margin-bottom: 4mm; }
      .pdf-strip-title { font-size: 12px; font-weight: 700; margin-bottom: 3mm; }
      .pdf-chip-row { display: flex; gap: 2.5mm; flex-wrap: wrap; align-items: center; }
      .pdf-chip { display: inline-flex; align-items: center; justify-content: center; min-height: 10mm; padding: 0 4mm; border-radius: 4mm; font-size: 12px; font-weight: 700; }
      .pdf-chip-vertical { border: 1px solid #55b768; color: #2d9441; }
      .pdf-chip-horizontal { border: 1px solid #4b82d8; color: #1f65c8; }
      .pdf-chip-drawer { border: 1px solid #d58a35; color: #98510f; }
      .pdf-chip-other { border: 1px solid #a9a29a; color: #62584e; }
      .pdf-chip-rest { border: 1px dashed #dd5847; color: #d94131; }
      .pdf-chip-sep { font-size: 14px; color: #52463a; }
      .pdf-chip-copy { font-size: 18px; font-weight: 700; }
      .pdf-section-gap { margin-top: 8mm; }
      .pdf-footer-note { margin-top: 5mm; color: #7b6f62; font-size: 11px; }`;

export function renderProjectModulePdfPage({ module, moduleSvg, sideSvg = "", locationSvg = "", drilling, gaps = [], supportsShelves, supportsPartitions }) {
  const dimension = (value) => `${round1(value)} мм`;
  const table = (title, headings, rows) => rows.length ? `<div>
    <h2>${title}</h2><table class="pdf-table"><thead><tr>${headings.map(x => `<th>${x}</th>`).join("")}</tr></thead>
    <tbody>${rows.map(row => `<tr>${row.map(x => `<td>${escapeHtml(x)}</td>`).join("")}</tr>`).join("")}</tbody></table>
  </div>` : "";
  const gapTable = table("Зазоры", ["Метка", "Зона", "Режим", "Размер"], gaps.map((gap, index) => [
    String.fromCharCode(65 + index),
    index === 0 ? "Верхний" : index === gaps.length - 1 ? "Нижний" : `Зазор ${index + 1}`,
    module.shelfGapLocks?.[index] ? "фикс" : "авто", dimension(gap)
  ]));
  const shelfTable = table("Присадка полок", ["Полка", "От верха", "От низа"], (drilling?.marksTop || []).map((mark, index) => [
    index + 1, dimension(mark), dimension(drilling.height - mark)
  ]));
  const guideAxes = new Map();
  for (const point of drilling?.points || []) {
    if (point.kind !== "guide") continue;
    if (!guideAxes.has(point.guideIndex)) guideAxes.set(point.guideIndex, { y: point.y, xs: [], invalid: false });
    const axis = guideAxes.get(point.guideIndex);
    axis.xs.push(point.x);
    axis.invalid ||= point.invalid;
  }
  const guideTable = table("Отверстия направляющих", ["Ось от низа", "Центры от передней кромки, мм"], [...guideAxes.values()]
    .sort((a, b) => a.y - b.y)
    .map(axis => [dimension(drilling.height - axis.y), axis.xs.sort((a, b) => a - b).map(round1).join(" · ") + (axis.invalid ? " (проверьте)" : "")]));
  const hangerTable=table("Штанги",["Проём","От верха боковины","От передней кромки"],(drilling?.points||[]).filter(p=>p.kind==="hanger").map(p=>[p.openingIndex+1,dimension(p.y),dimension(p.x)]));
  const sectionShelves = countSectionShelves(module);
  const warning = drilling?.hangerError || drilling?.guidePatternError || (drilling?.points?.some(point => point.invalid) ? "Некоторые отверстия выходят за пределы боковины." : "");
  return `<section class="pdf-page pdf-module-page">
    <div class="pdf-page-head pdf-module-head"><div><div class="pdf-kicker">${sideSvg ? "Модуль и присадка" : "Модуль"}</div><h1>${escapeHtml(module.id)}</h1></div></div>
    <p class="pdf-module-meta"><span><strong>${round1(module.width_mm)} × ${round1(module.height_mm)} × ${round1(module.depth_mm)} мм</strong> (Ш × В × Г)</span>
      <span>Количество: <strong>${positiveInteger(module.qty, 1)}</strong></span>
      ${supportsShelves ? `<span>Полки: <strong>${module.shelves_count}</strong></span>${sectionShelves ? `<span>Полки в частях: <strong>${sectionShelves}</strong></span>` : ""}` : ""}
      ${supportsPartitions ? `<span>Перегородки: <strong>${module.partitions_count}</strong></span>` : ""}</p>
    <div class="pdf-module-figures${sideSvg ? "" : " pdf-module-figures-single"}">
      <figure><figcaption>Объёмный вид</figcaption>${locationSvg ? `<div class="pdf-module-location-pair" style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,32mm);align-items:center;gap:3mm;">
        <div style="min-width:0;">${moduleSvg}</div>
        <div class="pdf-module-location" style="min-width:0;text-align:center;"><div style="font-size:10px;margin-bottom:2mm;">В комбине</div>
          <style>.pdf-module-figures .pdf-module-location svg{height:auto;max-height:65mm;width:100%;}</style>
          ${locationSvg}</div></div>` : moduleSvg}</figure>
      ${sideSvg ? `<figure><figcaption>Присадка боковины</figcaption>${sideSvg}</figure>` : ""}
    </div>
    ${hasSectionDrilling(module) ? '<p class="pdf-drill-note">Боковины и перегородки сверлятся по-разному. Присадка каждой стороны на следующей странице.</p>' : ""}
    ${warning ? `<p class="pdf-drill-note pdf-drill-warning">${escapeHtml(warning)}</p>` : ""}
    ${sideSvg ? `<div class="pdf-module-tables">${guideTable}${hangerTable}${gapTable || shelfTable ? `<div class="pdf-dual-table">${gapTable}${shelfTable}</div>` : ""}</div>` : ""}
  </section>`;
}

/** Отдельная страница: при полках в частях боковины и перегородки сверлятся по-разному. */
export function renderSectionShelvesPdfPage(module, project) {
  if (!hasSectionDrilling(module)) return "";
  const faces = drillingFaces(module, project).filter((face) => face.points.length);
  const problems = sectionShelfProblems(module, project);
  const rows = sectionLayout(module, project.materialThickness_mm).flatMap((section) => section.marks.map((mark, index) => `<tr>${[
    section.index + 1, `${section.width} мм`, index + 1, `${mark} мм`, `${round1(mark - moduleThickness(module, project))} мм`, section.modes[index]
  ].map((value) => `<td>${escapeHtml(value)}</td>`).join("")}</tr>`)).join("");
  return `<section class="pdf-page pdf-module-page pdf-section-shelves-page">
    <style>.pdf-section-shelves-page .pdf-module-figures { grid-template-columns: repeat(3, minmax(0, 1fr)); break-inside: auto; } .pdf-section-shelves-page figure { break-inside: avoid; } .pdf-section-shelves-page .pdf-module-figures svg { height: 84mm; }</style>
    <div class="pdf-page-head pdf-module-head"><div><div class="pdf-kicker">Присадка по частям</div><h1>${escapeHtml(module.id)}</h1></div></div>
    <p class="pdf-drill-note">Части считаются слева направо. Каждая сторона показана так, как её видно изнутри части. Жирная линия: передняя кромка. Числа: от верхнего торца этой детали до центра отверстия, мм.</p>
    <p class="pdf-drill-note">Ширина частей в свету слева направо: ${sectionLayout(module, project.materialThickness_mm).map((section) => section.width).join(" / ")} мм.</p>
    ${problems.length ? `<p class="pdf-drill-note pdf-drill-warning">${problems.map(escapeHtml).join("<br>")}</p>` : ""}
    <div class="pdf-module-figures">${faces.map((face) => `<figure><figcaption>${escapeHtml(face.title)}</figcaption>${renderDrillingFacePreview(face)}</figure>`).join("")}</div>
    ${rows ? `<div class="pdf-module-tables"><table class="pdf-table"><thead><tr><th>Часть</th><th>Ширина</th><th>Полка</th><th>От верха боковины</th><th>От верха перегородки</th><th>Отверстий в ряду</th></tr></thead><tbody>${rows}</tbody></table></div>` : ""}
  </section>`;
}

export function renderProjectPdfHtml({ project, details, settings, modulePages = "", drillingPages = "" }) {
  const detailRows = details.items.map((item) => `
        <tr>
          <td>${escapeHtml(item.moduleId)}</td>
          <td>${escapeHtml(item.partName)}</td>
          <td>${item.width_mm} × ${item.height_mm}</td>
          <td>${item.qty}</td>
          <td>${escapeHtml(displayMaterial(item.material))}</td>
        </tr>
      `).join("");
  const summaryRows = details.summary.map((item) => `
        <tr>
          <td>${item.qty}</td>
          <td>${item.width_mm} × ${item.height_mm}</td>
          <td>${escapeHtml(displayMaterial(item.material))}</td>
        </tr>
      `).join("");
  const projectRows = project.modules.map((module) => `
    <tr>
      <td>${escapeHtml(module.id)}</td>
      <td>${escapeHtml(MODULE_TYPE_LABELS[module.type] || MODULE_TYPE_LABELS[MODULE_TYPE_CABINET])}</td>
      <td>${module.width_mm} × ${module.height_mm} × ${module.depth_mm}</td>
      <td>${positiveInteger(module.qty, 1)}</td>
    </tr>
  `).join("");
  const stripRows = groupLayouts(details.stripPlanning.layouts).map((group) => {
    const title = group.count > 1
      ? `${group.startStripNo}-${group.endStripNo}. ${group.layout.stripWidth_mm} мм · заготовка ${group.layout.usableLength_mm}`
      : `${group.startStripNo}. ${group.layout.stripWidth_mm} мм · заготовка ${group.layout.usableLength_mm}`;
    const chips = group.layout.cuts.map((cut) => `<span class="pdf-chip pdf-chip-${normalizeGroup(cut.partGroup)}">${cut.cutLength_mm}</span>`).join('<span class="pdf-chip-sep">|</span>');
    return `
        <div class="pdf-strip-row">
          <div class="pdf-strip-title">${title}</div>
          <div class="pdf-chip-row">
            ${chips}
            <span class="pdf-chip-sep">|</span>
            <span class="pdf-chip pdf-chip-rest">${group.layout.leftover_mm}</span>
            ${group.count > 1 ? `<span class="pdf-chip-copy">×${group.count}</span>` : ""}
          </div>
        </div>
      `;
  }).join("");
  const summaryPage = settings.summary ? `
    <section class="pdf-page">
      <div class="pdf-page-head"><div><div class="pdf-kicker">Проект</div><h1>${escapeHtml(project.projectName)}</h1></div></div>
      <h2>Сводка проекта</h2>
      <table class="pdf-table"><thead><tr><th>Модуль</th><th>Тип</th><th>Ш × В × Г, мм</th><th>Кол-во</th></tr></thead><tbody>${projectRows}</tbody></table>
    </section>
  ` : "";
  const detailPage = settings.details ? `
    <section class="pdf-page">
      <div class="pdf-page-head"><div><div class="pdf-kicker">Проект</div><h1>Деталировка всех корпусов</h1></div></div>
      <h2>Деталировка</h2>
      <table class="pdf-table"><thead><tr><th>Модуль</th><th>Деталь</th><th>Размер, мм</th><th>Кол-во</th><th>Материал</th></tr></thead><tbody>${detailRows}</tbody></table>
      <h2 class="pdf-section-gap">Сводка деталей</h2>
      <table class="pdf-table"><thead><tr><th>Шт.</th><th>Размер, мм</th><th>Материал</th></tr></thead><tbody>${summaryRows}</tbody></table>
    </section>
  ` : "";
  const stripPage = settings.strips ? `
    <section class="pdf-page">
      <div class="pdf-page-head"><div><div class="pdf-kicker">Проект</div><h1>Карта полос</h1></div></div>
      ${stripRows}
      <div class="pdf-footer-note">Карта полос в выбранном режиме раскроя.</div>
    </section>
  ` : "";
  return `<!doctype html>
<html lang="ru">
  <head>
    <meta charset="UTF-8" />
    <title>${escapeHtml(project.projectName || "CabinetBuildMaster")}</title>
    <style>${styles}
    </style>
  </head>
  <body>
    ${summaryPage}
    ${modulePages}${settings.drilling ? drillingPages : ""}
    ${detailPage}
    ${stripPage}
  </body>
</html>`;
}
