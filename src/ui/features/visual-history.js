import { escapeHtml } from "../html.js";

function displayTime(value) {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? new Intl.DateTimeFormat("ru-RU", {
    day:"2-digit", month:"2-digit", hour:"2-digit", minute:"2-digit"
  }).format(date) : "";
}

export function renderVisualHistoryHtml(history) {
  const rows = history.entries().map(entry => {
    const time=escapeHtml(displayTime(entry.time)), label=escapeHtml(entry.label), id=escapeHtml(entry.id);
    return '<article class="visual-history-entry' + (entry.current?' is-current':'') + (entry.kind==="checkpoint"?' is-checkpoint':'') + '"' + (entry.current?' aria-current="true"':'') + '>'
      + '<span class="visual-history-time">'+time+(entry.current?" · Сейчас":entry.kind==="checkpoint"?" · Контрольная версия":"")+'</span>'
      + '<strong class="visual-history-label">'+label+'</strong>'
      + (entry.current?'':'<button class="button button-light visual-history-restore" type="button" data-history-restore="'+id+'" aria-label="Восстановить: '+label+'">Восстановить</button>')
      + '</article>';
  }).join("");
  return '<section class="visual-history-panel" aria-label="История проекта">'
    + '<header class="visual-history-heading"><div><h2>История проекта</h2><p>Возврат к операциям и сохранённым версиям. Новые действия доступны в истории после восстановления.</p></div><button class="icon-button" type="button" data-history-close aria-label="Закрыть историю">×</button></header>'
    + '<form class="visual-history-form" data-history-checkpoint><label class="field"><span>Название контрольной версии</span><input name="checkpointName" type="text" maxlength="100" placeholder="Перед наполнением" required /></label><button class="button button-primary" type="submit">Сохранить версию</button><span class="visual-history-note" data-history-status role="status"></span></form>'
    + '<h3>Последние действия</h3><div class="visual-history-list">'+(rows||'<p class="empty">Пока нет сохранённых действий.</p>')+'</div>'
    + '<p class="visual-history-note">История хранит последние действия и ограниченное число версий.</p>'
    + '<button class="button button-light" type="button" data-history-close>Вернуться к редактору</button></section>';
}

export function renderVisualHistory({host,history,onRestore,onCheckpoint,onClose}) {
  if (!host || !history) return;
  host.innerHTML=renderVisualHistoryHtml(history);
  host.querySelectorAll("[data-history-close]").forEach(button=>button.addEventListener("click",()=>onClose?.()));
  host.querySelectorAll("[data-history-restore]").forEach(button=>button.addEventListener("click",()=>onRestore?.(button.getAttribute("data-history-restore"))));
  host.querySelector("[data-history-checkpoint]")?.addEventListener("submit",event=>{
    event.preventDefault();
    const form=event.currentTarget,input=form.elements.namedItem("checkpointName"), name=input?.value.trim();
    if(!name){input?.focus();return;}
    const result=onCheckpoint?.(name);
    if(result===false || result===null){
      const status=form.querySelector("[data-history-status]");
      if(status)status.textContent="Не удалось сохранить версию. Возможно, проект слишком большой.";
    } else if(input) input.value="";
  });
}
