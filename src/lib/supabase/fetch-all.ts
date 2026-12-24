const PAGE = 1000; // Supabase no devuelve más filas por consulta

type Page = PromiseLike<{ data: unknown; error: unknown }>;

/** Lee todas las filas, por páginas. `query` debe ordenar por una columna única. */
export async function fetchAll<T>(query: (from: number, to: number) => Page): Promise<T[]> {
  const rows: T[] = [];
  for (;;) {
    const { data, error } = await query(rows.length, rows.length + PAGE - 1);
    if (error) throw error;
    const page = (data ?? []) as T[];
    rows.push(...page);
    if (page.length < PAGE) return rows;
  }
}
