# T09 – verkottomien kokeiden näyttö

**S4 (#33) on edennyt [puuttuvan Windows-reitin kokeeseen](#puuttuva-windows-reitti).**
Katso myös [S3:n pysähtyminen ja palautumisen rajat](#omistajan-menetys) ja
[S2:n käynnistyskokeet](#verkoton-käynnistys).
Päätehtävässä #10 mallipainojen tiedostoehto säilyy hyväksyttynä.
Verkkoyhteys ja minimipaketin yhteinen näyttö ovat avoinna.

## Lähtötilanne

S1 (#30) oli aiempien tulosten katselmus ilman uusia ajoja.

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

## Verkoton käynnistys

S2 (#31) käytti kahta erillistä synteettistä tapausta Windows Sandboxissa.
Kummankin vieraan verkko oli poistettu käytöstä. Isäntä käänsi käynnistimen
ja valvojan tavallisena käyttäjänä. Vieraan valmistelija säilytti alkuperäiset
kahvat koontien ajan. Sama prosessi ja yksinomainen jäsenyys sen ryhmässä
varmistettiin ennen syötettä, suunnitelman luovutusta ja luettelon lähetystä.

| Tapaus | Havainto | Siivous vieraassa |
| --- | --- | --- |
| Virheellinen luettelo | Käynnistimen tarkisteesta muutettiin yksi merkki. Windows-valmistelija palautti täsmällisen hylkäyksen ja koodin 42. Käynnistintä ja Electronia ei vapautettu. | Valmistelija tarkisti tyhjän varauksen ja poisti sen sekä päätöstiedoston. |
| Kelvollinen luettelo | Koontisuunnitelma, lopulliset tiedostot ja niiden oikeudet täsmäsivät. Käynnistin kulutti kuitin. Valvoja tunnisti Electron 45.2.1:n alkuperäisestä prosessikahvasta. Paikallinen testi-ikkuna avautui ja sulkeutui. | Valvoja varmisti sulkuviestin, putkien lopun ja prosessiryhmän tyhjenemisen. Käytetty kuitti ja päätöstiedosto poistettiin. |

[Luettelon tarkistin](../../tests/e2e/isolation/weather-offline-build-review.mjs)
ja sen [seitsemän testiä](../../tests/e2e/isolation/weather-offline-build-review.test.mjs)
voi tarkistaa erikseen komennolla
`node --test tests/e2e/isolation/weather-offline-build-review.test.mjs`.
Prosessihavainnot perustuvat paikalliseen koesarjaan 189, jonka pohjana
oli `c0a026f` ja julkaisematon tekninen työpuu. Pelkät Node-testit eivät
osoita käynnistystä.

Valmistelija ja luettelon tarkistus säilyivät samoina. Hylkäyskokeen jälkeen
muuttui vain valvojan ikkunaviestien lukija. Se sallii täsmällisen viestin
edessä myös yhden tyhjän CRLF-rivin. Hylkäys tapahtui ennen tämän osan ajoa.
Kokeet eivät osoita koko sovelluspaketin toimintaa samalla versiolla.

Kaksi yritystä läpäisi ja kuusi keskeytyi valmistelussa tai tarkistuksissa.
Isäntä varmisti kaikkien kahdeksan vieraan ja ohjausyhteyden sulun sekä
koelukon vapautumisen. Vieraan sisäinen siivous varmistui kummassakin
läpäisseessä tapauksessa. Keskeytyneistä yrityksistä ei päätellä palautumista.

Isännän häiriöpalautuminen, minimipaketti ja verkkohaku kuuluvat
[omiin vaiheisiinsa](t09-simplification.md#kuusi-erikseen-arvioitavaa-tulosta).
Noudata [verkkokäytön ehtoja](../architecture/security-and-permissions-plan.md#hyväksymisnäyttö-ennen-verkkokäyttöä).

## Omistajan menetys

S3 (#32) käytti kahta erillistä verkotonta Windows Sandbox -vierasta.
Koesarjassa 190 lähtökohtana oli `d6441ad` ja paikallinen tekninen työpuu.
Molemmat käyttivät samaa sovellusaineistoa. Kummallakin oli omat
tunnisteensa, kolme sitä varten käännettyä apuohjelmaa ja oma kuittiketjunsa.
Nimikyselyn vastaus oli synteettinen. Luvat koskivat vain vieraan
loopback-liitäntää. Verkkoliikennettä ei tarvittu.

| Keskeytys | Todettu vaikutus |
| --- | --- |
| Valvoja poistui, ulompi omistaja säilyi (aiempi 154/59) | Alkuperäisten kahvojen haltija varmisti sulun ja poisti omat tiedostot, käyttäjäprofiilin ja koetilin. Näyttö koskee tuota koontia. Lukon avaaminen ja aloitustarkistus ovat sittemmin muuttuneet. |
| Viimeinen omistaja poistui luvan päätyttyä (190, vertailu) | Lupa oli poistunut ennen keskeytystä. Käytetyn yrityksen käynnistys estyi alkuperäisen pyyntömerkin säilyessä. |
| Viimeinen omistaja poistui ennen ennusteen kuittausta (190, aktiivinen) | Erillinen luojaprosessi havaitsi alkuperäisen ennusteluvan voimassa, omistajan päättyneen ja molempien lupien poistuneen määräajassa. Alkuperäiset estot säilyivät. Lukijan ajoitusrivi vastasi saman yrityksen havaintokuittia. |

Kummassakin uudessa kokeessa prosessiryhmä tyhjeni ja tili pysyi pois
käytöstä. Ennen kiellettyä uudelleenkäynnistystä ja sen jälkeen saman
käyttäjätunnisteen profiili löytyi levyltä lataamattomana. Tarkistus koski
nimettyä käyttäjäprofiilia. Pyyntömerkki, muut alkuperäiset merkit ja
oikeuksien rakenne säilyivät. Oikeuksien tekstiesitys poikkesi.
Tarkistin vaati rakenteellisen vastaavuuden erikseen.

Kun omistajuus jäi epävarmaksi, koe ei poistanut yksittäisiä kohteita.
Siivous perustui koko kertavieraan hävittämiseen. Isäntä varmisti kummankin
vieraan, ajurien ja ohjausyhteyden sulun sekä koelukon vapautumisen.
[Profiilihavainto](../../tests/e2e/isolation/native/weather-offline-profile-observation.ps1)
ja [kuittitarkistin](../../tests/e2e/isolation/weather-payload-results.mjs)
hylkäävät puuttuvan, ristiriitaisen tai muuttuneen tilan tässä vertailussa.
Vanhemmista kuiteista ei päätellä profiilin tilaa.

**Keskeytys 2845.** Kokeessa 182 valmistelija ehti luoda kuitin.
Virhevaihe kattoi useita tarkistuksia ja luovutuksen. Tarkka syy, kuitin
kulutus, uudelleenkäytön esto ja vieraan sisäinen siivous jäivät avoimiksi.
Päätös käsitellään käytettynä. Vaikutus rajautui verkottomaan kertavieraaseen,
jonka poistuminen ja ohjausyhteyden sulku varmistettiin erikseen.
Myöhempi onnistuminen eri koonnilla ei selvitä vanhaa virhettä.

**Ennen verkkopäätöstä** tarvitaan vielä saman minimipaketin näyttö,
luotettu myöntäjä ja toimitus sekä isännälle soveltuva tapa tunnistaa
ja siivota jäljelle jääneet luvat, estot, tili, profiili, tiedostot ja
prosessit myös alkuperäisten kahvojen kadottua. Epävarma omistajuus
estää poistamisen ja selvittämätön jäännös estää verkkokokeen.

## Yhteisen paketin vertailu

S4:n ensimmäisessä vaiheessa (191) verrattiin ehdokasta 185 kolmeen
aiempaan koontiin. Lähtökohta oli `f97a5a6` ja paikallinen työpuu.
Tarkistuksessa luettiin erillisistä lähdepuista 242 sovellustiedostoa,
747 SDK-tiedostoa ja mallipainot. Lisäksi tarkistettiin kolme manifestia
ja käynnistin. CPU-alkuasetus laskettiin luetteloon. Asennuksen tilaa
ja ajo-oikeuksia ei tutkittu tällä vertailulla.

| Aiempi koonti | Samat sovellustiedostot | Mitä havainto rajaa |
| --- | ---: | --- |
| Vanhempi mallin ja MCP:n yhteiskoe | 211/242 | Vanhan ajurin odottama käynnistysmuoto poikkeaa ehdokkaasta. |
| S3:ssa käytetty sovelluspohja | 230/242 | Myös backendin ja MCP:n tiedostoja vaihtui. |
| Ehdokkaan oma pohjakoonti | 240/242 | Säätyöntekijä ja sovelluksen hyväksyntätiedosto vaihtuivat. Malli, SDK ja Electronin aloitustiedosto täsmäävät. |

Lähimmän verrokin kolmesta kokeesta tarkistettiin viisi ajotapausta.
Niissä aiempi koonti osoitti eristetyn CPU:n ja osittaisen CUDA-ajon
peruutuksen ja jatkopyynnön, mallin omistajan menetyksen jälkeisen
uudelleenavauksen sekä erillisen MCP-istunnon sulun. Käynnistin on
taulukon ulkopuolella. Sen tarkiste ja selainprofiilin siivous muuttuivat.
Pakotettu sulku vaatii oman näytön.

Kaikki 65 komponenttitestiä läpäisivät. Vertailu hylkäsi erikseen
yhdeksän eri koonneista sekoitettua syötettä. Riippumaton katselmus
vahvisti rajauksen. Vertailuluettelo ei oikeuta käynnistykseen.

**Seuraava näyttö** edellyttää yhtä tunnistettua koontia, samaa
Electron-aloitusta ja jokaiselle kokeelle omaa hyväksyntää. Tarkista
muuttuneen sääpolun ja käynnistimen vaikutukset estoihin, peruutukseen,
selainprofiilin siivoukseen ja uudelleenavaukseen. Osoita mallin
jatkopyyntö ja molemmat sulkutavat. Pidä MCP kiinni erillisen kokeen
ulkopuolella. Isännän palautumisedellytykset ja verkkopäätös ovat avoinna.

## Hakukohtainen liitäntä

[Käyttöversion päätös](../architecture/security-and-permissions-plan.md#säähaun-yhteys-käyttöversiossa)
erottaa vaihtuvan liitännän ohjelman koonnista. Vanhan kenttäkokeen
tarkistus osoitti, että reitin vaihtaminen muutti käännökseen menevää
aineistoa. Varattua yritystä ei voinut siirtää uudelle reitille.

Uusi [C++17-tarkistin](../../apps/desktop/native/weather-request-route.h)
vertaa suojattuun aloitukseen tarkoitettua 48 tavun kenttää alkuperäiseen
pyyntöön ja tuoreeseen liitäntähavaintoon. Se ei myönnä oikeuksia.
[Komponenttitesti](../../apps/desktop/native/weather-request-route.test.cpp)
tarkisti kaksi pyyntöä samoilla ja eri liitännöillä. Se hylkäsi
keskenään vaihdetut luvat, väärän vaiheen, vaihtuneen kohteen, vanhentuneen
luvan sekä muuttuneen, liian lyhyen tai liian pitkän reittikentän.
Molempien vaiheiden jokaisen tavun muutosta kokeiltiin erikseen.

Testi läpäisi tavallisena sekä optimoituna `NDEBUG`-käännöksenä.
Microsoftin kääntäjä tarkisti syntaksin. Riippumaton katselmus hyväksyi
tuloksen muistitestinä. Kenttäkoonnin sidonta on ennallaan.

## Suojatut aloitusviestit

S4:n [viestikoe](../../tests/e2e/isolation/native/weather-routed-bootstrap-test.cpp)
(192) läpäisi verkottomassa Windows Sandboxissa. Yksi MSVC:n C++17-koonti
suoritti kaksi hakua eri synteettisillä liitännöillä. Kummassakin haussa
nimikysely ja ennuste käyttivät samaa alkuperäistä sidontaa. Reitti
tarkistettiin uudelleen kummankin vaiheen oman kohteen perusteella.

| Tarkistus | Tulos ja rajaus |
| --- | --- |
| [Viestien sisältö](../../tests/e2e/isolation/native/weather-routed-bootstrap-cases.h) | Kuusi onnistunutta koodaus- ja purkukierrosta. Laskuri vahvisti 842 hylkäystä, joista 792 muutti yhtä bittiä kussakin tavussa vuorollaan. Vanhat ja uudet versiot hylkäsivät toisensa myös erillisissä tarkistuksissa. |
| Suojatut tiedostot | Sama kirjoittaja ja kertakäyttöinen lukija tarkistivat Windows-tiedostojen oikeudet ja identiteetin. Vanhan pituuden, yhden tavun vajaa ja yhden tavun ylimittainen tiedosto hylättiin molemmissa vaiheissa. |
| Erilliset lupaputket | Virheellinen vapautus, eri haun tunniste, vaihtuneet omistajat ja muuttunut reitti estivät käsittelyn. Ennusteen peruutus kesken käsittelyn esti tuloksen palauttamisen. |
| Sulku | Testi varmisti kahden omistajaprosessin päättymisen ja omien tiedostojen poiston. Vieraan, ohjausyhteyden ja ajurin sulku vahvistettiin erillisistä kuiteista. Palautustoimia ei tarvittu. |

Tarkastaja täsmäytti saman testikuvan, 25 projektitiedostoa ja kolme
kuittia. Testi käytti vieraan suojattua hakemistoa. Kirjoittaja ja lukija
toimivat samassa testiprosessissa. Erilliset odottavat prosessit osoittivat
omistajien elossaolon. Kokeessa ei avattu verkkoyhteyksiä tai kuuntelijoita
eikä myönnetty Windowsin verkkolupia.

Koe ei osoita Windowsin todellista reitinvalintaa, työntekijäprosessien
välistä toimitusta, lupien vaihtoa tai isännän palautumista. Aiemman
säätyöntekijän oletuskoonnin syntaksi tarkistettiin erikseen. Yhteinen
Electron-koonti on edelleen osoittamatta. #33:n kaikki kolme ehtoa ovat auki.

## Puuttuva Windows-reitti

[Koe](../../tests/e2e/isolation/native/weather-routed-bootstrap-test.cpp)
tehtiin verkottomassa Windows Sandboxissa erikseen työpuun ja julkaistavan
lähdejoukon koonneilla. Kummassakin oli 34 projektitiedostoa. Julkaisukoe
käytti kahdesta yleisestä Windows-otsakkeesta aiemmin julkaistua versiota.
Eri testikuvat saivat omat tunnisteet ja kuitit.

| Tarkistus | Tulos kummassakin ajossa |
| --- | --- |
| Viesti | Edellisen kokeen 842 sisältöhylkäystä läpäisivät. Väärä pituus, lupatunniste tai omistajajärjestys pysäytti käsittelyn ennen reitin lukua. |
| Ohjainpuoli | Windows ei löytänyt reittiä salatun nimikyselyn eikä synteettisen ennusteen numeeriselle kohteelle. Kumpaakaan havaintoa ei käytetty luvan myöntämiseen. |
| Erilliset lukijat | Kaksi rajattua lapsiprosessia sai kumpikin oman sinetöidyn viestin ja erillisen testiodotteen. Kumpikin tarkisti oikean kohteen kerran ja pysähtyi puuttuvaan reittiin. Kumpaankaan putkeen ei kirjoitettu lupaa. |
| Sulku | Lukijoiden omat prosessiryhmät tyhjenivät. Putket sulkeutuivat ja koetiedostot poistuivat. Testin, ajurin, ohjausyhteyden ja vieraan lopetus vahvistettiin kolmesta kuitista ilman palautustoimia. |

Tarkastaja täsmäytti kummankin koonnin lähteet ja kuitit. Koe ei avannut
verkkoyhteyttä eikä kuuntelijaa. Lukijalle annettu alkuperäinen liitäntä oli
synteettinen. Oikea ohjain ei voi luovuttaa puuttuvaa reittiä seuraavaan
vaiheeseen. Kokeet ovat siksi erillisiä. Lukija ei ollut sovelluksen
AppContainer-säätyöntekijä. Toimiva reitti, todellinen luvanvaihto,
Electron-paketin koetulokset ja isäntäkoneen palautuminen jäävät avoimiksi.
