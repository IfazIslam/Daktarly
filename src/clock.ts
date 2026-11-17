// The server's clock. A check in time is written by the server, while the timer on screen runs on this computer's
// clock. If this computer's clock is a little behind, the timer would sit at 00:00 until it caught up. So the
// difference is measured once (from the time the web server says in its reply) and used for every timer.

let offset = 0;

export const serverNow = (): number => Date.now() + offset;

export const syncClock = async (): Promise<void> => {
  try {
    const sent = Date.now();
    const base = import.meta.env.BASE_URL || "/";
    const res = await fetch(`${base}?t=${sent}`, { method: "HEAD", cache: "no-store" });
    const received = Date.now();
    const header = res.headers.get("date");
    const t = header ? Date.parse(header) : NaN;
    // The header counts whole seconds, so add half a second, and compare with the middle of the round trip.
    if (Number.isFinite(t)) offset = t + 500 - (sent + received) / 2;
  } catch {
    /* offline: keep the last offset */
  }
};

// A time written by the server can never be in the future. If it looks that way, this clock is behind: catch up.
export const elapsedSince = (since: number): number => {
  let now = serverNow();
  if (since > now) {
    offset += since - now;
    now = since;
  }
  return Math.max(0, Math.floor((now - since) / 1000));
};

void syncClock();
window.setInterval(() => void syncClock(), 10 * 60 * 1000);
