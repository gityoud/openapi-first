import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import YAML from 'yaml';

export const statuses = new Set(['planned', 'implemented']);

export function skeleton(title = 'API', version = '0.1.0') {
  return {
    openapi: '3.1.0', info: { title, version }, paths: {},
    components: {
      securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } },
      schemas: { ErrorResponse: { type: 'object', description: 'A machine-readable error returned when a request cannot be completed.', required: ['code', 'message'], properties: { code: { type: 'string', description: 'Stable application error code for programmatic handling.' }, message: { type: 'string', description: 'Human-readable explanation of the error.' } } } }
    },
    security: [{ bearerAuth: [] }]
  };
}

export function readDocument(file) {
  return existsSync(file) ? YAML.parse(readFileSync(file, 'utf8')) : null;
}
export function writeDocument(file, document) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, YAML.stringify(document), 'utf8');
}

function schemaErrors(schema, where, errors) {
  if (!schema || typeof schema !== 'object' || Array.isArray(schema)) return errors.push(`${where} must be a JSON Schema object`);
  if (schema.properties !== undefined && (typeof schema.properties !== 'object' || Array.isArray(schema.properties))) errors.push(`${where}.properties must be an object`);
  for (const [name, child] of Object.entries(schema.properties || {})) {
    if (!child || typeof child !== 'object') { errors.push(`${where}.properties.${name} must be an object`); continue; }
    if (!child.description?.trim()) errors.push(`${where}.properties.${name} needs a domain description`);
    schemaErrors(child, `${where}.properties.${name}`, errors);
  }
  if (schema.items) schemaErrors(schema.items, `${where}.items`, errors);
}

export function validateDocument(doc) {
  const errors = [];
  if (doc?.openapi !== '3.1.0') errors.push('openapi must be 3.1.0');
  if (!doc?.info?.title || !doc?.info?.version) errors.push('info.title and info.version are required');
  for (const [path, item] of Object.entries(doc?.paths || {})) for (const [method, op] of Object.entries(item || {})) {
    if (!['get', 'put', 'post', 'delete', 'patch', 'head', 'options', 'trace'].includes(method)) continue;
    const at = `${method.toUpperCase()} ${path}`;
    if (!op.operationId) errors.push(`${at} needs operationId`);
    if (!op.responses || typeof op.responses !== 'object') errors.push(`${at} needs responses`);
    if (!statuses.has(op['x-implementation-status'])) errors.push(`${at} has invalid x-implementation-status`);
    for (const parameter of op.parameters || []) {
      if (!parameter.description?.trim()) errors.push(`${at} parameter ${parameter.name || '(unnamed)'} needs a domain description`);
      if (!parameter.schema || typeof parameter.schema !== 'object') errors.push(`${at} parameter ${parameter.name || '(unnamed)'} needs a JSON Schema object`);
    }
    const content = op.requestBody?.content || {};
    for (const [type, media] of Object.entries(content)) schemaErrors(media.schema, `${at} requestBody ${type}`, errors);
    for (const [code, response] of Object.entries(op.responses || {})) {
      if (code.startsWith('2')) for (const [type, media] of Object.entries(response.content || {})) schemaErrors(media.schema, `${at} response ${code} ${type}`, errors);
      for (const [linkName, link] of Object.entries(response.links || {})) {
        if (!link.operationId || !findOperation(doc, link.operationId)) errors.push(`${at} response ${code} link ${linkName} references an unknown operationId`);
        if (link.parameters && typeof link.parameters !== 'object') errors.push(`${at} response ${code} link ${linkName} parameters must be an object`);
      }
    }
  }
  for (const [name, schema] of Object.entries(doc?.components?.schemas || {})) schemaErrors(schema, `components.schemas.${name}`, errors);
  return errors;
}

export function findOperation(doc, operationId) {
  for (const [path, item] of Object.entries(doc.paths || {})) for (const [method, operation] of Object.entries(item || {})) if (operation?.operationId === operationId) return { path, method, operation };
  return null;
}

function methodAndPath(change, doc) {
  if (change.path && change.method) return { path: change.path, method: change.method.toLowerCase() };
  const found = findOperation(doc, change.operationId);
  if (!found) throw new Error(`unknown operationId: ${change.operationId}`);
  return found;
}

export function applyChange(source, change) {
  const doc = structuredClone(source);
  if (!change || typeof change !== 'object') throw new Error('change must be an object');
  if (change.action === 'mark-implemented') {
    const found = findOperation(doc, change.operationId);
    if (!found) throw new Error(`unknown operationId: ${change.operationId}`);
    if (found.operation['x-implementation-status'] !== 'planned') throw new Error(`${change.operationId} is not planned`);
    found.operation['x-implementation-status'] = 'implemented';
    return doc;
  }
  if (change.action === 'remove') {
    const found = methodAndPath(change, doc);
    if (found.operation['x-implementation-status'] === 'implemented' && !change.breakingChange) throw new Error('removing an implemented operation requires breakingChange: true');
    delete doc.paths[found.path][found.method];
    if (!Object.keys(doc.paths[found.path]).length) delete doc.paths[found.path];
    return doc;
  }
  if (!['add', 'update'].includes(change.action)) throw new Error('action must be add, update, remove, or mark-implemented');
  if (!change.path || !change.method || !change.operation || typeof change.operation !== 'object') throw new Error(`${change.action} requires path, method, and operation`);
  const method = change.method.toLowerCase();
  if (!/^(get|put|post|delete|patch|head|options|trace)$/.test(method)) throw new Error(`invalid HTTP method: ${change.method}`);
  const prior = doc.paths?.[change.path]?.[method];
  if (change.action === 'add' && prior) throw new Error(`${method.toUpperCase()} ${change.path} already exists`);
  if (change.action === 'update' && !prior) throw new Error(`${method.toUpperCase()} ${change.path} does not exist`);
  const operation = structuredClone(change.operation);
  operation['x-implementation-status'] = prior ? 'planned' : (operation['x-implementation-status'] || 'planned');
  doc.paths[change.path] ||= {};
  doc.paths[change.path][method] = operation;
  if (change.components?.schemas) Object.assign(doc.components.schemas, change.components.schemas);
  return doc;
}

export function review(doc) {
  const rows = [];
  const links = [];
  for (const [path, item] of Object.entries(doc.paths || {})) for (const [method, op] of Object.entries(item || {})) {
    if (!op?.operationId) continue;
    rows.push({ operationId: op.operationId, method: method.toUpperCase(), path, status: op['x-implementation-status'], authentication: Array.isArray(op.security) && op.security.length === 0 ? 'none' : 'bearerAuth', inputs: (op.parameters || []).map(p => `${p.in}.${p.name}: ${p.description}`), outputs: Object.entries(op.responses || {}).filter(([code]) => code.startsWith('2')).map(([code, response]) => `${code}: ${response.description || 'success'}`) });
    for (const [code, response] of Object.entries(op.responses || {})) for (const link of Object.values(response.links || {})) links.push({ from: op.operationId, response: code, to: link.operationId, parameters: link.parameters || {} });
  }
  return { operations: rows, links };
}
