import { combinaHinges, innerSets, moduleFront, planCombinaFronts } from "../../domain/combina-fronts.js";
import { moduleSupportsDrawers } from "../../domain/project.js";
import { escapeHtml } from "../html.js";

export const plural = (n, one, few, many) => { const d = n % 10, h = n % 100; return `${n} ${d === 1 && h !== 11 ? one : d >= 2 && d <= 4 && (h < 12 || h > 14) ? few : many}`; };

/** Что закрывает корпус сейчас, одной строкой. */
export function describeFronts(module, group, project) {
  const front = moduleFront(module), inner = innerSets(module).reduce((sum, set) => sum + set.count, 0);
  const behind = inner ? `, внутри ${plural(inner, "ящик", "ящика", "ящиков")}` : "";
  if (!group?.fronts || !front) return `Дверей и фасадов пока нет${behind}.`;
  if (front.kind === "joined") return `Корпус закрывает дверь, которая начинается выше${behind}.`;
  const plan = planCombinaFronts(group, project.materialThickness_mm), covers = item => item.shared ? item.shared.includes(module.id) : item.moduleId === module.id, own = plan.fronts.filter(covers);
  const shared = own.find(item => item.shared)?.shared.length;
  const doors = own.filter(item => item.kind === "door").length, drawers = own.filter(item => item.kind === "drawer").length;
  const hinges = [...combinaHinges(group, project, plan).hinges].filter(([item]) => covers(item)).reduce((sum, [, hinge]) => sum + hinge.marks.length, 0);
  const text = [doors && `${plural(doors, "дверь", "двери", "дверей")}, ${plural(hinges, "петля", "петли", "петель")}`, drawers && plural(drawers, "фасад ящика", "фасада ящиков", "фасадов ящиков")].filter(Boolean).join(", ");
  return shared ? `Общая дверь на ${plural(shared, "корпус", "корпуса", "корпусов")}: ${text}${behind}.` : `Сейчас: ${text}${behind}.`;
}

/** Вход в мастер фасадов на вкладке корпуса. Для отдельного шкафа group пуст. */
export function renderFrontsPanel(host, { module, group, project, onOpen, onSheet }) {
  const kind = group?.fronts ? moduleFront(module)?.kind ?? null : null, many = !module.combina && Number(module.qty) > 1;
  const choices = [["doors", "Двери"], ...(moduleSupportsDrawers(module) ? [["drawers", "Ящики"], ["mixed", "Дверь и ящики"]] : [])];
  host.innerHTML = `<section class="fronts-panel"><h3>Чем закрыть корпус</h3><p>${escapeHtml(describeFronts(module, group, project))}</p>
    ${many ? '<p class="facade-error">Двери считаются для одного шкафа. Поставьте на вкладке «Корпус» количество 1.</p>' : `<div class="fronts-panel-kinds">${choices.map(([value, label]) =>
    `<button type="button" class="button ${value === "doors" && !kind || value === kind ? "button-primary" : "button-light"}" data-fronts-kind="${value}">${value === kind ? `${label} · изменить` : label}</button>`).join("")}</div>`}
    ${group?.fronts ? '<button type="button" class="button button-light" data-fronts-sheet>Лист фасадов</button>' : ""}</section>`;
  host.querySelectorAll("[data-fronts-kind]").forEach(button => button.addEventListener("click", () => onOpen(button.dataset.frontsKind)));
  host.querySelector("[data-fronts-sheet]")?.addEventListener("click", () => onSheet());
}
