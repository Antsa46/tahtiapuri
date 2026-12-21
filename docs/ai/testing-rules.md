# Testien sijainti ja arviointiperiaatteet

Tämä dokumentti omistaa testien sijainnin ja tasojen jaon.
Sijoitteluperiaate on lähteen lähellä olevat testit ja erikseen
keskitetyt laajat testit.
Tämä korvaa aiemman kaikkien testien tests/-varjorakenteen.
Käyttäjä jätti sijoittelun ja ylläpidon Codexin harkintaan. Nykyinen
yhdistelmä säilyy; sijoittelua muutetaan vain todellisen ylläpitohyödyn
perusteella ja ohje päivitetään samalla.
Ensimmäisen kokeen testityökalun versio on valittu
[kokeen lähtötiedoissa](../experiments/model-pilot.md). T02:ssa on otettu käyttöön
Vitest ja Playwright; todelliset ajokomennot ja raporttipolut ovat
[paikallisessa kehitysohjeessa](../development/local-development.md).
Lähderakenteen omistaa [perusarkkitehtuuri](../architecture/base-architecture.md).
Alla olevat polut ovat sijoitteluesimerkkejä; nykyiset ajokomennot omistaa
paikallinen kehitysohje.

## Paikallinen käyttö ja testien ajaminen

Käyttäjän linjaus: ohjelmaa käytetään omalla koneella ja testit ajetaan
paikallisesti. Ilmaisu ei git-testausta tulkitaan GitHub-/etä-CI-ajojen
poisrajaamiseksi; tähän ei rakenneta workflowita, pilvitestipalvelua,
PR-portteja tai julkaisuputkea. Paikallinen Git-versionhallinta on tästä
erillinen kysymys, eikä sen käyttöönottoa tai poistamista päätetä tässä.
Testien paikallinen ajotapa ei poista todellisen mallin, prosessien tai
verkkorajausten testaamista silloin, kun kyseinen toiminto toteutetaan.

## Työpöytä ja kertakäyttöinen koeympäristö

Testaa käyttäjän tavallinen polku ensisijaisesti sovelluksen omassa Electron-ikkunassa
erillisellä paikallisella testiprofiililla. Käytä samoja laskenta-, viesti- ja
peruutustoimintoja kuin käyttöversiossa. Erota synteettinen vastaus oikean paikallisen
mallin näytöstä. Varmista, että kartta toimii ennen vastausta ja virheen jälkeen.
Vaihda havaintoa kesken työn ja tarkista, ettei vanha tulos ilmesty uuteen näkymään.

Pidä järjestelmän verkkolupia, koetiliä tai viimeisen valvojan menetystä koskevat
häiriökokeet verkottomassa kertavieraassa. Vieraan poisto ei osoita isännän
palautumista. Siirry oikeaan sääpyyntöön vain [T09:n ehtojen](../planning/t09-simplification.md)
mukaisesti. Työpöytätesti ei oikeuta avaamaan ulkoyhteyttä, MCP:tä tai uutta kuuntelijaa.

## Testit lähteen vieressä ja yhteinen testipuu

- Yksikkö- ja komponenttitestit ovat testattavan tiedoston vieressä.
- Yhden moduulin integraatiotesti on omistavassa lähdealueessa ja käyttää
  .integration.test.*-nimeä. Usean moduulin yhteistoiminta kuuluu tests/integration/-puuhun.
- Kaikki E2E-testit ja niiden käynnistysapu ovat tests/e2e/-puussa.
  Malliarvioinnit, yhteiset fixturet, mockit ja testiapurit ovat erikseen
  tests/evaluations/-, tests/fixtures/- ja tests/support/-puissa.

```text
packages/domain/src/planning/visibility.ts
packages/domain/src/planning/visibility.test.ts

apps/web/src/features/sky-map/SkyMap.tsx
apps/web/src/features/sky-map/SkyMap.test.tsx

apps/backend/src/modules/planning/application/create-observation-plan.ts
apps/backend/src/modules/planning/application/create-observation-plan.integration.test.ts

tests/integration/assistant/briefing.integration.test.ts
tests/e2e/desktop/observation-plan.spec.ts
tests/evaluations/assistant/observation-plan.cases.json
tests/fixtures/
tests/support/
```

E2E kuvaa käyttäjäpolkua, ei yksittäisen lähdetiedoston varjopolkua.
Lähteen mukana siirtyy sen vieressä oleva testi. Testiperheiden hakukuviot
erotetaan niin, ettei sama tiedosto ajaudu vahingossa useaan ajoperheeseen.
Malliarviointi ei ole E2E-testin synonyymi.

Valinnan peruste on vastuun läheisyys ja yhtenäinen ylläpitotapa.
Sitä ei esitetä yleisesti parhaana AI-kehityksen sijoitteluna:
[Vitestin ohje](https://main.vitest.dev/guide/learn/writing-tests#test-files)
kuvaa sekä lähteen vieressä että omassa hakemistossa olevat testit hyväksyttäviksi.

Tuotantokoodi ei importoi testejä tai tests/-puuta. Testit, testiapurit ja
aineistot rajataan tuotannon käännöksestä sekä toimituspaketista.
Testiapurit eivät avaa testikomentoja tuotannon IPC-rajapintaan.
Generoidut raportit ja ajotulokset keskitetään .artifacts/tests/-puuhun,
reportterien lähdekoodi tests/support/-puuhun. Juureen ei luoda erillisiä
test-reporters- tai raporttikansioita. Näitä hakemistoja ei luoda suunnittelussa.

## Testitasot

| Perhe | Mitä todennetaan |
| --- | --- |
| unit / component | Puhtaat havaintosäännöt, muunnokset, validointi ja UI:n kohdistettu käyttäytyminen; testit lähteen vieressä. |
| integration | Käyttötapaus porttien ja sovittimien läpi; backendin IPC-sopimus ja käyttöoikeusraja, laskentasovitin, säävastauksen tulkinta ja mallivastauksen tarkistus. |
| e2e | Rajatut Electronin käyttäjäpolut, IPC, virhetilat, peruutus ja prosessien hallittu sulkeminen. |
| evaluations | Oikeiden paikallisten mallien laatu, faktatuki, ohjeiden noudattaminen, viive ja muistinkulutus. |
| fixtures / support | Synteettiset aineistot ja testiperheiden yhteiset, rajatut apuvälineet. |

Paketoidun sovelluksen käynnistys-, sammutus- ja uudelleenkäynnistyskoe
suunnitellaan erilliseksi toimituksen tarkistukseksi. Se ei korvaudu
lähdekoodin E2E-ajolla eikä vaadi tuotannon suojausten löysentämistä.

## Testin tai apurin tarve

Tarkista tarve muutoksen yhteydessä. Valitse yksi seuraavista ja perustele
valinta lyhyesti kyseisen työn tuloksessa.

- **Säilytä**, kun osa osoittaa erillisen ehdon, esimerkiksi riippumattoman
  sulkutarkistuksen, hylkäyksen tai keskeytyksestä palautumisen.
- **Yhdistä**, kun vaatimukset, oikeudet ja virhepolut ovat samat ja yhteinen
  toteutus vähentää ylläpitoa. Älä yhdistä käyttöversion ja kokeen oikeuksia.
- **Poista** vasta, kun viittaukset ja paketointi on tarkistettu ja korvaava
  näyttö kattaa myös virhe-, peruutus- ja siivouspolut tai vaatimus on
  erikseen poistunut. Säilytä tulosviitteet ja tarvittava palautusmahdollisuus.

Noudata [siivousrajaa](../../AGENTS.md#siivous-katselmuksessa).
Suunnittelussa kirjataan ehdokas. Kriittinen poisto katselmoidaan erikseen.

## Eristyksen kolme tarkistusvaihetta

Sovittu käyttöversion tarkistusmalli koskee [osien oikeusrajoja](../architecture/security-and-permissions-plan.md#eristetyn-ajotavan-oikeusmatriisin-tavoite).
Vaiheet määrittävät, milloin tarkistukset tarvitaan. Ne eivät ole uusia testiperheitä.

1. **Kehityksessä** osoita sallitut toiminnot ja estot kunkin osan omalla
   prosessilla. Erota sovelluksen hylkäys Windowsin estosta. T09 kokoaa
   [yhteispaketin näytön](../planning/t09-simplification.md#paluu-t09n-verkottomaan-näyttöön).
   T16 varmentaa myös lopullisen toimitusversion.
2. **Asennuksessa ja päivityksessä** tarkista tiedostojen eheys, oikeudet,
   eristysprofiilit ja ympäristön yhteensopivuus. Rajaa uusinnat muutoksen
   vaikutuksiin. Noudata [ajurimuutoksen ehtoja](../architecture/model-execution-profiles.md#ajurimuutoksen-arviointi)
   myös silloin, kun ajuri vaihtui sovelluspäivitysten välillä.
3. **Tavallisessa käytössä** tarkista jokaisessa käynnistyksessä ja ennen
   toimintoa sen edellyttämät oikeudet ja voimassa oleva kokoonpano.
   Pidä tarkistus paikallisena ja kevyenä. Älä käynnistä koko koesarjaa,
   MCP-yhteyttä tai sääpyyntöä tarkistusta varten. Estä epävarma toiminto
   [virherajauksen](../product/observing-session-use-cases.md#sovittu-toiminta-ilman-paikallista-mallia) mukaisesti.

## Natiivikomponenttien testien ajaminen Nodesta

Node/Vitest omistaa kokeen ohjauksen ja rajatut tiedostohavainnot. Kun
koe tarvitsee natiivin muutoksen, se kutsuu sovelluksen olemassa olevaa,
pakettiin sidottua CLI-operaatiota. Natiivia toteutusta ei kirjoiteta
JavaScript-kopioksi testejä varten eikä tuotannon rajapintaan lisätä
yleistä testikomentoa. Erillistä natiivia tarkistusohjelmaa ei tehdä
pelkkää tilan tai lokitietueen lukemista varten.

Yhteinen havaintoapu säilyy `tests/support/`-puussa. Se lukee kiinteän
sallitun tavumäärän samasta kahvasta, tarkistaa tiedoston havainnot ennen
lukua ja sen jälkeen sekä sulkee kahvan myös virheessä. Tietueen eheys ja
vertailtavat kontekstikentät erotetaan käyttöjärjestelmän oikeusnäytöstä.
Mockilla havaittu muutos tai tiedoston eheä checksum ei todista Windowsin
ACL:ää, tokenia, Jobia, delete-sharingia tai prosessin päättymistä.

Oikeat tiedosto- ja prosessikokeet, deterministiset I/O-mocktestit ja
ajamatta jääneet natiivitapaukset raportoidaan erikseen. Vanha tapaus
merkitään korvatuksi vasta vastaavan oraakkelin ja toteutuneen näytön
perusteella. Sovelluksen prosessirajoja tai hyväksymisehtoja ei väljennetä
testiajurin vaihdon yhteydessä. Kokeet eivät käytä oikeaa käyttäjäaineistoa.

Natiivin recover-CLI-koesarjan yhteinen omistaja säilyttää alkuperäisen
operaatiolupauksen, keskeneräisen tiedostotyön ja palautuneen lapsikahvan myös
testikehyksen aikakatkaisussa. Sen afterAll sulkee uuden työn portin ensin,
havainnoi vain jo omistettuja töitä ja kirjoittaa erillisen loppukuitin.
Myöhäinen sulku ei muuta alkuperäistä epäonnistumista onnistumiseksi.
Ajamaton, aikakatkaistu ja ilman loppukuittia jäänyt tapaus erotetaan
läpäisystä. Toteutuksen ja näytön omistaa
[natiiviapurien käynnistysvalvoja](../architecture/native-launch-supervisor.md#node-koesarjan-omistus-ja-protokollan-ajonäyttö).

Sekä Node että mahdolliset sen käynnistämät viralliset työkalut kuuluvat
lähde- ja työkalupinneihin. Mahdollisuuksien mukaan työkalu käynnistetään
suoraan, jotta todellinen prosessikahva ja poistuminen voidaan havaita.
Testiapurit ja kokeiden raportit eivät kuulu toimitettavaan sovellukseen.

## Ensimmäinen tekninen hyväksymiskoe

Käyttäjä valitsi 3.11.2026 rajatun mallikokeen ennen koko käyttöliittymän
viimeistelyä. Ensimmäinen pari on 4B- ja 8B-kokoluokka.
[Lukitut kokeen lähtötiedot](../experiments/model-pilot.md) omistavat
paketit, synteettiset tapaukset, oikeusprofiilin ja tulosten kirjaustavan.

T03 todentaa sovelluksen oman mallisovittimen ja jonon integraation.
T04:n laatuvertailu käyttää erillistä tests-puun UtilityProcess-ajuria,
samaa lukittua SDK:ta ja tarkistettuja GGUF-/template-profiileja sekä
4B/8B:lle yhteisiä generointiasetuksia. Se lisää vain testiin annetun
historian, JSON-grammatiikan ja mittaukset; se ei laajenna tuotannon
IPC:tä tai todenna UI-/MCP-integraatiota. Sama vakioitu havaintopaikka,
aika, taivastiedot ja sääfixture annetaan kummallekin mallille. Oikeaa sää-APIa tai käyttäjän
keskusteluja ei tarvita. Tuotannon kartan ja käyttöliittymän viimeistely
ei ole tämän teknisen kokeen edellytys.

Ensimmäisen toimivan mallipolun hyväksymisehdot:

- Malli kertoo annetusta aineistosta suomenkielisen katsauksen ja vastaa
  jatkokysymykseen. Kohde, aika, suunta ja sää eivät muutu keksityiksi faktoiksi.
  Puuttuva tieto ilmaistaan.
- Sovittu määrämuotoinen vastaus tai työkalupyyntö on tarkistettavissa.
  Työkalun nimi ja argumenttien merkitys ovat oikein; backend hylkää
  luvattoman tai virheellisen pyynnön. Tarkat koetapaukset määritellään erikseen.
- Mallin vaihto, oman työn peruutus, latausvirhe ja moottorin kaatuminen
  käsitellään hallitusti. Sovelluksen sulku ei jätä sen omia prosesseja.
- Rajatun MCP-kokeen yhteys, koepyyntö, peruutus ja sulkeminen todennetaan
  sovitun kehitysyhteyden kautta; suljettua yhteyttä ei ohiteta testiajurilla.
- Molempien mallien asetukset, tulokset ja toistetut viive- sekä RAM-/VRAM-
  mittaukset kirjataan. Toimiva ja hylätty tapaus sekä ajamaton tarkistus
  erotetaan raportissa. Mallin sopivuutta tai nopeutta ei oleteta.

Suorituskyvyn tavoiterajat ovat avoimia, kunnes niistä sovitaan; pelkkä
mittaustulos ei ole hyväksyntä tuotantokäyttöön. Koe ei korvaa varsinaisen
käynnistyspolun E2E:tä, paketointikoetta tai OS-eristyksen näyttöä.
Muiden testitasojen jako ja koko havaintopolun riskit säilyvät alla.

## Ensimmäisen havaintopolun tärkeät tapaukset

- Tavallinen havaintoilta ja vain osa aikavälistä sopiva kohde.
- Kohde horisontin tai määritellyn esteen takana.
- Kohde nousee tai laskee kesken aikavälin.
- Riittävä pimeys puuttuu; korkean leveysasteen yö ei ole aina pimeä.
- Paikallinen keskiyö, aikavyöhyke ja kesäajan vaihtuminen.
- Tarkista puuttuva, vanhentunut, virheellinen ja myöhäinen sää. Jätä
  [osittaisen ennusteen](../product/observing-session-use-cases.md#osittainen-ennuste-katsauksessa)
  aukkotunti tuntemattomaksi sekä näkymässä että mallin aineistossa.
  Varmista, ettei palvelun vapaata tekstiä välitetä mallille.
- Tarkista [säähaun käynnistäjät](../product/observing-session-use-cases.md#uc-04-sääpäivitys)
  verkottomasti laskemalla sääsovittimelle välitetyt haut. Tavallinen
  automaattikäynnistys tuottaa yhden haun, manuaalinen nolla. Tarkista
  kummassakin tilassa käynnistyksen jälkeen, että keskustelun ehdotus ei lisää
  hakuja ja käyttäjän painallus lisää yhden muuttamatta käynnistysasetusta.
  Vanhentunut tai jo käytetty ehdotus, mallin väite hyväksynnästä, historian
  avaaminen ja MCP-pyyntö eivät tuota hakuja. Tarkista myös suora painallus
  ilman mallia. Paikanvaihto mitätöi ehdotuksen. Päällekkäinen pyyntö ei
  käynnisty eikä jää jonoon. Tarkista työntekijän sulku jokaisen haun jälkeen.
- [Keskeytyneen säähaun](../product/observing-session-use-cases.md#kaatuminen-kesken-säähaun)
  jälkeen epävarma siivous estää myös painikkeesta tehdyn haun. Varmistetun
  palautumisen jälkeen vanha pyyntö ei jatku, uusi painallus toimii ja
  automaattihaku jää väliin vain kerran. Tarkista asetuksen säilyminen
  ja seuraavan normaalin käynnistyksen hakumäärä.
- Tuntematon välineen ominaisuus ei muutu keksityksi tarkaksi arvoksi.
- Malli keksii kohdetunnisteen, väärän ajan tai aineiston vastaisen väitteen.
- Malli tai muistiinpanoteksti yrittää ohjata luvattomaan työkalukutsuun.
- Avustajan tai kehitysportin pyyntö ei muuta asetuksia tai tallennettuja
  havaintopaikkoja eikä poista historiaa; mallin väite käyttäjän hyväksynnästä
  ei kelpaa oikeudeksi. Hyväksytty käyttöliittymäpolku toimii edelleen
  [pysyvien muutosten sopimuksen](../architecture/security-and-permissions-plan.md#avustajan-käynnistämät-pysyvät-muutokset) mukaisesti.
- API- ja IPC-pyyntö sisältää ylimääräisiä kenttiä, väärän tyypin tai liian
  suuren aineiston. Ulkoiset URL:t ja verkkokuvien lataus estyvät.
- Väärä, puuttuva tai edellisen käynnistyksen istunto ei kelpaa backendille.
  Session salaisuus ei tule rendereriin tai lokeihin.
- Mallin tai backendin käynnistys epäonnistuu, työ perutaan tai sovellus
  suljetaan kesken ajon. Uusi käynnistys onnistuu ilman orpoprosesseja.
- Säätyöntekijä ei hyväksy muuta tarjoajaa, vapaata URL:ia tai ylimääräistä dataa.
- [Mallin kehitysyhteys](../architecture/local-model-plan.md#kehitys--ja-diagnostiikkarajapinta-paikalliseen-malliin)
  on oletuksena suljettu. Luvaton asiakas, vanha istunto ja tuntematon operaatio
  hylätään; sulkeminen ja uudelleenkäynnistys mitätöivät yhteyden oikeuden.
  Oikean stdio-MCP-asiakkaan kanssa kokeillaan työkalujen listaus, koepyyntö,
  peruutus ja sulkeminen. Pelkkä suora funktiokutsu ei todista MCP-yhteyttä.
- Asetusten kehitysyhteyskytkin estää uudet kutsut ennen kanavan sulkemista,
  mitätöi vanhat oikeudet, peruu jonossa ja ajossa olevat MCP-työt ja estää
  myöhäisten tulosten palautumisen. UI:n työt jatkavat toimintaansa.
  Uudelleenavaus ei hyväksy vanhaa oikeutta. Codexin enabled-asetus ei
  ohita sovelluksen pois-kytkintä. Uusi sovelluskäynnistys alkaa suljettuna.
- Sovellus sulkeutuu myös avoimen MCP-yhteyden ja kesken olevan malliajon
  aikana. Kehitysyhteys mitätöityy; MCP:n irtoaminen peruu vain sen omat työt.
  UI- ja MCP-pyynnöt käyttävät samaa mallijonoa myös samanaikaisessa kokeessa.
- Mainin tai backendin pakotettu päättyminen, osittain epäonnistunut käynnistys
  ja uusi käynnistys eivät jätä mallia tai säätyöntekijää orpoprosessiksi.
  Tarkistus koskee omistettuja prosesseja; muiden sovellusten prosesseihin
  ei kosketa. Varmennetun mallisulun jälkeen tarkista kartta, laskentakortit,
  paikallinen aikasiirto ja sääpainike niiden omien ehtojen mukaan.
  Jos koko sovelluksen suojaus jää epävarmaksi, varmista hallittu pysähdys.
- Kehityskokeen koko-, aika- ja jonorajat sekä oman pyynnön peruutus toimivat.
  Mallin työkalupyyntö ei tee sää-, tiedosto- tai käyttöliittymätoimintoa.
  Tuloste tai loki ei sisällä automaattisesti käyttäjäaineistoa tai salaisuuksia.

Laskennan vertailuaineisto sidotaan tunnettuun lähteeseen, versioon ja
toleranssiin. Pelkkä saman laskentafunktion kutsuminen testissä ei ole
riippumaton oikeellisuuden todiste. Käytännön havaittavuutta ei sekoiteta
pelkkään geometriaan.

Tallennusmuutoksen hyväksymisehdot johdetaan
[tiedon elinkaaren sopimuksesta](../architecture/data-lifecycle-plan.md).
Säilyminen, historian rajattu käyttö, poistamisen vaikutus mallikontekstiin
ja keskeytyksestä palautuminen todennetaan synteettisellä aineistolla.
Tarkista T13:ssa mallille annettu aineisto. Aiemman keskustelun kysymykseen
liittyvä havainto löytyy lähteineen ja aikoineen. Asiaan kuulumaton viesti
ja poistettu keskustelu jäävät pois. Varmista erikseen, ettei malliprosessi
pääse itse lukemaan historiatallennetta.

Mallinvaihdon toteutuessa varmennetaan erikseen:

- Vaihto ei jätä kahta malliprosessia tai vanhan mallin tehtäviä käyntiin.
  Myöhästynyt tulos ei näy uuden mallin vastauksena.
- Keskustelun rajattu tekstikonteksti voidaan koota uudelle mallille,
  mutta toisen mallin tai MCP-kokeen laskentakontekstia ei käytetä uudelleen.
- Latausvirhe näkyy, kartta ja laskenta toimivat eikä synny mallilatausta
  verkosta. Avustaja tai MCP ei voi muuttaa asetusten mallivalintaa.

Ulkoisen mallikansion toteutuessa varmennetaan, että uusi tiedosto on
vain ehdokas ja tuettu malli voidaan lisätä ilman sovelluksen buildia.
Vioittunut, yhteensopimaton, poistettu tai tarkistuksen jälkeen vaihdettu
tiedosto käsitellään hallitusti. Malliprosessin luku- ja kirjoitusrajat
sekä linkkien ja verkkopolkujen esto testataan todellisella eristyksellä.

## Toistettavuus ja ajamisen rajaus

Tavalliset automaattitestit toimivat ilman internetiä tai ladattua
kielimallia. Aika, paikat, sää ja mallivastaukset ovat vakioituja fixtureita;
kellon nykyhetkeen tai oikeaan käyttäjäprofiiliin ei nojata.

Paikallisen verkkokokeen palvelin sidotaan nimenomaiseen loopback-osoitteeseen.
Kokeen omistaja sulkee oman kuuntelijansa ja sen omistavan prosessin myös
virheen, aikakatkaisun ja peruutuksen jälkeen. Se tarkistaa prosessin
päättymisen ja saman osoitteen, portin ja prosessin kuuntelurivin poistumisen.
Erikseen sovittu tilapäinen palomuurisääntö poistetaan ja poisto tarkistetaan.
Myös tarkastajalle tai testiajajalle annetussa toimeksiannossa nimetään
kokeen omat resurssit ja niiden sulun tarkistus.

Oikean sääpalvelun ja kielimallin kokeet käynnistetään erikseen. Niistä
kirjataan aineisto, moottori- ja malliversio, kvantisointi, kontekstikoko,
ajat ja tulokset. Yhden mallin ja usean roolin hyötyä verrataan samalla
aineistolla. Skeeman tai lähdetunnisteen läpäisy ei yksin todista vastauksen
semanttista oikeellisuutta.

Mallivertailussa erotetaan kaksi kysymystä:

- Mallikoko: Qwen3 4B/8B/14B samalla kvantisointiperiaatteella ja samoilla
  tehtävillä, kun resurssit riittävät. Käyttäjän vahvistama aloitus on
  4B ja 8B. Poro ja Ministral ovat erillisiä malliperheverrokkeja.
- Kvantisointi: sama 14B-lähtömalli Q4_K_M- ja IQ3_M- tai Q3_K_M-muodossa.
  Lähtörevision ja muunnosputken tulee vastata toisiaan mahdollisuuksien
  mukaan. 14B IQ3 vastaan 8B Q4 on käytännön pakettivertailu, jossa sekä
  koko että tarkkuus muuttuvat.

Käytetään yhteistä pientä suomenkielistä aineistoa: laskettujen taivastietojen
ja sääfixturen tulkinta, työkalun ja argumenttien valinta, puuttuva tieto
sekä vapaa tähtitieteen selitys. JSON-muoto, argumenttien oikeellisuus ja
vastauksen faktat pisteytetään erikseen. Skeemarajoitettu generointi ja
mallin oma työkalukutsutila kirjataan erillisiksi ajotavoiksi, jos molempia
kokeillaan. Chat-template, thinking-asetus ja muut generointiasetukset
sidotaan tulokseen.

Mitataan kylmä lataus, lämpimän ajon ensimmäisen vastauksen viive,
kokonaisviive, RAM-/VRAM-huippu ja käytetty CPU/GPU-jako. Ajot toistetaan;
yksi nopea vastaus ei osoita mallin paremmuutta. Mallin soveltuvuus
varmennetaan aina käyttötapauksen ja tuettujen laitteiden perusteella.

Prosessikokeessa erotetaan toimintakyky ja oikeuksien rajaus.
Varmennetaan todellinen CPU/GPU-ajotapa, kaatuneen lapsen käsittely,
OOM-virhe, peruutus, toistuva mallinvaihto ja sulku. VRAM:n palautuminen
mitataan. Täydellistä tai välitöntä palautumista ei oleteta. Varmenna
käytetty laskentatausta ajosta. CUDA-virheessä varmista, että siirtyminen
eristettyyn CPU-ajoon vaatii käyttäjän valinnan ja hyväksytyt CPU-ehdot.

Tarkista [käyttöversion ajotavat](../architecture/model-execution-profiles.md#sovitut-valinnat)
myös päivityksessä. Tarkista käyttöpaketin sisällöstä, että tavallisen
ajon käynnistyspolut puuttuvat. Tavallinen ajo ei saa käynnistyä vanhalla
asetuksella, IPC-pyynnöllä tai virheestä palautuessa. Varmista, että
käynnistin torjuu tukemattoman valinnan myös käyttöliittymän ulkopuolelta.
Sovi ympäristö ja oikeudet ennen erillistä kehitysvertailua ilman
eristystä. Vertailu ei todista käyttöversion verkkokieltoa.

Ennen offline- tai verkkorajauksen valmiiksi toteamista testataan
[turvallisuussuunnitelman oikeudet](../architecture/security-and-permissions-plan.md)
todellisilla eristetyillä prosesseilla. Pelkkä mockin ohittama verkkokutsu,
CSP tai funktiotesti ei todista eristystä. Kokeissa varmistetaan:

- Säätyöntekijän sallittu FMI-pyyntö toimii ja sen muut verkkokohteet
  estyvät. Muiden roolien ulospääsy estyy myös suoralla IP-osoitteella,
  IPv6:lla, DNS:llä ja välityspalvelimen
  tai paikallisen palvelun kautta. Testataan myös luvattomat LAN-yhteydet.
  Sallitun paikallisen mallikanavan poikkeus ei avaa yleistä loopback-pääsyä.
- Säätyöntekijän lupa ei avaudu backendille tai Electronin muille
  apuprosesseille. Rajat säilyvät lapsiprosessissa, kaatumisessa,
  uudelleenkäynnistyksessä ja paketoidun sovelluksen CPU/GPU-ajossa.
- Vieras IPC/MCP-asiakas, väärennetty kutsujarooli, vanha oikeustodiste ja
  toisen työn peruutus torjutaan. Oikeustodisteita ei päädy koetuloksiin.
- Mallin tai API-aineiston ohje, ylimääräinen kenttä, uudelleenohjaus tai
  XML:n ulkoinen entiteetti ei avaa uutta oikeutta tai verkkokohdetta.
- UI:n synteettinen merkkitieto ei esiinny erillisessä MCP-kokeessa, eikä
  MCP-kokeen aineisto seuraavassa UI-vastauksessa. Koe toistetaan eri
  järjestyksissä ja peruutuksen jälkeen saman mallimoottorin kanssa.
- Malli ja säätyöntekijä eivät lue koeprofiilin ulkopuolista tiedostoa.
  Epäonnistunut eristyksen käyttöönotto ei käynnistä verkkokäyttöä.

Ajon näyttö erottaa sovelluksen hylkäämän pyynnön käyttöjärjestelmän
estämästä yhteydestä. Käytetään hallittua koepäätepistettä ja synteettistä
aineistoa; tulos sidotaan täsmälliseen sovellus- ja eristyskokoonpanoon.

Testit käyttävät omia tilapäisiä datajuuria ja paikallisia portteja.
Jokainen käynnistetty prosessi, palvelin ja ajastin suljetaan myös virheessä.
Käyttäjän havaintopaikat ja havaintopäiväkirja eivät ole testiaineistoa.

## T05:n kehitysyhteyden näyttö

Rajattu MCP-koe käyttää SDK:n oikeaa stdio-asiakasta Electron-E2E:ssä.
Omistajuuden, katkaisun ja autentikoinnin deterministiset kokeet käyttävät
synteettistä mallityöntekijää. Oikean 4B-mallin UI/MCP-merkkikoe ja
peruutuksen jälkeinen erottelu kuuluvat erikseen käynnistettävään test:model-ajoon.
Windowsin DACL, kesken descriptor-kirjoituksen tuleva sulku, kontrollitulva,
takavastepaine ja tavurajoiltaan sallitut yhdistetyt kehykset testataan erikseen.
[Käyttöohje](../development/mcp.md) omistaa komennot ja paikalliset raporttipolut.
Näyttö ei tarkoita tämän chatin Codex-liitäntää tai OS-verkkorajan hyväksyntää.

## Tarkistusten raportointi

Muutos ajetaan ensin sen vastuuseen kohdistuvilla testeillä. E2E ja oikean
mallin mittaukset tehdään, kun muuttunut käyttäjäpolku tai riski niitä tarvitsee.
Laajaa matriisia ei ajeta pelkän dokumentaatiomuutoksen vuoksi.

1. **Määritä hyväksymisehto ennen ajoa.** Nimeä ratkaistava kysymys ja havainto,
   joka osoittaa ehdon täyttyvän. Kerro, miten onnistuminen, hylkäys tai
   epäselvä tulos vaikuttaa seuraavaan päätökseen.
2. **Hyödynnä edelleen pätevä näyttö.** Vertaa aiemman kokeen versiota,
   ympäristöä ja kattavuutta ehtoon. Uusi vain muutoksen vaikutusalueeseen,
   uuteen hypoteesiin tai puuttuvaan näyttöön liittyvät kokeet. Kirjaa syy.
   Jos ehto vaatii saman paketin, eri koontien tuloksia ei voi yhdistää sen näytöksi.
3. **Perustele uusi testiapuri ennen toteutusta.** Nimeä puuttuva havainto ja
   selitä, miksi sitä ei saada sovelluksen omalla käyttäjäpolulla tai nykyisillä
   testeillä. Käytä [samoja perusteita](#testin-tai-apurin-tarve)
   muuttaessasi aiempaa apuria. Valitse pienin ratkaiseva testijoukko.

Erota valmistelun, sovelluksen ja ulkoisen palvelun tulokset. Kirjaa viimeinen
todella saavutettu vaihe. Noudata [suunnan tarkistuksia ja pysähtymisehtoja](../../AGENTS.md#suunnan-tarkistus-ja-raportointi).
Tarkistus ei anna lupaa uusia kertakoetta. Osakoe ei korvaa oikean runtimen, eristyksen
tai paketin hyväksyntää. Katselmoi muutos vaikutuksineen riippumattomasti
työohjeen mukaisesti.

Viimeistele pakolliset sopimukset ja koesuunnitelma ennen lopullista
paikallista hyväksyntäajoa. Sido kuitti base-revisioon, testatun
lähdesulkeuman tarkisteisiin ja testatun paketin tarkisteeseen myös
likaisessa työpuussa. Muutos mitattuun lähteeseen tai pakettiin tarvitsee
vaikutusta vastaavan uudelleentodennuksen.

Kirjaa ajettu komento, tulos ja testaamatta jäänyt. Säilytä ensimmäisen
virheen havainto; korjauksen jälkeinen vihreä ajo ei selitä alkuperäistä syytä
automaattisesti. Nykyiset testiperheet ja komennot kuvataan kehitysohjeessa.

Testimäärä raportoidaan nimetystä ajosta ja sen kohdejoukosta.
Testitiedostojen määrä ei ole testitapausten määrä. Parametrisoidut tapaukset,
eri projektien/selainten ajot ja uusinnat eritellään tarvittaessa;
lukumäärä ei yksin osoita testien hyödyllisyyttä tai kattavuutta.

## Natiivin Windows-eristyksen erillinen koe

T09a:n tests/e2e/isolation/-koe ajetaan erikseen omalla run.ps1:llä.
Se ei kuulu tavalliseen test:e2e-ajoon: koe luo uniikin oman
AppContainer-profiilin ja muuttaa vain oman staged-aineistonsa oikeuksia.
Menetelmän, tarvitun olemassa olevan kääntäjän, siivouksen ja näyttörajan
omistaa [eristyskokeen ohje](../experiments/windows-isolation-probe.md).
