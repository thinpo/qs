# q Studio

An Xcode-style IDE for kdb+/q, built for [pv](https://github.com/thinpo/pv2) — the self-contained
columnar analytics language and streaming engine.

q Studio runs in two modes:

- **Built-in runtime** — a q subset implemented in the app, so the IDE works with no install.
- **Live pv** — connects to a real `pv` process through a small HTTP bridge, so scripts run against
  the actual engine: its tables, primitives, streaming engines, Datalog and graph database.

## Run

```bash
npm install
npm run dev
```

## Use

q Studio does not ship a sample project. You add **classpath roots**: folders of q scripts the
navigator then shows and the editor opens, the way a Java project puts source roots on its
classpath.

- Click **Add folder…** in the navigator and choose a folder
- Every `.q`, `.k`, `.md`, `.txt`, `.sql` and `.d` file under it appears in the tree, nested by folder
- Edits are marked unsaved until you click **Save**, which writes the file back to disk
- **×** next to a root removes it from the classpath (the files stay on disk)
- **+** creates a scratch script that lives only in the IDE

In the macOS app the folder picker and file reads/writes go through a native bridge, so the IDE
works on real files anywhere on disk. In a browser it uses the File System Access API where the
browser has it, and falls back to read-only in-memory copies elsewhere.

- **⌘R** runs the current file
- **⌘↩** runs the selection, or the current line
- Every statement in a script reports its own result, not just the last one

## Syntax help and code generation

- **Hover** any q primitive or query keyword for its signature, a description and an example
- **Autocomplete** suggests primitives and keywords as you type
- **Signature help** shows the argument list when you type inside `[ ]`
- The **Build** tab generates a query from a form: pick a table, columns, group-by, aggregates,
  filters, and sort or limit, then **Insert into editor**. Column lists come from `meta` in the live
  process, so the form offers the real columns of the table you picked.

## Connecting pv

Start the bridge inside a `pv` process:

```bash
PV_BRIDGE_PORT=7700 pv -q bridge/bridge.q
```

Then click **Connect pv** in the toolbar. The IDE probes `/health`, and once connected the
subtitle reads "pv · live process".

The bridge serves `GET /health`, `GET /vars`, `POST /eval` and `POST /value` on loopback.
Assignments are staged through a file and loaded, because `pv` only keeps top-level assignments;
everything else is evaluated once, since calls like `createReactiveStateEngine` are not idempotent.
CORS echoes the caller's origin, since `pv` drops a literal `*` header value.

## pv engines

The inspector has tabs that drive pv directly:

| Tab | What it does |
| --- | --- |
| **Vars** | Every variable in the live process, with its type and value |
| **Graph** | `graphDegree`, `graphDijkstra`, `egoGraph`, `connectedComponents`, `triangleCount`, `graphBfs` over an edge table |
| **Datalog** | Rule templates (`dlRule`) and queries (`dlQuery`) over an EAV fact store, with optional joins to live tables |
| **Stream** | Reactive state engine and PIT as-of join samples, run in the live process |

Sample scripts live in the `pv/` folder of the project navigator: `pv/graph.q`, `pv/datalog.q`
and `pv/stream.q`.

## Scripts

```bash
npm test
npm run build
```

## macOS app

`npm run dmg` builds `q Studio.app` and a distributable `build/q-studio-<version>.dmg`.

The app is a small native AppKit shell around the same web UI. It serves the built bundle from a
loopback HTTP server and shows it in a `WKWebView`, so the page has a real `http://127.0.0.1` origin
and the pv bridge's CORS works as it does in a browser.

```bash
npm run dmg
open "build/q Studio.app"
```

The DMG is ad-hoc signed. A build you download on another Mac needs right-click → Open the first
time, or `xattr -dr com.apple.quarantine "/Applications/q Studio.app"`.

The window moves three ways: drag the macOS titlebar, drag any empty part of the app's own toolbar,
or double-click the toolbar background to zoom. The toolbar drag is handled by a small message
bridge in `desktop/Sources/main.swift`, because the page covers the whole content view and would
otherwise swallow presses that AppKit needs for window dragging.

The native shell lives in `desktop/`; `scripts/build-dmg.sh` compiles it, embeds `dist/` under
`Contents/Resources/web`, and packs the DMG with an Applications shortcut.
