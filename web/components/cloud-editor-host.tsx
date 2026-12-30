'use client';

import { useEffect, useRef, useState } from 'react';
import { editorShellHtml } from '@/generated/editor-shell';
import { CloudProjectStore, type CloudProjectStatus } from '@/lib/cloud-project-store';
import { CutShareManager } from '@/components/cut-share-manager';
import { DrawerTypeManager, type DrawerSlideType, type ManagerHandle } from './drawer-type-manager';
import { facadeLibrary } from '@/lib/facade-library';
import type { ImportResult } from '@/lib/project-import';

declare global {
  var __CABINET_FACADE_LIBRARY__: typeof facadeLibrary | undefined;
  var __CABINET_CUT_SHARE_SNAPSHOT__: (() => unknown) | undefined;
}

type ProjectResponse = {
  id: string;
  name: string;
  document: { data: Record<string, unknown> };
  revision: number;
};

type DrawerSlideTypesResponse = { drawerSlideTypes: DrawerSlideType[]; defaultDrawerSlideSystem: string };

function drawerSlideValue(type: DrawerSlideType) {
  return `custom:${type.id}:${type.baseSystem}`;
}

function installDrawerSlideOptions(host: HTMLElement, types: DrawerSlideType[]) {
  const selects = Array.from(host.querySelectorAll('#drawer-slide-system, #drawer-page-slide-system')) as unknown as HTMLSelectElement[];
  for (const select of selects) {
    select.querySelectorAll('option[data-cloud-drawer-slide-type], option[data-cloud-drawer-slide-add]').forEach((option) => option.remove());
    for (const system of ['grass','dtc']) {
      const original=Array.from(select.options).find(o=>o.value===system);
      if(original)original.textContent=(system==='grass'?'Grass':'DTC')+(types.some(t=>t.builtin===system && !t.replacedBy)?' · исходный':'');
    }
    for (const type of types) {
      const option = document.createElement('option');
      option.value = drawerSlideValue(type);
      option.textContent = type.replacedBy ? type.name.split(' · архив ')[0]+' (прежняя версия)' : type.name;
      option.hidden = !!type.replacedBy;
      option.dataset.cloudDrawerSlideType = 'true';
      option.dataset.drawerSlideBase = type.baseSystem;
      option.dataset.hasMedium = String(type.hasMedium!==false);
      option.dataset.builtin = type.builtin || '';
      for (const [key,value] of Object.entries(type)) {
        if(key.endsWith('Mm') && typeof value==='number') option.dataset[key]=String(value);
      }
      select.appendChild(option);
    }
  }
  for(const select of selects){
    const addOption=document.createElement('option');
    addOption.value='__add_drawer_slide_type__';
    addOption.textContent='＋ Добавить или изменить тип ящика…';
    addOption.dataset.cloudDrawerSlideAdd='true';
    select.appendChild(addOption);
  }
}

function updateDefaultButton(button: HTMLButtonElement, selected: string, defaultDrawerSlideSystem: string) {
  const selectedIsDefault = selected === defaultDrawerSlideSystem;
  button.textContent = selectedIsDefault ? 'Используется по умолчанию' : 'Сделать по умолчанию';
  button.disabled = selectedIsDefault;
}

export function CloudEditorHost({ projectId }: { projectId: string }) {
  const [project, setProject] = useState<ProjectResponse | null>(null);
  const [drawerSlideTypes, setDrawerSlideTypes] = useState<DrawerSlideType[]>([]);
  const [drawerSlideTypesLoaded, setDrawerSlideTypesLoaded] = useState(false);
  const [, setDefaultDrawerSlideSystem] = useState('grass');
  const [error, setError] = useState('');
  const [status, setStatus] = useState<CloudProjectStatus>({ state: 'saving', message: 'Загрузка…' });
  const manager=useRef<ManagerHandle>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [importedProject, setImportedProject] = useState<ImportResult | null>(null);
  const storeRef = useRef<CloudProjectStore | null>(null);
  const importedRef = useRef(false);
  const hostRef = useRef<HTMLDivElement>(null);
  const lastDrawerSlideValueRef = useRef('dtc');
  const defaultDrawerSlideSystemRef = useRef('grass');

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch(`/api/projects/${encodeURIComponent(projectId)}`, { credentials: 'same-origin' }),
      fetch('/api/drawer-slide-types', { credentials: 'same-origin' })
    ])
      .then(async ([projectResponse, typesResponse]) => {
        if (projectResponse.status === 401 || typesResponse.status === 401) {
          window.location.assign('/sign-in');
          return null;
        }
        const projectBody = await projectResponse.json() as ProjectResponse & { error?: string };
        const typesBody = await typesResponse.json() as DrawerSlideTypesResponse & { error?: string };
        if (!projectResponse.ok) throw new Error(projectBody.error || 'Проект не найден.');
        if (!typesResponse.ok) throw new Error(typesBody.error || 'Не удалось загрузить типы направляющих.');
        return {
          project: projectBody as ProjectResponse,
          types: typesBody.drawerSlideTypes || [],
          defaultDrawerSlideSystem: typesBody.defaultDrawerSlideSystem || 'grass'
        };
      })
      .then((value) => {
        if (active && value) {
          setProject(value.project);
          setDrawerSlideTypes(value.types);
          setDefaultDrawerSlideSystem(value.defaultDrawerSlideSystem || 'grass');
          defaultDrawerSlideSystemRef.current = value.defaultDrawerSlideSystem || 'grass';
          setDrawerSlideTypesLoaded(true);
        }
      })
      .catch((reason: Error) => active && setError(reason.message));
    return () => { active = false; };
  }, [projectId]);

  useEffect(() => {
    if (!project || !drawerSlideTypesLoaded || importedRef.current) return;
    const host = hostRef.current;
    if (!host) return;
    importedRef.current = true;
    // Разметку вставляем сами и до импорта бандла: `app.js` зовёт
    // `onDocumentReady(init)` на верхнем уровне модуля, а при readyState
    // "complete" колбэк выполняется синхронно — без разметки init оборвётся.
    // React этот контейнер не описывает ни одним пропом, поэтому больше
    // никогда его не перезапишет и не снесёт обработчики редактора.
    host.dataset.editorShellInsertions = String(Number(host.dataset.editorShellInsertions || 0) + 1);
    host.innerHTML = editorShellHtml;
    installDrawerSlideOptions(host, drawerSlideTypes);
    const drawerSlideSelect = host.querySelector('#drawer-slide-system') as HTMLSelectElement | null;
    if (drawerSlideSelect) {
      lastDrawerSlideValueRef.current = drawerSlideSelect.value;
      const defaultButton = document.createElement('button');
      defaultButton.type = 'button';
      defaultButton.className = 'cloud-default-drawer-slide';
      defaultButton.addEventListener('click', async () => {
        const selected = drawerSlideSelect.value;
        if (selected === '__add_drawer_slide_type__') return;
        defaultButton.disabled = true;
        defaultButton.textContent = 'Сохраняем…';
        try {
          const response = await fetch('/api/account', {
            method: 'PATCH', credentials: 'same-origin', headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ defaultDrawerSlideSystem: selected })
          });
          const body = await response.json() as { defaultDrawerSlideSystem?: string; error?: string };
          if (!response.ok) throw new Error(body.error || 'Не удалось сохранить настройку.');
          const saved = body.defaultDrawerSlideSystem || selected;
          setDefaultDrawerSlideSystem(saved);
          defaultDrawerSlideSystemRef.current = saved;
          updateDefaultButton(defaultButton, drawerSlideSelect.value, saved);
        } catch (reason) {
          defaultButton.disabled = false;
          defaultButton.textContent = reason instanceof Error ? reason.message : 'Не удалось сохранить настройку.';
        }
      });
      (drawerSlideSelect.closest('label') as HTMLElement | null)?.appendChild(defaultButton);
      updateDefaultButton(defaultButton, drawerSlideSelect.value, defaultDrawerSlideSystemRef.current);
      for(const field of Array.from(host.querySelectorAll('#drawer-slide-system,#drawer-page-slide-system')) as unknown as HTMLSelectElement[]){
        field.addEventListener('change',(event)=>{
          if(field.value==='__add_drawer_slide_type__'){
            event.stopImmediatePropagation();
            const other=host.querySelector(field===drawerSlideSelect?'#drawer-page-slide-system':'#drawer-slide-system') as HTMLSelectElement|null;
            field.value=other?.value || lastDrawerSlideValueRef.current;
            manager.current?.open();
          }else{
            lastDrawerSlideValueRef.current=field.value;
            updateDefaultButton(defaultButton,field.value,defaultDrawerSlideSystemRef.current);
          }
        },true);
      }
    }
    const store = new CloudProjectStore(project, setStatus, setImportedProject);
    storeRef.current = store;

    // Облачные действия скрыты в portable-разметке — включаем их и привязываем
    // здесь, чтобы расчётное ядро по-прежнему ничего не знало про сеть.
    for (const element of host.querySelectorAll<HTMLElement>('[data-cloud-only]')) {
      element.hidden = false;
    }
    host.querySelector('#cloud-save-project')?.addEventListener('click', () => {
      void store.flushNow();
    });
    host.querySelector('#cloud-open-projects')?.addEventListener('click', () => {
      window.location.assign('/cabinet');
    });
    const cutHeader = host.querySelector('.cut-page-head');
    if (cutHeader) {
      const shareButton = document.createElement('button');
      shareButton.type = 'button';
      shareButton.className = 'button button-primary cloud-share-cut';
      shareButton.textContent = 'Поделиться';
      shareButton.addEventListener('click', () => setShareOpen(true));
      cutHeader.appendChild(shareButton);
    }
    (globalThis as typeof globalThis & { __CABINET_PROJECT_STORE__?: CloudProjectStore }).__CABINET_PROJECT_STORE__ = store;
    globalThis.__CABINET_FACADE_LIBRARY__ = facadeLibrary;
    store.prepare().then(() => import('../../src/app.js')).catch((reason: unknown) => {
      console.error('Cabinet Master editor bootstrap failed.', reason);
      setError('Редактор не удалось запустить. Обновите страницу.');
    });
    // Editor links deliberately use full-document navigation. Keeping the host
    // alive avoids React development strict-effect cleanup disposing it before
    // the side-effect entry module finishes importing.
  }, [project, drawerSlideTypes, drawerSlideTypesLoaded]);

  function useSavedType(type:DrawerSlideType,oldId?:string){
    const old=drawerSlideTypes.find(t=>t.id===oldId);
    if(oldId && defaultDrawerSlideSystemRef.current===(old?drawerSlideValue(old):oldId)) defaultDrawerSlideSystemRef.current=drawerSlideValue(type);
    const types=[...drawerSlideTypes.map(t=>t.id===oldId?{...t,replacedBy:type.id}:t),type];
    setDrawerSlideTypes(types);
    const host=hostRef.current;
    if(!host)return;
    installDrawerSlideOptions(host,types);
    const select=host.querySelector('#drawer-slide-system') as HTMLSelectElement|null;
    if(select){
      select.value=drawerSlideValue(type);
      select.dispatchEvent(new Event('change',{bubbles:true}));
    }
  }

  if (error) return <main className="cloud-state"><h1>Не удалось открыть проект</h1><p>{error}</p><a href="/cabinet">Вернуться к проектам</a></main>;
  if (!project) return <main className="cloud-state"><p>Загружаем проект…</p></main>;

  return (
    <>
      <nav className="cloud-editor-bar" aria-label="Облачный проект">
        <a href="/cabinet">← Проекты</a>
        <strong>{project.name}</strong>
        <span className={`cloud-save-state cloud-save-state-${status.state}`}>{status.message}</span>
        {importedProject ? (
          <a href={`/projects/${encodeURIComponent(importedProject.id)}`} target="_blank" rel="noopener" aria-label={`Открыть импортированный проект «${importedProject.name}» в новой вкладке`}>Открыть импортированный проект</a>
        ) : null}
        {status.recoveryProjectId ? (
          <a href={`/projects/${status.recoveryProjectId}`}>Открыть защитную копию</a>
        ) : null}
      </nav>
      <div ref={hostRef} className="cloud-editor-host" />
      <DrawerTypeManager ref={manager} onSaved={useSavedType}/>
      {shareOpen ? (
        <CutShareManager
          projectId={projectId}
          onClose={() => setShareOpen(false)}
          getSnapshot={() => {
            if (!globalThis.__CABINET_CUT_SHARE_SNAPSHOT__) throw new Error('Откройте распил и повторите попытку.');
            return globalThis.__CABINET_CUT_SHARE_SNAPSHOT__();
          }}
        />
      ) : null}
    </>
  );
}
