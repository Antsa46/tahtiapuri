import type { ObservationContext } from "@tahtiapuri/domain";
import type { ModelErrorCode } from "@tahtiapuri/validation/assistant";
import { useEffect, useState } from "react";
import { createEveningSession, type EveningView } from "./evening-session.js";
import styles from "./EveningOverview.module.css";

const attach = createEveningSession();
const messages: Record<ModelErrorCode, string> = {
  ENGINE_UNAVAILABLE: "Paikallinen malli ei ole käytettävissä. Voit silti tutkia karttaa.",
  MODEL_INVALID: "Paikallinen malli puuttuu tai sen tarkistus epäonnistui.",
  ENGINE_CRASHED: "Paikallinen malli ei saanut katsausta valmiiksi.",
  BUSY: "Paikallinen malli on varattu. Katsaus jäi tekemättä.",
  OUT_OF_MEMORY: "Muisti ei riittänyt katsauksen tekemiseen.",
  TIMEOUT: "Katsauksen aikaraja ylittyi.",
  INVALID_INPUT: "Katsauksen tietoja ei voitu varmistaa.",
  CANCELLED: "Katsaus peruttiin.",
};

export function EveningOverview({ context, name }: { context: ObservationContext; name: string }) {
  const [view, setView] = useState<EveningView | null>(null);
  useEffect(() => attach(context, window.tahtiapuri.assistant, setView), [context]);
  if (view?.source !== context) return null;
  const { evening } = view;
  return <section className={styles.card} aria-labelledby="evening-title" data-testid="evening-overview">
    <h3 id="evening-title">
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 20 20" fill="currentColor">
        <path d="M17.8 12.6A8.3 8.3 0 0 1 7.4 2.2a8.3 8.3 0 1 0 10.4 10.4Z" />
        <path d="M14 1.5 15 5l3.5 1L15 7l-1 3.5L13 7 9.5 6 13 5Z" />
      </svg>
      Illan katsaus
    </h3>
    <p className={styles.place}><bdi>{name}</bdi></p>
    {evening && <time dateTime={evening.atUtc} data-testid="evening-time">
      {evening.localTime.slice(0, 10).split("-").reverse().join(".")} klo {evening.localTime.slice(11)} · {evening.timeZone}
    </time>}
    <div role="status" aria-label="Katsauksen tila" aria-atomic="true" className={styles.content}>
      {view.state === "pending" && "Paikallinen malli valmistelee katsausta…"}
      {view.state === "cancelling" && "Perutaan katsausta…"}
      {view.state === "unconfirmed" && "Katsauksen perumista ei voitu varmistaa."}
      {view.state === "error" && messages[view.code]}
      {view.state === "completed" && <p className={styles.answer} data-testid="evening-answer">{view.text}</p>}
    </div>
    {view.state === "pending" && <button type="button" onClick={view.cancel}>Peru katsaus</button>}
    <p className={styles.weather}>Sääennustetta ei ole saatavilla.</p>
  </section>;
}
