import type { SkySelection } from "@tahtiapuri/validation/sky";
import { formatObservationTime } from "./observation-form.js";
import styles from "./SkyMapPanel.module.css";

type Props = {
  preview: SkySelection | "asking" | "failed" | null;
  disabled: boolean;
  ask: () => void;
  show: () => void;
  dismiss: () => void;
};

export function FollowUp({ preview, disabled, ask, show, dismiss }: Props) {
  const answer = preview && typeof preview !== "string" ? preview : null;
  return <section className={styles.followUp} aria-label="Kysy valitusta kohteesta">
    {preview === null ? <button type="button" disabled={disabled} onClick={ask}>Entä kahden tunnin päästä?</button>
      : <p className={styles.eyebrow}>Entä kahden tunnin päästä?</p>}
    {preview === "asking" && <button type="button" onClick={dismiss}>Peru kysymys</button>}
    {preview === "failed" && <p role="alert">Kohdetta ei voitu tarkistaa. Valitse kohde uudelleen.</p>}
    {answer && <div role="status" aria-label="Jatkokysymyksen vastaus" aria-atomic="true">
      <strong>{answer.object.name}</strong>
      <time dateTime={answer.context.atUtc}>{formatObservationTime(answer.context)}</time>
      <span>Korkeus {answer.object.horizontal.altitudeDeg.toFixed(1)}°
        {answer.object.horizontal.horizon === "below" && " · horisontin alapuolella"}</span>
    </div>}
    {answer && <button type="button" disabled={disabled} onClick={show}>Näytä kartalla</button>}
    {preview && preview !== "asking" && <button type="button" disabled={disabled} onClick={dismiss}>Sulje</button>}
  </section>;
}
