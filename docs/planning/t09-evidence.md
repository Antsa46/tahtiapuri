# T09-S1 / #30 – mitä aiemmat kokeet osoittavat

**Päätösehdotus** on säilyttää #10:n hyväksytty mallipainojen tiedostoehto,
pitää kaksi muuta ehtoa avoinna ja kohdentaa seuraava verkoton koe
käynnistykseen. Tämä on olemassa olevan aineiston katselmus. Uusia
koeajoja ei tehty.

Vertailun lähtökohta on `21ea1ef` ja sen päälle tehty julkaisematon työ.
Koonti, työpuu ja yksittäinen yritys erotetaan toisistaan. Alla olevat
numerot 148–188 ovat paikallisten koesarjojen viitteitä. Ne eivät ole
GitHub-tehtäviä. Julkinen lähde on #10:n hyväksymisehdot ja raporttihistoria.
Tarkat lähtötiedot, tarkisteet ja ajokohtaiset todisteet pysyvät paikallisina.

## Näyttö pääehdoittain

| Ehto | Versio ja ympäristö | Havainto | Käyttö ja raja |
| --- | --- | --- | --- |
| Tiedostot | #10:n hyväksytyt eristetyn CPU:n ja CUDA:n painokokeet | Hyväksyttyjen painojen luku onnistui. Kaksi rajattua ulkopuolista tiedosto-operaatiota estyi. | **Käyttökelpoinen** alkuperäiseen ehtoon. Muuttunut luku- tai oikeuspolku tarkistetaan erikseen. Muiden roolien tiedostorajat kuuluvat edelleen yhteiskokeeseen. |
| Verkko | 148, verkoton CPU-pilotti Windows-vieraassa | Paketoitu Electron ja backend käynnistyivät. Kiinteä aloittaja käynnisti pyynnön Electronista natiiville käynnistimelle. Luvan poisto ja pakotettu katkaisu havaittiin. | **Rajallinen.** Ei normaalia ikkunasulkua, käyttöliittymän sääpainiketta, backendin sääpyyntöä tai ulkoista vastausta. |
| Verkko ja sulku | 150, erillinen verkoton sovelluskoe | Synteettisen vastauksen sulku ja valvojan menetys testattiin viiden roolin odottaessa. | **Rajallinen.** Vieraan näyttö ei ratkaise isännän palautumista eikä aiempaa selittämätöntä keskeytystä. |
| Minimipaketti | #10:n aiempi Windows-työpöytäpaketti | Eristetty CPU ja CUDA, peruutus ja seuraava vastaus sekä erikseen avatun stdio-MCP:n sulku on osoitettu rajatuissa ajoissa. | **Rajallinen.** Säilytä tulokset versiollaan. Soveltuvuus alkuperäisten työntekijöiden uuteen kokoonpanoon tarkistetaan ennen yhteishyväksyntää. |
| Minimipaketti | 178, mittauksilla täydennetty paketti verrattuna alkuperäisiin työntekijöihin 185–186 | Osa backendin ja MCP:n tiedostoista muuttui. Myös sovelluksen hyväksyntätiedot muuttuivat. Alkuperäisten osien tiedostot tarkistettiin ilman sovelluksen käynnistystä. Lupaohjelman vertailu käytti synteettistä tunnistetta. | **Vanhentunut uuden paketin hyväksyntään.** Mittauspaketti säilyy vertailuna. Alkuperäisten tiedostojen vastaavuus on käyttökelpoinen vain koontivertailuun. |
| Minimipaketin valmistelu | 187, muistissa tehty koe | Sama varaus säilyi kahden objektin koonnin yli synteettisillä tunnisteilla. | **Rajallinen.** Oikeiden Windows-kahvojen jatkuvuus lopullisten ohjelmien koontien yli puuttuu. |
| Minimipaketin valmistelu | 188, kaksi erillistä verkotonta Windows-vierasta, mittauspaketti 178 | Keskeytyksessä omistaja ei käynnistynyt. Normaalissa tapauksessa kuitti käytettiin kerran ja uusinta estettiin. Kummankin siivous vahvistettiin. | **Rajallinen.** Kumpikaan ei vapauttanut sovellusta. Väärä luettelo hylättiin tarkistuslogiikassa. Molemmat valmistelijat saivat oikean luettelon. |
| Verkko ja minimipaketti | Tavoiteltu alkuperäinen kokoonpano | **Puuttuva.** Ei yhtenäistä käynnistys-, palautumis-, eristys- ja sulkunäyttöä eikä varmennettua FMI-vastausta alkuperäiseen pyyntöön. | S2–S4 kohdistuvat puutteisiin. Vasta niiden jälkeen voidaan arvioida S5:n edellytykset. S6 tarkistaa alkuperäiset ehdot. |

## Siivouspäätökset

| Vertailu hakemistossa `tests/e2e/isolation/` | Päätös ja perustelu |
| --- | --- |
| `packaged-electron-attempt-main.mjs` ja `packaged-electron-forecast-main.mjs` | Säilytä erillään. Tyhjän merkin tarkistus ja odotusrytmi toistuvat. Kertakoe vaatii varmennetun vastauksen ja tarkistaa ikkunan, yhteyden ja määräajan uudelleen sulkumerkin jälkeen. Kiinteä vieraskoe hyväksyy myös puuttuvan ennusteen. Yhteinen sulku vaatisi eri ehdot ja molempien pakettien uusintanäytön. |
| `native/weather-role-support.h` ja `native/weather-wfp-worker-job-test.cpp` | `GuestProfile`-luokissa vain kuvausteksti poikkeaa. Harkitse yhteistä pientä testiotsaketta, kun molempia muutenkin muutetaan. Nykyinen otsake edellyttää erillistä protokollavalintaa. Säilytä luojan vastuu, törmäyksen hylkäys, nimenomainen sulkuvirhe ja riippumaton poissaolon tarkistus. Yhden lyhyen kopion poistaminen yksin aiheuttaisi kahden koonnin ja niiden virhepolkujen uusintatyön. |

Muuttumattomien merkkien, laskentamoottorien tai vieraan onnistuneen
kuittikokeen uusinta ei selvitä käynnistyksen puutetta. Säilytä vertailut
ja epäonnistumiset. Älä käytä päättyneiden yritysten lupia uudelleen.
Kohdista mahdollinen uusinta muuttuneeseen osaan ja sen vaikutuksiin.

## Pienin seuraava koe

Ehdotus tehtävään #31 on **kaksi erillistä verkotonta yritystä samalla
tarkistetulla lähtöversiolla**. Kummallakin on oma kertavaraus.

1. Kelvollinen luettelo. Osoita varauksen ja alkuperäisten Windows-kahvojen
   säilyminen käynnistäjän ja valvojan tavallisen käyttäjän oikeuksilla tehtävien
   koontien yli. Tarkista kiinteä suunnitelma ennen kuitin avausta ja
   lopputiedostot riippumattomasta luettelosta. Todista oikean Electronin
   käynnistyminen. Todenna sulku ja siivous.
2. Virheellinen luettelo. Osoita, että todellinen Windows-valmistelija
   hylkää sen ennen sovelluksen vapautusta. Varmista myös tämän yrityksen
   jäljet. Epävarma omistajuus, tiedosto tai kuitti keskeyttää työn.

**Kustannusvertailu.** Pelkkä tarkistusfunktion uusinta on halvempi, mutta
ei osoita prosessin toimintaa. Kahdella rajatulla yrityksellä saadaan yksi
onnistumis- ja yksi hylkäyshavainto ilman laajan CPU-, CUDA- ja MCP-sarjan
uusintaa. Lisätyö on perusteltua vain, jos uutta tietoa tarvitaan.
Jätä isännän palautuminen, koko paketin hyväksyntä ja verkkohaku
[omiin vaiheisiinsa](t09-simplification.md#kuusi-erikseen-arvioitavaa-tulosta).
Noudata [verkkokäytön ehtoja](../architecture/security-and-permissions-plan.md#hyväksymisnäyttö-ennen-verkkokäyttöä).
Tämä katselmus ei käynnistä koetta.
