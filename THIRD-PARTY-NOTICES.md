English | [简体中文](THIRD-PARTY-NOTICES.zh-CN.md)

# Third-party notices

The root MIT license covers project-owned Workbench code. Selected Shadcn Admin source retains its upstream copyright and permission notice. Dependencies and tools distributed by their publishers retain their applicable license terms. See [project license](LICENSE) and [open-source attribution](OPEN-SOURCE-ATTRIBUTION.md).

## Community policy

The English and Simplified Chinese [code of conduct](CODE_OF_CONDUCT.md) adapts Contributor Covenant 2.1 under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The adaptation condenses the source, adjusts reporting and enforcement to this repository, and adds a Simplified Chinese translation. See the [pinned policy](https://github.com/EthicalSource/contributor_covenant/blob/8a3be1350b07f38b53bbc7073f765a48c4c53ce1/content/version/2/1/code_of_conduct.md) and [upstream license](https://github.com/EthicalSource/contributor_covenant/blob/8a3be1350b07f38b53bbc7073f765a48c4c53ce1/LICENSE.md).

## Browser bundle

The web build emits `apps/web/dist/licenses/bundled-dependencies.md` with the JavaScript bundle's package identities and available packaged license texts. It also copies these [five source notice files](apps/web/public/licenses/) byte for byte into `dist/licenses/`. Keep the entire `dist/licenses/` directory with a compiled web distribution.

| Source notice | Scope |
| --- | --- |
| `SHADCN-ADMIN-MIT.txt` | Directly reused Shadcn Admin source. |
| `RADIX-PRIMITIVES-MIT.txt` | Radix Primitives. Supplies the upstream notice for seven locked packages whose npm archives omitted individual license files. |
| `REACT-REMOVE-SCROLL-BAR-MIT.txt` | `react-remove-scroll-bar@2.3.8`. Supplies the upstream MIT notice for the npm artifact, which omitted a standalone license file. The [owner-approved provenance exception](THIRD-PARTY-PROVENANCE-EXCEPTIONS.md) records the unresolved exact Git revision. |
| `TAILWINDCSS-MIT.txt` | Tailwind CSS 4.2.2. Its CSS enters the production stylesheet. |
| `TW-ANIMATE-CSS-MIT.txt` | tw-animate-css 1.4.0. Its CSS enters the production stylesheet. |

| Bundled JavaScript license | Observed packages |
| --- | --- |
| MIT | Floating UI `core` 1.8.0, `dom` 1.8.0, `react-dom` 2.1.9, and `utils` 0.2.12. Radix Primitives package coordinates appear individually in the generated inventory. `aria-hidden` 1.2.6, `clsx` 2.1.1, `get-nonce` 1.0.1, `react` and `react-dom` 19.2.5, `react-remove-scroll-bar` 2.3.8, `react-remove-scroll` 2.7.2, `react-style-singleton` 2.2.3, `scheduler` 0.27.0, `tailwind-merge` 3.5.0, `use-callback-ref` 1.3.3, and `use-sidecar` 1.1.3. |
| Apache-2.0 | `class-variance-authority` 0.7.1. The generated notice includes the packaged license. |
| ISC and additional icon attribution | `lucide-react` 1.8.0. Retain the entire packaged notice, including its additional icon attribution, as emitted in the generated inventory. |
| 0BSD | `tslib` 2.9.1. |

## Python API

The public source checkout pins dependencies in `requirements-windows.lock` and `requirements-linux.lock`. Both lock the same 14 versions, with platform-specific wheel hashes where needed. All 14 installed Windows distributions provided a packaged license file. Preserve each installed distribution's license and applicable notices when redistributing installed dependencies.

| License | Direct dependencies | Transitive dependencies |
| --- | --- | --- |
| MIT | `fastapi` 0.165.1 | `annotated-doc` 0.0.7, `annotated-types` 0.8.0, `anyio` 4.16.0, `h11` 0.16.0, `pydantic` 2.14.4, `pydantic_core` 2.50.5, `typing-inspection` 0.4.5. |
| BSD-3-Clause | `uvicorn` 0.55.0 | `click` 8.5.1, `idna` 3.21, `starlette` 1.10.0. |
| Apache-2.0 | | `opentelemetry-api` 1.45.3. |
| PSF-2.0 | | `typing_extensions` 4.16.0. Preserve its complete bundled license history. |

The source checkout expects separately installed Python, Node.js, pnpm, and a system browser for optional browser tests. SQLite is used through Python's `sqlite3` module. The SQLite project dedicates its core source to the public domain. Distributor runtime packages and linked native libraries carry separate terms. A binary or offline bundle requires review of the actual runtime, linked/native libraries, and toolchain or browser bytes it includes. See [SQLite copyright](https://sqlite.org/copyright.html).

## Build and test tools

The web lock includes build and type tools such as TypeScript, Vite, the React plugin, and Tailwind's build integration. Browser tests declare `playwright-core` 1.65.2 under their own lock. These tools are installed separately when needed. Tailwind's generated CSS is covered in the browser bundle section. Technical-Sales and StrictDoc appear in the attribution record for their development roles.
