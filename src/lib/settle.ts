// Waiting for the photo reads without letting a stalled one hold up the person.

/** Once one model has answered, how long the other one gets. */
const SECOND_READ_MS = 3000;
const NO_ANSWER_MS = 25_000;
export const RETRY_READ_MS = 6000;

export const within = <T,>(p: Promise<T>, ms: number): Promise<T> =>
  new Promise((ok, fail) => {
    const id = setTimeout(() => fail(new Error("timeout")), ms);
    p.then(ok, fail).finally(() => clearTimeout(id));
  });

/** Wait for every read, but not for a stalled one: the first good answer gives the rest `grace` ms more. */
export async function settleFast<T>(reads: Promise<T>[], grace = SECOND_READ_MS, limit = NO_ANSWER_MS): Promise<PromiseSettledResult<T>[]> {
  let stop = () => {};
  const enough = new Promise<void>((r) => { stop = r; });
  let timer = setTimeout(stop, limit);
  let first = true;
  const out: PromiseSettledResult<T>[] = reads.map(() => ({ status: "rejected", reason: new Error("timeout") }));
  const all = Promise.all(reads.map((read, i) => read.then(
    (value) => {
      out[i] = { status: "fulfilled", value };
      if (first) { first = false; clearTimeout(timer); timer = setTimeout(stop, grace); }
    },
    (reason) => { out[i] = { status: "rejected", reason }; },
  )));
  await Promise.race([all, enough]);
  clearTimeout(timer);
  return [...out];
}
