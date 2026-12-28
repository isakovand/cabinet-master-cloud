import { HttpError, requireSameOrigin, requireUsableAccount } from '@/server/auth';
import { getD1 } from '@/server/db';
import { errorResponse, json, readJson } from '@/server/http';

type DrawerSlideTypeRow = {
  id: string;
  mountingJson?: string | null;
  replacedBy?: string | null;
  name: string;
  baseSystem: 'dtc' | 'grass';
  firstGuideOffsetMm: number;
  bottomWidthReductionMm: number;
  bottomDepthReductionMm: number;
  rearWidthReductionMm: number;
  lowRearHeightMm: number;
  mediumRearHeightMm: number;
  highRearHeightMm: number;
};

function readType(body: unknown, builtin?:string) {
  const source = body && typeof body === 'object' ? body as Record<string, unknown> : {};
  const name = String(source.name || '').trim().replace(/\s+/g, ' ').slice(0, 80);
  const numeric = (key: string, label: string, minimum = 0) => {
    const raw = source[key];
    const value = typeof raw === 'number' || (typeof raw === 'string' && raw.trim()) ? Number(raw) : NaN;
    if (!Number.isFinite(value) || value < minimum || value > 1000) {
      throw new HttpError(400, `Укажите «${label}» от ${minimum} до 1000 мм.`, 'INVALID_DRAWER_SLIDE_TYPE');
    }
    return Math.round(value * 10) / 10;
  };
  const hasMedium=source.hasMedium!==false;
  const side=(key:string,label:string)=>source[key]==='' || source[key]===undefined ? undefined : numeric(key,label,1);
  if (!name) throw new HttpError(400, 'Укажите название направляющих.', 'INVALID_DRAWER_SLIDE_TYPE');
  return {
    name,
    mountingJson: source.nextGuideOffsetMm === undefined ? null : JSON.stringify({
      builtin, hasMedium,
      nextGuideOffsetMm: numeric('nextGuideOffsetMm','отступ следующих осей',0.1),
      floorOffsetMm: numeric('floorOffsetMm','расстояние от оси до низа дна'),
      lowSideMm: side('lowSideMm','низкий борт'),
      mediumSideMm: hasMedium ? side('mediumSideMm','средний борт') : undefined,
      highSideMm: side('highSideMm','высокий борт')
    }),
    // Поле оставлено для совместимости уже сохранённых документов. У нового
    // типа все расчётные параметры независимы и задаются ниже вручную.
    baseSystem: (builtin==='grass' || (!builtin && source.baseSystem==='grass') ? 'grass' : 'dtc') as DrawerSlideTypeRow['baseSystem'],
    firstGuideOffsetMm: numeric('firstGuideOffsetMm', 'отступ первой направляющей'),
    bottomWidthReductionMm: numeric('bottomWidthReductionMm', 'уменьшение ширины дна'),
    bottomDepthReductionMm: numeric('bottomDepthReductionMm', 'уменьшение глубины дна'),
    rearWidthReductionMm: numeric('rearWidthReductionMm', 'уменьшение ширины задней детали'),
    lowRearHeightMm: numeric('lowRearHeightMm', 'высота низкого борта', 1),
    mediumRearHeightMm: !hasMedium ? numeric('lowRearHeightMm','спинка',1) : numeric('mediumRearHeightMm', 'высота среднего борта', 1),
    highRearHeightMm: numeric('highRearHeightMm', 'высота высокого борта', 1)
  };
}

export async function GET(request: Request) {
  try {
    const account = await requireUsableAccount(request);
    const result = await getD1().prepare(`SELECT id, name, base_system AS baseSystem, mounting_json AS mountingJson, replaced_by AS replacedBy,
      first_guide_offset_mm AS firstGuideOffsetMm,
      bottom_width_reduction_mm AS bottomWidthReductionMm,
      bottom_depth_reduction_mm AS bottomDepthReductionMm,
      rear_width_reduction_mm AS rearWidthReductionMm,
      low_rear_height_mm AS lowRearHeightMm,
      medium_rear_height_mm AS mediumRearHeightMm,
      high_rear_height_mm AS highRearHeightMm
      FROM drawer_slide_types WHERE account_id = ? ORDER BY name COLLATE NOCASE, id`)
      .bind(account.accountId).all<DrawerSlideTypeRow>();
    return json({ drawerSlideTypes: result.results.map(({mountingJson,...row})=>({...row,...JSON.parse(mountingJson || '{}')})), defaultDrawerSlideSystem: account.defaultDrawerSlideSystem });
  } catch (error) {
    return errorResponse(error);
  }
}

async function saveType(request:Request, editing:boolean) {
  try {
    requireSameOrigin(request);
    const account = await requireUsableAccount(request);
    const input = await readJson(request,16384) as {id?:string};

    const db=getD1(), accountId=account.accountId;
    const oldId=editing && typeof input.id==='string' ? input.id : '';
    const firstEdit=oldId==='grass'||oldId==='dtc';
    const old=editing && !firstEdit ? await db.prepare('SELECT id, mounting_json AS mounting, base_system AS baseSystem FROM drawer_slide_types WHERE id=? AND account_id=? AND replaced_by IS NULL')
      .bind(oldId,accountId).first<{id:string;baseSystem:string;mounting:string|null}>() : null;
    const builtin=firstEdit?oldId:JSON.parse(old?.mounting || '{}').builtin;
    const type=readType(input,builtin);
    if(builtin){
      type.name=builtin==='grass'?'Grass':'DTC';
      if(!type.mountingJson) throw new HttpError(400,'Заполните отступы направляющих.','INVALID_DRAWER_SLIDE_TYPE');
    }
    if (editing && !firstEdit && !old) throw new HttpError(404,'Тип уже изменён или не найден. Обновите страницу.','NOT_FOUND');
    const duplicate=await db.prepare('SELECT id FROM drawer_slide_types WHERE account_id=? AND name=? COLLATE NOCASE AND id<>?')
      .bind(accountId,type.name,oldId).first();
    if(!builtin && ['grass','dtc','дтс'].includes(type.name.toLowerCase()))
      throw new HttpError(409,'Для нового типа укажите своё название.','DRAWER_SLIDE_TYPE_EXISTS');
    if(duplicate) throw new HttpError(409,'Тип направляющих с таким названием уже есть.','DRAWER_SLIDE_TYPE_EXISTS');
    const id=crypto.randomUUID();
    const statements=[];
    // Existing project documents retain the previous immutable ID and dimensions.
    if(old) statements.push(db.prepare(`UPDATE drawer_slide_types SET name=name || ' · архив ' || id, replaced_by=?
      WHERE id=? AND account_id=? AND replaced_by IS NULL`).bind(id,old.id,accountId));
    statements.push(db.prepare(`INSERT INTO drawer_slide_types
      (id,account_id,name,base_system,first_guide_offset_mm,bottom_width_reduction_mm,bottom_depth_reduction_mm,
       rear_width_reduction_mm,low_rear_height_mm,medium_rear_height_mm,high_rear_height_mm,created_at,mounting_json)
      SELECT ?,?,?,?,?,?,?,?,?,?,?,?,? WHERE ?='' OR EXISTS
      (SELECT 1 FROM drawer_slide_types WHERE id=? AND account_id=? AND replaced_by=?)`)
      .bind(id,accountId,type.name,type.baseSystem,type.firstGuideOffsetMm,type.bottomWidthReductionMm,
        type.bottomDepthReductionMm,type.rearWidthReductionMm,type.lowRearHeightMm,type.mediumRearHeightMm,
        type.highRearHeightMm,new Date().toISOString(),type.mountingJson,old?.id || '',oldId,accountId,id));
    if(old || firstEdit) statements.push(db.prepare(`UPDATE accounts SET default_drawer_slide_system=? WHERE id=?
      AND default_drawer_slide_system=? AND EXISTS (SELECT 1 FROM drawer_slide_types WHERE id=? AND account_id=?)`)
      .bind('custom:'+id+':'+type.baseSystem,accountId,old?'custom:'+old.id+':'+old.baseSystem:oldId,id,accountId));
    const results=await db.batch(statements);
    if(!results[0].meta.changes) throw new HttpError(409,'Обновите список типов.','STALE_TYPE');
    const {mountingJson,...fields}=type;
    return json({id,...fields,...JSON.parse(mountingJson || '{}')},{status:editing?200:201});
  } catch(error) { return errorResponse(error); }
}
export function POST(request:Request) { return saveType(request,false); }
export function PATCH(request:Request) { return saveType(request,true); }
