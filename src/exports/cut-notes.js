export function buildCutNotes(projectName, details) {
  const stripWidths = new Map(details.stripPieces.map((piece) => [piece.detailId, piece.stripWidth_mm]));
  const shelves = details.items.filter((item) => item.partName === "Полка" && stripWidths.has(item.id));
  const total = shelves.reduce((sum, item) => sum + item.qty, 0);
  const operations = [];
  const rows = shelves.map((item) => {
    const blank = stripWidths.get(item.id);
    const cut = `${item.moduleId} · ${item.qty} шт. · ${item.width_mm} × ${blank} мм`;
    if (blank !== item.height_mm) {
      const verb = blank > item.height_mm ? "Допилить по глубине" : "Подобрать более широкую заготовку";
      operations.push({ qty: item.qty, text: `${cut} → ${item.width_mm} × ${item.height_mm} мм · ${verb}` });
    }
    return cut;
  });
  const toChange = operations.reduce((sum, item) => sum + item.qty, 0);
  return [
    projectName, "ПРИМЕЧАНИЯ К РАСПИЛУ", "",
    `Полок к распилу — ${total} шт.`, ...rows, "",
    `Полок, которым нужно изменить размер — ${toChange} шт.`,
    ...operations.map((item) => item.text), ""
  ].join("\r\n");
}
