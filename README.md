# VibeSafe Scan (CLI)

[![CI](https://github.com/SabahatGhauri/vibesafe-scan/actions/workflows/ci.yml/badge.svg)](https://github.com/SabahatGhauri/vibesafe-scan/actions/workflows/ci.yml)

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

Exit code **0** means the scan completed without findings at the configured failure
threshold. Exit code **2** means a configuration error or incomplete scan, including
API failures, invalid responses, partial coverage, oversized files, and exceeding
`--max`. `--fail-on never` disables blocking on findings; it does not hide scan failures.
In JSON output, `incomplete` and `limitReached` make coverage limits explicit.

Scanner requests time out after 60 seconds. Directory scans skip generated/dependency
directories and symbolic links; supported files include `.env.local` and `.env.production`.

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

## Development

Use Node.js 18.19 or newer. This CLI has no runtime dependencies.

```sh
npm test
```

Tests launch the CLI with synthetic files and intercepted HTTP responses; they do
not contact the scanner or require API credentials. CI checks Node 18, 20, 22, and 24.
Report vulnerabilities through [SECURITY.md](SECURITY.md).
