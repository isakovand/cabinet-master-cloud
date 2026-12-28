import assert from 'node:assert/strict';
import test from 'node:test';
import { HttpError } from '../server/errors';
import { createEmptyDocument, normalizeProjectDocument } from '../server/project-document';

test('project documents normalize to the v2 envelope and expose list metadata', () => {
  const normalized = normalizeProjectDocument(createEmptyDocument('Cloud project'));
  assert.equal(normalized.document.version, 2);
  assert.equal(normalized.name, 'Cloud project');
  assert.equal(normalized.moduleCount, 0);
});

test('future project versions are rejected without normalization', () => {
  assert.throws(
    () => normalizeProjectDocument({ type: 'cabphp-project', version: 999, data: {} }),
    (error) => error instanceof HttpError && error.code === 'FUTURE_VERSION'
  );
});

test('raw legacy state remains importable', () => {
  const normalized = normalizeProjectDocument({ projectName: 'Legacy', modules: [{ id: 'm1' }] });
  assert.equal(normalized.document.version, 2);
  assert.equal(normalized.name, 'Legacy');
  assert.equal(normalized.moduleCount, 1);
});
