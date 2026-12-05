interface PragmaRunner {
  pragma(source: string): unknown;
}

function sleepSync(ms: number) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

// SQLite can return SQLITE_BUSY for the switch to WAL without invoking the busy
// timeout while another connection is switching the same fresh file — e.g. the
// parallel workers of `next build`. See ENGINEERING_NOTES.md, "SQLITE_BUSY at build".
export function enableWal(db: PragmaRunner, attempts = 20, delayMs = 50): void {
  for (let attempt = 1; ; attempt++) {
    try {
      db.pragma("journal_mode = WAL");
      return;
    } catch (e) {
      if ((e as { code?: string }).code !== "SQLITE_BUSY" || attempt >= attempts) throw e;
      sleepSync(delayMs);
    }
  }
}
