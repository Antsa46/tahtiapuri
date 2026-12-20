import type { ObservationContext, SkySnapshot, SolarBodyId, StarCatalog } from "@tahtiapuri/domain";
export const solarNames: Record<SolarBodyId, string> = {
  Sun: "Aurinko", Moon: "Kuu", Mercury: "Merkurius", Venus: "Venus", Mars: "Mars",
  Jupiter: "Jupiter", Saturn: "Saturnus", Uranus: "Uranus", Neptune: "Neptunus",
};
export type SolarSystem = Pick<SkySnapshot, "objects" | "moon">;
export interface SkyCalculator {
  calculate(context: ObservationContext, catalog: StarCatalog): SkySnapshot;
  solarSystem(context: ObservationContext): SolarSystem;
}
export interface StarCatalogPort { get(): StarCatalog; }
