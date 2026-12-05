# Contributing

Use the pinned Windows setup in [Installation](docs/INSTALLATION.md). Develop with synthetic data and disposable database directories. Keep the product workflow, project scoping, revision records and upstream notices intact. Include verification steps and migration or compatibility notes with proposed changes.

~~~powershell
$python = './.runtime/python/python.exe'
& $python -B -m unittest discover -s tests -v
$pnpm = (Resolve-Path './.runtime/pnpm-12.23.0/package/pnpm.exe').Path
Push-Location apps/web
try {
  & $pnpm run typecheck
  & $pnpm run build
} finally {
  Pop-Location
}
~~~

Use a new directory for test output. The Fixture A HTTP runner in `tests/browser/m05-api.mjs` covers maturity, Fit-Gap, financial calculation and report export. The Fixture B runner covers the solution workflow including process diagrams, approval, downloads and recovery:

~~~powershell
& $python -B tests/test_m08_solutions.py --work ./scratch/fixture-b --evidence ./scratch/fixture-b-evidence
~~~

See [browser test instructions](tests/browser/README.md) for the separate Playwright Core lock and installed Edge browser. Build the frontend before running the browser regression against the application on loopback.

For a schema change, add the next numbered migration and verify clean initialization, upgrade, foreign keys, integrity and backup and restore. Use a disposable data directory when testing a new migration.
