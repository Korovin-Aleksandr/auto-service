import assert from 'node:assert/strict';
import test from 'node:test';

import {
  attachmentFiltersSchema, attachmentKindOfMime, attachmentQuotas, cropAreaSchema, cropFieldSchema,
  maxAttachmentSizeBytes,
} from '../src/entities/attachment/index.ts';

test('crop area accepts non-negative integer pixels', () => {
  assert.deepEqual(cropAreaSchema.parse({ x: 0, y: 10, width: 800, height: 600 }), { x: 0, y: 10, width: 800, height: 600 });
});

test('crop area rejects negative offsets and empty size', () => {
  assert.equal(cropAreaSchema.safeParse({ x: -1, y: 0, width: 100, height: 100 }).success, false);
  assert.equal(cropAreaSchema.safeParse({ x: 0, y: 0, width: 0, height: 100 }).success, false);
  assert.equal(cropAreaSchema.safeParse({ x: 0.5, y: 0, width: 100, height: 100 }).success, false);
});

test('crop form field parses JSON string', () => {
  assert.deepEqual(cropFieldSchema.parse('{"x":1,"y":2,"width":3,"height":4}'), { x: 1, y: 2, width: 3, height: 4 });
  assert.equal(cropFieldSchema.safeParse('not json').success, false);
  assert.equal(cropFieldSchema.safeParse('{"x":1}').success, false);
});

test('attachment filters allow at most one linked record', () => {
  const eventId = crypto.randomUUID();
  const fuelRecordId = crypto.randomUUID();
  assert.equal(attachmentFiltersSchema.safeParse({ eventId }).success, true);
  assert.equal(attachmentFiltersSchema.safeParse({ eventId, fuelRecordId }).success, false);
});

test('document kind is derived from the real mime type', () => {
  assert.equal(attachmentKindOfMime('image/webp'), 'photos');
  assert.equal(attachmentKindOfMime('application/pdf'), 'documents');
});

test('quotas and size limit match the agreed rules', () => {
  assert.equal(attachmentQuotas.fuelRecord, 1);
  assert.equal(attachmentQuotas.event, 5);
  assert.equal(attachmentQuotas.expense, 5);
  assert.equal(maxAttachmentSizeBytes, 26_214_400);
});
