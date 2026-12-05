# M01 Windows browser acceptance

[简体中文](README.zh-CN.md)

Run the suite after installing the pinned backend environment and building the frontend. From the repository root in PowerShell:

```powershell
npm --prefix tests/browser ci --ignore-scripts
npm --prefix tests/browser run m01 -- <full-python-exe> <full-edge-exe> <evidence-directory>
```

Replace the placeholders with the paths of the installed Python environment, installed Edge browser, and a dedicated evidence directory. The runner starts two separate FastAPI processes in sequence on loopback, reusing one temporary instance directory. It creates two synthetic projects through the UI, then compares the exact persisted names after restart in a fresh browser session. It verifies navigation, keyboard focus and dismissal, project selection, theme and localized content after reload. Screenshots are saved to the specified evidence directory.

The runner blocks unexpected origins and WebSockets initiated by its two browser contexts. It checks responses and page errors throughout the exercised flows. This coverage is limited to page requests in those flows. Operating system, browser background traffic and server-side requests are outside the interception boundary. No browser download is needed.

## M02 acceptance

Use the same installed runtime and built frontend. Each command starts two FastAPI processes in sequence, creates a temporary database, and removes it after the run.

~~~powershell
npm --prefix tests/browser run m02:api -- <full-python-exe> <evidence-directory>
npm --prefix tests/browser run m02 -- <full-python-exe> <full-edge-exe> <evidence-directory>
~~~

The HTTP suite verifies lifecycle mutations, same-project visibility, rejected cross-project stakeholder reads and writes, revision conflicts, archive retention, and exact data after restart. The browser suite creates two customers and two projects with distinct scope and stakeholders, checks isolated project detail views, and verifies archive visibility after a browser and server restart. It also records screenshots and SHA-256 hashes for representative English and Simplified Chinese views. Run the M01 suite with a separate evidence directory to check regressions.

## M03 acceptance

~~~powershell
npm --prefix tests/browser run m03:api -- <full-python-exe> <evidence-directory>
npm --prefix tests/browser run m03 -- <full-python-exe> <full-edge-exe> <evidence-directory>
~~~

The HTTP suite verifies immutable source revisions, stable evidence locators, scoped reads and writes, scoring with Unknown and N/A, and immutable assessment snapshots after changing rubric weights. The browser suite creates discovery and maturity records on loopback, checks project separation and restart persistence, and captures the source and maturity pages.

## M05 acceptance

~~~powershell
npm --prefix tests/browser run m05:api -- <full-python-exe> <evidence-directory>
npm --prefix tests/browser run m05 -- <full-python-exe> <full-edge-exe> <evidence-directory>
~~~

The HTTP suite runs synthetic Fixture A end to end. The browser suite creates a value scenario and a revised calculation, views historical results, approves a report, and compares each browser download against its recorded byte count and SHA-256. It also verifies stale draft status and Simplified Chinese labels. Both suites use temporary loopback instances. The browser suite records screenshots and rejects off-origin page requests and WebSockets.
