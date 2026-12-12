import type { Next, Middleware, Context } from "./api.types.ts";

export function compose(middleware: Middleware[]) {
  return function (ctx: Context, next?: Next) {
    let lastIndex = -1;
    async function dispatch(i: number): Promise<unknown> {
      if (i <= lastIndex) throw new Error("next() called multiple times");
      lastIndex = i;
      let fn = middleware[i];
      if (i === middleware.length) fn = next;
      if (!fn) return;
      return await fn(ctx, () => dispatch(i + 1));
    }
    return dispatch(0);
  };
}
