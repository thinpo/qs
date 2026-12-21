q Studio is an Xcode-style IDE for kdb+/q, built for [pv](https://github.com/thinpo/pv2).

### Install
1. Download `q-studio-0.1.1.dmg`
2. Open it and drag **q Studio** into Applications
3. The build is ad-hoc signed, so the first launch needs right-click -> Open, or run:
   `xattr -dr com.apple.quarantine "/Applications/q Studio.app"`

Requires macOS 13 or later on Apple silicon.

### Moving the window
- Drag the macOS titlebar
- Drag any empty part of the app's own toolbar
- Double-click that empty toolbar area to zoom

### Connect a pv process
```sh
PV_BRIDGE_PORT=7700 pv -q bridge/bridge.q
```
Then click **Connect pv** in the toolbar. Without a connection the IDE runs its built-in q subset on sample data.

### What is in this release
- Xcode-style workspace: project navigator, q editor with syntax highlighting, q) console, table results, inspector
- Live connection to a pv process, with every statement reporting its own result
- Graph, Datalog and Stream panels driving pv's graph engine, Datalog engine and streaming engines
- Built-in q runtime for working without a pv process
- Native macOS shell that serves the app over loopback so the pv bridge's CORS works

SHA-256: `a65823de835323bf7ce3787546c0dd961568778bef0bde67938d3fd6ac99e0da`
