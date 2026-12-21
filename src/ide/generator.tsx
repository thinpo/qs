import { useEffect, useMemo, useState } from "react";
import {
  AGG_LABEL,
  SAMPLE_COLUMNS,
  describeQuery,
  emptyForm,
  generateQuery,
  parseMeta,
  type Agg,
  type AggKind,
  type ColumnInfo,
  type QueryForm,
} from "./generate";
import { SNIPPETS } from "./prims";

type Props = {
  tables: string[];
  /** Reads the columns of a live table, or null when offline. */
  loadColumns: (table: string) => Promise<ColumnInfo[]>;
  /** Inserts generated source into the active editor. */
  onInsert: (code: string) => void;
};

let nextId = 1;

export function GeneratorPanel({ tables, loadColumns, onInsert }: Props) {
  const [form, setForm] = useState<QueryForm>(() => emptyForm(tables[0] ?? "trade"));
  const [columns, setColumns] = useState<ColumnInfo[]>([]);
  const [snippet, setSnippet] = useState(SNIPPETS[0].id);
  const [error, setError] = useState<string | null>(null);

  const tableNames = tables.length ? tables : Object.keys(SAMPLE_COLUMNS);

  useEffect(() => {
    let live = true;
    const table = form.table || tableNames[0];
    if (!table) return;
    loadColumns(table)
      .then((cols) => {
        if (live) {
          setColumns(cols.length ? cols : SAMPLE_COLUMNS[table] ?? []);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (!live) return;
        setColumns(SAMPLE_COLUMNS[table] ?? []);
        setError(err instanceof Error ? err.message : String(err));
      });
    return () => {
      live = false;
    };
  }, [form.table, loadColumns, tableNames]);

  const code = useMemo(() => generateQuery(form), [form]);
  const summary = describeQuery(form);

  function set<K extends keyof QueryForm>(key: K, value: QueryForm[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  function toggleColumn(name: string) {
    setForm((f) => ({
      ...f,
      columns: f.columns.includes(name) ? f.columns.filter((c) => c !== name) : [...f.columns, name],
    }));
  }

  function toggleGroup(name: string) {
    setForm((f) => ({
      ...f,
      groupBy: f.groupBy.includes(name) ? f.groupBy.filter((c) => c !== name) : [...f.groupBy, name],
    }));
  }

  function addAgg() {
    setForm((f) => ({
      ...f,
      aggs: [
        ...f.aggs,
        { id: "a" + nextId++, kind: "sum", column: columns[0]?.name ?? "price", weight: "size", alias: "" },
      ],
    }));
  }

  function updateAgg(id: string, patch: Partial<Agg>) {
    setForm((f) => ({ ...f, aggs: f.aggs.map((a) => (a.id === id ? { ...a, ...patch } : a)) }));
  }

  function addWhere() {
    setForm((f) => ({
      ...f,
      where: [...f.where, { column: columns[0]?.name ?? "sym", op: "=", value: "" }],
    }));
  }

  return (
    <div className="panel">
      <div className="panel-row">
        <label htmlFor="gen-table">Table</label>
        <select id="gen-table" value={form.table} onChange={(e) => set("table", e.target.value)}>
          {tableNames.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
      </div>

      <div className="gen-section">
        <div className="gen-head">Columns</div>
        <div className="chips">
          {columns.map((c) => (
            <button
              key={c.name}
              className={form.columns.includes(c.name) ? "chip on" : "chip"}
              onClick={() => toggleColumn(c.name)}
              title={c.type}
            >
              {c.name}
            </button>
          ))}
          {columns.length === 0 && <span className="muted">no columns</span>}
        </div>
      </div>

      <div className="gen-section">
        <div className="gen-head">
          Group by
          <span className="muted">click to group</span>
        </div>
        <div className="chips">
          {columns.map((c) => (
            <button
              key={c.name}
              className={form.groupBy.includes(c.name) ? "chip on group" : "chip"}
              onClick={() => toggleGroup(c.name)}
            >
              {c.name}
            </button>
          ))}
        </div>
      </div>

      <div className="gen-section">
        <div className="gen-head">
          Aggregates
          <button className="mini" onClick={addAgg}>
            add
          </button>
        </div>
        {form.aggs.map((agg) => (
          <div key={agg.id} className="agg-row">
            <select value={agg.kind} onChange={(e) => updateAgg(agg.id, { kind: e.target.value as AggKind })}>
              {(Object.keys(AGG_LABEL) as AggKind[]).map((k) => (
                <option key={k} value={k}>
                  {AGG_LABEL[k]}
                </option>
              ))}
            </select>
            <select value={agg.column} onChange={(e) => updateAgg(agg.id, { column: e.target.value })}>
              {columns.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
            {agg.kind === "wavg" && (
              <select value={agg.weight} onChange={(e) => updateAgg(agg.id, { weight: e.target.value })}>
                {columns.map((c) => (
                  <option key={c.name} value={c.name}>
                    by {c.name}
                  </option>
                ))}
              </select>
            )}
            <input
              className="agg-alias"
              value={agg.alias}
              placeholder="name"
              onChange={(e) => updateAgg(agg.id, { alias: e.target.value })}
            />
            <button
              className="mini"
              onClick={() => setForm((f) => ({ ...f, aggs: f.aggs.filter((a) => a.id !== agg.id) }))}
              title="Remove"
            >
              x
            </button>
          </div>
        ))}
        {form.aggs.length === 0 && <span className="muted">none</span>}
      </div>

      <div className="gen-section">
        <div className="gen-head">
          Where
          <button className="mini" onClick={addWhere}>
            add
          </button>
        </div>
        {form.where.map((w, i) => (
          <div key={i} className="agg-row">
            <select value={w.column} onChange={(e) => {
              const next = [...form.where];
              next[i] = { ...w, column: e.target.value };
              set("where", next);
            }}>
              {columns.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
            <select value={w.op} onChange={(e) => {
              const next = [...form.where];
              next[i] = { ...w, op: e.target.value };
              set("where", next);
            }}>
              {["=", "<>", ">", "<", ">=", "<="].map((op) => (
                <option key={op} value={op}>
                  {op}
                </option>
              ))}
            </select>
            <input
              value={w.value}
              placeholder="value"
              onChange={(e) => {
                const next = [...form.where];
                next[i] = { ...w, value: e.target.value };
                set("where", next);
              }}
            />
            <button className="mini" onClick={() => set("where", form.where.filter((_, j) => j !== i))}>
              x
            </button>
          </div>
        ))}
        {form.where.length === 0 && <span className="muted">none</span>}
      </div>

      <div className="gen-section">
        <div className="gen-head">Order and limit</div>
        <div className="agg-row">
          <select
            value={form.sort?.column ?? ""}
            onChange={(e) => set("sort", e.target.value ? { column: e.target.value, dir: form.sort?.dir ?? "asc" } : null)}
          >
            <option value="">no sort</option>
            {columns.map((c) => (
              <option key={c.name} value={c.name}>
                by {c.name}
              </option>
            ))}
          </select>
          <select
            value={form.sort?.dir ?? "asc"}
            onChange={(e) =>
              set("sort", { column: form.sort?.column ?? columns[0]?.name ?? "", dir: e.target.value as "asc" | "desc" })
            }
            disabled={!form.sort}
          >
            <option value="asc">up</option>
            <option value="desc">down</option>
          </select>
          <input
            className="agg-alias"
            type="number"
            min={0}
            value={form.limit ?? ""}
            placeholder="rows"
            onChange={(e) => set("limit", e.target.value ? Number(e.target.value) : null)}
          />
        </div>
      </div>

      <div className="gen-summary">{summary}</div>
      {error && <div className="panel-err">Live columns unavailable: {error}</div>}
      <pre className="panel-out small">{code}</pre>
      <div className="gen-actions">
        <button className="panel-run" onClick={() => onInsert(code)}>
          Insert into editor
        </button>
        <button className="ghost" onClick={() => setForm(emptyForm(form.table))}>
          Clear
        </button>
      </div>

      <div className="gen-section">
        <div className="gen-head">Templates</div>
        <select value={snippet} onChange={(e) => setSnippet(e.target.value)}>
          {SNIPPETS.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>
        <div className="muted gen-desc">{SNIPPETS.find((s) => s.id === snippet)?.description}</div>
        <button
          className="panel-run"
          onClick={() => onInsert(SNIPPETS.find((s) => s.id === snippet)?.code ?? "")}
        >
          Insert template
        </button>
      </div>
    </div>
  );
}

export { parseMeta };
