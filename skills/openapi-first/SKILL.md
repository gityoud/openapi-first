---
name: openapi-first
description: Use whenever a proposal, spec, Issue, plan, task, or implementation decides to add, change, or remove an external HTTP API. Produce and review an OpenAPI 3.1 contract before implementation; also use when the user invokes /openapi-first.
---

# OpenAPI First

The project has one committed API contract: `openapi.yaml`. Never edit that YAML directly. Build a one-shot JSON change input and use this Skill's runner. Resolve the directory containing **this** `SKILL.md` first, then invoke its runner by absolute path: `node <skill-directory>/scripts/run.mjs ...`. Never use `node scripts/run.mjs` relative to the target project.

- If HTTP API is in scope, say so and create the contract in the same planning turn. If it is not, record **“无 HTTP API 变更”** in the planning artifact.
- Before any write, run `node <skill-directory>/scripts/run.mjs preview --input <json-file>` and show the returned operations, inputs, outputs, status, errors, Links, and diff to the user.
- Wait for an explicit approval before `apply --input <json-file> --apply`. A new or changed operation is always `planned`.
- After implementation and acceptance are complete, show the operation and run `mark-implemented --operationId <id> --apply` only with explicit confirmation.
- Use standard OpenAPI Link Objects under response `links` for values passed between operations.
- Every business parameter and every property in request, successful response, or changed component schema needs a specific domain description. Do not use vague labels such as “ID” or “主键 ID”.

## First use

Run `node <skill-directory>/scripts/run.mjs init` to preview initialization. After approval, run `node <skill-directory>/scripts/run.mjs init --apply`. This creates only `openapi.yaml`; it appends the tool-neutral gate only when `AGENTS.md` already exists.

## Change input

Pass JSON through a temporary file. For `add` or `update`, use:

```json
{
  "action": "add",
  "path": "/products/{product_id}",
  "method": "get",
  "operation": {
    "operationId": "getProduct",
    "summary": "Get a platform product",
    "parameters": [{"name":"product_id","in":"path","required":true,"description":"Platform product ID that uniquely identifies a platform product; obtained from a product list or detail response.","schema":{"type":"string"}}],
    "responses": {"200":{"description":"Product found.","content":{"application/json":{"schema":{"type":"object","properties":{"id":{"type":"string","description":"Platform product ID that uniquely identifies the returned platform product."}}}}}}}
  }
}
```

For removal include `"breakingChange": true` when the target is implemented. Use `show --operationId <id>` or `list --status planned` instead of reading the whole document.
