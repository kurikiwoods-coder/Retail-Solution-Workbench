English | [简体中文](OPEN-SOURCE-ATTRIBUTION.zh-CN.md)

# Open-source attribution

The MIT license at the repository root covers original Workbench code, copyright (c) 2026 kurikiwoods-coder. Each reused component retains its existing copyright and license terms. See [project license](LICENSE) and [third-party notices](THIRD-PARTY-NOTICES.md).

## Shadcn Admin

Retail Solution Workbench includes selected MIT-licensed source from [Shadcn Admin](https://github.com/satnaing/shadcn-admin/tree/de00d9aecf83d50a2aba9770fdf25c4811b39281), copyright © 2024 Sat Naing. The [complete upstream notice](apps/web/public/licenses/SHADCN-ADMIN-MIT.txt) accompanies the source and is emitted with the web build.

| Source in `apps/web/` | Application use and changes |
| --- | --- |
| `src/components/ui/{button,dialog,label,sheet,table,tooltip}.tsx` | Copied primitives used in the interface and responsive navigation. |
| `src/components/ui/input.tsx` | Adapted to use Workbench's control border color. |
| `src/components/ui/sidebar.tsx` | Adapted for localized dialog labels and storage preferences. Removed unused separator and skeleton dependencies. |
| `src/hooks/use-mobile.tsx`, `src/lib/utils.ts` | Copied responsive behavior and class merging helper. |
| `src/styles/theme.css`, `src/styles/index.css` | Copied theme palette and adapted CSS entry point. |

## Reference and format verification

| Project and revision | Role |
| --- | --- |
| [Technical-Sales](https://github.com/ksannedhi/Technical-Sales/tree/fd1d688c68ca65796a244da5e792443e69ece13b), MIT, copyright © 2025 Kalyan Sannedhi | Workflow and extraction-pattern reference during feasibility review. The published application scope uses Workbench code and excludes Technical-Sales code, demo data, and dependencies. |
| [StrictDoc](https://github.com/strictdoc-project/strictdoc/tree/d848699563bd8b0ae19fbf7c14f645354045ad43), Apache-2.0 with NOTICE | Isolated format verification during development. Workbench implements its own one-way SDoc export. The public source scope excludes StrictDoc code, binaries, test renders, and third-party fixtures. |

See [third-party notices](THIRD-PARTY-NOTICES.md) for the application dependencies and notice locations.
