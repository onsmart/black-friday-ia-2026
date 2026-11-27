// Supabase em memória, usado apenas nos testes. Implementa só o necessário.
type Row = Record<string, unknown>;

export function createFakeSupabase(seed: Record<string, Row[]> = {}) {
  const tables: Record<string, Row[]> = {};
  for (const [name, rows] of Object.entries(seed)) tables[name] = [...rows];
  const calls: Array<{ table: string; op: string }> = [];
  let nextId = 1000;

  function from(table: string) {
    tables[table] ??= [];
    let op: "select" | "insert" | "update" = "select";
    let payload: Row = {};
    let wantCount = false;
    let head = false;
    let afterSelect = false;
    const filters: Array<(row: Row) => boolean> = [];
    let range: [number, number] | null = null;
    let limit: number | null = null;
    const orders: Array<{ col: string; asc: boolean }> = [];

    const exec = () => {
      calls.push({ table, op });
      if (op === "insert") {
        const duplicate = tables[table].some(
          row =>
            payload.email !== undefined &&
            row.email === payload.email &&
            row.whatsapp === payload.whatsapp
        );
        if (duplicate) return { data: null, error: { code: "23505" } };
        tables[table].push({
          id: nextId++,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          ...payload,
        });
        return { data: null, error: null };
      }
      let rows = tables[table].filter(row => filters.every(f => f(row)));
      if (op === "update") {
        for (const row of rows) Object.assign(row, payload);
        return { data: afterSelect ? rows : null, error: null };
      }
      for (const { col, asc } of [...orders].reverse()) {
        rows = [...rows].sort((a, b) =>
          String(a[col]) < String(b[col]) ? (asc ? -1 : 1) : String(a[col]) > String(b[col]) ? (asc ? 1 : -1) : 0
        );
      }
      const count = rows.length;
      if (range) rows = rows.slice(range[0], range[1] + 1);
      if (limit !== null) rows = rows.slice(0, limit);
      return { data: head ? null : rows, count: wantCount ? count : null, error: null };
    };

    const builder: Record<string, unknown> = {
      select(_cols?: string, opts?: { count?: string; head?: boolean }) {
        if (op === "update") afterSelect = true;
        wantCount = opts?.count === "exact";
        head = Boolean(opts?.head);
        return builder;
      },
      insert(row: Row) {
        op = "insert";
        payload = row;
        return builder;
      },
      update(row: Row) {
        op = "update";
        payload = row;
        return builder;
      },
      eq(col: string, value: unknown) {
        filters.push(row => row[col] === value);
        return builder;
      },
      gte(col: string, value: string) {
        filters.push(row => String(row[col]) >= value);
        return builder;
      },
      lt(col: string, value: string) {
        filters.push(row => String(row[col]) < value);
        return builder;
      },
      or(expr: string) {
        const terms = expr.split(",").map(part => {
          const [col, , ...rest] = part.split(".");
          return { col, needle: rest.join(".").replace(/^"?\*|\*"?$/g, "").toLowerCase() };
        });
        filters.push(row =>
          terms.some(t => String(row[t.col] ?? "").toLowerCase().includes(t.needle))
        );
        return builder;
      },
      order(col: string, opts?: { ascending?: boolean }) {
        orders.push({ col, asc: opts?.ascending !== false });
        return builder;
      },
      range(from: number, to: number) {
        range = [from, to];
        return builder;
      },
      limit(n: number) {
        limit = n;
        return builder;
      },
      then(resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) {
        return Promise.resolve(exec()).then(resolve, reject);
      },
    };
    return builder;
  }

  return { client: { from } as never, tables, calls };
}
