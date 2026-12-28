'use client';

import {drawerPreset,type Builtin} from '../lib/drawer-presets';
import {useState,useRef,useImperativeHandle,forwardRef} from 'react';

const groups = [
  ['Направляющие', [
    ['firstGuideOffsetMm','А · От низа корпуса до нижней оси',0],
    ['nextGuideOffsetMm','Б · От низа своего фасада до оси',0.1],
    ['floorOffsetMm','В · От оси вниз до низа дна ящика',0]
  ]],
  ['Вычеты для раскроя', [
    ['bottomWidthReductionMm','Из ширины корпуса для дна',0],
    ['bottomDepthReductionMm','Из длины направляющей для дна',0],
    ['rearWidthReductionMm','Из ширины корпуса для спинки',0]
  ]],
  ['Высота бортов и спинок', [
    ['lowSideMm','Низкий борт',1],['lowRearHeightMm','Спинка низкого',1],
    ['mediumSideMm','Средний борт',1],['mediumRearHeightMm','Спинка среднего',1],
    ['highSideMm','Высокий борт',1],['highRearHeightMm','Спинка высокого',1]
  ]]
] as const;
type Field=typeof groups[number][1][number][0];
export type DrawerSlideType={id:string;name:string;builtin?:Builtin;hasMedium?:boolean;baseSystem:'grass'|'dtc';replacedBy?:string|null} & Partial<Record<Field,number>>;
export type ManagerHandle={open:()=>void};

function MountingDiagram(){
  return <svg className="mounting-diagram" viewBox="0 0 304 158" role="img" aria-label="Вид сбоку. А от низа корпуса, Б от низа верхнего фасада, В от оси до нижней поверхности дна ящика.">
    <g stroke="#526a79" fill="#ebf0f3"><path d="M42 9h212v138H42z" fill="white"/><path d="M42 137h212v10H42zM31 9h8v57h-8zM31 71h8v76h-8z"/>
    <path fill="#c6e5df" d="M45 17h177v38H45zM45 80h177v40H45z"/><path d="M45 48h177v7H45zM45 113h177v7H45z"/></g>
    <g stroke="#155f6b" strokeDasharray="4 3"><path d="M12 36H253M42 99H292"/></g>
    <g fill="#155f6b">{[36,99].map(y=><g key={y}>{[61,82,204].map(x=><circle key={x} cx={x} cy={y} r="2.8"/>)}</g>)}</g>
    <g stroke="#b3441a" fill="none" strokeWidth="1.4"><path d="M249 147h41M284 147V99m-5 0h11M11 36h11m-5 0v30m-6 0h28M224 99h19m-6 0v21m-15 0h21"/></g>
    <g fill="#98330d" fontSize="13" fontWeight="700"><text x="267" y="127">А</text><text x="4" y="55">Б</text><text x="241" y="114">В</text></g>
    <g fontSize="10" fill="#294253"><text x="94" y="30">Верхний ящик</text><text x="94" y="94">Нижний ящик</text><text x="106" y="145" fontSize="8">Дно корпуса</text></g>
  </svg>;
}

export const DrawerTypeManager=forwardRef<ManagerHandle,{onSaved?:(type:DrawerSlideType,oldId?:string)=>void}>(function DrawerTypeManager({onSaved},ref){
  const dialog=useRef<HTMLDialogElement>(null);
  const [list,setList]=useState<DrawerSlideType[]>([]);
  const [draft,setDraft]=useState<DrawerSlideType|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  async function open(){
    dialog.current?.showModal();setBusy(true);setError('');setDraft(null);setList([]);
    try {
      const res=await fetch('/api/drawer-slide-types',{cache:'no-store'});
      const data=await res.json() as {error?:string;drawerSlideTypes:DrawerSlideType[]};
      if(!res.ok)throw new Error(data.error);
      const active=data.drawerSlideTypes.filter(t=>!t.replacedBy);
      setList([...(['grass','dtc'] as const).map(key=>active.find(t=>t.builtin===key) ?? drawerPreset(key)), ...active.filter(t=>!t.builtin)]);
    }catch(e){setError(e instanceof Error?e.message:'Библиотека недоступна.');}
    finally{setBusy(false);}
  }
  useImperativeHandle(ref,()=>({open}));
  function edit(item:DrawerSlideType|null){
    setDraft(item);setError('');dialog.current?.scrollTo(0,0);
  }
  async function submit(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(!draft || busy)return;
    const data=Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);setError('');
    try{
      const res=await fetch('/api/drawer-slide-types',{method:draft.id?'PATCH':'POST',headers:{'content-type':'application/json'},body:JSON.stringify({...data,id:draft.id,baseSystem:draft.baseSystem,hasMedium:draft.hasMedium!==false})});
      const saved=await res.json() as DrawerSlideType & {error?:string};
      if(!res.ok)throw new Error(saved.error);
      setList(draft.id?list.map(t=>t.id===draft.id?saved:t):[...list,saved]);
      if(onSaved){onSaved(saved,draft.id);dialog.current?.close();}
      edit(null);
    }catch(e){setError(e instanceof Error?e.message:'Не удалось сохранить.');}
    finally{setBusy(false);}
  }
  return <>
    {!onSaved && <button type="button" className="cloud-button" onClick={open}>Типы ящиков</button>}
    <dialog className="template-manager drawer-library" ref={dialog} aria-label="Типы ящиков" onCancel={e=>{if(busy)e.preventDefault();}}>
      <header><h2>{draft ? draft.id?'Изменить тип':'Новый тип ящика':'Типы ящиков'}</h2><button type="button" className="cloud-button" disabled={busy} onClick={()=>dialog.current?.close()}>Закрыть</button></header>
      {!draft ? <>
        <p>Изменения действуют в вашем аккаунте. Чтобы сохранить исходные параметры и добавить свой вариант, выберите «Создать на основе».</p>
        <button className="cloud-button cloud-button-primary" type="button" disabled={busy} onClick={()=>edit({id:'',name:'',baseSystem:'dtc'})}>+ Добавить тип</button>
        {list.map(t=><section key={t.id} className="drawer-profile">
          <strong>{t.name}</strong><p>Нижняя ось {t.firstGuideOffsetMm} мм{t.nextGuideOffsetMm!=null?' · следующие '+t.nextGuideOffsetMm+' мм':''}</p>
          <div><button type="button" className="cloud-button" onClick={()=>edit(t)}>Изменить</button>
          <button type="button" className="cloud-button" onClick={()=>edit({...t,id:'',builtin:undefined,name:t.name.slice(0,71)+' — копия'})}>Создать на основе</button></div>
        </section>)}
      </> : <form onSubmit={submit}><fieldset disabled={busy}>
        <p>Все размеры в мм. Другие проекты сохранят прежние параметры. Для изменения отверстий заново примените схему фасадов в «Присадке».</p>
        <label>Название<input readOnly={!!draft.builtin} name="name" required maxLength={80} defaultValue={draft.name}/></label>
        {groups.map(([title,fields])=><section key={title}><strong>{title}</strong>
          {title==='Направляющие' && <><MountingDiagram/>
            <p>Вид сбоку. Пунктир проходит через центры отверстий. А измеряется от наружной плоскости дна корпуса. Б применяется ко всем фасадам выше нижнего.</p>
            {draft.baseSystem==='dtc' && draft.floorOffsetMm===28 && <p>Для ДТС 28 мм — оценка для рисунка. Сверьте размер В с чертежом своей системы.</p>}
          </>}
          {title==='Вычеты для раскроя' && <p>Укажите, сколько вычесть из полного размера. Например, при ширине корпуса 600 и вычете 91 ширина дна составит 509 мм.</p>}
          {title==='Высота бортов и спинок' && <><p>Борт измеряется от низа дна ящика до верха боковины. «Авто» прибавляет к высоте спинки толщину дна. Для спинки укажите размер детали для распила.</p>
          <label><input type="checkbox" checked={draft.hasMedium!==false} onChange={e=>setDraft({...draft,hasMedium:e.target.checked})}/> Средний борт</label></>}
          <div className="template-grid">{fields.filter(([key])=>draft.hasMedium!==false || !key.startsWith('medium')).map(([key,label,min])=><label key={key}>{label}
            <input type="number" name={key} required={!key.endsWith('SideMm')} placeholder={key.endsWith('SideMm')?'Авто':undefined} min={min} max={1000} step="0.1" inputMode="decimal" defaultValue={draft[key]}/>
          </label>)}</div></section>)}
        <footer><button type="button" className="cloud-button" onClick={()=>edit(null)}>Назад</button>
          <button className="cloud-button cloud-button-primary" type="submit">{onSaved?'Сохранить и выбрать':'Сохранить'}</button></footer>
      </fieldset></form>}
      {error && <p role="alert">{error}</p>}
    </dialog>
  </>;
});
