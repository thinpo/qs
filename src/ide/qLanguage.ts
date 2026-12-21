import type { Monaco } from "@monaco-editor/react";

export function registerQLanguage(monaco: Monaco) {
  if (monaco.languages.getLanguages().some((lang: { id: string }) => lang.id === "q")) return;
  monaco.languages.register({ id: "q", extensions: [".q", ".k"] });
  monaco.languages.setMonarchTokensProvider("q", {
    keywords: ["select", "exec", "update", "delete", "from", "where", "by", "if", "do", "while"],
    builtins: [
      "til", "enlist", "count", "first", "last", "sum", "avg", "min", "max", "med",
      "reverse", "asc", "desc", "distinct", "where", "flip", "keys", "value", "cols",
      "meta", "tables", "type", "string", "floor", "ceiling", "abs", "neg", "sqrt",
      "sums", "deltas", "xbar", "wavg", "in", "within", "like", "show", "rand",
    ],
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
