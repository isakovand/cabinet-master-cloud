import assert from "node:assert/strict";
import test from "node:test";
import { planNesting } from "../src/domain/nesting.js";
import { planStrips } from "../src/domain/strips.js";

test("strip cuts stay within usable length", () => {
  const settings = { length_mm: 1000, trimEdge_mm: 10, kerf_mm: 4, layoutMode: "efficient" };
  const pieces = [600, 390, 250, 250].map((cutLength_mm, index) => ({ detailId: String(index), moduleId: "m1", material: "M", stripWidth_mm: 100, cutLength_mm, partName: "P" }));
  const result = planStrips(pieces, settings);
  result.layouts.forEach((layout) => {
    assert.ok(layout.leftover_mm >= 0);
    assert.ok(layout.cuts.every((cut) => Number.isFinite(cut.start_mm) && cut.end_mm <= layout.usableLength_mm + 0.001));
  });
});

for (const mode of ["grouped", "strict", "efficient"]) {
  test(`карты полос: разнос длинных деталей без увеличения расхода — ${mode}`, () => {
    const settings = { length_mm: 2440, trimEdge_mm: 10, kerf_mm: 4, layoutMode: mode };
    function plan(lengths) {
      const pieces = lengths.map((cutLength_mm, i) => ({
        pieceInstanceId: String(i), material: "ЛДСП", stripWidth_mm: 575, cutLength_mm
      }));
      const result = planStrips(pieces, settings);
      const ids = result.layouts.flatMap((row) => row.cuts.map((c) => c.pieceInstanceId));
      assert.deepEqual(ids.sort(), pieces.map((p) => p.pieceInstanceId).sort());
      assert.equal(result.requirements[0].stripsCount, result.layouts.length);
      return result.layouts.map((row) => {
        let end = 0;
        row.cuts.forEach((cut, index) => {
          assert.equal(cut.start_mm, index ? end + 4 : 0);
          end = cut.end_mm;
        });
        assert.ok(end <= 2420);
        assert.equal(row.leftover_mm, Math.round((2420 - end) * 10) / 10);
        return row.cuts.map((cut) => cut.cutLength_mm);
      });
    }
    const counts = (rows) => rows.map((row) => row.filter((n) => n > 1150).length).sort();
    assert.deepEqual(counts(plan([1200, 1200, 800, 800])), [1, 1]);
    assert.deepEqual(counts(plan([1150.1, 1150.1, 600, 600])), [1, 1]);
    assert.deepEqual(plan([1150, 1150, 600, 600])[0], [1150, 1150]);
    assert.deepEqual(counts(plan([1200, 1200, 1200, 1200, 600, 600])), [1, 1, 2]);
    assert.deepEqual(plan([1200, 1200]), [[1200, 1200]]);
    assert.deepEqual(counts(plan([1200, 1200, 800, 800, 800])), [0, 2]);
  });
}

test("nesting placements remain inside useful sheet area", () => {
  const settings = { sheetWidth_mm: 1220, sheetLength_mm: 2440, toolDiameter_mm: 5, marginTop_mm: 30, marginRight_mm: 30, marginBottom_mm: 30, marginLeft_mm: 30, allowMixedDepths: false, depthTolerance_mm: 0 };
  const pieces = Array.from({ length: 8 }, (_, index) => ({ detailId: String(index), moduleId: "m1", material: "M", stripWidth_mm: 575, cutLength_mm: 500, partName: "P" }));
  const result = planNesting(pieces, settings);
  result.sheets.flatMap((sheet) => sheet.placements.map((placement) => ({ sheet, placement }))).forEach(({ sheet, placement }) => {
    assert.ok(placement.x_mm >= sheet.marginLeft_mm);
    assert.ok(placement.y_mm >= sheet.marginTop_mm);
    assert.ok(placement.x_mm + placement.width_mm <= sheet.width_mm - sheet.marginRight_mm + 0.001);
    assert.ok(placement.y_mm + placement.height_mm <= sheet.length_mm - sheet.marginBottom_mm + 0.001);
  });
});
