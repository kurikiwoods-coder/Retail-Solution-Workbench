English | [简体中文](THIRD-PARTY-PROVENANCE-EXCEPTIONS.zh-CN.md)

# Third-party provenance exceptions

## `react-remove-scroll-bar@2.3.8`

**Decision** `OWNER_APPROVED_PROVENANCE_EXCEPTION`  
**Approval date** December 5, 2026  
**Scope** The missing independently verified mapping from this exact npm release to its upstream Git commit.

The project owner accepts the unresolved Git revision because the official artifact, exact version, lockfile integrity, MIT declaration, upstream notice and repository origin were independently reverified. The package enters the browser bundle through `@radix-ui/react-dialog@1.1.15` and `react-remove-scroll@2.7.2`.

| Check | Reviewed result |
| --- | --- |
| Published artifact | Official npm `react-remove-scroll-bar@2.3.8` tarball, 4,937 bytes. All 27 files matched the installed package. |
| Locked integrity | Calculated tarball SHA-512 SRI matched official npm metadata and `apps/web/pnpm-lock.yaml`. |
| License | npm metadata and the tarball's package manifest declare MIT. The retained notice was compared byte for byte with upstream. |
| Repository origin | The registry and package manifest identify the same upstream repository. |
| Exact upstream Git revision | `UNKNOWN`. The registry supplies `gitHead` value `b3b1287aad81def2e2ae707274b74531b61ddbaf`, which remains an unverified metadata claim. |

The approval covers only the revision mapping for version `2.3.8`. Artifact-integrity, attribution, license and security requirements continue to apply. Reassess the record if the package version, artifact or license evidence changes, or if a relevant security advisory is found.

[Official npm metadata](https://registry.npmjs.org/react-remove-scroll-bar/2.3.8) · [Upstream repository](https://github.com/theKashey/react-remove-scroll-bar) · [Retained MIT notice](apps/web/public/licenses/REACT-REMOVE-SCROLL-BAR-MIT.txt) · [Third-party notices](THIRD-PARTY-NOTICES.md)
