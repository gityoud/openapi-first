import test from 'node:test';
import assert from 'node:assert/strict';
import { applyChange, review, skeleton, validateDocument } from '../src/openapi.js';

const change = {
  action: 'add', path: '/products/{product_id}', method: 'get',
  operation: {
    operationId: 'getProduct',
    parameters: [{ name: 'product_id', in: 'path', required: true, description: 'Platform product ID that identifies the requested platform product.', schema: { type: 'string' } }],
    responses: {
      '200': {
        description: 'Product returned.',
        content: { 'application/json': { schema: { type: 'object', properties: { id: { type: 'string', description: 'Platform product ID that identifies the returned platform product.' } } } } }
      }
    }
  }
};

test('a changed implemented operation becomes planned', () => {
  const doc = applyChange(skeleton(), change);
  doc.paths['/products/{product_id}'].get['x-implementation-status'] = 'implemented';
  const updated = applyChange(doc, { ...change, action: 'update', operation: { ...change.operation, summary: 'Read a platform product' } });
  assert.equal(updated.paths['/products/{product_id}'].get['x-implementation-status'], 'planned');
});

test('validation rejects missing business descriptions and invalid links', () => {
  const doc = applyChange(skeleton(), change);
  delete doc.paths['/products/{product_id}'].get.parameters[0].description;
  doc.paths['/products/{product_id}'].get.responses['200'].links = { next: { operationId: 'missing' } };
  assert.match(validateDocument(doc).join('\n'), /needs a domain description/);
  assert.match(validateDocument(doc).join('\n'), /unknown operationId/);
});

test('review shows an operation-level empty security array as public', () => {
  const doc = applyChange(skeleton(), { ...change, operation: { ...change.operation, security: [] } });
  assert.equal(review(doc).operations[0].authentication, 'none');
});

test('implemented removal requires an explicit breaking-change acknowledgement', () => {
  const doc = applyChange(skeleton(), change);
  doc.paths['/products/{product_id}'].get['x-implementation-status'] = 'implemented';
  assert.throws(() => applyChange(doc, { action: 'remove', operationId: 'getProduct' }), /breakingChange/);
});
