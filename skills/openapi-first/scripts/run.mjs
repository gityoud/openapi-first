#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
const result = spawnSync('npx', ['--yes', '--registry=https://registry.npmjs.org/', '--package=@youdang/openapi-first-runtime', 'openapi-first-runtime', ...process.argv.slice(2)], { stdio: 'inherit' });
process.exit(result.status ?? 1);
