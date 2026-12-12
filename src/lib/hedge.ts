/**
 * Runs attempts in order and resolves with the first success.
 * The next attempt starts when the current one fails, or after `hedgeMs` if it is still running
 * (Gemini latency spikes per model under load). Everything is aborted once one succeeds or `deadlineMs` passes.
 */
export function firstSuccess<T>(
  attempts: { name: string; run: (signal: AbortSignal) => Promise<T> }[],
  hedgeMs: number,
  deadlineMs: number,
  onError: (name: string, err: unknown) => void = () => {},
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const controllers: AbortController[] = [];
    let next = 0;
    let pending = 0;
    let done = false;
    let lastError: unknown = new Error("No attempts configured");
    let hedgeTimer: ReturnType<typeof setTimeout> | undefined;

    const finish = (err: unknown, value?: T) => {
      if (done) return;
      done = true;
      clearTimeout(deadline);
      clearTimeout(hedgeTimer);
      controllers.forEach((c) => c.abort());
      if (err) reject(err);
      else resolve(value as T);
    };
    const deadline = setTimeout(() => finish(new Error("Request aborted: deadline reached")), deadlineMs);

    const launch = () => {
      if (done || next >= attempts.length) return;
      const { name, run } = attempts[next++];
      const controller = new AbortController();
      controllers.push(controller);
      pending++;
      clearTimeout(hedgeTimer);
      hedgeTimer = setTimeout(launch, hedgeMs);
      run(controller.signal).then(
        (value) => finish(null, value),
        (err) => {
          pending--;
          if (done) return;
          lastError = err;
          onError(name, err);
          if (next < attempts.length) launch();
          else if (pending === 0) finish(lastError);
        },
      );
    };

    if (!attempts.length) finish(lastError);
    else launch();
  });
}
