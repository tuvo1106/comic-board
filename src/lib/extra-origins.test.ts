import { afterEach, describe, expect, it, vi } from "vitest";
import { parseExtraOrigins } from "./extra-origins";

describe("parseExtraOrigins", () => {
  afterEach(() => vi.restoreAllMocks());

  it("returns nothing when unset or blank", () => {
    expect(parseExtraOrigins(undefined)).toEqual([]);
    expect(parseExtraOrigins("")).toEqual([]);
    expect(parseExtraOrigins(" , ")).toEqual([]);
  });

  it("normalizes trailing slashes and paths to the bare origin", () => {
    expect(parseExtraOrigins("http://192.168.1.50:3939/, http://box.local:3939/login")).toEqual([
      "http://192.168.1.50:3939",
      "http://box.local:3939",
    ]);
  });

  it("dedupes entries that normalize to the same origin", () => {
    expect(parseExtraOrigins("http://a:1,http://a:1/")).toEqual(["http://a:1"]);
  });

  it("skips malformed entries with a warning instead of throwing", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(parseExtraOrigins("192.168.1.50:3939,not a url,http://ok:1")).toEqual(["http://ok:1"]);
    expect(warn).toHaveBeenCalledTimes(2);
  });
});
