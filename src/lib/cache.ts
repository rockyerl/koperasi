import * as React from "react";

/**
 * Safe request-scoped memoization wrapper:
 * - In Next.js App Router (react-server environment), delegates to React.cache()
 *   so duplicate calls across Layout + Page + Services execute only once per HTTP request.
 * - In CLI / Vitest / Node scripts where React.cache is unavailable,
 *   executes the function directly without cross-test state pollution.
 */
export function requestCache<Args extends unknown[], Return>(
  fn: (...args: Args) => Return
): (...args: Args) => Return {
  const maybeCache = (
    React as unknown as {
      cache?: <F extends (...a: Args) => Return>(f: F) => F;
    }
  ).cache;
  if (typeof maybeCache === "function") {
    return maybeCache(fn);
  }
  return fn;
}
