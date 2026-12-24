export const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Keep edits made after the request started, including edits to submitted fields.
export function reconcile(sent, live, remote, rejected = []) {
  const next = { ...remote };
  for (const key of Object.keys(live)) {
    if (!same(sent[key], live[key]) || rejected.includes(key)) next[key] = live[key];
  }
  return next;
}
