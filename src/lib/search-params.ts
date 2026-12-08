/** The `searchParams` a page receives (a promise in this version of Next.js), and a way to read one value of it. */
export type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export const first = (value: string | string[] | undefined): string => (Array.isArray(value) ? value[0] ?? "" : value ?? "");
