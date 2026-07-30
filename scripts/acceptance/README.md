# LocalFlow acceptance harness

The harness creates all fixtures and Electron user data under the operating-system temporary directory.
It never opens the user's normal `userData`, scan database, or source folders.

The project intentionally has no browser-test dependency. Point the runner at an existing Playwright
installation without changing `package.json`:

```powershell
$env:ACCEPTANCE_NODE_MODULES='C:\path\to\node_modules'
node scripts/acceptance/run-acceptance.mjs
```

Outputs:

- `docs/acceptance/localflow-scan-metrics.json`
- `docs/acceptance/localflow-scan-acceptance-report.md`

Use `LOCALFLOW_ACCEPTANCE_KEEP_TEMP=1` only when evidence must be inspected after a failed run.

Hash lifecycle and cancellation regression:

```powershell
node scripts/acceptance/run-hash-stall.mjs
```

This creates a temporary 16GB sparse file, verifies `phase`, Worker heartbeat,
`currentFile`, `hashBytesRead`, stall classification and AbortController
cancellation, then removes the isolated fixture and database.

Real system-drive observation:

```powershell
$env:LOCALFLOW_LARGE_SCAN_CANCEL_BYTES='1000000000000000'
$env:LOCALFLOW_LARGE_SCAN_MAX_MS='120000'
node scripts/acceptance/run-large-c-scan.mjs
```

The high threshold allows metadata discovery to finish so the runner can
observe the real SHA-256 phase. It remains read-only for the scan root and
uses an isolated `userData` directory outside that root.
