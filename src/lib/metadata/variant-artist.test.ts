import { describe, expect, it } from "vitest";
import { variantArtist } from "./variant-artist";

describe("variantArtist", () => {
  it.each([
    ["Alex Maleev Variant", "Alex Maleev"],
    ["alex maleev variant", null], // lowercase isn't trusted as a name
    ["Alex Maleev Variant Cover", "Alex Maleev"],
    ["Cover B Alex Maleev Variant", "Alex Maleev"],
    ["Cover C 1:25 Peach Momoko Variant", "Peach Momoko"],
    ["1:50 Alex Ross Virgin Variant", "Alex Ross"],
    ["J. Scott Campbell Variant", "J. Scott Campbell"],
    ["Inhyuk Lee Connecting Variant", "Inhyuk Lee"],
    ["Skottie Young Variant (Marvel)", "Skottie Young"],
    ["Second Printing Variant Cover", null],
    ["1:25 Ratio Variant", null],
    ["Variant 2", null],
    ["Blank Sketch Variant", null],
    ["Main cover", null],
    ["Alex Maleev", null], // not labelled as a variant
    ["Midtown Comics Exclusive Variant", null],
    ["Stan Lee Anniversary Tribute Variant", null], // a descriptor mid-label isn't a name
    ["Mike Mayhew Studio Exclusive Variant", "Mike Mayhew"],
  ])("%s → %s", (label, expected) => {
    expect(variantArtist(label)).toBe(expected);
  });
});
