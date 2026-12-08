import type { Database, Writer } from "@/server/db/types";

/**
 * Rebuilds a value the way PostgreSQL's jsonb hands it back: the keys of every object come out shorter names first, then
 * alphabetical, not in the order the code wrote them. Arrays keep their order. (Properties set to `undefined` are dropped,
 * as JSON does.)
 */
export function inJsonbOrder<T>(value: T): T {
  if (Array.isArray(value)) return value.map(inJsonbOrder) as T;
  if (value && typeof value === "object") {
    const source = value as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    const keys = Object.keys(source).sort((a, b) => a.length - b.length || (a < b ? -1 : a > b ? 1 : 0));
    for (const key of keys) if (source[key] !== undefined) out[key] = inJsonbOrder(source[key]);
    return out as T;
  }
  return value;
}

function wrap<T extends object>(target: T): T {
  return new Proxy(target, {
    get(inner, name) {
      const member = Reflect.get(inner, name, inner);
      if (typeof member !== "function") return member;
      return (...args: unknown[]) => {
        if (name === "transaction") {
          const [fn] = args as [(tx: Writer) => Promise<unknown>];
          return member.call(inner, (tx: Writer) => fn(wrap(tx)));
        }
        const result = member.apply(inner, args);
        return result instanceof Promise ? result.then(inJsonbOrder) : result;
      };
    },
  });
}

/**
 * Wraps a database so everything read from it comes back in jsonb key order. The in-memory database keeps keys in the order
 * they were written, which hides any code that quietly depends on that order (comparing two records by their JSON text, say).
 * Wrapped, the same tests expose it without needing a PostgreSQL server.
 */
export function withJsonbKeyOrder(db: Database): Database {
  return wrap(db);
}
