import { expect, test } from "bun:test";
import { placeMatchesArea } from "@/lib/prospect-search.server";
import { MAX_RESULTS_PER_SEARCH } from "@/lib/prospects-shared";

const CENTER = { latitude: 48.8869, longitude: 2.4064 };

function place(formattedAddress: string, latitude?: number, longitude?: number) {
  return {
    id: "place-1",
    displayName: { text: "Test Entreprise" },
    formattedAddress,
    location:
      typeof latitude === "number" && typeof longitude === "number"
        ? { latitude, longitude }
        : undefined,
  };
}

test("a search keeps up to 50 companies", () => {
  expect(MAX_RESULTS_PER_SEARCH).toBe(50);
});

test("city search keeps places inside the radius and drops those outside it", () => {
  // ~0.4 km from the centre: kept.
  expect(placeMatchesArea(place("1 Rue Chevreul, 93500 Pantin", 48.89, 2.41), CENTER, 10)).toBe(true);
  // ~370 km away: dropped even though Google offered it.
  expect(
    placeMatchesArea(place("10 Rue de la Gare, 33000 Bordeaux", 44.8378, -0.5792), CENTER, 10),
  ).toBe(false);
  // No coordinates at all: kept, the postal code is the only clue.
  expect(placeMatchesArea(place("10 Rue de la Gare, 33000 Bordeaux"), CENTER, 10)).toBe(true);
});

test("department search keeps places by postal code, not by distance", () => {
  // A Bordeaux address stays in a Gironde search even if it is far from the centre.
  expect(
    placeMatchesArea(place("10 Rue de la Gare, 33000 Bordeaux", 44.8378, -0.5792), CENTER, 5, "33"),
  ).toBe(true);
  // A Pantin address is dropped from a Gironde search.
  expect(
    placeMatchesArea(place("1 Rue Chevreul, 93500 Pantin", 48.89, 2.41), CENTER, 5, "33"),
  ).toBe(false);
  // Corsican codes are read against the right department.
  expect(
    placeMatchesArea(place("1 Cours Napoléon, 20000 Ajaccio", 41.9192, 8.7386), CENTER, 5, "2A"),
  ).toBe(true);
  expect(
    placeMatchesArea(place("1 Boulevard Paoli, 20200 Bastia", 42.6976, 9.4509), CENTER, 5, "2A"),
  ).toBe(false);
});
