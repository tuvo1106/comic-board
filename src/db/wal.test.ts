import { describe, expect, it } from "vitest";
import { enableWal } from "./wal";

const busy = () => Object.assign(new Error("database is locked"), { code: "SQLITE_BUSY" });

function fakeDb(failures: (() => Error)[]) {
  let calls = 0;
  return {
    get calls() {
      return calls;
    },
    pragma() {
      calls++;
      const fail = failures.shift();
      if (fail) throw fail();
    },
  };
}

describe("enableWal", () => {
  it("retries SQLITE_BUSY until the switch succeeds", () => {
    const db = fakeDb([busy, busy]);
    enableWal(db, 5, 0);
    expect(db.calls).toBe(3);
  });

  it("rethrows any other error immediately", () => {
    const db = fakeDb([() => Object.assign(new Error("disk I/O"), { code: "SQLITE_IOERR" })]);
    expect(() => enableWal(db, 5, 0)).toThrow("disk I/O");
    expect(db.calls).toBe(1);
  });

  it("gives up after the last attempt", () => {
    const db = fakeDb([busy, busy, busy]);
    expect(() => enableWal(db, 3, 0)).toThrow("database is locked");
    expect(db.calls).toBe(3);
  });
});
