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

test("имя файла без запрещённых знаков", () => {
  assert.equal(combinaPictureName({ name: 'Шкаф 2/3 "А"' }, "3d"), "Шкаф-2-3-А-_3D.png");
});

test("«Поделиться» есть только там, где браузер умеет отправлять файлы", async () => {
  const sent = [], File = class { constructor(parts, name, { type }) { Object.assign(this, { name, type }); } };
  const io = navigator => createBrowserIo({ windowRef: { navigator, File, Blob }, documentRef: {} }).fileSharer("image/png");
  assert.equal(io({}), null);
  assert.equal(io({ share() {}, canShare: () => false }), null);
  await io({ share: data => sent.push(data.files[0]), canShare: () => true })(new Blob(["x"]), "a.png");
  assert.deepEqual([sent[0].name, sent[0].type], ["a.png", "image/png"]);
});
