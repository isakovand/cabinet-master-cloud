import assert from 'node:assert/strict';
import test from 'node:test';
import {standaloneVisualGroup,visualWorkspaceDrawing,renderVisualWorkspace} from '../src/ui/features/visual-workspace.js';
import {renderCombinaSvg} from '../src/renderers/combina-svg.js';
import {moduleGeometry} from '../src/renderers/module-isometric.js';
const m={id:'m1',type:'cabinet',width_mm:600,height_mm:900,depth_mm:580,bottomModule:true,shelves_count:2,drawers:[],qty:1};
const p={materialThickness_mm:16.5,backPanelEnabled:false,drawerSlideSystem:'grass',modules:[m]};
test('visual front adds shelf and opening hit regions, correct feet and editable dimensions; normal drawing is unaffected',()=>{
 const group=standaloneVisualGroup(m);
 assert.equal(group.height,1000);
 const svg=visualWorkspaceDrawing(group,m,p,{view:'front',tab:'shelves',shelfIndex:0,openingIndex:1},m=>moduleGeometry(m,p));
 assert.match(svg,/data-visual-shelf="0" data-visual-module="m1"/);
 assert.match(svg,/data-visual-opening="1" data-visual-module="m1"/);
 assert.match(svg,/data-visual-dim="height"/);
 assert.match(svg,/data-visual-dim="width"/);
 assert.doesNotMatch(renderCombinaSvg(group,{geometry:m=>moduleGeometry(m,p)}),/data-visual-/);
 assert.match(visualWorkspaceDrawing(group,m,p,{view:'3d'},m=>moduleGeometry(m,p)),/3D/);
});

test('body inspector provides base selection for each floor cabinet but not upper cabinets or openings',async()=>{
 const {collectCombinas,modulesFromCombina}=await import('../src/domain/combina.js');
 const d={name:"Stack",width:1200,height:1800,depth:580,bottomUp:true,heightModel:"body",columns:[{width:600,rows:[900,900],baseMode:"legs"},{width:600,rows:[900,900],baseMode:"pads"}]};
 const {modules}=modulesFromCombina(d,{id:"g",thickness:16.5,makeModule:made=>({id:"m"+made.length,type:"cabinet",shelves_count:0})});
 const group=collectCombinas(modules)[0], project={...p,modules};
 const host={innerHTML:"",querySelectorAll:()=>[],querySelector:()=>null};
 const render=module=>{renderVisualWorkspace({host,project,groups:[group],group,module,ui:{tab:"body",view:"front"},history:{canUndo:()=>false,canRedo:()=>false},geometry:m=>moduleGeometry(m,project),callbacks:{}});return host.innerHTML;};
 assert.match(render(modules[0]),/data-visual-construction="base"><option value="legs" selected>/);
 assert.doesNotMatch(render(modules[0]),/data-visual-construction="bottom"[^>]*disabled/);
 modules[0].bottomPanelEnabled=false;
 assert.match(render(modules[0]),/data-visual-construction="bottom"[^>]*>.*<option value="off" selected>/);
 assert.match(render(modules[0]),/data-visual-construction="rails"/);
 assert.doesNotMatch(render(modules[1]),/data-visual-construction="base"/);
 assert.match(render(modules[2]),/data-visual-construction="base">.*<option value="pads" selected>/);
 assert.match(render(modules[2]),/data-visual-construction="bottom"[^>]*disabled/);
 assert.doesNotMatch(render(modules[3]),/data-visual-construction="base"/);
});
