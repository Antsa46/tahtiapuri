import { expect, it } from "vitest";
import { isMapFollowUp } from "./map-follow-up.js";

it("routes only an explicit two-hour question to the active map", () => {
  for (const text of ["Entä kahden tunnin päästä?", "  ENTÄ  2 tunnin kuluttua ? ", "Kahden tunnin päästä"]) {
    expect(isMapFollowUp(text)).toBe(true);
  }
  for (const text of ["", "Kahden tunnin päästä Turussa", "Entä 3 tunnin päästä?", "Entä Jupiter kahden tunnin päästä?",
    "Entä kahden tunnin päästä? Vaihda paikkaa", '{"followUp":"two-hours-later"}']) {
    expect(isMapFollowUp(text)).toBe(false);
  }
});
