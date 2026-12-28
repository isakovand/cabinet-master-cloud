import { backDepthAllowance } from "./project.js";
import { MODULE_TYPE_CABINET, MODULE_TYPE_LABELS } from "../config.js";

function splitRow(line) {
  // В Excel табуляции сохраняют пустые ячейки, а запятая отделяет десятые.
  if (line.includes("\t")) return line.split("\t").map((cell) => cell.trim());
  if (line.includes(";")) return line.split(";").map((cell) => cell.trim());
  return line.trim().split(/\s*[xх×]\s*|\s+/i);
}

function typeKey(value) {
  return Object.keys(MODULE_TYPE_LABELS).find((key) =>
    [key, MODULE_TYPE_LABELS[key].toLowerCase()].includes(value.toLowerCase()));
}

function rowCells(line) {
  const cells = splitRow(line);
  if (cells.length >= 2 && cells.length < 6 && typeKey(cells.at(-1))) {
    const type = cells.pop();
    cells[5] = type;
  }
  return cells;
}

function dimension(value) {
  const text = String(value).trim().replace(",", ".");
  return /^\d+(\.\d)?$/.test(text) ? Number(text) : NaN;
}

function count(value) {
  return /^\d+$/.test(String(value)) ? Number(value) : NaN;
}

export function parseModuleBatch(text, defaults, project) {
  const rows = [];
  const used = new Set(project.modules.map((item) => String(item.id).toLowerCase()));
  const thickness = project.materialThickness_mm;
  const back = backDepthAllowance(project);
  let next = 1;
  let quantity = 0;
  let errorCount = 0;
  for (const [index, line] of text.split(/\r\n?|\n/).entries()) {
    if (!line.trim()) continue;
    const cells = rowCells(line);
    if (!rows.length && /^(ш|ширина)([ ,]+мм)?$/i.test(cells[0])) continue;
    const [w,h,d,s,q,t] = cells;
    const width = dimension(w);
    const height = dimension(h || defaults.height);
    const depth = dimension(d || defaults.depth);
    const shelves = count(s || defaults.shelves);
    const qty = count(q || 1);
    const type = t ? typeKey(t) : MODULE_TYPE_CABINET;
    let error = "";
    if (cells.length > 6) error = "Лишние столбцы. Ожидается не более шести.";
    else if (!type) error = "Тип — шкаф, мойка, индукция или чебурашка.";
    else if (!(width > thickness * 2 && Number.isFinite(width))) error = "Проверьте ширину с учётом двух боковин.";
    else if (!(height > thickness * 2 && Number.isFinite(height))) error = "Проверьте высоту с учётом толщины материала.";
    else if (!(depth > back && Number.isFinite(depth))) error = "Проверьте глубину с учётом задней стенки.";
    else if (!Number.isSafeInteger(shelves) || shelves < 0 || (shelves + 2) * thickness >= height) error = "Проверьте количество полок и высоту.";
    else if (!Number.isSafeInteger(qty) || qty < 1) error = "Количество должно быть целым числом от 1.";
    else if (qty * (shelves + 6) > 5000) error = "Слишком много деталей в строке. Проверьте количество и полки.";
    if (error) {
      rows.push({ line: index + 1, error });
      errorCount++;
      continue;
    }
    while (used.has("m" + next)) next++;
    rows.push({ line: index + 1, module: {
      id: "m" + next++, type, width_mm: width, height_mm: height, depth_mm: depth,
      shelves_count: shelves, qty, partitions_count: 0
    } });
    quantity += qty;
  }
  return { rows, quantity, errorCount };
}

export function setBatchRowType(text, line, type) {
  const lines = text.split(/\r\n?|\n/);
  const cells = rowCells(lines[line - 1]).slice(0, 5);
  while (cells.length && !cells.at(-1)) cells.pop();
  if (type !== MODULE_TYPE_CABINET) cells.push(MODULE_TYPE_LABELS[type]);
  lines[line - 1] = cells.join(cells.includes("") ? ";" : " ");
  return lines.join("\n");
}
