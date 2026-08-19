#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import YAML from 'yaml';
import { applyChange, findOperation, readDocument, review, skeleton, validateDocument, writeDocument } from './openapi.js';

const [command, ...args] = process.argv.slice(2);
const flag = name => { const i = args.indexOf(name); return i < 0 ? null : args[i + 1]; };
const root = resolve(flag('--root') || process.cwd());
const sourceDir = resolve(fileURLToPath(new URL('.', import.meta.url)));
const file = resolve(root, 'openapi.yaml');
const apply = args.includes('--apply');
const input = () => { try { return JSON.parse(flag('--input') ? readFileSync(resolve(flag('--input')), 'utf8') : readFileSync(0, 'utf8')); } catch (error) { fail(`invalid JSON input: ${error.message}`); } };
const fail = message => { console.error(`openapi-first: ${message}`); process.exit(1); };

function lint(doc, path = null) {
  const errors = validateDocument(doc);
  if (path && !errors.length) {
    const redocly = resolve(sourceDir, '../node_modules/.bin/redocly');
    if (existsSync(redocly)) {
      const result = spawnSync(redocly, ['lint', path, '--format=stylish', '--skip-rule', 'no-empty-servers', '--skip-rule', 'operation-summary', '--skip-rule', 'info-license', '--skip-rule', 'operation-4xx-response', '--skip-rule', 'no-unused-components'], { encoding: 'utf8' });
      if (result.status) errors.push(result.stdout || result.stderr || 'Redocly lint failed');
    }
  }
  if (errors.length) fail(`validation failed:\n- ${errors.join('\n- ')}`);
}
function diff(before, after) {
  const oldLines = YAML.stringify(before).split('\n'), newLines = YAML.stringify(after).split('\n');
  const removed = oldLines.filter(line => !newLines.includes(line)).map(line => `- ${line}`);
  const added = newLines.filter(line => !oldLines.includes(line)).map(line => `+ ${line}`);
  return [...removed, ...added].join('\n') || '(no contract change)';
}
function gate() {
  return `\n<!-- openapi-first-contract-gate -->\n## HTTP API Contract Gate\n\n当 proposal、spec、Issue、计划或实现任务涉及新增、修改或删除外部 HTTP API 时，规划产物定稿前必须产出、审核并确认 OpenAPI 3.1 契约；确认后的 operation 以 planned 状态写入项目的 openapi.yaml，验收完成后才变为 implemented。无 HTTP API 变更时须明确记录。\n<!-- /openapi-first-contract-gate -->\n`;
}
function init() {
  if (existsSync(file)) fail('openapi.yaml already exists');
  const doc = skeleton(flag('--title') || 'API', flag('--version') || '0.1.0');
  console.log(JSON.stringify({ preview: review(doc), files: ['openapi.yaml', ...(existsSync(resolve(root, 'AGENTS.md')) ? ['AGENTS.md'] : [])] }, null, 2));
  if (!apply) return;
  lint(doc); writeDocument(file, doc); lint(doc, file);
  const agents = resolve(root, 'AGENTS.md');
  if (existsSync(agents)) { const text = readFileSync(agents, 'utf8'); if (!text.includes('openapi-first-contract-gate')) writeFileSync(agents, text.trimEnd() + '\n' + gate()); }
  console.log('Initialized openapi.yaml.');
}
function change(previewOnly) {
  const before = readDocument(file); if (!before) fail('openapi.yaml does not exist; run init first');
  let after; try { after = applyChange(before, input()); } catch (error) { fail(error.message); }
  lint(after);
  console.log(JSON.stringify({ preview: review(after), diff: diff(before, after) }, null, 2));
  if (!previewOnly && apply) { writeDocument(file, after); lint(after, file); console.log('Applied openapi.yaml.'); }
}
function show() {
  const doc = readDocument(file); if (!doc) fail('openapi.yaml does not exist');
  const id = flag('--operationId'); const tag = flag('--tag');
  const operations = review(doc).operations.filter(op => !id || op.operationId === id).filter(op => !tag || findOperation(doc, op.operationId).operation.tags?.includes(tag));
  if (id && !operations.length) fail(`unknown operationId: ${id}`);
  console.log(JSON.stringify({ operations, links: review(doc).links.filter(link => !id || link.from === id || link.to === id) }, null, 2));
}
function list() {
  const doc = readDocument(file); if (!doc) fail('openapi.yaml does not exist');
  const status = flag('--status'); if (status && !['planned', 'implemented'].includes(status)) fail('status must be planned or implemented');
  console.log(JSON.stringify(review(doc).operations.filter(op => !status || op.status === status), null, 2));
}
if (command === 'init') init();
else if (command === 'preview') change(true);
else if (command === 'apply') change(false);
else if (command === 'show') show();
else if (command === 'list') list();
else if (command === 'mark-implemented') {
  const operationId = flag('--operationId'); if (!operationId) fail('mark-implemented requires --operationId');
  const before = readDocument(file); if (!before) fail('openapi.yaml does not exist');
  let after; try { after = applyChange(before, { action: 'mark-implemented', operationId }); } catch (error) { fail(error.message); }
  lint(after); console.log(JSON.stringify({ preview: review(after), diff: diff(before, after) }, null, 2));
  if (apply) { writeDocument(file, after); lint(after, file); console.log('Marked implemented.'); }
}
else fail('commands: init, preview, apply, show, list');
