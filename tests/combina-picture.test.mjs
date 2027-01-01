import assert from "node:assert/strict";
import test from "node:test";
import { buildCombinaPicture, combinaPictureName } from "../src/exports/combina-picture.js";
import { createBrowserIo } from "../src/platform/browser-io.js";

const view = (w, h, caption = "") => ({ caption, svg: `<svg class="x" viewBox="-5 -5 ${w} ${h}" role="img"><path d="M0 0"/></svg>` });

test("картинка самостоятельная: белый фон, название, размеры и вид без CSS-классов", () => {
  const picture = buildCombinaPicture({ title: "Кухня <1> · Шкаф", subtitle: "1800 × 2315 × 550 мм", views: [view(700, 800)] });
  assert.match(picture.svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
  assert.match(picture.svg, /Кухня &lt;1&gt; · Шкаф/);
  assert.match(picture.svg, /1800 × 2315 × 550 мм/);
  assert.match(picture.svg, /viewBox="-5 -5 700 800"/);
  assert.doesNotMatch(picture.svg, /class=/);
  assert.equal(Math.max(picture.pngWidth, picture.pngHeight), 2600);
});

test("два вида стоят рядом и подписаны", () => {
  const { svg, width } = buildCombinaPicture({ title: "Шкаф", subtitle: "", views: [view(500, 1000, "Без фасадов"), view(500, 1000, "С фасадами")] });
  const places = [...svg.matchAll(/<svg x="([\d.]+)" y="[\d.]+" width="([\d.]+)"/g)].map(m => [Number(m[1]), Number(m[2])]);
  assert.ok(places[1][0] >= places[0][0] + places[0][1] && places[1][0] + places[1][1] <= width);
  assert.match(svg, />Без фасадов</); assert.match(svg, />С фасадами</);
});

test("набор из четырёх видов занимает ряды, виды не перекрываются, миллиметр везде одинаковый", () => {
  const flat = (w, h) => ({ caption: "в", svg: `<svg data-mm-scale="0.5" viewBox="-10 -20 ${w} ${h}"></svg>` }), solid = { caption: "3D", svg: '<svg viewBox="0 0 4000 3000"></svg>' };
  const { svg, width, height } = buildCombinaPicture({ title: "Кухня", subtitle: "", views: [flat(1500, 1200), flat(1500, 1200), flat(300, 1200), solid] });
  const boxes = [...svg.matchAll(/<svg x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/g)].map(m => m.slice(1).map(Number));
  assert.equal(boxes.length, 4);
  assert.ok(new Set(boxes.map(b => b[1])).size > 1, "широкие виды переходят на второй ряд");
  for (const [i, [x, y, w, h]] of boxes.entries()) {
    assert.ok(x >= 0 && y >= 0 && x + w <= width && y + h <= height);
    for (const [X, Y, W, H] of boxes.slice(i + 1)) assert.ok(x + w <= X + .1 || X + W <= x + .1 || y + h <= Y + .1 || Y + H <= y + .1);
  }
  assert.ok(Math.abs(boxes[0][2] / 3000 - boxes[3][2] / 4000) < .001);
});

test("расположение видов выбирают: в ряд, 2 × 2 или столбиком", () => {
  const views = Array.from({ length: 4 }, () => view(500, 1000, "в"));
  const rows = layout => new Set([...buildCombinaPicture({ title: "Ш", subtitle: "", views, layout }).svg.matchAll(/<svg x="[\d.]+" y="([\d.]+)"/g)].map(m => m[1])).size;
  assert.deepEqual(["row", "grid", "column"].map(rows), [1, 2, 4]);
});

test("имя файла без запрещённых знаков", () => {
  assert.equal(combinaPictureName({ name: 'Шкаф 2/3 "А"' }, ["3d"]), "Шкаф-2-3-А-_3D.png");
  assert.equal(combinaPictureName({ name: "Шкаф" }, ["front", "fronts", "side", "3d-fronts"]), "Шкаф_чертежи.png");
});

test("«Поделиться» есть только там, где браузер умеет отправлять файлы", async () => {
  const sent = [], File = class { constructor(parts, name, { type }) { Object.assign(this, { name, type }); } };
  const io = navigator => createBrowserIo({ windowRef: { navigator, File, Blob }, documentRef: {} }).fileSharer("image/png");
  assert.equal(io({}), null);
  assert.equal(io({ share() {}, canShare: () => false }), null);
  await io({ share: data => sent.push(data.files[0]), canShare: () => true })(new Blob(["x"]), "a.png");
  assert.deepEqual([sent[0].name, sent[0].type], ["a.png", "image/png"]);
});
