English | [简体中文](LICENSE-COMPATIBILITY-REPORT.zh-CN.md)

# Project license compatibility review

**Approved project license** MIT, `Copyright (c) 2026 kurikiwoods-coder`, approved December 5, 2026. The [root license](LICENSE) covers original project-owned code.

| Review scope | Findings and obligations |
| --- | --- |
| Reused source | Selected Shadcn Admin components, helper code and CSS retain the complete upstream MIT notice. See [source attribution](OPEN-SOURCE-ATTRIBUTION.md). |
| Browser JavaScript | The verified build notice inventory covers 43 packages. Preserve the generated and static notices with compiled builds, including applicable Apache-2.0 terms for `class-variance-authority` and the additional icon attribution in `lucide-react`. |
| Browser CSS | Tailwind CSS and tw-animate-css retain their upstream MIT notices. |
| Python API | The Windows and Linux locks specify the same 14 package versions. All verified Windows wheels carry license material. Preserve applicable notices and terms, including Apache-2.0 for `opentelemetry-api` and PSF-2.0 for `typing_extensions`, when distributing those package bytes. |
| Source references | Technical-Sales informed development patterns. StrictDoc was an isolated format verifier. The public application excludes their code, binaries and fixtures. |
| Separate binaries and tools | Browser, Node.js, pnpm, Python and native runtimes have their own terms. Review the contents and notices of any separate runtime or binary distribution before shipping it. |

The applicable licenses and attributions for this source scope are collected in [third-party notices](THIRD-PARTY-NOTICES.md). The [provenance exception](THIRD-PARTY-PROVENANCE-EXCEPTIONS.md) permits only the unresolved upstream Git mapping for `react-remove-scroll-bar@2.3.8`.
