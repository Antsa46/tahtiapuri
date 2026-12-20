import type { ExampleWeatherView, WeatherChoice } from "@tahtiapuri/validation/observing";
import styles from "./ExampleWeather.module.css";

type Props = {
  view: ExampleWeatherView;
  placeName: string | null;
  pending: boolean;
  locked: boolean;
  onAction: (action: WeatherChoice["action"]) => Promise<boolean>;
};

const messages: Record<ExampleWeatherView["status"], string> = {
  cached: "Ennuste välimuistista.",
  updated: "Esimerkkisää päivitetty.",
  missing: "Ennustetta ei ole.",
  invalid: "Esimerkkisään tiedot olivat virheellisiä.",
  timeout: "Esimerkkisään päivitys aikakatkaistiin.",
  unavailable: "Esimerkkisää ei ole saatavilla.",
};

function utc(instant: string) {
  return <time dateTime={instant}>{instant.slice(0, 10).split("-").reverse().join(".")} klo {instant.slice(11, 19)} UTC</time>;
}

function fetchAge(ageMs: number) {
  const minutes = Math.floor(ageMs / 60_000);
  if (!minutes) return "alle 1 min";
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

export function ExampleWeather({ view, placeName, pending, locked, onAction }: Props) {
  const forecast = !pending && !locked && placeName ? view.forecast : null;
  const failed = view.status === "invalid" || view.status === "timeout" || view.status === "unavailable";
  return <section className={styles.weather} data-testid="example-weather" aria-labelledby="example-weather-title">
    <div className={styles.heading}>
      <h3 id="example-weather-title">Esimerkkisää</h3>
      <span>Synteettinen testiaineisto · ei verkkoyhteyttä</span>
    </div>
    {view.mode === "unknown" ? <p role="alert">Tallennettua hakutapaa ei voitu varmistaa. Tarkista asetus uudelleenkäynnistyksen jälkeen.</p>
    : <div className={styles.controls}>
      <label>
        <input type="checkbox" checked={view.mode === "automatic"} disabled={pending || locked}
          onChange={event => { void onAction(event.target.checked ? "automatic" : "manual"); }} />
        Päivitä esimerkkisää käynnistettäessä
      </label>
      <button type="button" disabled={pending || locked || !placeName}
        onClick={() => { void onAction("refresh"); }}>Päivitä esimerkkisää</button>
    </div>}
    <div role="status" aria-label="Esimerkkisään tila" aria-atomic="true">
      {pending ? "Odotetaan vahvistusta…" : locked ? "Lataa paikat uudelleen." : <>
        {placeName && <bdi>{placeName} · </bdi>}
        {messages[view.status]}
        {!placeName && " Valitse havaintopaikka ennen päivitystä."}
        {failed && (forecast ? " Näytetään viimeisin tallennettu ennuste." : " Ennustetta ei ole.")}
        {forecast?.expired && <strong className={styles.expired}> Ennuste on vanhentunut.</strong>}
      </>}
    </div>
    {forecast && <dl className={styles.details}>
      <div><dt>Pilvisyys</dt><dd>{forecast.cloudPercent === null ? "Ei tietoa" : `${forecast.cloudPercent.toLocaleString("fi-FI")} %`}</dd></div>
      <div><dt>Ennustehetki</dt><dd>{utc(forecast.atUtc)}</dd></div>
      <div><dt>Ennustejakso</dt><dd>{utc(forecast.fromUtc)} – {utc(forecast.throughUtc)}</dd></div>
      <div><dt>Ennuste laadittu</dt><dd>{utc(forecast.issuedAtUtc)}</dd></div>
      <div><dt>Noudettu</dt><dd>{utc(forecast.fetchedAtUtc)}</dd></div>
      <div><dt>Noudosta kulunut aika</dt><dd>{fetchAge(forecast.ageMs)}</dd></div>
    </dl>}
  </section>;
}
