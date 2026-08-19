#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
const result = spawnSync('npx', ['--yes', '@youdang/openapi-first-runtime', ...process.argv.slice(2)], { stdio: 'inherit' });
process.exit(result.status ?? 1);
