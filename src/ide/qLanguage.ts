import type { Monaco } from "@monaco-editor/react";
import type { editor, Position } from "monaco-editor";
import { KEYWORDS, PRIMS, completions, hoverFor } from "./prims";

const BUILTINS = PRIMS.map((p) => p.name).filter((n) => /^[A-Za-z]/.test(n));

export function registerQLanguage(monaco: Monaco) {
  if (!monaco.languages.getLanguages().some((lang: { id: string }) => lang.id === "q")) {
    monaco.languages.register({ id: "q", extensions: [".q", ".k"] });
    monaco.languages.setMonarchTokensProvider("q", {
      keywords: KEYWORDS,
      builtins: BUILTINS,
      tokenizer: {
        root: [
          [/\/.*$/, "comment"],
          [/`[A-Za-z0-9_.:]*/, "symbol"],
          [/"([^"\\]|\\.)*"/, "string"],
          [/\b\d+(\.\d+)?([eE][+-]?\d+)?[ijhfe]?\b/, "number"],
          [/\b0[NnWw]\b/, "number"],
          [
            /[A-Za-z.][A-Za-z0-9_.]*/,
            {
              cases: {
                "@keywords": "keyword",
                "@builtins": "predefined",
                "@default": "identifier",
              },
            },
          ],
          [/<=|>=|<>|[+\-*%&|<>=~,^#_$!?:@]/, "operator"],
          [/[{}()[\];]/, "delimiter"],
        ],
      },
    });
    monaco.languages.setLanguageConfiguration("q", {
      comments: { lineComment: "/" },
      brackets: [
        ["(", ")"],
        ["[", "]"],
        ["{", "}"],
      ],
      autoClosingPairs: [
        { open: "(", close: ")" },
        { open: "[", close: "]" },
        { open: "{", close: "}" },
        { open: '"', close: '"' },
      ],
      surroundingPairs: [
        { open: "(", close: ")" },
        { open: "[", close: "]" },
        { open: "{", close: "}" },
        { open: '"', close: '"' },
      ],
    });

    registerProviders(monaco);
  }

  monaco.editor.defineTheme("q-xcode", {
    base: "vs-dark",
    inherit: true,
    rules: [
      { token: "comment", foreground: "7F8C98", fontStyle: "italic" },
      { token: "keyword", foreground: "FF7AB2" },
      { token: "predefined", foreground: "67B7A4" },
      { token: "symbol", foreground: "6BDFFF" },
      { token: "string", foreground: "FF8170" },
      { token: "number", foreground: "D9C97C" },
      { token: "identifier", foreground: "DFDFE0" },
      { token: "operator", foreground: "DFDFE0" },
    ],
    colors: {
      "editor.background": "#1F1F1F",
      "editor.foreground": "#DFDFE0",
      "editorLineNumber.foreground": "#6E6E73",
      "editorLineNumber.activeForeground": "#DFDFE0",
      "editor.selectionBackground": "#3F638B",
      "editor.lineHighlightBackground": "#2A2A2A",
      "editorCursor.foreground": "#FFFFFF",
      "editorGutter.background": "#1F1F1F",
      "editorWidget.background": "#2C2C2E",
    },
  });
}

let providersInstalled = false;

function registerProviders(monaco: Monaco) {
  if (providersInstalled) return;
  providersInstalled = true;

  const items = completions().map((c) => ({
    label: c.label,
    kind: c.kind === "keyword" ? monaco.languages.CompletionItemKind.Keyword : monaco.languages.CompletionItemKind.Function,
    insertText: c.insert,
    detail: c.detail,
    documentation: hoverFor(c.label) ?? undefined,
    sortText: (c.kind === "keyword" ? "0" : "1") + c.label,
  }));

  monaco.languages.registerCompletionItemProvider("q", {
    triggerCharacters: ["`", " "],
    provideCompletionItems(model: editor.ITextModel, position: Position) {
      const word = model.getWordUntilPosition(position);
      const range = {
        startLineNumber: position.lineNumber,
        endLineNumber: position.lineNumber,
        startColumn: word.startColumn,
        endColumn: word.endColumn,
      };
      return { suggestions: items.map((item) => ({ ...item, range })) };
    },
  });

  monaco.languages.registerHoverProvider("q", {
    provideHover(model: editor.ITextModel, position: Position) {
      const word = model.getWordAtPosition(position);
      if (!word) return null;
      const markdown = hoverFor(word.word);
      if (!markdown) return null;
      return {
        range: new monaco.Range(position.lineNumber, word.startColumn, position.lineNumber, word.endColumn),
        contents: [{ value: markdown }],
      };
    },
  });

  monaco.languages.registerSignatureHelpProvider("q", {
    signatureHelpTriggerCharacters: ["[", ";"],
    provideSignatureHelp(model: editor.ITextModel, position: Position) {
      const line = model.getLineContent(position.lineNumber);
      const before = line.slice(0, position.column - 1);
      const open = before.lastIndexOf("[");
      if (open < 0) return null;
      const nameMatch = before.slice(0, open).match(/([A-Za-z.][A-Za-z0-9_.]*)\s*$/);
      if (!nameMatch) return null;
      const prim = PRIMS.find((p) => p.name === nameMatch[1]);
      if (!prim) return null;

      const args = before.slice(open + 1);
      let active = 0;
      let depth = 0;
      for (const ch of args) {
        if ("([{".includes(ch)) depth++;
        if (")]}".includes(ch)) depth--;
        if (ch === ";" && depth === 0) active++;
      }
      const parts = prim.signature.replace(/^[^[]*\[/, "").replace(/\]$/, "").split(";");
      return {
        value: {
          signatures: [
            {
              label: prim.signature,
              documentation: { value: hoverFor(prim.name) ?? prim.summary },
              parameters: parts.map((p) => ({ label: p })),
            },
          ],
          activeSignature: 0,
          activeParameter: Math.min(active, Math.max(0, parts.length - 1)),
        },
        dispose() {},
      };
    },
  });
}
