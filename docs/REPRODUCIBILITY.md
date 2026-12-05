English | [简体中文](REPRODUCIBILITY.zh-CN.md)

# Reproducibility verification

The original public candidate verification used Windows 11 x64 and an independent source copy with no pre-existing application database. The runtime-only setup validated all five prescribed archive hashes. Python installed 14 locked wheel versions and verified package consistency. pnpm used a frozen lock with 88 cached packages. The browser test install used the separate Playwright Core 1.65.2 lock. TypeScript and the Vite production build passed. A fresh final-readiness installation revalidated the same approved application source and pinned runtime.

The regular startup command initialized a new SQLite database and served the API and production UI on a single loopback listener. Fixture A exercised maturity, requirements, Fit-Gap, TCO/ROI, approval and report downloads. Fixture B exercised process design, proposal generation and DOCX, HTML and SVG exports with identical approved output bytes following restart and restoration. A separate CLI restore verified the generated sidecar, integrity and foreign keys.

All 106 selected backend tests passed in each Windows run. The runner excluded one combined DOCX validation test. Six historical-archive tests passed in the earlier internal Windows run and require the private archive. The original public candidate passed 70 checks across 11 Edge suites. The final-readiness run passed 69 checks across 10 existing Edge suites. Both runs blocked off-origin page requests. See [the synthetic screenshot inventory](SCREENSHOT-INVENTORY.md).

Initial Python artifact acquisition used the official Python package index. Installation used local locked artifacts and the runtime setup script. The public snapshot is source-only.

The local release review provides the current source manifest and SHA-256 seal alongside the staging directory. The manifest records file paths, sizes and SHA-256 digests. The source tree contains the application, tests, documentation, dependencies' lockfiles and synthetic examples needed for the Windows installation.
