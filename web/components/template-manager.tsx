'use client';

import { useRef, useState } from 'react';
import { facadeLibrary } from '@/lib/facade-library';
import { DEFAULTS } from "../../src/config.js";
import { distributeFacades, presetFacades, planFacades } from '../../src/domain/facades.js';

type Row = { height:number; gap:number; offset:number|null; locked:boolean; guide:boolean };
type Scheme = { inset?:boolean; top:number; bottom:number; left:number; right:number; rows:Row[] };
type Item = { id:string; name:string; scheme:Scheme };

export function TemplateManager() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [items,setItems] = useState<Item[]>([]);
  const [draft,setDraft] = useState<Item|null>(null);
  const [height,setHeight] = useState(720);
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState('');
  const fail = (e:unknown) => setMessage(e instanceof Error ? e.message : 'Ошибка библиотеки.');
  async function open() {
    setDraft(null); setMessage(''); setItems([]); setBusy(true);
    dialog.current?.showModal();
    try { setItems(await facadeLibrary.list() as Item[]); }
    catch(e) { fail(e); } finally { setBusy(false); }
  }
  function edit(item:Item) {
    const s=item.scheme;
    setHeight(Math.round(10*(s.top+s.bottom+(s.inset?2*DEFAULTS.materialThickness_mm:0)+s.rows.reduce((n,r,i)=>n+r.height+(i?s.rows[i-1].gap:0),0)))/10);
    setDraft(structuredClone(item)); setMessage('');
    dialog.current?.scrollTo(0,0);
  }
  function change(fn:(s:Scheme)=>void) {
    if (!draft) return;
    const next=structuredClone(draft);
    fn(next.scheme); setDraft(next); setMessage('');
  }
  const s:Scheme|null = draft && distributeFacades(structuredClone(draft.scheme),height);
  const error = s && (height>0 && Number.isFinite(height)
    ? planFacades({height_mm:height,width_mm:600+s.left+s.right},s,'grass').error
    : 'Укажите высоту корпуса.');
  async function save() {
    if (!draft || !s || error || busy) return;
    setBusy(true);
    try {
      const saved = (draft.id ? await facadeLibrary.update(draft.id,draft.name,s)
        : await facadeLibrary.add(draft.name,s)) as Item;
      setItems([...items.filter(t=>t.id!==saved.id),saved].sort((a,b)=>a.name.localeCompare(b.name)));
      setDraft(null); setMessage('Сохранено. Применённые ранее схемы в проектах не изменились.');
      dialog.current?.scrollTo(0,0);
    } catch(e) { fail(e); } finally { setBusy(false); }
  }
  function number(label:string,value:number|null,update:(n:number)=>void,disabled=false) {
    return <label>{label}<input type="number" inputMode="decimal" required min="0" step="0.1"
      value={value!=null && Number.isFinite(value)?value:''} disabled={disabled}
      onChange={e=>update(e.currentTarget.valueAsNumber)}/></label>;
  }
  return <>
    <button type="button" className="cloud-button" disabled={busy} onClick={open}>Шаблоны фасадов</button>
    <dialog ref={dialog} className="template-manager" aria-label="Шаблоны фасадов" onCancel={e=>{if(busy)e.preventDefault();}}>
      <header><h2>Шаблоны фасадов</h2><button type="button" className="cloud-button" disabled={busy} onClick={()=>dialog.current?.close()}>Закрыть</button></header>
      {!draft || !s ? <>
        <p>Шаблоны доступны во всех ваших проектах в разделе «Присадка» → «Схема фасадов».</p>
        {busy ? <p>Загрузка…</p> : <button type="button" className="cloud-button cloud-button-primary" onClick={()=>edit({id:'',name:'',scheme:presetFacades(720,[1,2,2])})}>+ Новый шаблон</button>}
        {items.map(item=><button type="button" className="template-item" key={item.id} onClick={()=>edit(item)}>
          <strong>{item.name}</strong><span>{item.scheme.rows.map(r=>r.locked?r.height:'авто').join(' / ')} мм</span><b>Изменить</b>
        </button>)}
      </> : <form onSubmit={e=>{e.preventDefault();void save();}}>
        <fieldset disabled={busy}>
          <label>Название<input required maxLength={80} value={draft.name} onChange={e=>setDraft({...draft,name:e.target.value})}/></label>
          <label><input type="checkbox" checked={!!s.inset} onChange={e=>change(d=>{if(e.currentTarget.checked){d.inset=true;for(const key of ["top","bottom","left","right"] as const)if(d[key]===0)d[key]=2;}else delete d.inset;})}/> Внутренний фасад</label>
          <div className="template-grid">{number('Высота корпуса, мм',height,setHeight)}
            {number('Зазор сверху',s.top,v=>change(d=>{d.top=v;}))}
            {number('Зазор снизу',s.bottom,v=>change(d=>{d.bottom=v;}))}</div>
          <p>Высота корпуса нужна для примера. В проекте свободные фасады делят остаток поровну. Размеры в мм, сверху вниз.</p>
          {s.rows.map((r,i)=><section key={i}>
            <div className="template-tools"><strong>Фасад {i+1}</strong>
              <label><input type="checkbox" checked={r.locked} onChange={()=>change(d=>{d.rows[i]={...r,locked:!r.locked};})}/> Фикс</label>
              <label><input type="checkbox" checked={r.guide} onChange={()=>change(d=>{d.rows[i].guide=!r.guide;})}/> Направляющая</label>
              <button type="button" aria-label={'Удалить фасад '+(i+1)} disabled={s.rows.length===1} onClick={()=>change(d=>{d.rows.splice(i,1);})}>×</button>
            </div>
            <div className="template-grid">
              {number('Высота',r.height,v=>change(d=>{d.rows[i].height=v;}),!r.locked)}
              {i<s.rows.length-1 && number('Зазор ниже',r.gap,v=>change(d=>{d.rows[i].gap=v;}))}
              {r.offset!=null && number('Отступ оси',r.offset,v=>change(d=>{d.rows[i].offset=v;}))}
            </div>
          </section>)}
          <button type="button" className="cloud-button" onClick={()=>change(d=>{d.rows.push({height:0,locked:false,gap:3,guide:true,offset:null});})}>+ Фасад</button>
          {error && <p role="alert">{error}</p>}
          <footer><button type="button" className="cloud-button" onClick={()=>{setDraft(null);setMessage('');}}>Отмена</button>
          <button className="cloud-button cloud-button-primary" type="submit" disabled={!!error||!draft.name.trim()}>Сохранить</button></footer>
        </fieldset>
      </form>}
      <p role="status">{message}</p>
    </dialog>
  </>;
}
