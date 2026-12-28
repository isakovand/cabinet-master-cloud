'use client';

import { useEffect, useMemo, useState } from 'react';
import { displayMaterial } from '../../src/utils.js';
import type { CutShareSnapshot } from '@/server/cut-shares';

type Checklist = { groups: Record<string, boolean>; cuts: Record<string, boolean> };
type Filters = Record<'vertical' | 'horizontal' | 'custom' | 'shelves' | 'partitions' | 'drawerBottoms' | 'drawerRears', boolean>;
const defaultFilters: Filters = { vertical: true, horizontal: true, custom: true, shelves: true, partitions: true, drawerBottoms: true, drawerRears: true };

function category(cut: CutShareSnapshot['layouts'][number]['cuts'][number]): keyof Filters {
  if (cut.detailId.startsWith('custom:')) return 'custom';
  if (cut.partName === 'Полка') return 'shelves';
  if (cut.partName.toLowerCase().includes('перегород')) return 'partitions';
  if (cut.partGroup === 'drawer') return cut.partName.startsWith('Дно ящика') ? 'drawerBottoms' : 'drawerRears';
  return cut.partGroup === 'vertical' ? 'vertical' : 'horizontal';
}

function chipClass(cut: CutShareSnapshot['layouts'][number]['cuts'][number]) {
  const value = category(cut);
  if (value === 'shelves') return 'shelf';
  if (value === 'drawerBottoms' || value === 'drawerRears') return 'drawer';
  if (value === 'vertical') return 'vertical';
  return 'horizontal';
}

function signature(layout: CutShareSnapshot['layouts'][number]) {
  return JSON.stringify({ material: layout.material, width: layout.stripWidth_mm, usable: layout.usableLength_mm, leftover: layout.leftover_mm,
    cuts: layout.cuts.map((cut) => [cut.cutLength_mm, category(cut)]).sort((a, b) => Number(a[0]) - Number(b[0]) || String(a[1]).localeCompare(String(b[1]))) });
}

function buildSections(snapshot: CutShareSnapshot) {
  const sections = new Map<string, { key: string; title: string; width: number; material: string; groups: Array<{ key: string; count: number; layout: CutShareSnapshot['layouts'][number] }> }>();
  for (const layout of snapshot.layouts) {
    const key = `${layout.material}|${layout.stripWidth_mm}|${layout.usableLength_mm}`;
    if (!sections.has(key)) sections.set(key, { key, title: `${layout.stripWidth_mm} мм · ${displayMaterial(layout.material)}`, width: layout.stripWidth_mm, material: layout.material, groups: [] });
    const section = sections.get(key)!;
    const groupKey = signature(layout);
    const existing = section.groups.find((group) => group.key === groupKey);
    if (existing) existing.count += 1;
    else section.groups.push({ key: groupKey, count: 1, layout });
  }
  return Array.from(sections.values()).sort((left, right) => left.material === right.material ? right.width - left.width : left.material.localeCompare(right.material, 'ru'));
}

export function PublicCutShare({ shareId, snapshot, expiresAt }: { shareId: string; snapshot: CutShareSnapshot; expiresAt: string | null }) {
  const storageKey = `cabinet-cut-share-progress:${shareId}`;
  const sections = useMemo(() => buildSections(snapshot), [snapshot]);
  const [activeKey, setActiveKey] = useState(sections[0]?.key || '');
  const [checklist, setChecklist] = useState<Checklist>({ groups: {}, cuts: {} });
  const [filters, setFilters] = useState<Filters>(defaultFilters);
  const [hideDone, setHideDone] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      try {
        const stored = JSON.parse(localStorage.getItem(storageKey) || 'null') as Checklist | null;
        if (stored?.groups && stored?.cuts) setChecklist(stored);
      } catch { localStorage.removeItem(storageKey); }
      setReady(true);
    });
    return () => cancelAnimationFrame(frame);
  }, [storageKey]);

  useEffect(() => {
    if (ready) localStorage.setItem(storageKey, JSON.stringify(checklist));
  }, [checklist, ready, storageKey]);

  const isGroupDone = (group: ReturnType<typeof buildSections>[number]['groups'][number]) => checklist.groups[group.key]
    || group.layout.cuts.length > 0 && group.layout.cuts.every((_, index) => checklist.cuts[`${group.key}:${index}`]);
  const total = sections.reduce((sum, section) => sum + section.groups.reduce((count, group) => count + group.count, 0), 0);
  const done = sections.reduce((sum, section) => sum + section.groups.reduce((count, group) => count + (isGroupDone(group) ? group.count : 0), 0), 0);
  const section = sections.find((candidate) => candidate.key === activeKey) || sections[0];
  const allFilters = Object.values(filters).every(Boolean);

  function toggleAllFilters() {
    const next = !allFilters;
    setFilters(Object.fromEntries(Object.keys(filters).map((key) => [key, next])) as Filters);
  }

  function toggleGroup(group: ReturnType<typeof buildSections>[number]['groups'][number]) {
    const doneNow = isGroupDone(group);
    setChecklist((current) => {
      const next = { groups: { ...current.groups }, cuts: { ...current.cuts } };
      if (doneNow) {
        delete next.groups[group.key];
        group.layout.cuts.forEach((_, index) => delete next.cuts[`${group.key}:${index}`]);
      } else next.groups[group.key] = true;
      return next;
    });
  }

  function toggleCut(group: ReturnType<typeof buildSections>[number]['groups'][number], index: number) {
    const key = `${group.key}:${index}`;
    setChecklist((current) => {
      const next = { groups: { ...current.groups }, cuts: { ...current.cuts } };
      delete next.groups[group.key];
      if (next.cuts[key]) delete next.cuts[key]; else next.cuts[key] = true;
      return next;
    });
  }

  return (
    <main className="public-cut-page">
      <header className="public-cut-header">
        <div><p className="cloud-eyebrow">Гостевой распил</p><h1>{snapshot.projectName}</h1><p>Снимок от {new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(snapshot.createdAt))}</p></div>
        <div className="public-cut-progress"><strong>{done}/{total}</strong><span>полос готово</span><progress max={Math.max(1, total)} value={done} /></div>
        <div className="public-cut-actions">
          <button className="cloud-button" type="button" onClick={() => window.print()}>Печать</button>
          <button className="cloud-button" type="button" onClick={() => setHideDone((value) => !value)}>{hideDone ? 'Показать готовые' : 'Скрыть готовые'}</button>
          <button className="cloud-button" type="button" onClick={() => { if (confirm('Сбросить все отметки на этом устройстве?')) setChecklist({ groups: {}, cuts: {} }); }}>Сбросить</button>
        </div>
      </header>
      {expiresAt ? <p className="public-cut-expiry">Ссылка действует до {new Intl.DateTimeFormat('ru-RU', { dateStyle: 'long', timeStyle: 'short' }).format(new Date(expiresAt))}</p> : null}
      <details className="public-cut-filters">
        <summary>Фильтр деталей</summary>
        <div>
          <label><input type="checkbox" checked={allFilters} onChange={toggleAllFilters} /> Все</label>
          {([['vertical', 'Вертикали'], ['horizontal', 'Горизонтали'], ['custom', 'Свои'], ['shelves', 'Полки'], ['partitions', 'Перегородки'], ['drawerBottoms', 'Дно ящиков'], ['drawerRears', 'Спинки ящиков']] as Array<[keyof Filters, string]>).map(([key, label]) => (
            <label key={key}><input type="checkbox" checked={filters[key]} onChange={() => setFilters((current) => ({ ...current, [key]: !current[key] }))} /> {label}</label>
          ))}
        </div>
      </details>
      {sections.length === 0 ? <div className="cloud-empty">В опубликованном снимке нет полос.</div> : (
        <>
          <nav className="public-cut-tabs" aria-label="Ширина полос">
            {sections.map((item) => <button className={item.key === section?.key ? 'is-active' : ''} key={item.key} type="button" onClick={() => setActiveKey(item.key)}>{item.width} мм</button>)}
          </nav>
          <section className="public-cut-section">
            <h2>{section?.title}</h2>
            {section?.groups.filter((group) => !hideDone || !isGroupDone(group)).map((group) => {
              const doneGroup = isGroupDone(group);
              const visibleCuts = group.layout.cuts.map((cut, index) => ({ cut, index })).filter(({ cut }) => filters[category(cut)]);
              if (!visibleCuts.length) return null;
              return (
                <article className={`public-cut-row${doneGroup ? ' is-done' : ''}`} key={group.key}>
                  <label className="public-cut-check"><input type="checkbox" checked={doneGroup} onChange={() => toggleGroup(group)} /><span>Готово</span></label>
                  {group.count > 1 ? <strong className="public-cut-count">×{group.count}</strong> : null}
                  <div className="public-cut-chips">
                    {visibleCuts.map(({ cut, index }) => <button className={`public-cut-chip chip-${chipClass(cut)}${checklist.cuts[`${group.key}:${index}`] ? ' is-done' : ''}`} title={`${cut.moduleId} · ${cut.partName}`} key={`${index}-${cut.detailId}`} type="button" onClick={() => toggleCut(group, index)}>{cut.cutLength_mm}</button>)}
                    <span className="public-cut-rest">остаток {group.layout.leftover_mm}</span>
                  </div>
                </article>
              );
            })}
          </section>
        </>
      )}
      <footer className="public-cut-footer">Отметки хранятся только в этом браузере и не изменяют исходный проект.</footer>
    </main>
  );
}
