export type Query = Record<string, string | string[] | undefined>;

export function readQuery(params: Query) {
  const value = (key: string) => typeof params[key] === "string" ? params[key].trim() : "";
  const size = Number(value("size"));
  const page = Number(value("page"));
  return {
    q: value("q").slice(0, 200),
    year: value("year").slice(0, 4),
    type: value("type").slice(0, 50),
    size: [10, 20, 50].includes(size) ? size : 10,
    page: Number.isSafeInteger(page) && page > 0 ? page : 1,
  };
}

export function suffix({ q, year, type, size, page }: ReturnType<typeof readQuery>) {
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (year) params.set("year", year);
  if (type) params.set("type", type);
  if (size !== 10) params.set("size", String(size));
  if (page > 1) params.set("page", String(page));
  return params.size ? "?" + params.toString() : "";
}
