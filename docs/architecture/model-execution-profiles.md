# Mallien ajotavat ja toimitettava runtime

Tämä dokumentti kuvaa mallin ja ajotavan valinnat sekä niiden toteutusjärjestyksen.
Mallikirjaston ja profiilien sopimuksen omistaa
[paikallisen mallin suunnitelma](local-model-plan.md).
Oikeusmatriisin ja luottamusrajat omistaa
[turvallisuussuunnitelma](security-and-permissions-plan.md).
Issue #10 pysyy avoimena, kunnes sen ajonaikainen näyttö on olemassa.

## Sovitut valinnat

**Käyttöversio sallii vain käyttöjärjestelmätasolla eristetyn malliajon.**
Malliprofiilin (esimerkiksi 4B tai 8B) tai laskentataustan vaihtaminen
säilyttää oikeusrajat. Kumpikin ajotapa tarvitsee oman hyväksymisnäytön.

| Ajotapa | Tarkoitus | Hyväksymisehto |
| --- | --- | --- |
| Eristetty CPU | Ensimmäinen toimitettava perusta ilman GPU-vaatimusta. | Rajattu malliprosessi, tiedosto- ja verkkokiellot sekä oikea vastaus, peruutus ja sulku. |
| Eristetty CUDA | GPU-kiihdytys samoilla tiedon ja verkon rajoilla. | Oma näyttö täsmällisestä moottori-, CUDA- ja käyttöjärjestelmäkokoonpanosta. |

Tavallinen CPU- tai CUDA-ajo kuuluu vain erilliseen kehitysvertailuun.
Tämä rajaus korvaa aiemman mahdollisuuden valita tavallinen ajo
käyttöversiossa vahvistuksella. Jätä sen käynnistyspolut pois
käyttöpaketista. Myös käynnistimen on hylättävä tällainen valinta,
vaikka se löytyisi vanhasta asetuksesta tai tulisi IPC-viestissä.

Jos eristystä ei voida vahvistaa, pidä malliajo estettynä. Eristys-,
lataus-, muisti- tai CUDA-virhe ei koskaan oikeuta heikompaan suojaukseen.
Kerro käyttäjälle syy ja tarjoa vain hyväksyttyjä eristettyjä vaihtoehtoja.
Muut toiminnot noudattavat [käyttötapausten virherajausta](../product/observing-session-use-cases.md#sovittu-toiminta-ilman-paikallista-mallia).

## Ajurimuutoksen arviointi

Kun sovellus havaitsee GPU-ajurin vaihtuneen, sovelletaan sovittua
vaihtoehtoa B osana [kolmea tarkistusvaihetta](../ai/testing-rules.md#eristyksen-kolme-tarkistusvaihetta).
Ennen CUDA:n käyttöönottoa arvioi, mitkä aiemmat tulokset pätevät edelleen.
Salli CUDA vain, jos ennalta määritellyt paikalliset yhteensopivuus- ja
turvallisuustarkistukset kattavat muutoksen vaikutukset ja kaikki ajotavan
ehdot täyttyvät. Onnistunut GPU-laskenta yksin ei osoita eristystä.

Jos vaikutusta ei tunneta tai tarkistus jää puutteelliseksi, pidä CUDA
pois käytöstä laajempaan tarkistukseen asti. Kerro syy ja tarjoa eristettyä
CPU-ajoa vain, jos sen omat ehdot täyttyvät. Älä vaihda ajotapaa käyttäjän
puolesta. Määrittele ennen toteutusta tuetut muutokset ja niihin riittävät
tarkistukset. Menettely ei korvaa ensimmäistä hyväksymisnäyttöä.

## Valinnan omistaja ja vaihtuminen

Luotettu main omistaa hyväksyttyjen malliprofiilien ja toteutettujen
ajotapojen suljetun luettelon. UI käyttää nimettyä asetuskutsua; raaka polku,
komento tai asiakkaan ilmoittama oikeusprofiili ei kelpaa käynnistysluvaksi.
Malli, mallivastaus, backendin mallityö ja MCP eivät muuta ajotapaa.

Ensimmäisen asetustoteutuksen valinta tulee voimaan seuraavassa
sovelluskäynnistyksessä. UI näyttää aktiivisen ja seuraavaksi tallennetun
valinnan erikseen. Puuttuva tai virheellinen asetus ei aktivoi tavallista
ajoa. Tiedostopolun ja mallivalinnan tallennuksen tarkka sopimus sekä
puuttuvan painon käsittely kuuluvat T14:ään ennen sen toteutusta.

### Ajotavan vaihtaminen kesken istunnon

Välitön vaihto ilman uudelleenkäynnistystä on erillinen myöhempi työ:
uudet UI/MCP-työt estetään, vanhat työt perutaan, omistettujen prosessien
poistuminen varmistetaan ja vasta sitten aktivoidaan uusi istunto.
Jonossa olevaa työtä ei siirretä toiselle oikeusprofiilille.

## Yhteinen sopimus ja sovittimet

Backendin käyttötapaukset riippuvat mallityön portista. Mainin käynnistäjä
valitsee sallitun runtime-sovittimen. Malliprosessi vastaanottaa rajatut
initialize/run/cancel/ping/shutdown-viestit, mutta ei valitse omia oikeuksiaan.
Käynnistäjä todentaa OS-profiilin erikseen; työntekijän ready tai oma
ilmoitus eristyksestä ei ole oikeusnäyttö.

Node-pohjaisen työntekijän elinkaari erotetaan Electron-entrypointista.
Ydin ei importoi Electronia tai natiivikirjastoa. Samat protokollan ja
elinkaaren hyväksymistapaukset kohdistetaan myös mahdolliseen natiiviseen
työntekijään; C++-toteutus ei automaattisesti käytä TypeScript-ydintä.

Sulku peruu työn ja odottaa natiivioperaation päättymisen ennen disposea.
Omistajan aikaraja ja pakotettu prosessisulku rajaavat jumittuneen operaation.
Odottamaton generoinnin tai kontekstin vapautuksen promise-hylkäys lopettaa
työntekijän; epävarmassa tilassa olevaa moottoria ei käytetä uudelleen.
Vain nykyinen lapsi ja istunto saavat muuttaa mainin tilaa.
Nykyisen SDK-sovittimen mallin laskentasäikeiden raja on enintään kuusi ja enintään
prosessille saatavilla oleva rinnakkaisuus (`os.availableParallelism()`).
Näin yhden suorittimen koerajaus huomioidaan myös SDK:n kontekstin
laskennassa. Asetus ei rajoita kaikkia Node- tai kirjaston apusäikeitä,
eikä se ole lämpötila- tai kokonaismuistiraja.

## Varhaisen Windows-koepaketin CPU-runtime

T09:n eristetty CPU-ajotapa käyttää staattista natiivia llama.cpp-työntekijää
(`tahtiapuri-native-cpu-static-v1`). Koepakettiin kuuluvat käynnistäjä,
työntekijä, lukitun lähderevision MIT-lisenssi ja tarkisteet sisältävä
`runtime.json`. [Moottorin alkuperä](../experiments/native-cpu-model-probe.md)
ja [mallittoman viestintäkokeen tulokset](../experiments/native-transport-probe.md)
ovat eri näyttöjä. Nykyisen paketin 4B-malliajo vahvistettiin lisäksi
alkuperäisen Electron-sovelluksen kautta. T15 kokoaa lopullisen asennuksen
ja T16 todentaa sen kyseisellä toimituskokoonpanolla.

### Valinnan tausta

Omaa korjattua Node-haaraa ei valita ylläpidettäväksi tuotteen riippuvuudeksi.
Aiempi Node-/SDK-koe säilyy tutkimusnäyttönä.
T09:n alkuvaiheessa vertailtiin virallista Node-runtimea ja pientä
natiivia llama.cpp-työntekijää.

Tarkistus 4.11.2026: [virallisen Node-jakelun luettelo](https://nodejs.org/dist/index.json)
ilmoittaa nykyisille v24/v26-julkaisuille libuv 1.52.1:n.
[Upstream-issue](https://github.com/nodejs/node/issues/66374)
kuvaa AppContainerin lapsiprosessiputkien ongelman ja libuv 1.53.0:n korjauksen.
Päivityksen saatavuus tarkistetaan uudelleen runtime-valinnassa.
Tämä ei yksin todista uuden runtimen LPAC-, IPC- tai SDK-yhteensopivuutta.

Natiivityöntekijän viestikanava erotetaan natiivikirjaston lokitulosteista.
Kanavan tunnistus, sanomakoon rajat, katkennut yhteys, käynnistysvirhe ja
koko omistetun prosessipuun sulku testataan ennen mallipainojen lataamista.
[Natiivin viestintäkokeen](../experiments/native-transport-probe.md) koebinäärit
erottavat tämän kuljetusnäytön malliruntimen ja koko sovelluksen hyväksynnästä.

[Natiivin CPU-mallin koe](../experiments/native-cpu-model-probe.md) käyttää
lukittuun, muuttamattomaan llama.cpp-lähderevisioon perustuvaa omaa
CPU-rakennusta ja yhteistä natiivia käynnistintä. Virallinen b12110-binääri
säilyy aiempana verrokkina.
Se ei vielä vaihda sovelluksen ajotapaa tai hyväksy koko oikeusrajaa.

[Natiivin sovittimen sopimus](native-model-runtime.md) kuvaa T09j:n jaetut
Windows-käynnistysosat, tavurajat ja backendin aikakatkaisun sulkuportin.
T09k liittää natiivin CPU-hostin kehityksen main-entrypointiin.
Backendin jono ja run/cancel-portti säilyvät. Vanha SDK-/UtilityProcess-polku
toimii erillisenä verrokkina. Asetuksista voi tallentaa eristetyn CPU- tai
CUDA-ajotavan koepaketin seuraavaa käynnistystä varten.
Koko paketin oikeusnäyttö on avoin.

## CUDA-ajon LPAC-selvitys

**Suositus #33:een.** Arvioi seuraavassa verkottomassa yhteiskokeessa
nykyistä CUDA-työntekijän AppContainer-profiilia ilman lisäkyvykkyyksiä.
Profiilin valinta odottaa omistajan päätöstä. Käyttöön hyväksyminen vaatii
edelleen [oikeusrajat](security-and-permissions-plan.md#eristetyn-ajotavan-oikeusmatriisin-tavoite)
ja [saman paketin näytön](../planning/t09-simplification.md#paluu-t09n-verkottomaan-näyttöön).
Pidä F vertailuna. Epävarmassa tilanteessa CUDA jää pois käytöstä.

- **Ajurin käynnistys.** Tavallinen verrokki ja AppContainer löysivät
  CUDA-laitteen. Kolmessa vaiheittain kirjatussa LPAC-yrityksessä viimeinen
  havainto oli vaihe 3 ennen laitehakua. Paikallinen koeraportti liittää sen
  [ajurin alustukseen](https://docs.nvidia.com/cuda/cuda-driver-api/group__CUDA__INITIALIZE.html).
  Myös esilatauksen poiskytkentää pyytänyt koe päättyi samaan
  [muistinkäyttöpoikkeukseen](https://learn.microsoft.com/en-us/shows/inside/c0000005).
  Vanhojen koetyöntekijöiden lähdetarkisteet poikkeavat nykyisestä.
  Kaatumisen syy ja LPAC:n yleinen soveltuvuus jäivät avoimiksi.
- **Toteutunut eristys.** Molemmissa eristetyissä ajuriverrokeissa havaittiin
  matalan eheystason AppContainer ja nolla kyvykkyyttä.
  [LPAC-tilan](https://learn.microsoft.com/en-us/windows/win32/api/winnt/ne-winnt-token_information_class)
  kysely palautti virheen 87. Käynnistyspyyntö ei yksin vahvista tilaa.
  [Tavallisen AppContainerin](https://learn.microsoft.com/en-us/windows/win32/secauthz/implementing-an-appcontainer)
  laajemmat oletusoikeudet on huomioitava myös ilman lisäkyvykkyyksiä.
- **Vertailu Chromiumiin.** [Windowsin mallipalvelun käytäntö](https://chromium.googlesource.com/chromium/src/+/refs/heads/main/sandbox/policy/win/sandbox_win.cc#398)
  lisää asennustiedostojen ja rekisterin lukuun liittyviä kyvykkyyksiä.
  Mallipalvelun oma haara ottaa käyttöön LPAC:n ja laiteilmoitukset sekä
  kutsuu asennustiedostoille erikseen menetelmää `AddImpersonationCapability`.
  [Dawnin ja WebGPU:n käyttö](https://chromium.googlesource.com/chromium/src/+/refs/tags/122.0.6261.63/services/on_device_model/pre_sandbox_init.cc#23)
  on esimerkki eri laskentapolusta. Se ei osoita CUDA-ajurin toimivuutta
  eikä perustele uusien oikeuksien myöntämistä Tähtiapurille.

[Vertailupaketin laskenta ja oikeudet](../planning/t09-evidence.md#cuda-profiilin-vertailun-näyttö)
riittivät jatkosuositukseen neljän aktiivisen tunnin rajan sisällä.
Uutta ajurikoetta ei tehty. Palaa LPAC-vaihtoehtoon vain, jos uusi koe
voi varmistaa saman työntekijän todellisen LPAC-tilan ja paikantaa, kuinka
pitkälle ajurin alustus etenee. Älä lisää oikeuksia tai vaihda ajotapaa
automaattisesti.

## Toteutusjärjestys ja näyttö

1. Yhteinen viesti- ja elinkaarisopimus sekä nykyisen työntekijän sulkuvirheet.
2. Toimitettavan CPU-runtimen rajattu viestintäkoe eristyksessä ilman mallia.
3. Oikea pieni CPU-malliajo, rajatut tiedostot, verkkokiellot ja virhe-/sulkutapaukset.
4. Mainin ajotapavalinta ja backendin/MCP:n vastaavat oikeusrajat.
5. Eristetty CUDA samoilla oikeusrajoilla kuin eristetty CPU.
6. T09:n varhaisen yhteispaketin hyväksyntä ennen T14:n mallikirjastoa
   ja asetuksia. T15:n asennin tarkistetaan uudelleen T16:ssa.
   [Roadmap](../planning/roadmap.md#työpöytäversion-työjärjestys) omistaa riippuvuudet.

Työvaiheet voivat tuottaa osatuloksia. Yksikkötesti, ordinary-ajon toimivuus
tai erillinen LPAC-koe ei sulje koko #10:tä.
FMI:n täsmällinen ulospääsy, backendin ja MCP:n rajat sekä GPU:n näyttö
säilyvät avoimina, kunnes ne on kokeessa osoitettu.
