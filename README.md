# q Studio

An Xcode-style IDE for kdb+/q. Edit scripts, run them against a built-in q runtime, and inspect tables from a sample equity feed.

## Run

```bash
npm install
npm run dev
```

## Use

- **⌘R** runs the current file
- **⌘↩** runs the selection, or the current line
- The **q)** prompt evaluates expressions in the process
- Workspace inspector shows variables and tables

The process loads sample `trade` and `quote` tables. The runtime is a q subset implemented in the app, so the IDE works without a local kdb+ install.

## Scripts

```bash
npm test
npm run build
```
