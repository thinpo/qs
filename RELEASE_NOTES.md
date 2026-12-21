q Studio is an Xcode-style IDE for kdb+/q, built for [pv](https://github.com/thinpo/pv2).

### Install
1. Download `q-studio-0.1.2.dmg`
2. Open it and drag **q Studio** into Applications
3. The build is ad-hoc signed, so the first launch needs right-click -> Open, or run:
   `xattr -dr com.apple.quarantine "/Applications/q Studio.app"`

Requires macOS 13 or later on Apple silicon.

### Classpath, not a sample project
The built-in sample project is gone. You now add folders of q scripts as classpath roots, the way a
Java project puts source roots on its classpath:
- **Add folder…** picks a folder; every `.q`, `.k`, `.md`, `.txt`, `.sql` and `.d` file under it
  appears in the navigator, nested by folder
- **Save** writes the buffer back to disk; unsaved files are marked in the tree and breadcrumb
- **×** removes a root; **+** makes a scratch script that lives only in the IDE

In the macOS app the picker and file access are native, so it works on real files anywhere on disk.

### Syntax help
- Hover any q primitive or query keyword for its signature, description and an example
- Autocomplete for ~190 primitives and keywords
- Signature help inside `[ ]`

### Code generation
The **Build** tab generates a query from a form: table, columns, group-by, aggregates, filters,
sort and limit, with a live q preview and **Insert into editor**. Column lists come from `meta` in
the connected pv process, so it offers the real columns of the table you picked. Templates cover
common shapes including graph, Datalog and streaming engine setups.

### Connect a pv process
```sh
PV_BRIDGE_PORT=7700 pv -q bridge/bridge.q
```
Then click **Connect pv** in the toolbar. Without a connection the IDE runs its built-in q subset.

SHA-256: `21bdffd6ee75c1d9328d0084f4a3ab20cfe60f7e09d4cebdc82e0dda75da74e2`
