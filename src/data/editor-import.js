// Hosted imports are independent projects. Never fall back to replacing the
// open editor on cancellation, network failure or a duplicate.
export async function importIntoEditor(document, { store, confirm, replace, alert }) {
  if (typeof store.importProject === "function") {
    const result = await store.importProject(document, name =>
      confirm(`Проект «${name}» уже был импортирован. Импортировать ещё раз как отдельный проект?`));
    if (!result) return false;
    alert(`Проект «${result.name}» создан отдельно. Текущий проект не изменён. Открыть новый проект можно по ссылке в верхней панели или в списке проектов.`);
    return true;
  }
  // Portable editor has one local project slot, so replacement must be explicit.
  if (!confirm("Заменить открытый проект импортированным?")) return false;
  replace(document);
  return true;
}
