# Tähtiapurin työohje

## Aloitus ja lukureitti

Lue ensin tämä tiedosto ja [README](README.md), joka esittelee projektin
ja sen yleisen vaiheen. Suunnittelun valinnat ja avoimet asiat kokoaa
[päätöshakemisto](docs/planning/decisions.md). Työpaketit ja niiden
riippuvuudet ovat roadmapissa, tehtävien tila GitHub-issueissa.

Aihekohtainen lukureitti on [ohjehakemistossa](docs/README.md).
Lue tehtävän mukaan:

- käyttäjä, käyttötarve, tavoitteet tai ensimmäisen version rajaus:
  [projektin tarkoitus ja tavoitteet](docs/product/project-definition.md)
- käynnistys, keskustelu, karttavalinta, sääpäivitys tai niiden poikkeukset:
  [havaintoillan käyttötapaukset](docs/product/observing-session-use-cases.md)
- ensimmäisen työskentelyskillin arviointi tai erikseen sovittu kokeilu:
  [tehtävän aloituksen ja valmistumisen luonnos](docs/ai/skills/task-start-finish/SKILL.md)
- koko projektin roadmap, työpaketit tai käyttötapausten jäljitettävyys:
  [roadmap](docs/planning/roadmap.md)
- kehityksen GPT-mallien tehtäväkohtaiset suositukset:
  [kehitysmallien työnjako](docs/ai/development-models.md)
- uuden projektin aloitus, GitHub-tehtäväseurannan arviointi tai yhteisen työmallin suunnittelu:
  [aloituslista ja kehitystapa](docs/ai/project-start-checklist.md)
- kansiorakenne, moduulit, kerrokset, laskenta tai verkko:
  [perusarkkitehtuuri](docs/architecture/base-architecture.md)
- oikeudet, ulkoinen syöte, IPC/MCP, verkkokäyttö, tiedostorajat tai tietoturvaan vaikuttava muutos:
  [turvallisuus ja oikeudet](docs/architecture/security-and-permissions-plan.md)
- mallin ajotavan valinta, CPU-perusta, CUDA tai toimitettava mallityöntekijä:
  [mallien ajotavat](docs/architecture/model-execution-profiles.md) sekä
  [natiivin viestiyhteyden koe](docs/experiments/native-transport-probe.md) ja
  [natiivin CPU-mallin koe](docs/experiments/native-cpu-model-probe.md)
- Backendin ja MCP:n OS-eristys tai konsoliton Node-stdio-koe:
  [backendin ja MCP:n eristyspolku](docs/architecture/backend-mcp-isolation.md) sekä
  [pitkäikäisen natiivibackendin sopimus](docs/architecture/native-backend-runtime.md) sekä
  [natiivibackendin ensimmäinen toiminnallinen koe](docs/experiments/native-backend-runtime.md) sekä
  [virallisen Noden stdio-koe](docs/experiments/node-stdio-probe.md) ja
  [nykyisen backendin synteettinen koe](docs/experiments/backend-isolation-probe.md) ja
  [backendin uudelleenkäynnistys ja virhetilanteet](docs/experiments/backend-lifecycle-probe.md) sekä
  [kesken työn katkaisu ja otsakerajat](docs/experiments/backend-adverse-probe.md)
- Natiivin mallisovittimen toteutus, rakentaminen, tavurajat, jaettu Windows-käynnistin tai jonon sulkuportti:
  [natiivin sovittimen sopimus](docs/architecture/native-model-runtime.md)
- Windowsin eristyskokeen natiivi käynnistin, koeoikeudet tai koesiivous:
  [rajattu Windows-koe](docs/experiments/windows-isolation-probe.md),
  [LPAC:n käynnistysdiagnoosi](docs/experiments/lpac-startup-probe.md),
  [ETW-verkkokoe ja siivousvahti](docs/experiments/etw-network-probe.md) sekä
  [Electron Node -yhteensopivuuskoe](docs/experiments/electron-isolation-probe.md) sekä
  [SDK:n ja binäärilapsen AC-/LPAC-kokeet](docs/experiments/sdk-isolation-probe.md) sekä
  [Node-/SDK-runtimevertailu](docs/experiments/runtime-comparison.md) sekä
  [rajattu 4B-latauskoe](docs/experiments/model-isolation-probe.md) sekä
  [rajattu keskustelukonteksti ja tekstintuotto](docs/experiments/inference-isolation-probe.md) sekä
  [Electronin GUI-eristyskoe](docs/experiments/desktop-isolation-probe.md)
- havaintopaikkojen asetukset, tallennus, observing-IPC tai siirto natiivibackendiin:
  [nimetyt havaintopaikat](docs/architecture/observing-places.md)
- käyttäjätieto, historian säilytys ja poisto, välimuistit tai vienti/palautus:
  [tiedon elinkaari](docs/architecture/data-lifecycle-plan.md)
- AI:n sijoittelu, avustajan työnkulku, agenttiroolit tai työkalujen välitys:
  [avustajan työnkulkusuunnitelma](docs/architecture/assistant-orchestration-plan.md)
- tähtilaskenta, aika-/koordinaattisopimus tai paikallinen tähtiaineisto:
  [tähtilaskenta](docs/architecture/sky-calculation.md)
- paikallinen tähtikartta, piirto, kohdevalinta tai kartan IPC:
  [tähtikartta](docs/architecture/sky-map.md)
- käyttöliittymätekniikka, UI-kirjasto tai riippuvuuskartta:
  [tekniikkaehdotus ja käyttöliittymän linja](docs/architecture/technology-and-ui-plan.md)
- ensimmäisen rungon rakentaminen, backend tai rakennuksen vaiheistus:
  [runkosuunnitelma](docs/architecture/initial-skeleton-plan.md)
- mallikoe, asetusten mallivalinta tai paikallinen mallikansio, Codexin stdio-MCP-kehitysyhteys, moottorin turvatiedot, lisenssi tai mallien toimittaminen:
  [paikallisen mallin suunnitelma](docs/architecture/local-model-plan.md)
- stdio-MCP:n käynnistys tai Codex-isännän erillinen käyttöönotto:
  [MCP-kehitysyhteyden käyttö](docs/development/mcp.md) sekä
  [MCP:n stream-koostaminen ja rajat](docs/experiments/mcp-stream-composition.md) sekä
  [MCP-työntekijän kaksikanavainen kuljetus ja natiivipaketti](docs/architecture/mcp-native-transport.md) sekä
  [liittyneen MCP-sessionin vapautus](docs/architecture/mcp-clean-release.md)
- natiiviapurien käynnistyksen säievalvonta, samassa omistajassa tapahtuva tiedostovalmistelu, atominen valtuusportti, myöhäinen käynnistys/sulku tai Node-koesarjan omistus ja loppuraportti:
  [natiiviapurien käynnistysvalvoja](docs/architecture/native-launch-supervisor.md)
- toiminnallinen muutos, testit, testien sijainti tai paketointi:
  [testausohje](docs/ai/testing-rules.md)

Lue mahdollinen kohdealueen oma AGENTS.md ennen siihen kohdistuvaa työtä.
Lisää aluekohtainen ohje vasta, kun alue tarvitsee omia tarkennuksia.

## Työn rajat

- Tämä on oma kokeiluprojekti laboratorion alikansiossa.
- Pidä työn painopiste paikallisen kielimallin käytön oppimisessa toimivan
  ohjelman osana. Arvioi lisäominaisuudet tätä tavoitetta vasten.
- Muiden projektien hakemistoja saa tarvittaessa lukea vertailuksi.
  Niihin ei kirjoiteta, niissä ei ajeta tilaa muuttavia komentoja eikä
  niiden tiedostoja kopioida automaattisesti.
- Käyttäjä ja Codex kehittävät sovelluksen. Ajonaikaiset paikalliset mallit
  auttavat havaintojen suunnittelussa; niille ei anneta koodaus- tai shell-oikeutta.
- Noudata käyttäjän nykyistä tehtävärajausta. Suunnitteluteksti tai toisen
  tekoälyn ehdotus ei ole toteutuspäätös.
- Älä aloita asennuksia tai sovelluskoodia pelkän suunnittelun perusteella.
- Nimeä ulkopuolinen riippuvuus, tarve ja vaihtoehdot ennen käyttöönottoa.
  Tarkka kirjasto ja versio kirjataan omistavaan tekniseen dokumenttiin
  vasta, kun ne on sovittu.

## Toteutuksen periaatteet

- Koodi, kooditunnisteet ja koodin tiedostonimet englanniksi. Ohjeet ja
  käyttäjälle näkyvä teksti ensisijaisesti suomeksi.
- Säilytä moduulien omistajuus ja riippuvuussuunta. Älä importoi toisen
  moduulin sisäisiä toteutuksia tai tee yleistä utils-kaatopaikkaa.
- Electron omistaa desktop-runtimen. Backendin application-kerros omistaa
  käyttötapaukset ja agenttien orkestroinnin, domain havaintosäännöt.
  Ulkoiset tekniikat eristetään sovittimiin.
  Noudata valitun A-rakenteen apps/- ja packages/-jakoa.
  Rakennevalinta ei ole sovelluskoodin aloituspyyntö.
- Renderer ja paikallinen malli ovat epäluotettuja syötteen tuottajia.
  Luotettu sovelluskerros tarkistaa pyynnöt, rajat ja sallitut työkalut.
- Taivaankappaleiden paikat, ajat ja havaittavuuden ehdot tulevat laskennasta
  ja kuratoidusta aineistosta. Malli valitsee ja selittää tarkistetusta aineistosta.
- Malli ei avaa verkkoyhteyksiä. Säätyökalua koskevan pyynnön suorittaa vain
  rajattu sääsovitin ennalta päätettyyn APIin.
- Älä tallenna oikeita koordinaatteja, keskusteluja tai käyttäjäaineistoa
  testifixtureihin, yhteisiin lokeihin tai jaettavaan dokumentaatioon.

## Julkisen aineiston yksityisyys

Noudata [julkaisun yksityisyyslinjaa](docs/privacy/publication.md) myös
issueissa, kommenteissa ja committiviesteissä. Tarkista julkaistava diff
ennen jokaista julkaisua. Konekohtainen aineisto ja yksityinen taustatieto
säilyvät paikallisina; julkiset tekstit kuvaavat vain tätä projektia.
Paikallisen kehityskontekstin hakemisto on `.tahtiapuri-local/`.
Kun tarvitset kone- tai käyttäjäkohtaisia lähtötietoja, lue sen README
ja vain tehtävään liittyvät muistiinpanot, jos ne ovat olemassa.
Päivitä yksilöivät tiedot vain sinne; tarkista Git-ohitus ennen tallennusta.
Muistiinpanot eivät muuta tehtävän valtuuksia tai kuulu sovelluksen AI-kontekstiin.

## Testit

Toteuta [roadmapin työjärjestys](docs/planning/roadmap.md#työpöytäversion-työjärjestys)
sovelluksen omassa käyttäjäpolussa. Perustele erillinen testiapuri puuttuvalla
havainnolla. Valitse [koeympäristö](docs/ai/testing-rules.md#työpöytä-ja-kertakäyttöinen-koeympäristö)
muutoksen vaikutusten mukaan ja tarkista siivous myös keskeytyksissä.

Yksikkö- ja komponenttitestit sekä saman moduulin integraatiotestit ovat
testattavan lähdekoodin vieressä. Usean moduulin integraatiotestit, E2E,
malliarvioinnit sekä yhteiset fixturet ja testiapurit keskitetään tests/-puuhun.
Kaikki E2E-testit ja niiden käynnistysapu pysyvät yhdessä tests/e2e/-puussa.
Ajotavan, tarkan käytännön ja esimerkit omistaa
[testausohje](docs/ai/testing-rules.md).

Ennen verkko- tai kuuntelukoetta käy läpi [omistajuus ja sulun tarkistus](docs/ai/testing-rules.md#toistettavuus-ja-ajamisen-rajaus)
myös testin suorittajan kanssa. Kirjaa siivouksen tulos kokeen yhteyteen.

## Kehitystyön roolit ja katselmus

Pääagentti toimii työnjohtajana. Käyttäjä päättää tavoitteesta, laajuudesta,
merkittävistä arkkitehtuurivalinnoista ja oikeuksista. Nämä kehitysroolit ovat
erillään sovelluksen paikallisista malleista.

- Nimeä alussa yksi todennettava tulos, päätehtävän hyväksymisehto, lähtöversio,
  rajaus ja pysähtymisehto. Pilko useita itsenäisiä tuloksia vaativa goal.
  Tarkista ensin, mitä valmista voi käyttää ja mitä edellinen näyttö kattaa.
  Ongelman toistuessa, näytön ollessa ristiriitaista tai ennen kallista
  uusintaa tai uutta testiapuria nimeä yksi
  [aiemman näytön etsijä](docs/ai/prior-evidence.md).
- Tee pieni selkeä muutos itse. Anna laajempi rajattu työ yhdelle toteuttajalle
  kerrallaan. Kerro vastuualue, sallitut tiedostot, sopimukset, tarvittavat
  tarkistukset ja mitä jätetään tekemättä. Lisää rinnakkaisia toteuttajia vain
  riippumattomiin tehtäviin. Samalla muutoksella ja koeajolla on yksi omistaja.
- Työnjohtaja lukee toteutuneen muutoksen ja saman version tulokset itse,
  tarkistaa moduulirajat, turvallisuuden, siivouksen ja yhteensopivuuden sekä
  ratkaisee, mikä hyväksymisehto täyttyi. Pelkkä agentin yhteenveto ei riitä.
- Tietoturvaan, prosessien tai IPC/MCP:n oikeuksiin tai paketointiin vaikuttavan
  muutoksen arvioi lisäksi riippumaton tarkastaja ennen hyväksyntää ja ennen
  erikseen katselmusta edellyttävää ajoa. Anna tavoite, diff tai tunniste,
  ehdot, testinäyttö ja omistavat ohjeet. Tarkastaja lukee lähteen ja raportoi
  perustellut havainnot ja puuttuvan näytön viitteineen. Hän ei muokkaa samoja
  tiedostoja. Tarkastuta olennaiset korjaukset uudelleen.
- Katselmus ei korvaa kokeita eikä delegointi lisää valtuuksia. Lukurooli on
  työohje. Älä oleta aliagentin teknisiä käyttöoikeuksia rajatummiksi.
  Ilmoita [mallisuositus ja mittauksen rajaus](docs/ai/development-models.md).

## Suunnan tarkistus ja raportointi

Tarkista suunta **jokaisessa tilanneraportissa** ja ennen uutta työpakettia.
Pitkässä työssä laske [aktiivista työaikaa](docs/ai/development-models.md#vertailukelpoinen-työpakettiraportti).
Tarkista suunta seuraavassa turvallisessa työvaiheen vaihdossa.

- **4 h välein** tarkista, mikä hyväksymisehto eteni, mikä aiempi näyttö
  pätee edelleen ja minkä päätöksen seuraava koe ratkaisee.
- **8 h välein** tee samalla laajempi katselmus. Käy läpi koko käyttäjäpolku,
  sen turvallisuusrajat ja jäljellä oleva työ. Arvioi, pääseekö samaan
  tavoitteeseen yksinkertaisemmin hyväksymisehtoja säilyttäen.

Tee tarkistukset oma-aloitteisesti aktiivisen työn aikana. Ne eivät keskeytä
työtä tai edellytä käyttäjän kuittausta. Jatka hyväksytyissä rajoissa, ellei
pysähtymisehto täyty. Käytä nykyistä ajanseurantaa ja yhdistä päällekkäiset
tarkistukset. Kirjaa jatkopisteeseen viimeisin tarkistus, työaikakertymä,
havaittu muutos ja seuraava tarkistus. Kun käyttäjä pyytää raporttia, vertaa
edelliseen käyttäjälle annettuun raporttiin myös välitarkistusten yli.

1. Vertaa edelliseen raporttiin. Mikä käyttäjälle näkyvä tulos tai päätehtävän
   ehto muuttui? Erottele uusi osanäyttö, avoin este, toisto ja ajamatta jäänyt.
   Sano suoraan, jos yksikään ehto ei täyttynyt. Ensimmäinen raportti on lähtötaso.
2. Ennen uutta apuohjelmaa, riippuvuutta tai kerrosta perustele tarve suhteessa
   pienempään ratkaisuun. Laajassa tarkistuksessa arvioi myös arkkitehtuuri,
   päällekkäisyydet, aika ja tokenit suhteessa hyväksyttyyn hyötyyn.
   Valitsisitko tämän keinon nyt alusta aloittaen?
3. Kahden peräkkäisen samaan kohtaan päätyvän kierroksen jälkeen ilman uutta
   tietoa pysäytä kyseinen haara. Varmista siivous ja selvitä syy. Jatka vasta
   uudella perustellulla hypoteesilla tai muuttuneella ratkaisulla. Jos
   koejärjestely kasvaa ilman edistystä tai työtapa vaatii yhteistä päätöstä,
   pidä kyseinen haara tauolla ja ehdota lyhyttä palaveria heti. Kerro havainto,
   vaihtoehdot, vaikutukset ja suositus. Älä odota tuntirajaa. Muut valtuutetut,
   riippumattomat työt voivat jatkua. Kertakokeen tiukempi raja on aina voimassa.
4. Arvioi myös siivoustarve. Tarkista työn jäljet ja laajassa katselmuksessa
   lisäksi käyttämätön koodi, kokeiluhaarat, päällekkäiset testiapurit ja
   vanhentuneet ohjeet. Noudata [siivousrajaa](#siivous-katselmuksessa).
5. Päätä raportti suositukseen jatkaa, muuttaa suuntaa tai pitää tauko.
   Nimeä seuraava todennettava tulos, sen pysähtymisehto ja käyttäjältä tarvittava
   päätös. Kerro vertailujakson työaika, mitatut tokenit ja puuttuva kattavuus
   [mittausohjeen](docs/ai/development-models.md#vertailukelpoinen-työpakettiraportti) mukaan.

## Siivous katselmuksessa

Arvioi myös olemassa olevan testin, apurin tai kerroksen tarve aina, kun
muutat sitä. Nimeä sen osoittama ehto ja tarkista, kattaako sovelluksen oma
polku sen jo. Käytä [testien säilytysperusteita](docs/ai/testing-rules.md#testin-tai-apurin-tarve)
myös 4 ja 8 tunnin tarkistuksissa. Kirjaa päätös samaan työpakettiin.

- Poista omat tarpeettomat väliaikaistiedostot heti turvallisessa kohdassa.
  Säilytä tarvittava näyttö ja uudelleen käytettävät kalliit koonnit.
- Toteutustyössä siivoa saman työalueen osoitetusti tarpeeton koodi pienessä
  tarkistettavassa muutoksessa. Varmista kutsut, dynaaminen käyttö, testit,
  paketointi ja virhepolut. Todista toiminnan säilyminen kohdennetusti.
  Kriittiset muutokset katselmoidaan myös poistojen yhteydessä.
- Suunnittelu- tai lukutehtävässä kirjaa koodihavainnot ja sopiva korjauskohta.
  Säilytä epäselvät, toisen omistamat ja keskeneräiset muutokset. Älä poista
  erillistä varmennusta, turvarajaa tai virhenäyttöä näennäisen toiston takia.
  Raportoi siivottu, säilytetty ja siirretty työ perusteluineen.

## Ylläpito ja valmistuminen

- Kun osatavoite valmistuu, tarkista saman issuen avoimet ehdot ja jatka
  seuraavaan todennettavaan tulokseen. Kun issue on hyväksytty, siirry
  [roadmapin](docs/planning/roadmap.md) seuraavaan valmiiseen tehtävään
  ilman erillistä jatkolupaa. Tarkista riippuvuudet ja kirjaa siirtymä.
  Jos haara pysähtyy, varmista siivous ja jatka sallittua riippumatonta
  työtä. Kysy vain puuttuva päätös. Käyttäjän taukopyyntö pysäyttää työn.
- Tee pieni, tarkoituksellinen muutos ja tarkista vaikutus myös virhepolkuun.
- Aloituskierroksella käsittele kohdat järjestyksessä ja kysy yksi olennainen
  päätös kerrallaan. Hyödynnä aiempia vastauksia ja anna perusteltu suositus.
  Kirjaa käyttäjän vastaus ja sen vaikutukset omistavaan dokumenttiin;
  säilytä ehdotukset ja avoimet asiat erillään sovituista päätöksistä.
- Juuressa säilyvät README.md ja AGENTS.md. Aihekohtaiset dokumentit
  sijoitetaan docs/-alikansioihin ja niiden lukureitti docs/README.md:hen.
  Päivitä kartta, kun dokumentin sijainti, vastuu tai lukemistarve muuttuu.
- Päivitä muuttunut sopimus omistavaan dokumenttiin. Linkitä muualla;
  älä ylläpidä samaa sääntöä useassa paikassa.
- Pidä README tiiviinä projektiesittelynä. Päätösten tila kuuluu
  päätöshakemistoon ja tekniset sopimukset aihedokumentteihin.
  GitHub-issue omistaa työpaketin tavoitteen, hyväksymisehdot ja julkaistun
  tilan. Julkaisemattoman työn ensisijainen jatkamiskohta on työpuuta vastaava
  paikallinen jatkopiste, johon paikallisen kontekstin README osoittaa.
  Pidä alussa työpaketti, versio, ero edelliseen, este ja seuraava päätös.
  Linkitä tarkat koetodisteet ja historia erilleen. Älä siirrä hyväksyntää
  muuttuneeseen versioon. Julkiseen issueen ei kopioida yksityisiä todisteita.
  Korvaa vanha nykytila. Linkitä ajoselostukset kommentteihin tai koeraporttiin.
  Paikallinen runbook omistaa ajotavan, ei rinnakkaista työjonoa.
- Tarkista toteutus issuen jokaista hyväksymisehtoa vasten. Merkitse ruutu
  tehdyksi vasta näytön perusteella ja sulje issue completed-tilaan, kun
  kaikki ehdot ja vaadittu katselmus täyttyvät. Kirjaa tulos ja tokenit
  issueen kehitysmalliohjeen mukaan.
- Raportoi tehdyt tiedostomuutokset, ajetut tarkistukset ja avoimet kohdat.
  Ajamaton testi ei ole läpäissyt testi.
- Dokumentaatiomuutoksessa linkkien ja sisällön tarkistus riittää, kun
  ajonaikainen toiminta ei muutu. Älä aja raskasta testimatriisia varmuuden vuoksi.
