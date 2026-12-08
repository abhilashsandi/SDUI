/** Calls at most once per interval, so an outage does not flood the logs. */
export function throttled<A extends unknown[]>(
  call: (...args: A) => void,
  intervalMs = 5000,
  now: () => number = Date.now,
): (...args: A) => void {
  let next = 0;
  return (...args) => {
    const time = now();
    if (time < next) return;
    next = time + intervalMs;
    call(...args);
  };
}
