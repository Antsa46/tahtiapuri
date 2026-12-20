import { eveningContext, observationContext, type ObservationRequest, type SkySnapshot } from "@tahtiapuri/domain";
import type { SkyCalculator, StarCatalogPort } from "../ports/sky-calculator.js";
import { eveningFacts } from "./evening-facts.js";
export class SkyService {
  constructor(private readonly calculator: SkyCalculator, private readonly catalog: StarCatalogPort) {}
  calculate(request: ObservationRequest): SkySnapshot {
    return this.calculator.calculate(observationContext(request), this.catalog.get());
  }
  evening(snapshot: SkySnapshot): string | null {
    const evening = eveningContext(snapshot.context);
    const bodies = evening.atUtc === snapshot.context.atUtc ? snapshot : this.calculator.solarSystem(evening);
    return eveningFacts(evening, bodies);
  }
}
