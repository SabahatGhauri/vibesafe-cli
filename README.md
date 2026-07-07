# VibeSafe Scan (CLI)

Scan AI-generated code for **exposed secrets, injection flaws, and risky patterns** — straight from your terminal. Built for founders and developers shipping AI-built apps (Lovable, Bolt, Cursor, Replit). Your code is never stored.

## Install

```bash
npm i -g vibesafe-scan
# or run without installing:
npx vibesafe-scan ./src
```

## Use

```bash
# 1. Get a free key at https://vibesafe.info → API keys
export VIBESAFE_API_KEY=vibesafe_sk_your_key

# 2. Scan a file or folder
vibesafe-scan ./src
vibesafe-scan app.js
```

Example output:

```
✗  src/auth.js  5/100 · 2 critical 1 warning
     [CRITICAL] Hardcoded Stripe secret key (Line 1)
        fix: const key = process.env.STRIPE_SECRET_KEY;
     [CRITICAL] SQL injection in login query (Line 14)
        fix: db.query("SELECT * FROM users WHERE email = ?", [email]);
✓  src/utils.js  (100/100, clean)
```

It **exits with code 1 when critical issues are found** — perfect for pre-commit hooks and CI.

## Options

| Flag | Description |
|------|-------------|
| `--key <key>` | API key (or set `VIBESAFE_API_KEY`) |
| `--fail-on <lvl>` | Exit non-zero on `critical` (default), `warning`, or `never` |
| `--max <n>` | Max files to scan (default 50) |
| `--json` | Output raw JSON |

Detects exposed keys, SQL injection, XSS, path traversal, missing auth, hallucinated packages, vulnerable dependencies, and more — across JS/TS, Python, Java, C#, HTML, CSS, JSON, YAML, SQL, ENV, and Markdown.

## Also available
- VS Code / Cursor extension · MCP server (`npx vibesafe-mcp`) · GitHub Action — all at [vibesafe.info](https://vibesafe.info)

MIT licensed.
