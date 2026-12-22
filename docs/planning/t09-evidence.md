# T09 – verkottomien kokeiden näyttö

**S4 (#33) on kesken.** [F-paketin käyttäjäpolku](#mallin-käyttäjäpolku-palautusmuutoksen-jälkeen)
täyttää ensimmäisen ehdon. [Kaksi tiedostoestoa](#mallityöntekijän-kaksi-tiedostoestoa)
ja [MCP-istunnon sulku](#mcp-istunnon-sulku-yhteispaketissa) ovat osatuloksia.
#10:ssä hyväksytty ehto koskee mallipainojen tiedostorajaa. Koko paketin
yhteinen näyttö ja verkkoraja ovat avoinna.

- **Oikeudet.** [Koetili täsmäsi F:n molemmissa ajotavoissa](#koetilin-ja-mallivälittäjän-vertailu).
  [CPU-mittauskopio pysähtyi alustukseen](#cpu-työntekijän-suora-alustushavainto).
  CPU:n ja CUDA:n omat IPv4- ja IPv6-estot puuttuvat.
- **Sää ja sulku.** Tarkista [kertakuitin käyttöjärjestys](#kertakuitin-ja-verkkolupien-järjestys),
  [vieraskohtaisesti varmennetut pyynnöt](#kertakuitin-käyttö-ja-toistuva-tiedostotunniste),
  [isännän palautuminen](#palautuminen-ilman-alkuperäisiä-kahvoja) sekä
  [siivouksen jälkitarkistus](#siivouksen-jälkitarkistus).
- **Vertailut.** [Koonti 199](#yhteisen-koepaketin-työntekijät),
  [sen sääkokeet](#koonnin-199-sääpyynnöt), [S2](#verkoton-käynnistys)
  ja [S3](#omistajan-menetys) säilyvät oman rajauksensa näyttönä.
  Käytä [koontieroa](#koontiero-illan-katsauksen-jälkeen) uusintojen
  rajaamiseen. [Työjärjestys](t09-simplification.md#paluu-t09n-verkottomaan-näyttöön)
  erottaa [koontien ja tilin tarkistuksen](#koontien-ja-tilin-tarkistus-ennen-yhteisajoa) yhteispaketin hyväksynnästä.

## Koontien ja tilin tarkistus ennen yhteisajoa

**F säilyy vertailuna.** Sama tarkistin laskee erikseen eristetyn CPU:n
ja CUDA:n toimitusluettelot. Kummankin 1 001 tiedoston luettelo täsmäsi
omaan aiempaan tarkisteeseensa. Ajotavan määrää tarkistaja. Koontien
199 ja F sovellustiedostojen luetteloissa 200 tiedostoa säilyi ennallaan,
40 muuttui, kahdeksan tuli lisää ja kaksi jäi pois. Vanhaa hyväksyntää
ei voi siirtää uuteen toimitukseen.

**Mallin käynnistys.** Muutettu käynnistin lukee pysäytetyn lapsen
käyttäjätunnisteen alkuperäisestä prosessikahvasta. Jos tunnisteen luku
epäonnistuu tai käyttäjä eroaa käynnistimen käyttäjästä, lapsi ei saa
jatkaa. AppContainer-profiili tarkistetaan erikseen. Tunniste pysyy
prosessissa. Muutos koskee molempia välittäjiä ja edellyttää uutta koontia.
Aiempi F-ajo ei todista uuden tarkistuksen toimintaa.

- CPU- ja CUDA-välittäjien lähteet kääntyivät erikseen. Komponenttikoe
  tarkisti saman käyttäjän, eri tunnisteen ja puutteellisten tietojen
  käsittelyn omassa prosessissa. Julkaistavan testin yhdeksän kuittausta
  täsmäsivät. Paikallinen versio sisälsi myös yhden aiemman lisäkokeen.
- Testiohjelmat sulkeutuivat. Siivous pysähtyi tiedostojen muuttuneeseen
  linkkimäärään. Työtila säilytettiin. Ajon siivous on avoin.
- Seuraavassa yhteisajossa on osoitettava erikseen yhteys valvojan
  tarkistamaan koetiliin ja kyseisen työntekijän todelliset yhteysestot.
  Sama käyttäjä kahdessa prosessissa ei osoita kumpaakaan.

**Sääpyynnön kertakäyttö.** Verkkoyhteydetön muistissa ajettava koe vei
tarkistetun koontikuitin [alkuperäisen pyynnön tarkistuksiin](#kertakuitin-kulutus-alkuperäiselle-pyynnölle).
Kahdeksassa tapauksessa tarkistettiin keskeytysvaihe, käyttömerkintä
ja luovutusten määrä. Vain normaalitapaus salli yhden luovutuksen.
Kokeessa käytettiin aiemman 203-sarjan tarkisteita ja synteettisiä
tunnisteita. Yhdeksän virheellistä syötettä hylättiin. Niihin sisältyivät
F:n käynnistimen sekä CPU- ja CUDA-luetteloiden vaihdot aiempaan aineistoon.
Koe ei myönnä verkkolupaa. Windowsin luvanvaihto, peruutuksen kuittaus
ja palautuminen edellyttävät edelleen yhteispaketin ajoa.

## Mallin käyttäjäpolku palautusmuutoksen jälkeen

Tarkistus koskee [pakkosulun](#pakkosulun-palautus-yhteispaketissa)
viimeistä paikallista koontia. Julkaisun `9649e7c` lisäksi se tarvitsee
paikallisia lähteitä. Koontitunniste ja ajotavan mukaiset toimitusluettelot
tarkistettiin uudelleen. Kokeissa käytettiin eristettyä 4B-mallia. MCP
pysyi kiinni eikä sääpyyntöä tehty.

- **CPU.** Ensimmäisellä avauskerralla koeajuri perui työn käyttöliittymästä
  ilmoituksen ”Malli vastaa…” jälkeen. Seuraava kysymys sai vastauksen ”Jupiter”.
  Normaalin sulun jälkeen ohjelma avautui samalla CPU-valinnalla.
  Kun mallin testikopio oli varattu, käyttöliittymä ilmoitti käynnistysvirheen.
  Varauksen vapauttamisen jälkeen vastaus onnistui samassa ikkunassa.
  Molemmilla avauskerroilla prosessiryhmä tyhjeni (20 ja 17 prosessia).
- **CUDA.** Toisessa verkottomassa vieraassa ensikäynnistyksen CPU-peruutus
  ja uusi vastaus onnistuivat. Tallennetulla CUDA-valinnalla avattu
  sovellus ilmoitti käynnistysvirheen mallikopion ollessa varattuna.
  Varauksen vapauttamisen jälkeen se vastasi samassa ikkunassa ”Jupiter”
  kahdella GPU-kerroksella.
  Ryhmät tyhjenivät (20 ja 17 prosessia). CUDA-peruutus ja seuraava vastaus
  tarkistettiin erikseen [keskeytetyn palautuksen](#pakkosulun-palautus-yhteispaketissa)
  saman koonnin kuiteista.

Kaikki neljä käynnistystä päättyivät tavalliseen sulkuun. Backend oli
tilassa `CLEAN`, istunnot ja mallityötila olivat tyhjiä. Molemmissa
vieraissa koetili, profiili, kopio, kuuntelija ja tilapäinen sääntö
poistuivat. Isäntä vahvisti kummankin vieraan ja ohjauksen päättymisen.
Kokeet eivät osoita osakohtaisia verkkoestoja tai isännän palautumista.

**Peruutuksen todistusraja.** Työntekijä ilmoittaa laskentavaiheesta
juuri ennen ensimmäistä laskentakutsua. Käyttöliittymä kuittaa käyttäjän
peruutuksen jo ennen työntekijän loppukuittia. Uuden vastauksen onnistuminen
osoittaa, että käyttöä voi jatkaa. Tavallinen paketti ei tallenna arvoa
`decodeAborted`. Erillinen mittausversio
voi vahvistaa laskentakutsun keskeytymisen omassa kokoonpanossaan.
Saman käyttöliittymäkokeen toistaminen ei tuota tätä lisätietoa.

Riippumaton katselmus yhdisti saman paketin viisi ajoa ja kahdeksan
käynnistystä. Kaikki 94 tarkistetta täsmäsivät. Yhdessä pakkosulun
palautuksen kanssa tulokset täyttävät [käyttäjäpolun ehdon](t09-simplification.md#paluu-t09n-verkottomaan-näyttöön).

**Erillinen laskentamittaus.** Kahden aiemman mittausversion kuiteista
tarkistettiin uudelleen keskeytynyt laskentakutsu, seuraava onnistunut
vastaus samassa istunnossa ja kummankin prosessiryhmän tyhjeneminen.
CPU-kokeessa loppukuitit yhdistyvät pyyntöihin järjestyksen perusteella,
CUDA-kokeessa myös työtunnisteella. Molempien työntekijöiden tarkisteet
poikkeavat yhteispaketista. Sen omasta laskentakutsusta ei ole kuittia.

## CUDA-profiilin vertailun näyttö

[Profiilivalinta](../architecture/model-execution-profiles.md#cuda-ajon-lpac-selvitys)
perustuu aiempiin ajoihin ja niiden lähteisiin. F:n viiden ajon 94 tarkistetta
täsmäsivät uudelleen. Tarkistimme myös CUDA-koonnin 14 lähdetiedostoa
koontiluetteloa vasten. Uutta malliajoa tai eristysprofiilin muutosta ei tehty.

| Havainto | Mitä siitä voi päätellä |
| --- | --- |
| Ajuriverrokki | Laitteen löytyminen osoittaa alustuksen ja laitehaun. LPAC:ksi pyydetyissä ajoissa ei saatu varmennettua LPAC-tilaa eikä onnistunutta laskentaa. |
| F:n eristetty CUDA-vastaus | Kahden GPU-kerroksen asetus yksin ei riitä. Tämän koonnin jokainen onnistunut dekoodaus edellytti havaitun matriisitulon valmistumista, paino- ja tulospuskureita valitulla GPU:lla, synkronointia ja kontekstin tarkistusta. Vastaus ja lähde yhdessä tukevat osittaista GPU-laskentaa. Kerroskohtaista osuutta ei mitattu. |
| [Kaksi tiedostoestoa](#mallityöntekijän-kaksi-tiedostoestoa) | Testitiedoston luku ja omistajamerkin kirjoitus estyivät latausehtojen perusteella. Muut käyttäjätiedostot ja koko sovelluspaketin kirjoitussuoja vaativat oman näyttönsä. |
| [Mallin verkkoraja](#mallin-verkkokokeen-rajat) | Koetilin havainnot eivät osoita työntekijän omia IPv4- ja IPv6-estoja. Suora ja välillinen verkkoraja ovat auki. Mittausversion 206 käynnistysvirhettä ei voi yhdistää ajuriverrokin kaatumiseen. |

Koonti F sisältää myös kehitysvertailun aineistoa. Ennen käyttöpakettia
tarkista [sallitut ajotavat](../architecture/model-execution-profiles.md#sovitut-valinnat)
sekä se, että valikko, tallennettu asetus ja käynnistin noudattavat samaa rajausta.

## Mallityöntekijän kaksi tiedostoestoa

Saman koepaketin kahden verkottoman ajon neljä onnistunutta vastausta
kattoivat eristetyn CPU:n ja CUDA:n. Kummankin koonnin lähdeluettelosta
tarkistettiin työntekijä, välittäjä ja latauksen kannalta olennaiset otsikot.
Ohjelmatiedostojen tarkisteet täsmäsivät ajotapojen omiin toimitusluetteloihin
ja sovelluspakettiin. Paketti yhdistettiin tarkistettuihin ajotuloksiin.
Pelkkä samanniminen kehityshakemisto olisi johtanut eri ohjelmatiedostoihin.
Julkinen lähdepuu yksin ei toista tätä paikallista koontia.

Välittäjä tarkistaa synteettisen testitiedoston ja varmistaa omistajan
kirjoitusavauksen merkkitiedostoon. Ennen mallin latausta työntekijän
on saatava kummastakin omasta avausyrityksestään `ERROR_ACCESS_DENIED`.
Näin varmistettiin [mallin työjuuren](../architecture/native-model-runtime.md#luottamus--ja-tiedostorajat)
yksityisen testitiedoston lukuesto ja omistajamerkin kirjoitusesto.
Näyttö perustuu näihin latausehtoihin ja onnistuneisiin vastauksiin.
Erillistä tapahtumakohtaista lokia ei kerätty. Tulos rajautuu kahteen
avaukseen eikä osoita mallin verkkorajaa tai muiden osien estoja.

## MCP-istunnon sulku yhteispaketissa

Sama 1 001 tiedoston toimitus avattiin kerran verkottomassa vieraassa.
Kehityskytkin oli aluksi pois päältä. [Ajuri](../../tests/e2e/isolation/run-desktop-launcher-app.mjs)
käytti erillistä varmennettua Windows-Node 24.22.3:a ja paketin omaa
stdio-välittäjää. Pysyvää Codex-yhteyttä ei avattu.

1. Käyttöliittymästä avattu yhteys tarjosi vain työkalut `model_status`,
   `model_probe` ja `cancel_probe`. Ensimmäinen työ peruttiin `running`-tilassa.
   Sama asiakas sai eri tunnisteella uuden vastauksen ”Jupiter” eristetyltä
   4B-mallilta CPU:lla. CUDA tallentui seuraavaksi ajotavaksi.
2. Kytkin suljettiin ikkunan ollessa auki. Alkuperäinen välittäjä poistui
   normaalisti. Tulos- ja virhevirta päättyivät. Syötevirran päättymisestä
   ei kerätty erillistä kuittia. [Ikkunan omistajuus](#toimitus-ja-ikkunan-omistajuus)
   vahvistettiin Win32-ketjusta. UI Automation ilmoitti tunnisteeksi nollan.
3. Ikkuna suljettiin vasta tämän jälkeen. [Sulkutarkistus](../../tests/e2e/isolation/assert-model-pilot-closed.ps1)
   sitoi luetteloon yhden ensikäynnistyksen ja vaati MCP:n vapautustiedostot.
   [Tulostetarkistus](../../tests/e2e/isolation/assert-model-pilot-output.ps1)
   vahvisti sovelluksen ja käynnistimen kuitit. Sovelluksen ryhmässä oli
   kaikkiaan 36 prosessia ja ulommassa ryhmässä 47. Kumpikin tyhjeni.
   Backend päätyi tilaan `CLEAN`. Kopio, koetili, profiili, kuuntelijat
   ja tilapäinen sääntö poistuivat. Vieras ja ohjausyhteys sulkeutuivat.

Riippumaton katselmus vahvisti 22 ajotarkistetta ja kahdeksan lähdetarkistetta.
Koetilin neljä paikallista estoa eivät osoita työntekijöiden omia estoja.
[Koonnin 199 mittaus](#verkoton-cpu--ja-mcp-koe) koski eri ohjelmatiedostoja.
Tulos koskee paketin erillistä istuntoa. Se ei kata ulkoista sääpyyntöä,
kehityshakemiston käynnistintä tai isännän palautumista.

## Pakkosulun palautus yhteispaketissa

Käynnistin keskeyttää työn välittömästi. [Sulkuehdot](../../apps/desktop/native/desktop-launcher-contract.h)
erottavat nimenomaisen Stopin ohjausyhteyden menetyksestä. Palautus
edellyttää tyhjää prosessiryhmää ja varmennettua omistajuutta ennen
siivousta. [Backendin palautus](../../apps/backend/native/backend-desktop-recovery.h)
tarkistaa tallennetun istunnon. Seuraava käynnistys saa jatkaa vain
vahvistetusta keskeytystilasta. Tuntematon tiedosto estää poiston.
Osa koonnin lähteistä, käynnistimen kytkentä ja vierasajot ovat vielä
paikallisia. Sopimus- ja ajuritestit eivät yksin toista työpöytäkoetta.

Ensimmäisen palautuskoonnin 248
pakettitiedostosta muuttuivat vain Mainin käynnistys ja mallin työtilan
hallinta. Käynnistin käännettiin erikseen. Sen backend-luettelo vastasi
backendin omaa luetteloa. Kaksi tarkistusta vahvisti toimituksen samaksi
ennen kokeita. Mallipainot, SDK ja työntekijöiden ohjelmat säilyivät.

- Isäntä sulki ensimmäisen vertailuvieraan. CPU:n peruutus ja seuraava
  vastaus toimivat. CUDA-avauksessa jatkovastausta ei saatu. Ajurin Stop
  jätti virheen `desktop-package-entry` ja keskeytti siivouksen.
  Sovelluskopion ja tiliprofiilin poisto vieraan sisällä jäi vahvistamatta.
  Seuraava vertailu päättyi ilman sovelluksen tuloskuittia. Molemmat
  hylättiin. Kummassakin alkuperäinen vieras suljettiin ja vieraan omat
  kuuntelijat poistuivat.
- Erillinen CPU-Stop läpäisi tarkistukset. Käyttöliittymä näytti
  käynnissä olevan työn ja ajuri havaitsi malliprofiilin kuitin ennen
  komentoa. Stop säilyi virheenä 6. Noden poistumiskoodi oli 42.
  Käynnistimen havaitsemista 15 prosessista jäi aktiiviseksi nolla.
  Backend oli kahdessa tarkistuksessa `CLEAN`, istuntoja ei jäänyt ja
  mallityötila oli tyhjä. Selainistunto, lukko ja molemmat palautustiedostot
  puuttuivat. Tallennettu valinta oli edelleen eristetty CUDA. Vieraskopio,
  tili, profiili, kuuntelijat ja tilapäinen sääntö poistuivat. Isäntä
  vahvisti vieraan ja ohjausyhteyden sulkeutumisen.
- Keskeytyskokeessa koetilin oma avoin istuntomerkki pysäytti
  palautuksen odotetusti (`session-remove`, Windows 32). Backend jäi
  vaiheeseen `PROFILE_DELETED`. Tarkistukset vahvistivat alkuperäisen
  istunnon ja sen kuitit ennen uusintaa. Uusinta eteni CUDA-käyttöliittymään
  asti. Jatkovastaus ja loppusiivous jäivät vahvistamatta. Koe hylättiin.
  Ajuri havaitsi työtilassa ylimääräisen `scratch/NVIDIA/ComputeCache`-puun.
  Jo tämä estää normaalin siivouksen. Havainto ei yksin selitä kaikkia
  aiempien ajojen virheitä. Isäntä vahvisti vieraan päättyneen.

Seuraavassa koonnissa eristetty CUDA-työntekijä poistaa JIT-käännösten
levyvälimuistin käytöstä vain omassa prosessissaan. Toimitusvertailussa
muuttuivat CUDA-työntekijä, sen tarkistava välittäjä ja kaksi niitä
yksilöivää tiedostoa. Käynnistin käännettiin uusille tarkisteille.
CPU-toimitus ja siivouksen ehdot säilyivät.

- **Keskeytetty siivous ja uudelleenavaus läpäisivät.** Avoin
  istuntomerkki esti ensimmäisen poiston. Sulkukoodi säilyi, ja
  [koeajuri](../../tests/e2e/isolation/run-desktop-launcher-app.mjs)
  varmisti edelleen saman keskeneräisen istunnon ennen toista avausta.
  Käynnistin viimeisteli palautuksen ja ohjelma avautui käyttäjän valitsemalla
  eristetyllä CUDA-ajolla. Peruutuksen jälkeen uusi kysymys sai odotetun
  vastauksen. Valmis vastaus ilmoitti kaksi GPU-kerrosta. Normaali sulku
  jätti backendin tilaan `CLEAN` ja mallityötilan tyhjäksi. Koetili,
  profiili, kopio, kuuntelijat, tilapäissääntö ja vieras poistuivat.
- Ensimmäiset erilliset CUDA- ja CPU-sulkukokeet pysähtyivät
  ikkunatarkistukseen ennen Stop-komentoa. Kummankin vieras ja ohjausyhteys
  sulkeutuivat. Kopion ja profiilin poisto vieraan sisällä jäi osoittamatta.
- Kun ajuri odotti oman ikkunan aktivoitumista ennen syöttöä ja tarkisti
  ikkunan uudelleen, CPU-sulku läpäisi myös tässä koonnissa. CUDA-sulussa
  alkuperäinen prosessiryhmä tyhjeni, mutta avaus päättyi
  jakovirheeseen 32. Kohde ja lukituksen syy jäivät tuntemattomiksi.
  Isäntä sulki vieraan. Sovelluksen siivousta ei hyväksytty.

Kolmas koonti erotti tiedoston ja hakemiston avausvirheet. CUDA-Stop
pysäytti 15 prosessin ryhmän. Aktiivisia jäi nolla. Hakemiston avaus
epäonnistui jakovirheeseen 32. Ajossa ei selvinnyt, mikä piti hakemistoa
varattuna. Vieras, sen kuuntelijat ja ohjausyhteys sulkeutuivat.
Vieraan sisäinen siivous jäi kesken ja koe hylättiin.

Neljännessä koonnissa muuttui vain käynnistin. Jakovirheen jälkeen se
voi yrittää avata uudelleen ennalta yksilöidyn tiedoston tai hakemiston
samassa mallityötilassa. Alkuperäinen aikaraja säilyy. Ylähakemisto pysyy
lukittuna. Tunniste, oikeudet ja sisältö tarkistetaan ennen poistoa.
Varausviive ei pidennä työn pysäytystä. Ohjauskuitit jäävät uusinnan
ulkopuolelle. Paketin 248 sovellustiedostoa säilyivät ennallaan.

- **CPU- ja CUDA-pakkosulut läpäisivät** erillisissä verkottomissa
  vieraissa samalla käynnistimellä. Molemmissa työ oli näkyvästi käynnissä
  ja ajuri tarkisti ajotapaan sidotun profiilikuitin. Stop päätti
  prosessiryhmän. Aktiivisia jäi nolla kummankin ajon 15 prosessista.
  Lopputulos säilyi pakkosulkuna. Backend oli tilassa `CLEAN`.
  Mallityötila oli tyhjä ja tallennettu valinta säilyi. Molemmissa ajoissa
  vahvistettiin myös testikopion, tilin, profiilin, kuuntelijoiden,
  tilapäissäännön ja vieraan poistuminen sekä ohjausyhteyden sulkeutuminen.
- **Keskeytetty palautus läpäisi samalla paketilla.** Kolmannessa vieraassa
  ajuri piti CPU-istunnon merkkiä varattuna. Stop päätti prosessiryhmän
  ja palautus pysähtyi suunnitellusti kohtaan `session-remove` (32).
  Välitila oli `PROFILE_DELETED`. Kun ajuri vapautti merkin, seuraava
  käynnistys samassa vieraassa viimeisteli saman istunnon siivouksen.
  Ohjelma avautui tallennetulla CUDA-valinnalla. Käyttäjäpolun peruutus ja
  uusi vastaus onnistuivat. Lopuksi 20 prosessista oli aktiivisena nolla,
  backend oli tilassa `CLEAN` ja mallityötila oli tyhjä. Myös vieraan
  sisäinen siivous, vieraan sulku ja ohjausyhteyden päättyminen vahvistettiin.

Sulkusopimuksen 74 testiä läpäisivät kummallakin käännösvalinnalla.
Työpöydän testejä läpäisi 57. Ulkoista omistajaa edellyttäneet 12
tapausta jätettiin ajamatta. Node-ajurin 34 testiä läpäisivät.
PowerShellin sulkutarkistus hyväksyi 22 sallittua ja hylkäsi 341
virheellistä tapausta. Tulosteen tarkistuksen testit läpäisivät.

Sulkukoe ei yksin osoita laskennan vaihetta komennon vastaanottohetkellä.
Kokeissa ei avattu MCP:tä eikä tehty sääpyyntöä. Nämä tulokset eivät
osoita osakohtaisia verkkoestoja tai isännän palautumista sähkökatkosta.
Ennen Stop-kuitin syntyä kadonnut käynnistin jättää epäselvän tilan
selvitettäväksi. [Käyttäjäpolun tulokset](#mallin-käyttäjäpolku-palautusmuutoksen-jälkeen)
erottavat virheen, peruutuksen ja tavallisen sulun.

## Yhteispaketin tarkistus

Tarkistus koskee työpuuta, jonka pohja on `9ccf7be`, ja siihen tehtyä
käynnistimen koontikorjausta. Osa koostajista on vielä julkaisematta.
Koonti käytti alkuperäisiä sovellusosia ilman aiempien kokeiden mittausmuutoksia.

- Rakentaja johtaa tiedostot ja niiden ylähakemistot hyväksytystä luettelosta.
  Se tarkistaa sovelluksen erikseen, koko paketin ennen käännöstä ja saman
  paketin käännöksen jälkeen. Illan katsauksen kuusi hyväksyttyä polkua
  tuovat kolme nimettyä hakemistoa. CUDA-osalla on ennestään kolme omaa
  hakemistoa. Juuri mukaan lukien 76 hakemistosta 70 kuuluu sovelluksen
  72 hakemiston rajaan. Pienemmän koepaketin raja säilyy 32:ssa.
- Kaksi nimiluetteloa testattiin ennen ja jälkeen Electronin lisäämisen
  synteettisellä sisällöllä. Kaikki neljä tapausta hylkäsivät ylimääräisen,
  puuttuvan ja väärän tiedoston. Erikseen tarkistettiin kirjainkoko,
  hakemistorajojen ylitykset ja jokaisen uuden polun puuttuminen.
  Kuudessa Node-testisarjassa läpäistiin 67 testiä.
- Uusi koonti yhdistää Electronin, backendin, erilliset AVX2- ja CUDA-osat,
  säätyöntekijän sekä MCP:n. Backend sisältää 44 tiedostoa ja manifestin.
  MCP:n työntekijän sisältö pysyi ennallaan. Natiiviosan kuvaus ja siihen
  sidottu palautusviite uusittiin. Säätyöntekijä ja sen 34 lähdetiedostoa
  tarkistettiin ennen uudelleenkäyttöä.
- Levyltä tarkistettiin 1 000 tiedoston koko ja SHA-256. Mukana olivat
  248 pakettitiedostoa, 747 SDK-tiedostoa, käynnistin, mallipainot ja
  kolme luetteloa. SDK-luettelo luettiin erillisestä hyväksytystä lähteestä.
  [Toimitusluettelo](../../tests/e2e/isolation/weather-payload-catalog.mjs)
  sisältää lisäksi toimituksessa muodostettavan ajotapa-asetuksen.
  Kaksi laskentaa tuotti saman tarkisteen 1 001 tiedostolle ja 297
  hakemistolle. Vanhan ja uuden koonnin sekoitetut luettelot hylättiin.

Koontikatselmus koski tiedostojen vastaavuutta. Käynnistys tarkistettiin
erikseen alla kuvatuissa kokeissa.

## Toimitus ja ikkunan omistajuus

Kahdessa verkottomassa kertavieraassa käytettiin yllä kuvattua koontia.
[Ajurin](../../tests/e2e/isolation/run-desktop-launcher-app.mjs) pohja oli
`89e1465` ja testitila `isolated-start-close`. Vierasajurien koostaminen
ja Windowsin ikkunahavainnot ovat paikallisia. Molemmissa ajoissa suojatun
lähteen ja koetilin hakemistojen oikeustarkistukset läpäistiin. Ennen
käynnistystä luettu vieraskopio vastasi toimitusluetteloa hakemistoineen
ja CPU-valintoineen. Sovelluspaketti säilyi muuttumattomana.

| Yritys | Viimeinen vahvistettu havainto | Tulos |
| --- | --- | --- |
| Ensimmäinen | Natiivi käynnistin ilmoitti valmiudesta. Ikkunahaku ei vaatinut otsikon täsmäämistä. | `window-owner` yhdisti prosessin päättymisen ja tunnistevertailun virheen. Tarkka syy jäi avoimeksi. |
| Tarkennettu valinta | Testi edellytti yhtä oikean sovelluksen näkyvää pääikkunaa. [Omistajuusvertailu](../../tests/e2e/isolation/assert-pilot-window.ps1) hylkäsi UI Automationin prosessitunnisteen vertailussa ikkunan omistajaan. | `window-uia-pid`. Arvoa, ajonaikaista tyyppiä ja vertailukertaa ei tallennettu. Väärää ikkunaa tai prosessin vaihtumista ei voitu osoittaa. |

Molemmat kokeet hylättiin riippumattomassa tarkistuksessa. Ajuri pyysi
pysäytystä, natiivi käynnistin pakotti sulun ja prosessiryhmät tyhjenivät.
[Sulkutarkistus](../../tests/e2e/isolation/assert-model-pilot-closed.ps1)
esti vieraskopion poiston puuttuvan normaalin sulkukuitin vuoksi.
Kopion nimi ja profiilihakemisto näkyivät vielä vieraan sisällä.
Koetilin poisto jäi tekemättä. Vieraan paikalliset kuuntelijat, niiden
omistaja ja tilapäinen sääntö poistuivat. Isäntä sulki vieraan ja
ohjauksen. Jälkitarkistuksessa kummankaan ajon prosesseja, testitiliä
tai ajolukkoa ei havaittu isännällä.

Näissä kahdessa hylätyssä yrityksessä ei tehty malli-, MCP- tai sääpyyntöä.
Koehaara pysäytettiin [työjärjestyksen](t09-simplification.md#paluu-t09n-verkottomaan-näyttöön)
mukaisesti. Pakotettu sulku vaatii oman näyttönsä ennen vieraskopion
poistoa. Normaalin sulun ehtoja tai poisto-oikeuksia ei muutettu sen vuoksi.

Kolmessa erillisessä verkottomassa kokeessa synteettisen Electron-ikkunan
UI Automation -prosessitunniste oli toistuvasti kokonaisluku nolla.
Win32 tunnisti samalle ikkunalle elävän omistajan. Aiemmista hylätyistä
yrityksistä ei voi päätellä tunnisteen arvoa jälkikäteen.

Uusi [ikkunatarkistus](../../tests/e2e/isolation/assert-pilot-window.ps1)
edellyttää samaa Win32-pääikkunaa, omistajaa, säiettä, istuntoa,
ohjelmatiedostoa ja käynnistysketjua. UI Automationia käytetään vain
lukemiseen. Nolla merkitsee puuttuvaa omistajahavaintoa. Väärä tyyppi,
ristiriitainen tunniste tai poikkeava ikkuna keskeyttää kokeen. Erillisessä
vertailussa muuttunut säie ja ohjelmatiedosto hylättiin ja oma ikkuna
suljettiin alkuperäisen prosessin kautta.

## Elinkaari ja CPU-peruutus

Kaksi uutta verkotonta kertavierasta käytti samaa tarkistettua toimitusta
ja tavallista koetiliä. Mallipainot, käynnistin ja sovellus säilyivät
ennallaan. MCP oli kiinni. Sääpyyntöä ei tehty.

- `isolated-start-close` varmisti käyttöliittymän valmiuden, eristetyn
  CPU-valinnan, tyhjän paikkaluettelon ja normaalin sulun ilman mallipyyntöä.
- `isolated-cpu-retry` perui eristetyn 4B-mallin työn käyttöliittymän
  ilmoittaessa mallin vastaavan. Peruutus näkyi käyttäjälle. Edellinen
  tila poistui ja uusi kysymys tuotti odotetun vastauksen samassa istunnossa.
  Käyttöliittymä ilmoitti CPU-ajon, nolla GPU-kerrosta ja 4 096 tokenin
  kontekstin. Havainnolla ei yksilöidä natiivia laskentavaihetta tai työtunnisteita.

Kummassakin ajossa sovellus sulkeutui ilman pakotusta, molemmat prosessiryhmät
tyhjenivät ja backend vahvisti puhtaan sulun. Vieraan kuuntelijat, niiden
omistaja, tilapäinen sääntö, kopio, profiili ja koetili poistuivat.
Isännältä tarkistettiin vieraan, ohjauksen, ajolukon ja koetilin poissaolo.
Tulokset tarkistettiin riippumattomasti. Ajurin kolmessa Node-testisarjassa
läpäistiin 34 testiä. Myös ikkunan, sulun, tulosteen ja kopion poiston
PowerShell-testit läpäisivät.

## CPU-uudelleenavaus ja virheestä palautuminen

Sama toimitus avattiin kahdesti saman koetilin alla. Ennen toista
avausta ajuri tarkisti ensimmäisen prosessin päättymisen, alkuperäiset
tulosteet, paketin ja ajon tunnisteet, sulkukuitin sekä levytilan.
Yhden avauksen kuitti ei kelpaa molempien avausten loppukuittaukseen.

Ensimmäinen yritys **hylättiin**. Toisessa avauksessa tehtiin kolme
mallipyyntöä. Käynnistin havaitsi yhteensä 22 prosessia, kun ajurin
enimmäismäärä on 21 avausta kohti. Lopussa aktiivisia prosesseja oli
nolla. Electronin virhevirtaan tuli 130 tavua, joiden sisältöä ei
tallennettu. Lisäpyynnön osuutta prosessimäärään ei mitattu. Toisen
avauksen tietojen lopputarkistus jäi tekemättä. Kopio ja profiili näkyivät
edelleen vieraan sisällä ja koetilin poisto jäi vahvistamatta. Vieraan
kuuntelijat ja sääntö poistuivat. Vieras ja ohjaus sulkeutuivat.

Uusi kertavieras käytti samaa prosessirajaa ja samoja poiston ehtoja.
Kummassakin avauksessa oli kaksi pyyntöä.

| Avaus | Havainto | Sulku |
| --- | --- | --- |
| Ensimmäinen | Käynnissä oleva työ peruttiin. Uusi kysymys sai odotetun vastauksen. | 20 prosessia yhteensä, lopussa 0. |
| Toinen | Vieraan oma mallikopio varattiin yksinomaiseen lukuun ensimmäisen pyynnön ajaksi. Käyttöliittymä ilmoitti käynnistysvirheestä. Kahvan vapautuksen ja sisällön tarkistuksen jälkeen virheilmoitus poistui ja uusi kysymys sai odotetun vastauksen. | 17 prosessia yhteensä, lopussa 0. |

Molemmat vastaukset tulivat eristetyllä CPU:lla. Virheen tarkkaa
natiivia syytä ei päätellä käyttöliittymästä. Molemmat sulut olivat
normaaleja, backendin tila oli `CLEAN`, mallityötila tyhjä ja MCP kiinni.
Kuuntelijat, sääntö, kopio, profiili ja koetili poistuivat. Kummankin
yrityksen jälkeen isännällä varmistettiin vieraan, ohjauksen, ajolukon ja
koetilin poissaolo. Node-testisarjoissa läpäistiin 37 testiä. PowerShellin
sulkutarkistus hyväksyi 15 sallittua ja hylkäsi 199 virheellistä tapausta.

## Vaihto eristetystä CPU:sta CUDA-ajoon

Uusi verkoton vieras käytti samaa tarkistettua toimitusta ja oikeaa
4B-mallia. Ensimmäisessä avauksessa asetuksista valittiin seuraavalle
käynnistykselle eristetty CUDA. Ensimmäisen sulun tarkistus vaati
tallennetun valinnan ja alkuperäisten prosessien päättymisen ennen uutta
avausta. Molemmat sulkukuitit vahvistivat tallennetun CUDA-valinnan.

| Avaus | Vastaavan mallin ilmoittama ajotapa | GPU-kerrokset | Konteksti |
| --- | --- | --- | --- |
| Ensimmäinen | CPU | 0 | 4096 |
| Uudelleenavaus | CUDA | 2 | 4096 |

Molemmilla kerroilla käyttöliittymä näytti työn olevan käynnissä.
Peruutuksen jälkeen uusi kysymys poisti peruutusilmoituksen ja sai
odotetun vastauksen. Taulukon ajotapa ja kerrosmäärä luettiin valmiin
vastauksen tiedoista. Osa kokeen mallimoottorin lähteistä on vielä
julkaisematta. Koe ei mittaa peruutuksen sisäistä laskentavaihetta, nopeusetua eikä
prosessikohtaista näytönohjaimen muistin vapautumista.

Kummassakin avauksessa käynnistin havaitsi yhteensä 20 prosessia,
sulussa nolla. Molemmat sulut olivat normaaleja. Backendin tila oli
`CLEAN`, mallityötila tyhjä ja MCP kiinni. Koetili, profiili, kopio,
kuuntelijat ja sääntö poistuivat. Isännällä tarkistettiin vieraan,
ajolukon, ohjauksen ja koetilin poissaolo. Node-testisarjoissa läpäistiin
40 testiä. PowerShellin sulkutarkistus hyväksyi 17 sallittua ja hylkäsi
219 virheellistä tapausta.

Tällä vertailukoonnilla CUDA-virheestä palautuminen, pakotettu sulku ja
osakohtaiset rajat jäivät avoimiksi. [Pakkosulku](#pakkosulun-palautus-yhteispaketissa)
tarkistettiin uudella koonnilla. MCP:n oletustila ei osoita avatun yhteyden
sulkeutumista. Sääluvan vaihto ja peruutus arvioidaan erikseen.

## Koontiero illan katsauksen jälkeen

Vertailu koskee #36:n ja #11:n verkottomien muutosten jälkeistä lähdettä
`a934f08` sekä erikseen S4:n keskeneräistä työpuuta. Julkaistu lähde ei
sisällä koko koepaketin koostajaa. Tässä vertailussa ei käynnistetty sovellusta.

- Kummankin säilytetyn koonnin (199 ja 206) käynnistin ja kaikki 242
  sovellustiedostoa vastasivat oman koontinsa tarkisteita. Seitsemän
  tiedostoa erosi koontien välillä. SDK:n ja mallipainojen sisältöä ei
  luettu uudelleen. Koonnin 199 lähdevedoksessa työpuuta vastasi 173
  tiedostoa 184:stä. Käynnistimen 24 syötteestä muuttuivat backendin ja
  työpöytäsovelluksen koostajat.
- [Backendin luettelo](../../scripts/native/collect-backend-runtime.mjs)
  ja [sovelluksen lukija](../../apps/desktop/src/main/native-backend-resources.ts)
  vastasivat toisiaan. Backend tarvitsee neljä uutta moduulia, kaikkiaan
  44 tiedostoa ja manifestin. Koonnissa 199 oli manifestin kanssa 41.
  Main tarvitsee lisäksi omat kopiot kahdesta domain-moduulista.
  Esimerkkisään sovitin jää paketista pois.
- Ennakkolaskelma ennusti sovellussyötteiden kasvavan 166:sta 172:een
  ja pakettitiedostojen 242:sta 248:aan. Vanha laskenta olisi ylittänyt
  72 hakemiston rajan yhdellä. [Uusi koonti](#yhteispaketin-tarkistus)
  vahvisti määrät ja tarkisti hakemistot uudella laskennalla.
- Kaikki kuuden paikallisen testisarjan 63 testiä läpäisivät tarkistukset.
  Nykyiset koostajat hylkäsivät molempien vanhojen koontien luettelot.
  Erillisessä kokeessa jätettiin vuorotellen pois yksi kuudesta uudesta
  polusta. Koostaja hylkäsi jokaisen vajaan luettelon. Se hylkäsi myös
  Mainin ja backendin keskenään erilaiset mallivastausten tarkistimet.
  Tulokset koskevat tiedostoluetteloita ja kuittien tulkintaa.

| Aiempi näyttö | Uuden yhteisen paketin tarkistus |
| --- | --- |
| #36:n työpöydässä eristetty CPU vastasi ja valmistelun peruutus onnistui. | [Mallivälittäjän](../../apps/model-runtime/native/broker.cpp) suojausjärjestys muuttui. Sido CPU ja CUDA omiin toimituksiinsa. Tarkista tiedostorajat, virhe, käyttäjän peruutus, jatkopyyntö, uudelleenavaus sekä hallittu ja pakotettu sulku jälkitiloineen. Mittaa laskentakutsun keskeytys erikseen. |
| Koonti 199 osoitti backendin ja MCP:n rajattuja estoja ja erillisen MCP-istunnon sulun. | Viestisopimus ja MCP:n koontisyöte muuttuivat. Tarkista samasta toimituksesta käynnistys MCP suljettuna, osakohtaiset estot ja erillisen istunnon sekä käynnistimen sulku. |
| Säätyöntekijän ohjelma ja sen 34 koontisyötettä vastasivat vertailua. | Tarkista uudesta Electron-ketjusta verkoton luvanvaihto ja alkuperäisen pyynnön peruutus. Säilytä aiemmat erilliset osakokeet rajauksineen. |
| [Koonnin 206 hylkäys](#mallin-verkkokokeen-rajat) ja [pakkosulun epäonnistuminen](#omistajan-sulku-ja-pakkosulun-palautuminen) säilyvät. | Mallityöntekijän omasta yhteysestosta puuttuu näyttö. Erota koetili, työntekijä ja todellinen estotapahtuma. [Toimituksen alkuperä ja isännän palautuminen](#toimitus-ja-isännän-palautuminen) arvioidaan erikseen ennen #34:ää. |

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

Säilytä myös `packaged-electron-auto-close-main.mjs` toistaiseksi.
Koonti ja ajonaikaisten tiedostojen keräys viittaavat siihen edelleen.
Tarkista korvaavan käynnistys-, virhe- ja sulkunäytön kattavuus ennen poistoa.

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

Vertailun jälkeen [saman paketin kokeet](#saman-paketin-sulkukokeet)
käyttivät yhtä tunnistettua koontia, samaa Electron-aloitusta ja erillisiä
yrityskohtaisia hyväksyntöjä. MCP avattiin vain omaan kokeeseensa.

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
Electron-koonti ei kuulunut tähän viestikokeeseen.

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
työntekijän oma havainto ja isäntäkoneen palautuminen arvioidaan erikseen.

## Saman paketin sulkukokeet

Viisi erillistä verkotonta Windows Sandbox -ajoa käytti samaa paikallista
koontia. Tarkistuksessa oli 242 sovellustiedostoa, 747 SDK-tiedostoa ja
yksi 4B-malli. Koonti sisältää julkaisemattomia osia. Kokeen ajuria
täydennettiin virhe- ja sulkutapauksia varten. Myöhemmin lisättyjä
omistajuustarkistuksia ei lasketa aiempien ajojen näytöksi.

| Koe | Havainto |
| --- | --- |
| Normaali sulku ja uudelleenavaus | Eristetty CPU ja kahden GPU-kerroksen CUDA. Kummassakin kesken oleva mallipyyntö peruutettiin ja seuraava vastaus saatiin. Käyttöliittymäkoe ei yksilöinyt pyyntöjä erillisillä työtunnisteilla. Yhden CUDA-ajon virhevirtaan tuli sisältöä, jonka syytä ei vahvistettu. |
| Ohjausputken sulku | Käynnistin antoi sovellukselle siivousajan. Backendin päiväkirja oli `CLEAN`, mallityötila tyhjä ja uudelleenavauksen vastaus onnistui. |
| Erillinen MCP-stdio | Kehityskytkin avattiin synteettiselle kokeelle. Peruutetulla työllä ja jatkotyöllä oli eri tunnisteet. Kytkin suljettiin sovelluksen ollessa auki. Tulos- ja virhevirta päättyivät ja välittäjä poistui onnistuneesti. |
| Puuttuva malli | Vieraan oma mallikopio puuttui ensin. Sovellus ilmoitti käynnistysvirheestä. Tarkistetun kopion palauttamisen jälkeen jatkopyyntö onnistui. |
| Välitön Stop | **Hylätty.** Prosessiryhmä tyhjeni ja putket sulkeutuivat. Mallityötilaan jäi yksi vaihe ja backendin päiväkirja jäi tilaan `RUNNING`. Koetilin ja profiilikansion poistoa ei saatu kokonaan vahvistettua. |

Ensimmäisten neljän kokeen siivous vahvistettiin. Kaikissa viidessä
vieraan omat paikalliset kuuntelijat, ohjaus ja vieras sulkeutuivat.
Vieraan hävitys ei osoita viimeisen ajon sovellussiivousta. Tarkista
alkuperäisen omistajan näyttö, backendin oma palautus ja mallityötilan
koskemattomuus erikseen. Säilytä epäselvä tila ja estä sen käyttö.

MCP-kokeen tiedosto- ja prosessitarkistukset kattoivat backendin ja
MCP:n. Paikalliset yhteysestot havaittiin koetilillä. Ne eivät todista
jokaisen työntekijän omaa verkkorajaa. Erikseen viidessä sovellustason
komponenttitapauksessa vain ajoissa tullut kontrollivastaus hyväksyttiin.
Paikallinen peruutus, viestikanavan peruutus, kanavan katkeaminen ja
määräajan täyttyminen estivät vastauksen hyväksymisen. Ikkuna ja viestikanava
simuloitiin. Windowsin luvanvaihdosta ja alkuperäisen pyynnön peruutuksesta
on jäljempänä omat kokeensa.

## Palautuminen välittömän sulun jälkeen

Kokeissa käytettiin samaa 4B-sovelluspakettia ja joka kerta uutta
verkotonta vierasta. Erota kolme tulosta.

1. **Sovellusajo hylättiin.** Alkuperäisen käynnistimen Stop-komento
   päätti käynnissä olleen CPU-ajon. Node palautti koodin 42, Windowsin
   prosessiryhmä tyhjeni ja putket sulkeutuivat. Backendin päiväkirja oli
   `RUNNING` ja yksi tunnistettu mallivaihe oli yhä levyllä.
2. **Uudelleenavaus onnistui ilman uutta mallipyyntöä.** Sama käyttäjä
   näki tallennetun paikan ja eristetyn CUDA-valinnan. Sama backendin
   omistaja palautti päiväkirjan tilaan `CLEAN`. Istunnot olivat tyhjät.
   Mallivaiheen tunniste, merkit ja tiedostosisältö säilyivät. Vain sama
   elossa oleva testiajuri sai molempien prosessiryhmien sulun jälkeen
   pyytää alkuperäisen profiilin vapautusta. Välittäjä kuittasi pyynnön.
   Erillistä malliprofiilin poissaolokyselyä ei tehty.
3. **Työtilan käytön esto.** Paketin seitsemään tiedostoon sidottu
   komponenttikoe hylkäsi aiemman CPU-vaiheen, CUDA-vaiheen ja irrallisen
   tiedoston sekä CPU- että CUDA-valmistelussa. Sisältö ei muuttunut.
   Tyhjällä työtilalla molemmat etenivät ensimmäiseen luontiyritykseen.
   Windowsin hakemistoapurin kuittaus, muisti ja mallin tunniste simuloitiin.

**Uusi mallipyyntö käyttöliittymästä.** Erillinen koe toisti sulun.
Uudelleenavaus säilytti havaintopaikan. Yksi pyyntö sai ilmoituksen
”Mallimoottori ei käynnistynyt.” Eristetty CUDA-valinta ja aiempi CPU-vaihe
säilyivät. Ilmoitus ei yksilöi virheen syytä. Malliprosessin syntymättä
jäämistä ei mitattu erikseen. Electron ja Node päättyivät koodilla 1.
Käynnistin kirjasi virheen 9 ja varmisti prosessiryhmän pakkosulun.
Ensimmäinen yritys hylättiin. Se edellytti samaa virhepäätöstä,
mutta ilman käynnistimen pakkosulkua.
Uusi virhekoe vaati juuri tämän varasulun kuittauksen. Se vahvisti
molempien ryhmien tyhjenemisen, virtojen sulun ja backendin palautumisen.
Kummankin sovellusajon virhe säilyi. Molemmissa onnistuneissa
palautumiskokeissa testiajuri vahvisti myös koetilin, profiilin,
vieraskopion, paikallisten kuuntelijoiden ja vieraan siivouksen.
Sovellus ei saanut oikeutta siivota vanhaa työtilaa.

Aikaisemmissa hylätyissä kokeissa kaksi avausta pysähtyi tiedoston
tarkistukseen ja yksi profiilin vapautuksen jälkitarkistukseen.
Seuraava koe piti käynnistimen ja välittäjän lukittuina. Vain metatiedon
muutosaika vaihtui erillisten lukuvaiheiden välillä. Syy jäi avoimeksi.
Polun, tiedoston tunnisteen, yhden linkin, koon, sisällön ja käyttöoikeuksien
piti säilyä. Jokaisen lukuvaiheen aikana myös aikaleimojen piti täsmätä.
Sovelluksen tiedostotarkistuksia tai poisto-oikeuksia ei muutettu.
Kaikkien hylättyjenkin kokeiden vieraat suljettiin. Niissä vieraan
sisäisen siivouksen kaikkia vaiheita ei voitu vahvistaa. Erilliset
diagnoosikokeet eivät muuta hylättyjä ajoja onnistuneiksi.

## Sääluvan vaihto saman paketin kokeessa

Koonti tarkistettiin uudelleen levyltä ennen ajoa. Verkottomassa
Windows-vieraassa samaan työpöytäpyyntöön liittyi ensin nimikyselylupa.
Sen poiston jälkeen molempien lupapaikkojen piti olla tyhjät ennen
eri tunnisteisen ennusteluvan myöntämistä. Myös ennustelupa poistui.
Erillinen lukija tarkisti Windowsin suodatustilan ja alkuperäiset
IPv4- ja IPv6-estot pysyivät voimassa. Kuitti osoittaa tarkistusten
onnistumisen. Yksittäisiä suodatintunnisteita ei tallennettu erilliseen lokiin.

Nimivastaus ja toimitus olivat synteettisiä. Viisi prosessia pysyi
odotuksessa ja päättyi keskeytettynä. Koetili, profiili, oikeudet ja
kokeen omat suodatusobjektit siivottiin. Jälkitarkistus vahvisti vieraan
poistumisen ja lukon vapautumisen. Ulkoyhteyttä tai liikennettä ei mitattu.
Tulos ei osoita aktiivisen työntekijän pyynnön peruutusta.

## Alkuperäisen sääpyynnön peruutus

Toinen verkoton ajo käytti samaa tarkistettua sovelluspakettia ja
erillistä peruutukseen käännettyä koejärjestelyä. Synteettinen vastaus
sidottiin alkuperäisen Electron-pyynnön kertakäyttöiseen haasteeseen,
omistajaan ja määräaikaan. Ohjaus sulki alkuperäiset kirjoituspäät
ennen vastauksen julkaisusignaalia. Vieras raportoi odotetun tuloksen
2734, oikeuksien purkamisen ja siivouksen. Sulkumerkkiä ei julkaistu.
Jälkitarkistus vahvisti saman vieraan poistumisen ja koelukon vapautumisen.

Riippumaton katselmus tarkisti sidonnan ja tuloksen. Vieraan natiivikuittia
ei luettu erikseen sen ulkopuolelta. Viisi roolia odotti. Tässä ajossa
ei myönnetty nimikysely- tai ennustelupaa. Koe ei osoita käyttöliittymän
peruutuspainiketta, vapautetun työntekijän keskeytystä eikä verkkoliikennettä.

[Käynnistimen kuitin lukija](../../tests/e2e/isolation/native/weather-field-launcher-receipt.h)
tarkistaa normaalissa sulussa sisäisen Electron-kuitin. Peruutuksessa
vastaavan kentän on oltava tyhjä. Käännösaikainen valinta poisti
saavuttamattoman haaran ilman varoitusten vaimentamista.
[C++17-testi](../../tests/e2e/isolation/native/weather-field-launcher-receipt-test.cpp)
erottaa normaalin sulun ja kaksi peruutusmuotoa. Se läpäisi kahdella
optimointitasolla. Kaikki kolme Windows-koeohjelmaa kääntyivät.

## Osakohtaiset estot

Seuraavat havainnot perustuvat aiempien ajojen tarkistettuihin kuitteihin.
Vertailu ei käynnistänyt sovellusta tai avannut yhteyksiä.

| Osa | Mitä alkuperäisestä paketista tiedetään | Näytön raja |
| --- | --- | --- |
| Backend ja MCP | Erillisessä stdio-ajossa kummankin prosessin tunnisteella arvioitiin kuuden kohteen luku- ja kirjoitusoikeudet. Kaikki 24 käyttöoikeusluettelon tarkistusta täsmäsivät. | Ne eivät ole tiedostojen avauksia. Neljä paikallista IPv4- ja IPv6-estoa mitattiin koetililtä. Työntekijöiden omat yritykset puuttuvat. |
| CPU ja CUDA | Mallin lataus edellytti työntekijässä kahta nimenomaista käyttöoikeuden epäämistä. Yksityisen koetiedoston luku ja omistajamerkin kirjoitus estyivät ennen latausta. | Päätelmä perustuu tarkistettuun ohjelmaversioon ja onnistuneeseen lataukseen. Erillistä tapahtumakohtaista lokia tai työntekijän omaa verkkoyritystä ei ole. |

Kahdessa aiemmassa mittausajossa backend ja MCP tekivät omat
tiedosto- ja yhteyskokeensa. Niiden pakettiin verrattuna alkuperäisessä
paketissa täsmäsi 47 näiden roolien 57 tiedostosta. Yhteiset natiivilähteet
täsmäsivät rooleittain 12/12 ja 27/27. Kummankin JavaScript-aloitus,
välittäjä ja kolme koontia kuvaavaa tiedostoa erosivat. Koko sovelluksen
vertailussa täsmäsi 230/242 tiedostoa. Vastaavuus rajaa uusintakokeita.
Se ei siirrä yhteyskokeita alkuperäisen paketin tuloksiksi.

Aiemman CUDA-kokeen kaikki 17 vertailtua tiedostoa täsmäsivät. Aiemman
CPU-tiedostokokeen ohjelmat erosivat. Nykyisten CPU- ja CUDA-versioiden
työntekijän lähde oli sama, välittäjien lähteissä oli eroa.

## Kertakuitin vertailu

[Luettelolaskennassa](../../tests/e2e/isolation/weather-payload-catalog.mjs)
kutsuja valitsee vanhan tai uuden koontimuodon. Uusi muoto edellyttää
erikseen tarkistettuja työkaluversioita ja tarkisteita. Luvanvaihdon ja
peruutuksen luettelot tuottivat saman tunnisteen, 995 tiedostoa ja
294 hakemistoa. Vanhan toimituskokeen tunniste erosi. Laskenta käyttää
tarkistettuja luettelotavuja. Se ei tarkista levyn sisältöä, laske
lähdehyväksyntää uudelleen tai myönnä käynnistysoikeutta.

[C++17-sopimustesti](../../tests/e2e/isolation/native/weather-field-approval-test.cpp)
käyttää valinnalla `--compare-delivery` kolmea viiden tarkisteen sarjaa.
Anna ensin tarkistetut arvot, sitten havaitut arvot ja viimeiseksi vanhan
paketin arvot. Sarjan järjestys on työpöydän käynnistin, säävälittäjä,
säätyöntekijä, koetilin ohjelma ja luettelo. Kukin tarkiste on omalla
rivillään 64 pientä heksamerkkiä ja rivinvaihto (LF).

Kaikki 31 yhdistelmää, joissa vähintään yksi arvo oli vanha, hylättiin.
Muistissa tehty koe tuotti 128 odotettua hylkäystä ja yhden onnistuneen
vapautuksen. Katkennut kirjoitus esti uusinnan. Kaksi optimointitasoa
antoivat saman tuloksen. S2:n Electron-tiedostoista täsmäsi 73/74,
mutta juuri `startup.cjs` erosi. Tämä vertailu ei osoita käynnistystä.
Katso [myöhemmät vierasajot](#kertakuitin-käyttö-ja-toistuva-tiedostotunniste).

## Koepakettien vertailu

[Pakettivertailu](../../tests/e2e/isolation/weather-offline-package.mjs)
pitää omistajan menetyksen kokeet erillään pyynnön luvanvaihdosta ja
peruutuksesta. Tarkista molemmat yritykset ulkopuolelta kiinnitetyillä
suunnitelmilla. Vertaa sovellusta, lukijaa, säätyöntekijää, välittäjää
ja koekohtaisia apuohjelmia ennen tulosten tulkintaa.

| Aiempi ja myöhempi koesarja | Mitä vertailu osoitti |
| --- | --- |
| S3:n kaksi keskeytysajoa | Molemmissa oli sama vanha sovellusluettelo. |
| S4:n luvanvaihto ja peruutus | Sovellusluettelo oli sama kummassakin ajossa. Kolme koekohtaista apuohjelmaa ja yritystunnisteet erosivat. Kaikki 21 erikseen kokeiltua väärää yhdistelmää hylättiin. |
| S3:n keskeytys aktiivisella luvalla ja S4:n luvanvaihto | Sovellusluettelo vaihtui. Kolmessa apuohjelmassa muuttuivat samat kuusi yhteistä lähdetiedostoa ja mukaan tuli yksi uusi reittiä käsittelevä lähdetiedosto. Lisäksi kutsujan käännöksestä poistui aktiivisen omistajan menetyksen koe. |

Lähdetiedostojen määrä ei sisällä koonnissa luotuja tiedostoja tai
kaikkia muita koontieroja. Tiedostojen vastaavuus ei yksin osoita ajon
tulosta. Neljän yrityksen yhteensä 12 apuohjelmakoontia tarkistettiin
paikallisista tiedostoista. [Komponenttitestit](../../tests/e2e/isolation/weather-offline-package.test.mjs)
voi toistaa komennolla `node --test tests/e2e/isolation/weather-offline-package.test.mjs`.

## Siivouksen jälkitarkistus

Tarkistus kattoi saman sovelluspaketin 11 sovellusyritystä ja kaksi
sääkoetta. Aiemman S3-paketin kahta vierasta ei laskettu näihin.

| Tarkistus | Vahvistettu | Tulkinta |
| --- | --- | --- |
| Vieras ja ohjaus sulkeutuivat | 13/13 | Isäntä varmisti vieraan poistumisen. Sovelluskokeiden omat paikalliset kuuntelijat sulkeutuivat. |
| Vieraan sisäinen siivous | 8/13 | Neljä sovellusajoa, kaksi palautumista selvittänyttä diagnoosia ja kaksi sääkoetta. Luku ei ole sovelluksen onnistumisprosentti. |
| Profiilin jälkitarkistus esti tilin poiston | 5/13 | Kaikki viisi yritystä jäivät hylätyiksi. |

Seitsemässä välittömässä sulussa prosessiryhmä tyhjeni. Kaikissa
seitsemässä alkuperäinen sovellusajo hylättiin, koska CPU-työtila säilyi
ja backend jäi tilaan `RUNNING`. Kaksi erillistä diagnoosia onnistui.
Viidessä muussa yrityksessä testin oma sovelluskopion poisto jäi ajamatta,
koska ajuri edellytti koetapauksen onnistumista ennen poistoa.

Kaikissa 11 sovellusyrityksessä oli sama profiilin poiston tarkistus.
Viidessä hylätyssä yrityksessä profiilin poistokutsu onnistui, rekisteriavain oli
poistunut ja profiili oli irrotettu rekisteristä. Profiilikansio näkyi
vielä tarkistuksen lopussa. Ajuri pysähtyi ennen tilin poistokutsua.
Syy-yhteyttä sovelluskopion ja kansion säilymisen välillä ei osoitettu.
Älä poista kansiota pelkän polun perusteella. Kertavieraan poisto rajasi
seurauksen vieraaseen.

**Mitä kopiosta tiedetään?** Kaikissa 11 sovelluskokeessa valvoja
tarkisti kopion puuttumisen ennen profiilin vapautusta vain, jos koetili
oli kuitannut poiston. Kuudessa kokeessa tarkistus onnistui. Viidessä
hylätyssä tapauksessa se jäi väliin. Profiilin poistokutsun jälkeen
valvoja tarkisti profiilikansion olemassaolon. Sen sisällöstä ei ole
erillistä havaintoa. Sääntöjen poistokuittaus ei koske tiedostoja.

Kahdessa aiemmassa vertailuajossa koetapaus hylättiin tarkoituksella
normaalin CPU-sulun jälkeen. Kopion, profiilin ja tilin poisto vahvistui.
Kumpikin käytti eri koontia kuin S4. Niissä ajuri tarkisti sulun
erikseen koetuloksesta. S4:n kaikissa
seitsemässä pakkosulkukokeessa käytettiin toista ajuripohjaa, jossa poisto
edellytti hyväksyttyä koetulosta. Aiempi sulkutarkistin hyväksyi paikallisessa
syötekokeessa yhdeksän kelvollista tapausta ja hylkäsi 44 muunnosta.
Se hylkäsi myös erikseen kokeillun pakkosulun ajotavan. Vanhaa
tarkistinta ei voi käyttää sellaisenaan pakkosulun siivouspäätökseen.

Seuraavassa verkottomassa kokeessa säilytä erikseen sovelluksen tulos,
alkuperäisten prosessien sulku, kopion poistoyritys ja havaittu lopputila.
Jos profiilikansio jää, kirjaa, näkyykö sen juuressa kokeen oma kopio.
Kirjaa havainto tuntemattomaksi, jos omistusta tai turvallista lukua
ei voi varmistaa. Älä seuraa linkkejä, kerää kansiolistausta tai käytä
havaintoa poistolupana. Hylätty sovellusajo säilyy hylättynä.

[Ajurin](../../tests/e2e/isolation/run-desktop-launcher-app.mjs) jatkotarkistus
vaatii tyhjän mallityötilan. Profiilikuittia, selainprofiilia, istuntolukkoa
tai MCP-tilaa ei saa jäädä. Backendin päiväkirjan on oltava puhdas.
Päiväkirjan ja omistajamerkin tarkisteiden on täsmättävä ensimmäiseen
havaintoon myös toisella lukukerralla.
Seitsemän tallennettua tilaa hylättiin uudelleen samasta
syystä. [Kohdetesteissä](../../tests/e2e/isolation/run-desktop-launcher-app.test.mjs)
tarkistettiin myös puhdas lähtötila ja muuttunut omistajamerkki.
Tämä oli kuittien ja komponenttien tarkistus. Poistokäytäntö ei muuttunut.

**Toistettavuus.** Versioista `afac645` ja `8fcacff` poimittiin kummastakin
22 julkaistua tiedostoa omaan tyhjään hakemistoon. Kuudessa Node-testitiedostossa
läpäisi ensin 79 ja myöhemmin 80 tapausta. Kummassakin versiossa läpäisi myös
kolme C++17-testiohjelmaa. Työpuun viiden sarjan 83 tapaukseen
kuului julkaisematon sovellusvertailu. Näissä sarjoissa on yhteisiä
testejä. Mikään näistä sarjoista ei ole Windows-sovelluksen hyväksymisajo.

## Yhteisen koepaketin työntekijät

Paikallinen koonti 199 sisältää erillisen, vieraan ajokansioon sidotun
[mittauksen](../../tests/e2e/isolation/worker-proof-entry.mjs).
Vertailukoontiin 193 nähden 231 sovellustiedostoa 242:sta täsmäsi.
Backendin ja MCP:n kummankin viisi tiedostoa sekä yhteinen hyväksyntätiedosto
muuttuivat. Myös käynnistimen ja luettelon tarkisteet vaihtuivat.
Kaikki 242 sovellustiedostoa, 747 SDK-tiedostoa ja 4B-malli tarkistettiin
levyltä. Erillisestä lähdevedoksesta käännetyt 78 JavaScript-tiedostoa ja
kolme pakettikuvausta täsmäsivät syötteisiin. Vedoksen 184 lähteestä ja
koontisyötteestä 35 oli versionhallinnan ulkopuolella. Pelkkä julkaistu
versio ei siis riitä koko koepaketin toistamiseen.

### Verkoton CPU- ja MCP-koe

Ensimmäinen yritys pysähtyi koetilin valmisteluun. Kuvaus oli 60 merkkiä,
kun käytetty PowerShell-komento hyväksyi enintään 48. Sovellustulosta ei
syntynyt. Vieras, ohjaus ja paikalliset kuuntelijat sulkeutuivat.
Uusi yritys käytti uutta ajotunnistetta. [Profiilitarkistus](../../tests/e2e/isolation/native/weather-offline-profile-observation.ps1)
sitoo 42 merkin kuvauksen koko ajotunnisteeseen. Natiivikokeen oletusmuoto
säilyy erillään. Väärä muoto tai vaihto havaintojen välillä estää hyväksynnän.

- Uudessa verkottomassa Windows-vieraassa kummankin elävän työntekijän
  suorituksesta saatiin oma kuitti. Molemmat pystyivät käyttämään omaa
  työtilaansa. Yksityisen koemerkin luku ja kirjoitus sekä oman
  aloitustiedoston kirjoitus estyivät. Molempien yhteydet vieraan
  IPv4- ja IPv6-paikalliskuuntelijoihin estyivät. Koetilin neljä
  yhteydenestoa tarkistettiin erikseen.
- Prosessitunnisteista ei löytynyt verkkokyvykkyyksiä. LPAC-tilaa ei
  saatu luettua. Koe osoittaa nämä paikalliset estot tässä mittausversiossa.
  Ulkoverkon liikennettä tai eri koonnin käyttäytymistä ei mitattu.
- Erillisessä stdio-istunnossa tarkistettiin kolme sovittua työkalua.
  Käynnissä ollut CPU-mallityö peruttiin ja uusi työ valmistui eri
  tunnisteella. Kehityskytkin suljettiin sovelluksen ollessa auki.
  Tulos- ja virhevirta päättyivät, välittäjä ja käynnistin sulkeutuivat.
  Syötevirran päättymisestä ei saatu erillistä havaintoa.
- Koetilin ajuri poisti vieraskopion. Kopio puuttui ennen profiilin
  vapautusta ja sen jälkeen. Prosessiryhmä tyhjeni ja koetili, profiili,
  kuuntelijat, ohjaus ja vieras suljettiin tai poistettiin.
  [Kopiohavainto](../../tests/e2e/isolation/weather-offline-profile-observation.test.ps1)
  erottaa nimen näkyvyyden omistajuudesta. Epävarma omistajuus säilyy
  tuntemattomana. Havainnosta ei johdeta poistolupaa.

### Mallin virhepolku

Erillisessä vieraassa ajuri siirsi mallikopion pois odotetusta polusta
ensimmäisen pyynnön ajaksi. Sovellus ilmoitti käynnistysvirheestä.
Tarkistetun kopion palautuksen jälkeen 4B-malli vastasi eristetyllä CPU:lla.
MCP-istuntoa ei avattu. Lopputarkistuksessa MCP-hakemisto puuttui.
Kopion molemmat jälkihavainnot ja siivous varmistuivat.

### Peruutus ja uudelleenavaus

Kolmas hyväksytty vierasajo käytti ensin eristettyä CPU:ta ja
uudelleenavauksen jälkeen CUDA:aa kahdella GPU-kerroksella. Kummassakin
käyttöliittymä näytti työn peruutuksen ja seuraava vastaus onnistui.
Havaintotila säilyi. Tässä käyttöliittymäkokeessa työkohtaisia tunnisteita
ei vahvistettu. CPU-ajossa sovellus kirjoitti virhevirtaan 130 tavua.
Sisältöä ei tallennettu kuittiin, joten syy jäi avoimeksi. Molempien
ajojen lopetuskoodi oli nolla. MCP-istuntoa ei avattu. Lopputarkistuksessa
MCP-hakemisto puuttui. Koetili, profiili,
kuuntelijat, prosessiryhmä, vieraskopio ja vieras siivottiin.

Kaikki kolme hyväksyttyä ajoa käyttivät samaa sovelluskoontia. Vain
erillinen MCP-koe käytti työntekijöiden omia lisätarkistuksia.
Normaalisulkujen tulokset eivät kata pakkosulkua, epäselvän omistajan
palautumista tai malliprosessin omaa verkkoyritystä.

CPU- ja CUDA-toteutusten kaikki 21 mallipaketin tiedostotietuetta
vastasivat vertailukoontia. Kummankin työntekijän koontitiedoissa lähteen
tarkiste vastasi tarkistettua paikallista lähdettä. Ennen mallin latausta
työntekijä vaatii yksityisen koetiedoston lukuun ja omistajamerkin
kirjoitukseen virheen `ERROR_ACCESS_DENIED`. Onnistunut lataus osoittaa
ehdon täyttymisen välillisesti. Erillistä tapahtumakuittia ei ole.
Mallin käynnistimen oikeustarkistus ja koetilin yhteysestot eivät
osoita malliprosessin omaa verkkoestoa.

Kohdennetuissa Node-testeissä läpäisi 105 tapausta. Julkaisuun poimituista
tiedostoista ajetut 35 työntekijätestiä sisältyvät tähän lukuun. Ne
käyttävät Noden valitsinta `--experimental-vm-modules` ja simuloituja
yhteyksiä. Myös synteettiset PowerShell-tarkistukset läpäisivät erillään
muusta työpuusta.

### Omistajan sulku ja pakkosulun palautuminen

Kaksi uutta verkotonta koetta käytti saman koonnin alkuperäistä
käynnistintä. Kummassakaan ei avattu MCP-istuntoa.

- **Hallittu keskeytys.** Kun ohjausputki sulkeutui CPU-laskennan
  aikana, käynnistin ilmoitti ohjauksen päättymisestä. Prosessiryhmä
  tyhjeni ilman pakkotoimea. Backendin päiväkirja oli `CLEAN`, eikä
  mallivaiheita jäänyt. Tila täsmäsi ennen uudelleenavausta. CUDA
  vastasi kahdella GPU-kerroksella.
- **Välitön pysäytys.** Sovelluksen sulku hylättiin. Tyhjästä
  prosessiryhmästä huolimatta päiväkirja oli `RUNNING` ja yksi
  mallivaihe säilyi. Saman omistajan uudelleenavaus palautti backendin
  tilaan `CLEAN`. Uusi mallipyyntö epäonnistui käyttöliittymässä.
  Edellinen mallivaihe säilyi muuttumattomana. Virheen sisäistä syytä
  ei mitattu. Kumpaakaan sovellusajoa ei hyväksytty onnistuneeksi.

Palautumisen tarkistus hyväksyttiin erikseen. Alkuperäisten kahvojen
haltija sai välittäjän kuittauksen malliprofiilin vapautuksesta.
AppContainer-profiilin poissaoloa ei tarkistettu erillisellä kyselyllä.
Molemmissa kokeissa koekopio puuttui ennen käyttäjäprofiilin vapautusta
ja sen jälkeen. Prosessiryhmät, kuuntelijat, profiili, koetili, ohjaus
ja vieras siivottiin. Riippumaton tarkastaja vahvisti tulosten rajauksen.

## Koonnin 199 sääpyynnöt

Koesarja 200 toisti kaksi sääkoetta erillisissä verkottomissa Windows-vieraissa.
Molempien 242 sovellustiedostoa, 747 SDK-tiedostoa ja 4B-malli
tarkistettiin uudelleen levyltä ennen ajoa. Sovellusluettelo, säätyöntekijä
ja välittäjä täsmäsivät. Kolme koekohtaista apuohjelmaa ja yritystunnisteet
erosivat. Molemmat ajot käyttivät odottavia prosesseja ja synteettistä
aineistoa.

| Tapaus | Tulos |
| --- | --- |
| [Luvanvaihto](#sääluvan-vaihto-saman-paketin-kokeessa) | Alkuperäinen työpöytäpyyntö tunnistettiin. Vieras varmisti nimikyselyluvan poiston ennen ennustelupaa ja lopuksi ennusteluvan poiston. Järjestetty sulku päättyi koodilla 0. |
| [Vastauksen peruutus](#alkuperäisen-sääpyynnön-peruutus) | Alkuperäiseen pyyntöön sidottu vastaus peruttiin ennen lähetysmerkkiä. Vieras raportoi koodin 2734. Sulkumerkkiä ei julkaistu. Kumpaakaan verkkolupaa ei myönnetty tässä ajossa. |

Kummassakin vieras vahvisti omien oikeuksien purkamisen, pyyntömerkin
poiston sekä koetilin ja profiilin siivouksen. Ulompi tarkistus vahvisti
ohjauksen ja vieraan sulun sekä koelukon vapautumisen. Riippumaton
katselmus yhdisti suunnitelmat ja alkuperäisten kuittien tarkisteet.
Vieraan sisäistä natiivikuittia ei luettu erikseen isännältä.
Kokeet eivät mitanneet liikennettä, käynnissä olevan säähaun peruutusta
tai isännän häiriöpalautumista.

### Omistajan keskeytyskokeiden tarkistus

[Pakettivertailu](../../tests/e2e/isolation/weather-offline-package.mjs)
vaatii uuden koonnin molemmilta kokeilta ennalta tarkistetut käännöstyökalut
ja saman kokonaisen sovelluksen. Aiemman koonnin erillistä tiedostokerrosta
ei oleteta nykyiseen koontiin. [Tulosten lukija](../../tests/e2e/isolation/weather-payload-results.mjs)
vaatii kummankin ajon ohjaimelta ja tarkkailijalta juuri sen vieraan
tuloskuittia vastaavan tarkisteen. Myös ensimmäisen ajon tulos edellyttää
koko parin tunnistetietoja. Historiallisten kuittien luku säilyy erillään.

Neljän testitiedoston 57 komponenttitestiä läpäisi. Synteettiset parit
kattavat muun muassa puutteellisen suunnitelmaparin, väärän kuittiversion
ja eri vieraiden tietojen sekoittamisen hylkäyksiä. Tämä tarkistus ei
yksin osoita omistajan menetyksen vaikutusta Windowsissa.

### Viimeisen omistajan menetys koonnilla 199

Koesarja 201 toisti [sarjan 190](#omistajan-menetys) kaksi keskeytystä
samalla sovellusluettelolla kuin sarja 200. Tarkistin hylkäsi ensin
58 virheellistä syöteyhdistelmää. Ennen kumpaakin ajoa paketti luettiin
uudelleen levyltä. Vertailun tulos ja sulku tarkistettiin ennen toista
ajoa. Kummallakin yrityksellä oli oma verkoton Windows-vieras, tunnisteet
ja kolme yrityskohtaista apuohjelmaa. Luvat koskivat vain vieraan
paikallista liitäntää. Työntekijät odottivat.

| Viimeisen omistajan päättyminen | Havainto |
| --- | --- |
| Lupien päätyttyä | Molemmat luvat olivat jo poissa. Tarkkaa poistumisaikaa ei mitattu. |
| Ennen ennusteen kuittausta | Nimikyselylupa oli poissa ja ennustelupa voimassa. Omistajan päättyminen ja molempien lupien puuttuminen havaittiin peräkkäin määräajassa. Havainnoista ei voi päätellä poiston tarkkaa hetkeä. |

Molemmissa tapauksissa prosessiryhmä tyhjeni ja koetili pysyi pois
käytöstä. Uusinta estyi. Pyyntömerkki, päiväkirja ja oikeuksien rakenne
säilyivät. Oikeuksien tekstiesitys vaihteli. Sama profiili löytyi
lataamattomana ennen uusintaa ja sen jälkeen. Aktiivisen vaiheen
havaintokuitti ja ajoitusrivi täsmäsivät. Alkuperäiset estot säilyivät.

Siivous perustui koko kertavieraan hävittämiseen. Molemmissa tapauksissa
ohjausprosessit ja yhteys sulkeutuivat ilman varapalautusta. Jälkiluku
vahvisti vieraan poissaolon ja koelukon vapautumisen. Riippumaton
tarkastaja vahvisti parin. Koe ei osoita tilin ja profiilin erillistä
poistoa, isännän palautumista, kertakuitin kulutusta tai ulkoyhteyttä.

### Yrityskohtaisen ohjelman vaihto

Kummankin sarjan 201 yrityksen viisi toimitustarkistetta erosivat
S2:n käynnistyskokeesta. Electronin 74 tiedostosta täsmäsi 73.
Poikkeava tiedosto oli `startup.cjs`. Kumpikin
[muistivertailu](#kertakuitin-vertailu) hylkäsi kaikki 31 yhdistelmää,
joissa vähintään yksi viidestä tarkisteesta oli S2:sta.

Sarjan 201 yritysten välillä neljä tarkistetta täsmäsi. Vain koetilin
ohjelman tarkiste vaihtui. Käynnistimen ja valvojan kaksi lopullista
tarkistetta käsitellään erikseen. Vanha testi edellyttää eroa kaikissa
viidessä kohdassa. [Sopimustestin](../../tests/e2e/isolation/native/weather-field-approval-test.cpp)
valitsin `--compare-peer` lukee saman viiden tarkisteen järjestyksessä
ensin ensimmäisen yrityksen tarkistetut ja havaitut arvot, sitten toisen
yrityksen tarkistetut ja havaitut arvot.

Koe läpäisi molemmissa syöttöjärjestyksissä. Kummassakin tarkistettiin
vaihto molempiin suuntiin. Väärä ohjelma esti viimeistelyn ja lukitun
kuitin käytön. Epäonnistunutta varausta ei voinut viimeistellä uudelleen.
Oikea kuitti kului kerran. Molemmat ajot tuottivat 20 odotettua hylkäystä
ja kaksi onnistunutta vapautusta erillisillä muistissa olevilla kuiteilla.
Lisäksi 20 virheellistä syötettä hylättiin. Vanhojen valitsimien tarkistukset
läpäisivät samalla C++17-käännöksellä. Identiteetit, reitti ja kaksi
lopullista ohjelmaa olivat testivakioita. Koe ei kuluttanut Windowsin
kuittia eikä käynnistänyt sovellusta.

### Synteettinen kertakuitti ja Electron

Sarja 203 yhdisti synteettisen kertakuitin ja koonnin 199 paketoidun
Electronin käynnistyksen samassa verkottomassa Windows-vieraassa.
Vertailun 200 sovellusluettelo, malli, säätyöntekijä ja välittäjä
täsmäsivät. Kolme yrityskohtaista ohjelmaa koottiin uudelleen.

1. Vieraan ohjain hylkäsi väärän reitin ennen tiedoston luontia. Oikea
   koekuitti sitoi yrityksen, kaksi hakemistoa, reitin ja ohjelmien
   tarkisteet. Käynnistäjä vaati oman haasteensa vastauksen, putken
   päättymisen ja saman tiedoston määräajassa.
2. Käynnistäjä merkitsi kuitin käytetyksi ennen koetilin luontia.
   Se säilytti yksinoikeuden samaan tiedostoon käytön loppuun.
   Sovelluksen koealoittaja pyysi ennustetta näkyvästä ikkunasta.
   Sääroolit odottivat ja vastaus oli synteettinen.
3. Vieras vahvisti järjestetyn sulun ja luki käytetyn kuitin uudelleen
   ennen poistoa. Pyyntömerkki, kuitti, koetili ja profiili poistuivat.
   Ulommat valvojat vahvistivat prosessien ja ohjauksen sulun, vieraan
   poistumisen sekä koelukon vapautumisen. Riippumaton katselmus täsmäytti
   yhdeksän tulostiedoston tarkisteet. Vieraan sisäistä Electron-kuittia
   ei kerätty erikseen.

Sarjan 202 ensimmäinen yritys pysähtyi kuitin luonnissa ennen sovellusta.
Virheen tarkka syy jäi avoimeksi. Ohjaus ja vieras sulkeutuivat ja lukko
vapautui. Ulomman valvojan vaatimus puhtaasta virtojen lopusta ei täyttynyt.
Muistivertailu osoitti kahden käyttöoikeusmallin järjestyseron. Sarjassa
203 odotus muodostettiin samalla tavalla kuin hakemistot ja havaittu
käyttöoikeusluettelo verrattiin täsmälleen. Molemmat oikeat mallit
hyväksyttiin ja kymmenen muutosta hylättiin muistissa.

Muistitestissä käytetyn kuitin uusinta estyi. Aiempi Windows-koe 188b
hylkäsi uusinnan samoilla tiedosto- ja kulutustarkistuksilla eri
käynnistyspolussa. Se pysähtyi ennen sovellusta. Sarjassa 203 ei yritetty
toista käynnistystä. Koeohjain loi kuitin vasta koontien jälkeen.
Siksi alkuperäisen päätöksen siirto koontien yli ja isännän palautuminen
ovat edelleen avoinna. Ulkoyhteyttä ei käytetty.

#### Kertakuitin ja verkkolupien järjestys

Sarjan 203 yhdeksän tulostarkistetta, kolmen apuohjelman koontitiedot
ja valitut lähdevedokset täsmäsivät. Sama yritys sisälsi kertakuitin
kulutuksen ja odottavien sääroolien luvanvaihdon. Alkuperäisen pyynnön
piti pysyä voimassa. Nimikyselyluvan piti poistua ennen ennustelupaa ja
ennusteluvan ennen järjestettyä sulkua. Päätelmä perustuu onnistuneen
ohjelmapolun pakollisiin tarkistuksiin. Erillistä tapahtumalokia ei
kerätty. Vieraan paikallinen reitti ei osoita käyttöversion reittivalintaa.

| Kohta | Kokeen näyttö | Ennen kenttäkäynnistystä vaadittava näyttö |
| --- | --- | --- |
| Varaus | Sarjassa 189 varaus säilyi kahden koonnin yli. Luettelo kattoi testi-ikkunan ajotiedostot. Sarjan 203 synteettinen kuitti syntyi koontien jälkeen. | Sido yksi alkuperäinen päätös ja yksi varattu kuitti samaan yritykseen, molempiin juuriin, reittiin, neljään ohjelmaan sekä koko toimituksen luetteloon ennen kahta viimeistä koontia. Vahvista lopulliset ohjelmat ennen luovutusta. |
| Käyttö | Sarjassa 203 kuitti kului ennen pyytäjän käynnistystä. | Tarkista alkuperäinen pyytäjä ja koko toimitus ennen [kertakulutusta](../../tests/e2e/isolation/native/weather-field-approval.h). Vasta sen jälkeen voi aloittaa koetilin valmistelun. Myöhempi virhe ei palauta lupaa. |
| Peruutus | [Sarjan 200 peruutus](#koonnin-199-sääpyynnöt) tapahtui ennen lähetysmerkkiä ilman verkkolupia. | Käytä erillistä verkotonta yritystä ja sen omaa hyväksyntää samalla sovelluspaketilla. Erota peruutus [viimeisen omistajan menetyksestä](#viimeisen-omistajan-menetys-koonnilla-199). |

Kaikilla viidellä yrityksellä sarjoissa 200, 201 ja 203 oli sama
toimitusluettelo. Se poikkeaa F:stä. [Pakettivertailu](../../tests/e2e/isolation/weather-offline-package.mjs)
hyväksyi sarjojen 200 ja 201 alkuperäiset parit. Vanha lukija hylkäsi
edelleen sarjan 203 suunnitelman, jossa on lisäksi `startReceipt`.

Uusi `offlineSyntheticRequestPackages` vahvisti sarjan 203 synteettisen
aloituskuitin sidonnan yritykseen, reittiin, kuuteen ohjelmaan ja
toimitusluetteloon. Valmistelun tarkisteet ja päätöstunniste tulivat
erikseen tarkistetusta aineistosta. Sarjan 200 peruutuksella oli oma
yritys ja oma vieras. Sille ei annettu aloituskuittia.

[Tuloslukijan](../../tests/e2e/isolation/weather-payload-results.mjs)
`verifySyntheticRequestEvidence` yhdisti kumpaankin suunnitelmaan sen omat
vieraan, isännän, valvojan ja jälkitarkistuksen kuitit. Ensimmäisen
vieraan poissaolo varmistui ennen seuraavaa ajoa. Sarjassa 203 kuitti
kului ja sulku onnistui. Sarjassa 200 peruutus pysäytti lähetyksen ennen
merkkiä. Näillä tuloksilla ei osoiteta alkuperäisen päätöksen siirtymistä
koontien yli eikä kuitillisen pyynnön peruutusta. Kumpikin tarvitsee
oman näytön samalla hyväksyttävällä sovellusversiolla.

#### Kertakuitin kulutus alkuperäiselle pyynnölle

[Kuitin käsittelyssä](../../tests/e2e/isolation/native/weather-field-approval.h)
`consumeForRequest` tarkistaa toimituksen kerran. Omistaja tarkistaa
alkuperäisen pyytäjän toimituksen tarkistuksen jälkeen, uudelleen
aloitusehtojen ja kuitin tarkistuksen jälkeen sekä lopuksi käyttömerkinnän
kirjoituksen, tyhjennyksen ja takaisinluvun jälkeen. Vain onnistunut
paluu sallii seuraavan vaiheen. Samaa käsittelyoliota voi käyttää kerran.

[C++17-muistitesti](../../tests/e2e/isolation/native/weather-field-approval-test.cpp)
käy kahdella erillisellä päätöksellä läpi kahdeksan tapausta kummallakin.
Kummassakin yksi pyyntö eteni ja viisi pysähtyi ennen kirjoitusta.
Takaisinluvun virhe ja pyytäjän menetys kirjoituksen jälkeen estivät
etenemisen ja uuden käytön. Pyytäjän tarkistuksen ja käyttömerkinnän
välissä saapuva peruutus voi siis kuluttaa kuitin.

[Valmistelu](../../tests/e2e/isolation/native/weather-field-approval-build.h)
ja kulutus vaativat eri tarkisteet kuudelle ohjelmalle ja sovellusluettelolle.
Testi tarkisti kaikki 21 paria myös silloin, kun sekä koonti että havainto
sisälsivät saman virheen. Tavallinen ajo ja UBSan-ajo tuottivat samat
tulokset. Koko peruskokeessa oli 1 659 odotettua hylkäystä ja kolme
onnistunutta luovutusta, joista yksi oli erillinen vertailutapaus.

#### Normaalin sulun ja peruutuksen erilliset varaukset

[Toimitusvertailun](../../tests/e2e/isolation/weather-offline-package.mjs)
`offlineRequestBasis` laskee ennen kahta viimeistä koontia CPU-ajon
toimitusluettelon. Se tarkistaa työpöytäkäynnistimen ja säätyöntekijän
kopion sovelluksen tiedoista. Säätyöntekijällä, sen välittäjällä ja
luvan omistajalla on lisäksi omat erikseen varmennetut koontikuitit.
Kutsuja säilyttää kahdeksan tarkistetta luotetusti koontien yli.
Niiden laskeminen jälkikäteen loppupaketista ei osoita jatkuvuutta.

Arkistovertailu hyväksyi sarjojen 200, 201 ja 203 viisi alkuperäistä
yhdistelmää. Säätyöntekijä oli sama kuin F:ssä. Kaikki viisi hylättiin,
kun pelkkä toimitusluettelo vaihtui F:n luetteloon. Myös F:n luettelon
ja käynnistimen yhdistäminen vanhoihin rooleihin hylättiin joka kerta.

Ennen otsakkeen muodostamista `reservationHeader` tarkistaa valmistelijalta
erikseen saadun päätöstunnuksen ja päätöstiedoston tunnisteen.
[Natiivin valmistelun tarkistus](../../tests/e2e/isolation/native/weather-field-approval-build.h)
`checkDecision` vaatii saman päätöksen ja eri tiedostotunnisteen kuin
kuitilla ja kummallakin juurihakemistolla. Otsakkeeseen ei lisätä
päätöstiedoston tunnistetta. Sarjan 189 kummankin arkistoidun otsakkeen
tarkiste täsmäsi ja kuusi päällekkäistä tunnistetta hylättiin.
Tarkistus edellyttää, että alkuperäinen päätös on edelleen valmistelijan
hallussa. Pelkkä tunnisteen muoto ei osoita tiedoston omistajuutta.

`offlineReservedRequestPackages` tarvitsee kummallekin yritykselle
omat ennakkotarkisteet, alkuperäisen päätöstiedon ja tarkistetun varauksen.
Se täsmäyttää tarkisteet lopullisiin ohjelmiin ja koontikuitteihin sekä
[koontiotsakkeen ja loppuluettelon](../../tests/e2e/isolation/weather-offline-build-review.mjs)
toimitukseen. Sovellus ja lukija ovat yhteiset. Sama reitti on sallittu.
Päätökset, kuittitunnisteet, yritykset ja vieraat erotetaan toisistaan.
Palautuksen ja varauksen otsakkeilla on omat lähderivinsä.
[Vertailutesti](../../tests/e2e/isolation/weather-offline-package.test.mjs)
hylkäsi myös keskenään vaihdetut varaukset ja vanhan kuittimuodon.

[Electronin pääprosessin IPC-komponentin](../../apps/desktop/src/main/packaged-desktop-admission.ts)
[testissä](../../apps/desktop/src/main/packaged-desktop-admission.test.ts)
saman kanavan peruutus saapui juuri ennen lähetyksen kuittausta tai heti
sen jälkeen ennen odottavan kutsun jatkumista. Kummassakaan tapauksessa
kutsuja ei saanut ennustetta. Omistaja sai yhden peruutusilmoituksen.
Kaikki 74 komponenttitestiä läpäisivät.

Näyttö koskee synteettisiä koontitietoja, muistia ja IPC-komponenttia.
[Valmistelukoe](#toimituksen-tarkistus-ennen-sääluvan-vahvistusta) täydentää
tätä näyttöä Windowsissa. [Kuitin käyttökokeet](#kertakuitin-käyttö-ja-toistuva-tiedostotunniste)
arvioidaan erikseen. Sarjojen 200 ja 203 tulokset koskevat aiempia koonteja.
Isännän palautuminen on avoin.

### Toimituksen tarkistus ennen sääluvan vahvistusta

S4:n valmistelija ja käynnistin käyttävät samaa vain lukevaa tarkistusta.
Lukija tarkistaa sovelluksen tiedostopuun, tiedostojen tunnisteet,
sisällön ja käyttöoikeudet. Valmistelija pitää kohteet auki kuitin
julkaisuun ja takaisinlukuun asti. Käynnistimen pitää tarkistaa sama
toimitus uudelleen ennen kuitin käyttöä. Oikeuksien muuttaminen,
koetilin hallinta ja verkkoluvat eivät kuulu lukijalle.

Kaksi erillistä verkotonta Windows Sandbox -koetta käytti F:n
sovellustiedostoja ja omia varauksia. Valmistelija säilytti alkuperäiset
kahvat molempien koontivaiheiden ajan. Se tarkisti myös lopulliset
ohjelmat ja niiden sidoksen varaukseen.

| Toimitus | Havainto |
| --- | --- |
| Alkuperäinen | Valmistelija julkaisi yhden 728 tavun kuitin ja vahvisti sen takaisinluvulla. Keskeneräinen tiedosto poistui. Kuittia ei käytetty. |
| Yhden tavun muutos vieraan ajotapatiedostossa | Syynä oli `payload-digest`. Alkuperäinen keskeneräinen tiedosto pysyi tyhjänä eikä valmista kuittia syntynyt. |

Molemmat vieraat sulkeutuivat ja ajolukot vapautuivat. Riippumaton
katselmus hyväksyi tämän rajauksen. Muistissa tarkistettiin lisäksi
julkaisujärjestys, sidosten poikkeamat ja takaisinluvun virheet.
Windowsin sovitus ja raakahavainnot säilyvät paikallisina.

Kumpikaan koe ei käynnistänyt Electronia tai myöntänyt verkkolupaa.
Ne eivät osoita kertakäyttöä, peruutusta tai isännän palautumista.
Koontien tarkastuksessa käynnistimen viisi toimitustarkistetta löytyivät
kukin kahdesti. Käynnistys edellyttää yhtä esiintymää ja molempien
lähteiden yhtäpitävyyttä.

#### Käynnistimen tarkisteet koonnin jälkeen

[Uusi koontiotsake](../../tests/e2e/isolation/native/weather-field-approval-build.h)
vertaa varauksen viittä tarkistetta palautumisessa käytettäviin arvoihin
jo käännöksessä. Käynnistin käyttää samoja viittä taulukkoa. S2:n vanha
otsake säilyy erillään. Käynnistimen oma tiedostotarkistus ja
[pakettivertailun](../../tests/e2e/isolation/weather-offline-package.mjs)
vaatimus yhdestä esiintymästä säilyvät.

Kahden uuden Windows-koonnin varaukset olivat synteettisiä. Normaalin
sulun ja peruutuksen versioissa jokainen tarkiste ja päätöstunnus löytyi
käynnistimestä täsmälleen kerran. C++ ja JavaScript tuottivat samat
otsakkeet. Erillinen käännöstesti hylkäsi kaikki 14 ristiriitaa, myös
roolien vaihdot ja tarkisteen pituuden muutokset. Pakettivertailu hyväksyi
koontiparin ja hylkäsi väärän lähdepolun kummassakin versiossa.

Vertailussa käytettiin todellisia ohjelmatiedostoja, muistissa tehtyjä
kopioita ja synteettisiä koetietoja. Näitä Windows-ohjelmia ei käynnistetty.
Aiemman valmistelukokeen kuittia ei voi siirtää uuteen koontiin. Kumpikin
käyttökoe tarvitsee oman päätöksen ja varauksen ennen viimeisiä koonteja.

#### Kertakuitin käyttö ja toistuva tiedostotunniste

Kaksi verkotonta Windows Sandbox -ajoa käytti samaa F-toimitusta.
Kummassakin valmistelija piti alkuperäisen varauksen auki kahden koonnin
yli. Käynnistin tarkisti toimituksen uudelleen. Valvoja seurasi alkuperäistä
Electron-pyyntöä. Vieras luki saman kuitin ennen käyttöä (728 tavua)
ja käyttömerkinnän jälkeen (734 tavua). Keskeneräistä kuittia ei jäänyt.

| Ajo | Mitä havaittiin | Mitä siitä voi päätellä |
| --- | --- | --- |
| Peruutus | Pyyntömerkki ilmestyi ja poistui. Sulkumerkkiä ei syntynyt. Paluukoodi oli 2734. | Synteettisen vastauksen peruutus ehti ennen lähetysmerkkiä. Nimikyselylle ja ennusteelle ei myönnetty lupia. |
| Normaali sulku | Pyyntömerkki ja erillinen sulkumerkki ilmestyivät järjestyksessä. Molemmat poistuivat. Paluukoodi oli 0. | Onnistunut natiivipolku edellytti nimikyselyluvan poistoa, molempien lupien puuttumista ennen ennustelupaa ja lopuksi ennusteluvan poistoa. Työntekijät odottivat. |

Molemmissa ajoissa valvoja vahvisti käyttöoikeuksien purkamisen, prosessien
sulun sekä koetilin ja profiilin poiston. Erillinen jälkitarkistus vahvisti
vieraan poissaolon ja ajolukon vapautumisen. Riippumaton katselmus hyväksyi
ajot erillisinä osanäyttöinä. Aiempi peruutusyritys jäi hylätyksi, koska
koeohjain ei välittänyt tulosta kutsujalle. Senkin vieras sulkeutui ja
lukko vapautui. Korjaus tarkistettiin ennen uuden varauksen tekemistä.

**Pakettivertailu hylkäsi parin.** Vertailu käytti toteutuneita koonteja,
varauksia ja muistissa uudelleen muodostettuja suunnitelmia. Yritysten,
vieraiden ja päätösten tunnukset erosivat. Kuitin tiedostotunniste toistui.
Myös päätöstiedoston ja kummankin hakemiston tunnisteet toistuivat
vieraiden välillä. Kunkin vieraan sisällä nämä neljä tunnistetta erosivat.

[Windowsin FILE_ID_INFO](https://learn.microsoft.com/en-us/windows/win32/api/winbase/ns-winbase-file_id_info)
yksilöi tiedoston levyn sarjanumeron ja tiedostotunnisteen yhdistelmällä
yhden tietokoneen sisällä. Tunnisteen toistuminen eri vieraskoneissa
ei yksin osoita luvan uudelleenkäyttöä. Säilytä
[pakettivertailun](../../tests/e2e/isolation/weather-offline-package.mjs)
hylkäys. Pelkkä suunnitelmaan kirjoitettu vierastunnus ei osoita erillisiä
ajoja. Älä uusi kokeita saadaksesi erilaiset tunnisteet.

**Vieraskohtainen varmennus (B).** Molempien ajojen alkuperäiset tallenteet
läpäisivät [erillisen tarkistuksen](../../tests/e2e/isolation/weather-offline-package.mjs)
ja riippumattoman katselmuksen. Pakettivertailu hylkäsi parin edelleen.
Käytä näitä tuloksia vain alkuperäisen pyynnön peruutuksen ja normaalin
sulun arviointiin kyseisissä verkottomissa vieraissa.

1. Ennen uutta arviointia tallennetut tarkisteet sitoivat kummankin ajon
   tiedostot. Tarkistaja vertasi valvojan ja jälkitarkistuksen ohjelmia
   erikseen tarkastettuihin versioihin. Isännän valvoja edellytti tyhjää
   lähtötilaa, käynnistystunnuksen vahvistusta ja yhtä tunnistettua vierasta.
2. [Tuloslukija](../../tests/e2e/isolation/weather-payload-results.mjs)
   yhdisti saman yrityksen varausviestin, koontien tarkisteet, valmistelijan
   tuloksen ja Electron-pyynnön. Tarkistusviestin kaksi kappaletta täsmäsivät.
   Ne eivät osoita kahta riippumatonta tarkastusta.
3. Valvojan kuitti sitoi isännän tuloksen. Vieraan tulostiedosto ja
   erillinen jälkitarkistus sidottiin tarkisteilla ajojen jälkeen.
   Molemmissa vieras poistui ja lukko vapautui. Lukija hylkäsi 38
   muunneltua vertailua, myös keskenään vaihdetut ajotiedot.

Koontien järjestys selvisi kunkin ajon sisältä. Isännän erillinen
aikakuitti puuttuu, joten ensimmäisen jälkitarkistuksen ja toisen
käynnistyksen keskinäistä järjestystä ei päätellä vieraskelloista.
Kokeissa ei mitattu liikennettä eikä yritetty käyttää kulutettua kuittia
uudelleen. Isännän palautuminen on avoinna. Sääpalveluun ei otettu yhteyttä.

### Mallikokeen hylkäys ja vieraskopion siivous

Sarja 204 pysähtyi ensimmäiseen CPU-pyyntöön. Käyttöliittymä ilmoitti,
ettei mallimoottori käynnistynyt. Käynnistimen normaali lopputulos koski
prosessien sulkua. Se ei yksilöinyt virheen vaihetta eikä osoittanut
mallityöntekijän omaa yhteysestoa. Koetilin neljä paikallista estoa
olivat erillinen havainto. CUDA-vaiheeseen ei edetty.

Ajuri edellytti hyväksyttyä sovellustulosta ennen koekopion siivousta.
Kopio näkyi yhä vieraan sisällä, kun profiilin poistamista tarkistettiin.
Tilin poistosta ei saatu vahvistusta. Kuuntelijat, prosessiryhmät ja
ohjausyhteys sulkeutuivat. Ulompi valvoja vahvisti vieraan poistumisen.

Sarja 205 käytti uudelleen koontia 199. Eristetty CPU perui pyynnön ja
vastasi seuraavaan kysymykseen. Testiajuri hylkäsi tuloksen tarkoituksella
ennen CUDA-vaihetta. Se tarkisti alkuperäisen prosessikahvan, lopputilan,
kuittaukset ja tulosteet ennen kuin tavallinen koetili sai siivota oman
kopionsa. Aiemmat omistajuus-, polku- ja sisältötarkistukset säilyivät.
Valvoja havaitsi kopion poissaolon ennen profiilin poistoa ja sen jälkeen.
Myös profiili ja koetili poistuivat. Molemmat paikalliskuuntelijat,
niiden omistaja, ohjausyhteys ja vieras sulkeutuivat. Koelukko vapautui.

Riippumaton katselmus vahvisti siivousverrokin. Sovellusajo säilyi
hylättynä. Näyttö koskee hallitusti sulkeutunutta yritystä. Jos prosessin
tai tiedostojen omistajuus jää epäselväksi, kopion poisto pysähtyy.
Vanhaan tulokseen ei lisätä puuttuvia prosessihavaintoja jälkikäteen.

### Koetilin ja mallivälittäjän vertailu

**Päätös.** Nykyinen verkottoman kokeen valvoja tarkistaa, toimivatko
mallivälittäjä ja työntekijä valvojan luoman ja takaisin tarkistaman
koetilin alla. Sovellus ei tarvitse koetilin tietoja. Oikeudet säilyvät
ennallaan. Valvoja lisää kuittiin vain vertailun tuloksen ajotapaa kohti.

[Valvoja](../../tests/e2e/isolation/native/model-pilot-account.cs) rajaa otoksen
omaan Windowsin prosessiryhmään. Se etsii saman koetoimituksen ja mallityötilan
elävän välittäjän ja työntekijän. Molempien käyttäjätunnisteiden on täsmättävä
koetiliin ja työntekijän AppContainer-tunnisteen kyseisen työtilan CPU- tai
CUDA-profiiliin. Tarkistus käyttää samoja prosessikahvoja otoksen loppuun.
Pelkkä siivousta tekevä välittäjä ei riitä. Epäselvä otos ei anna näyttöä.
Havaittu tunnisteristiriita mitätöi tuloksen. Siivous pysyy erillisenä.

[Kuittitarkistus](../../tests/e2e/isolation/model-pilot-account.mjs) sitoo
havainnon yritykseen, toimitukseen ja sovelluksen kahteen käynnistykseen
alkuperäisten sulku- ja toimitustarkistusten jälkeen. Vanhoista CPU- ja
CPU–CUDA-kokeista puuttuva havainto esti kummankin kuitin hyväksymisen.
[Sopimustestit](../../tests/e2e/isolation/model-pilot-account.test.mjs)
kattavat myös väärän yrityksen, sekoitetun toimituksen ja vaihtuneen ajotavan.

**Uusi verkoton koe F:llä.** Ensikäynnistyksen CPU ja uudelleenavauksen
CUDA täsmäsivät kumpikin koetiliin. CPU-peruutuksen ja CUDA-valmisteluvirheen
jälkeen uusi pyyntö onnistui. MCP pysyi kiinni. Molemmat prosessiryhmät
tyhjenivät. Koekopio, profiili, koetili ja tilapäiset säännöt poistuivat.
Paikalliset kuuntelijat, niiden omistaja, ohjausyhteys ja vieras sulkeutuivat.

Tulos koskee vähintään yhtä samanaikaista havaintoa kummassakin ajotavassa.
Se ei kata jokaista mallipyyntöä, saman ajotavan kaikkia uudelleenavauksia,
muutetun välittäjän käynnistystarkistusta tai työntekijän omaa yhteysestoa.
Uusi yhteispaketti tarvitsee oman havaintonsa. Aiemman Windows-komponenttikokeen
siivous jää erilliseksi avoimeksi asiaksi.

### F-toimituksen tarkistus ennen uutta koontia

[Toimitusvertailu](../../tests/e2e/isolation/weather-offline-application.mjs)
tarkistaa alkuperäisten työntekijöiden sovelluksen erikseen mittauskopiosta.
Kutsuja valitsee tarkistuksen ja antaa vertailuarvot erillään tutkittavista
tavuista. Tarkistus yhdistää sovelluksen hyväksynnän, mallipohjan, CPU- ja
CUDA-tiedostojen luettelot sekä käynnistimen otsakkeen. Se ei myönnä ajolupaa.

F:n tuhannen tiedoston takaisinluku ja ajotapakohtainen asetustiedosto
tuottivat kummallekin ajotavalle aiemman toimitusluettelon. Kaikki 172
sovellusriviä täsmäsivät. Seitsemän muutettua syötettä hylättiin.
[Sopimustestit](../../tests/e2e/isolation/weather-offline-application.test.mjs)
kattavat myös ristiriitaisen välittäjän tai työntekijän, vaikka ulommat
tarkisteet olisi laskettu uudelleen.

Säilytetyn valmistelukopion 203 erillistä syötettä täsmäsivät F:ään.
Työpuun koontilähteissä ja sovellustuotteissa oli eroja. Alkuperäisestä
koontitiedosta ei voi osoittaa, mitä otsaketta kääntäjä käytti. Säilytä
F vertailuna. Sido seuraavan koonnin lähteet, otsake ja toimitus uuteen
versioon ennen ajoa. Vertailu ei osoita mallin oikeuksia tai verkkokieltoa.

Erillisessä syntaksitarkistuksessa MSVC luki F:n säilyneen lähdetiedoston,
22 paikallista otsaketta ja kaksi koonnissa tuotettua otsaketta. Molempien
tuotettujen otsakkeiden tavut täsmäsivät toimitusluetteloista muodostettuihin
versioihin. Vertailu hyväksyi kääntäjän raportin ja hylkäsi kaikki yhdeksän
muunnosta. Polkuja sisältävä raportti jää paikalliseksi.

Syntaksitarkistus todentaa vertailumenetelmän. Siinä ei syntynyt ohjelmaa,
eikä se täydennä F:n alkuperäistä käännöskuittia. Uuden koonnin hyväksyntä
edellyttää sen omia hyväksyttyjä lähteitä, molempia otsakkeita, varsinaisen
käännöksen riippuvuusraporttia ja näihin sekä toimitukseen sidottua kuittia.

### Koontikansion tunnistaminen uudessa prosessissa

Paikallinen verkoton koontikoe tallentaa kansion viereen kuitin ennen
pakettitiedostojen kopiointia. Se sitoo koonnin, juuren ja sen vanhemman
tunnisteet hyväksyttyyn lähdeluetteloon ja sovelluksen sisältöön.
Käynnistäjä saa odotetun polun ja tarkisteet erikseen. Se vertaa niitä
avaamistaan hakemistokahvoista saatuihin tietoihin ja kuitin tavuihin.
Epäselvä tai puuttuva tieto estää käynnistyksen.

Kaksi tavallisen käyttäjän Windows-prosessia tarkisti tyhjän koekansion.
Luoja sulki kahvansa ja päättyi. Lukija tunnisti saman kansion, hylkäsi
sen tilalle tehdyn samannimisen kansion ja hyväksyi palautetun alkuperäisen.
Kokeen omat tiedostot ja kansiot poistuivat. Erillinen komponenttitesti
vahvisti, ettei kumpaakaan hakemistoa voinut nimetä uudelleen tarkistuksen
aikana. Kuitin muuttaminen tai puuttuminen esti uudelleenavauksen.

Tämä osanäyttö koskee koontityökalua ja tyhjää kansiota. Saman kansion
tunnistaminen ei yksin oikeuta poistoon. Tarkista erikseen sulku,
sisältö, viittaukset ja palautustarve. Täyden koonnin keskeytyksestä
palautuminen ja [isännän siivous](#palautuminen-ilman-alkuperäisiä-kahvoja)
ovat avoinna. Aiemman epäselvän työtilan omistajuus ei ratkea jälkikäteen.

#### Koontivaraus ennen kopiointia

Verkottoman yhteispaketin koonti on kaksivaiheinen. Kutsuja tallentaa
etukäteen uuden koontitunnisteen, yrityksen sekä lähde- ja sovellusluetteloiden
tarkisteet erilleen työtilasta. Varaus luo tyhjän kansion ja palauttaa
sen nimen ja omistajuuskuitin tarkisteen. Tallenna ja lue tulos takaisin
ennen toisen prosessin käynnistystä. Jos tallennus jäi kesken, keskeytä.
Säilytä epäselvä kohde. Älä johda odotettua tarkistetta siitä itsestään.

Toinen prosessi tunnistaa kansion ja sen vanhemman, vahvistaa oikeudet,
vertaa kuittia ja vaatii tyhjän juuren. Lähdelokin voi luoda vain kerran.
Jos työ pysähtyy sen jälkeen, samaan varaukseen ei aloiteta toista koontia.
Aiempi yksivaiheinen kutsu ei riitä. Muiden koontitapojen valinta säilyy.

Synteettisessä Windows-kokeessa ensimmäinen prosessi palautti varauksen.
Toinen pysähtyi puuttuvaan aloitustiedostoon ennen paketin kopiointia.
Kolmas hylkäsi käytetyn varauksen. Uusi lukija tunnisti saman juuren ja
alkuperäisen 33 lähteen lokin. Varmistettu koetila ja kuitin työkappale
poistettiin ja niiden poissaolo tarkistettiin uudelleen. Komponenttitestit
läpäisivät kahdessa PowerShell-versiossa. [Mittauskopion](#erillinen-cpu-mittauskoonti)
204 syötteestä vaihtui vain koontiskripti. Käynnistimen 33 syötettä
tarkistettiin uudelleen.

Tulos koskee hallittua koontivirhettä. Se ei osoita täydestä koonnista
palautumista, käynnissä olevan kirjoittajan päättymistä tai virrankatkaisun
jälkeistä siivousta. Aiemman epäselvän kansion rajaus säilyy.

### Mallin verkkokokeen rajat

Sarjoissa 204 ja 206 käytettiin erillisiä mittauskoonteja. Kummassakin
muuttui seitsemän sovellusluettelon tiedostoa koontiin 199 nähden.
Sarjan 206 eristetty CPU perui pyynnön ja vastasi seuraavaan. Tämän
mittausversion lataus edellytti, että Winsockin alustus palautti koodin
10107. Havainto on välillinen. Yhteysyrityksiä oli nolla. Myös aiempi
[LPAC-käynnistyskoe](../experiments/lpac-startup-probe.md) tuotti saman
alustusvirheen. Yhteistä juurisyytä ei ole osoitettu.

Ajuri tarkisti [ensimmäisen ajon sulun](../../tests/e2e/isolation/model-pilot-reopen.mjs)
ennen uudelleenavausta. CUDA-valinnalla ensimmäinen mallipyyntö päättyi
käynnistysvirheeseen. Käyttöliittymästä ei selviä, missä vaiheessa
työntekijä pysähtyi. Kummankaan mallityöntekijän omaa IPv4- tai IPv6-estoa
ei vahvistettu. [Verkkokokeen tulkinta](../experiments/windows-isolation-probe.md)
säilyy ennallaan. Sarja 206 hylättiin. Koonti 199 säilyy vertailukohtana.

F:n CPU- ja CUDA-työntekijöissä sama lähde tarkistaa tiedostorajat
ennen latausta. Koetilin neljä käyttöestoa mittasi toinen prosessi.
Käynnistimen tarkistama AppContainer-tunniste ja koetilin käyttäjätunniste
ovat eri asioita. [Koetilin vertailu](#koetilin-ja-mallivälittäjän-vertailu)
osoittaa käyttäjien vastaavuuden vain tarkistushetkellä.

Erota kummassakin ajotavassa alustus, socketin luonti ja yhteysyritys.
[Alustusvirhe 10107](https://learn.microsoft.com/en-us/windows/win32/winsock/windows-sockets-error-codes-2)
jättää verkkokokeen tekemättä. Sarjan 206 CPU-haara edellytti juuri tätä
virhettä. CUDA-haaran ensimmäinen epäonnistuminen voi jättää toisen
osoiteperheen kokeilematta. [Aiempi synteettinen koe](../experiments/etw-network-probe.md#synteettisen-natiivikokeen-hyväksyntänäyttö)
erotteli jo socketin luontikiellon yhteysyrityksen estosta.

Yhteysesto edellyttää samasta paketista ja yrityksestä tunnistettua
työntekijää, toimivaa verrokkia sekä osoiteperheittäin yritykseen
kohdistettua Windowsin estotapahtumaa tai varmennettua käyttöestoa.
Kirjaa puuttuva vaihe avoimeksi. Älä lisää oikeuksia mittausta varten.

[Natiivikokeen tuloslukija](../../tests/e2e/isolation/native-case-validation.mjs)
erottaa nyt alustusvirheen, socketin luonnin, paikallisen sidonnan ja
varsinaisen yhteysyrityksen. Se vertaa koettimen prosessia, protokollaa,
osoiteperhettä ja porttia ajurin tietoihin. Suora käyttöesto kelpaa
TCP:llä yhteyttä muodostettaessa ja UDP:llä lähetyksessä.
[Windowsin ALE-vaiheet](https://learn.microsoft.com/en-us/windows/win32/fwp/ale-layers)
erottavat nämä tapahtumat. Pelkkä pääprosessin tulos, aikakatkaisu tai
epäselvä vaihe ei riitä. Erillinen tapahtumien kohdistus ja socketin
luontikiellon todentaminen säilyvät erillisinä. Koettimen tulosta ei
siirretä mallityöntekijään.

**CPU-osanäyttö on rajattu [yhteen mittauskopioon](#cpu-työntekijän-suora-alustushavainto).** Osoita
käytössä olevat rajoitukset ja varhainen pysähdys lisäämättä oikeuksia.
Varmista saman paketin samassa yrityksessä työntekijän ja sääntöjen kohteen
vastaavuus. Tarkista rajoitukset riippumattomasti ja kirjaa suora havainto
pysähtymisvaiheesta toimivien verrokkien välissä. Osanäyttö ei täytä
työntekijän omien IPv4- ja IPv6-yhteysestojen vaatimusta. CUDA arvioidaan
erikseen. Sarjan 206 hylkäys säilyy.

**CPU:n alustusviestin tarkistus muistissa.** Paikallinen mittauskopio erotti
työntekijän latausvaiheen virheen välittäjän lopputuloksesta. Yhdeksän
JavaScript-moduulin lähtöversiot täsmäsivät F:n luetteloon. Seitsemästä
C++-kokeen viestirungosta kaksi ilmoitti alustuksen virheen, neljä muun
virheen ja yksi onnistuneen latauksen. Windows-kutsut ja mallin lataus
korvattiin testivastauksilla.

Isäntä välitti alustusvirheen tarkkailijalle vasta saman pyynnön siivouksen
ja lopullisen vastauksen jälkeen. Peruutus, sulku kesken siivouksen,
aikakatkaisu, siivousvirhe ja toinen sulkuilmoitus estivät havainnon.
Tarkkailijan virhe ei muuttanut vastausta. Node-testit läpäisivät 5/5.
Riippumaton katselmus koski mittauskopiota. Oikean työntekijän käynnistys,
koetilin vertailu ja toimivat verrokit on vielä yhdistettävä samaan
yritykseen. Mittauskopio ei muuta F:n hyväksyntää.

**Yhden CPU-alustusyrityksen sulku.** [Sulkutarkistus](../../tests/e2e/isolation/assert-model-pilot-closed.ps1)
erottaa verkottoman `isolated-cpu-startup`-kokeen sekä käyttämättömästä
mallista että onnistuneesta uusinnasta. Se vaatii yhden hallitusti suljetun
ajon, käytetyn ja tyhjentyneen mallityötilan sekä suljetun MCP:n.
[Synteettinen testi](../../tests/e2e/isolation/assert-model-pilot-closed.test.ps1)
hyväksyi yhden uuden sulkukuitin ja hylkäsi 17 ristiriitaista tapausta.

Arvioi alustus erikseen. Sulku voi onnistua, vaikka mittaus puuttuisi.
Hyväksy vasta saman työn lopulliseen vastaukseen, tuoreeseen kuittiin
ja koevalvojan omaan otokseen sidottu vaihehavainto. Epäselvä havainto
jättää mittauksen avoimeksi. Tämä synteettinen testi ei käynnistänyt mallia.

Sarjan 206 virhetilanteessa [sulun tarkistus](../../tests/e2e/isolation/assert-model-pilot-closed.ps1)
ja [tulosteiden tarkistus](../../tests/e2e/isolation/assert-model-pilot-output.ps1)
onnistuivat molemmille käynnistyksille. Prosessiryhmät tyhjenivät. Kopio,
profiili ja koetili poistuivat. Kuuntelijat, niiden omistaja, ohjausyhteys
ja vieras sulkeutuivat. Koelukko vapautui. Riippumaton katselmus vahvisti
siivouksen ja sovellustuloksen erottelun.

#### WSAStartup 10107 ja aiemman näytön käyttö

[Alkuperäisen vertailun](../experiments/lpac-startup-probe.md#registryread-vertailun-mitattu-tulos)
15 käynnistystulosta ja viisi rekisteritulosta tarkistettiin uudelleen
tuloslukijoilla. Samassa viiden alustuskokeen sarjassa molemmat verrokit,
AppContainer ja erillinen LPAC:n `registryRead`-vertailu palauttivat nollan.
LPAC ilman lisäoikeuksia palautti 10107. Tulos rajaa tutkittavaa vaihetta.
Se ei yksilöi syytä eikä oikeuta laajentamaan mallin oikeuksia.

Sarjan 206 tallenteen 20 tiedostoa täsmäsivät. Neljä tarkistuslähdettä
täsmäsivät versioon `254c11d`. Kahden PowerShell-tarkistuksen nykyversio
eroaa siitä. Mittauskopion sidonta, vastaus ja sulku tarkistettiin erikseen
vanhasta aineistosta. F:n koetilivertailu voitiin toistaa sen omista
tallenteista. Eri ajojen tuloksia ei yhdistetä yhden ajon hyväksynnäksi.

**Päätös.** Säilytä tuotantopolku ja nykyiset oikeudet. Älä uusi vertailua
tai sarjaa 206 saman kysymyksen vuoksi. Mittauskopio muuttaa Electronin
aloitustiedostoa. Tarkista ennen ajoa juuri sen koonti ja omistajuus.
Yhdistä työntekijän suora [alustustulos](https://learn.microsoft.com/en-us/windows/win32/api/winsock/nf-winsock-wsastartup)
saman yrityksen valvojaotokseen. Jos virhekuittia ei tule, tulos jää
avoimeksi ilman muuta suoraa havaintoa. Käytä edellä kuvattuja erillisiä
kriteerejä yhteysestoille.

#### CPU-mittauksen koontisyötteet

[Vertailupaketin F](#f-toimituksen-tarkistus-ennen-uutta-koontia) neljä
CPU-tiedostoa täsmäsivät säilyneeseen AVX2-koontiin. Työpuun samannimisessä
kansiossa välittäjä, työntekijä ja ajonaikainen kuvaus poikkesivat F:stä.
Tarkista tiedostot toimitusluettelosta ennen käyttöä.

Alkuperäisen koonnin kaikki 19 tiedostoa ja 16 lähteen arkistokopiot
täsmäsivät. Pohjakoonti ja sen varmennuskuitti tarkistettiin kumpikin
omaa tarkistettaan vasten. Myös AVX2-arkiston 15 tiedostoa ja neljän
linkityskirjaston kopiot täsmäsivät. Mittauksen viisi JavaScript-syötettä
vastasivat F:ää. Nykyisen käynnistimen 33 syötettä täsmäsivät sen omaan
luetteloon. Kaikki 29 mittausta, valvojaa ja sulkua koskevaa paikallista
testiä läpäistiin. Riippumaton katselmus vahvisti rajauksen.

**Valmistelun rajaus.** Säilytä nykyinen koetilin tarkistus. Kaksi natiiviotsaketta
on muuttunut F:n jälkeen. Nykyinen koontikutsu valitsee jo AVX2:n.
Sarjan 206 valmistelu odottaa vanhaa pakettia ja koontikutsua, johon
AVX2-valinta lisätään vasta valmistelussa. Kokoa mittaus erillään ja
todenna sen työntekijän, välittäjän ja käynnistimen sidonta uudelleen.
Tässä vaiheessa tarkistettiin vasta syötteet. [Myöhempi kokeilu](#cpu-työntekijän-suora-alustushavainto)
vahvisti alustusvaiheen.

#### Erillinen CPU-mittauskoonti

Työntekijä ja välittäjä käännettiin erillisessä kansiossa yhdellä ytimellä.
Kaikki 23 valmisteltua tiedostoa täsmäsivät uudelleen koostettuihin tavuihin.
Kääntäjän raporteissa oli työntekijällä 13 ja välittäjällä 10 odotettua
paikallista otsaketta. Välittäjän työntekijätarkiste vastasi uutta ohjelmaa.
Työntekijä toi Winsockista vain alustuksen ja lopetuksen. Välittäjällä
ei ollut suoria Winsock-tuonteja. Kumpaakaan ohjelmaa ei käynnistetty.

[Vertailutoimituksen](#f-toimituksen-tarkistus-ennen-uutta-koontia) 203
säilynyttä syötettä täsmäsivät. Mittauksen sovellusluettelossa 163 riviä
172:sta säilyi ennallaan. Muutokset koskivat viittä JavaScript-tiedostoa,
kahta CPU-ohjelmaa, CPU:n kuvausta ja hyväksyntätiedostoa.
Kummankin luettelo hyväksyttiin omalla aloitustiedostollaan. Vääriä
yhdistelmiä hylättiin kolme. Käynnistimen 33 syötteestä kolme muuttui
F:ään nähden ja yksi lisättiin. Aloitustiedosto kuuluu kumpaankin
luetteloon. Mittauskopion 204 eri lähtötiedostoa tarkistettiin.

Riippumaton katselmus kattoi natiivikoosteen ja lähdeluettelon.
[Suojattu koonti](#suojatun-cpu-mittauspaketin-tarkistus) tarkistettiin erikseen. Mittaus ei muuta
F:n tulosta. [Käyttöversion ajotaparaja](../architecture/model-execution-profiles.md#sovitut-valinnat)
säilyy myös silloin, kun vertailupaketin mukana on aiemman SDK:n tiedostoja.

#### Suojatun CPU-mittauspaketin tarkistus

[Kaksivaiheinen varaus](#koontivaraus-ennen-kopiointia) toimi myös koko
mittauspaketilla. Eri prosessi avasi tyhjän koontikansion ennen kirjoitusta.
Kolmas prosessi tunnisti valmistuneen kansion, sen ylähakemiston ja alkuperäisen
omistajuuskuitin. Molemmat tilahakemistot olivat tyhjät.

Käynnistimen 33 syötettä täsmäsivät ennakkoon hyväksyttyyn luetteloon.
Kääntäjän 332 otsakeviitteestä 22 osoitti paikallisiin lähdeotsakkeisiin,
kaksi luetteloista muodostettuihin otsakkeisiin ja loput käännöstyökalujen
sekä SDK:n otsakkeisiin. Riippumaton tarkastaja muodosti molemmat tuotetut
otsakkeet uudelleen ja vertasi niitä tavutasolla. Käännöskuitti sitoi
raportin, otsakkeet, lähteet, koonnin ja varauksen toisiinsa.

Levyltä luettiin takaisin 1 000 tiedostoa ulkoinen SDK-luettelo mukaan
lukien. Paketin 248 tiedostosta 172 täsmäsi sovellusluetteloon ja 76
alustan odotettuihin tiedostoihin. F:stä poikkesi suunnitellusti
[yhdeksän tiedostoa](#erillinen-cpu-mittauskoonti). F:n tiedostojen
tunnisteet ja metatiedot tarkistettiin. Koontiprosessin päätyttyä poistettiin
kolme varmennettua työkopiota ja niiden tyhjät hakemistot. Alkuperäiset
syötteet, F ja mittauspaketti säilytettiin.

Toimitukseen kuuluva ajotapatiedosto huomioitiin laskennallisesti.
Pakettia ei toimitettu vieraaseen eikä käynnistetty. Seuraavaksi varmista
suojattu toimitus ja saman yrityksen valvojaotos, työntekijän alustustulos,
verrokit ja sulku. Koonti ei osoita verkkorajoja tai palautumista.

#### Yhden CPU-käynnistyksen tulosten arviointi

Paikallinen tuloslukija arvioi yhden käynnistyksen. F:n kahden käynnistyksen
vertailu säilyy omana kokeenaan. Ennen ajoa tarkistettiin yhdeksän ehtoa ja
jäsennettiin kuusi PowerShell-skriptiä sekä yksi Node-ajuri. Lukijan korjausten
jälkeen kaikkien seitsemän tiedoston tarkisteet täsmäsivät ennakkotarkistukseen.

| Kysymys | Hyväksyttävä näyttö |
| --- | --- |
| Saapuiko oikea paketti? | Saman yrityksen luettelo, sovelluksen ja käynnistimen tarkisteet sekä työpöytätuloksen alkuperä täsmäävät. |
| Sulkeutuiko ajo normaalisti? | Koetili täytti ehdot. Electron, käynnistimen taustatyöt, kuuntelijat, profiili, koetili, vieras ja ohjausyhteys sulkeutuivat. Ristiriitainen palautumistieto estää hyväksynnän. |
| Mitä työntekijässä tapahtui? | Samasta yrityksestä saatiin kelvollinen alustuskuitti ja valvoja vahvisti sekä koetilin että kyseisen havainnon. Ilman molempia vahvistuksia mittaus jää avoimeksi. |

Puuttuva tai virheellinen alustuskuitti estää tämän sovellustuloksen hyväksynnän.
Kutsuja varmentaa erikseen alkuperäiset syötteet, käytetyn vierasasetuksen ja
kuittihakemiston ennen lukijan käyttöä. Asetusten ja skriptien tarkisteet
on saatava riippumattomasta lähteestä.

Kohdennetut testit läpäisivät 31/31. Lukija hylkäsi 34 ristiriitaa sekä
valvojaosumalla että ilman sitä. Kolmen aiemman ajon tallenteet hylättiin
uuden yrityksen näyttönä. Riippumaton katselmus hyväksyi korjatun tulkinnan.
Tässä vaiheessa ei käynnistetty vierasta tai sovellusta.

#### CPU-työntekijän suora alustushavainto

**Yksi verkoton yritys vahvisti pysähtymisvaiheen mittauskopiossa.**
Työntekijä palautti [WSAStartup-kutsusta](https://learn.microsoft.com/en-us/windows/win32/api/winsock/nf-winsock-wsastartup)
virheen 10107 tiedostorajojen tarkistuksen jälkeen, ennen mallin latausta.
Koodi tallennettiin suoraan kutsun tuloksesta. Koe ei edellyttänyt juuri
tätä koodia. [Virhe on yleisluonteinen](https://learn.microsoft.com/en-us/windows/win32/winsock/windows-sockets-error-codes-2).
Sen syy ja työntekijän omat yhteysestot jäävät avoimiksi.

- **Toimitus.** Valvoja ja ajon jälkeen tehty tarkistus tunnistivat saman
  yrityksen ja toimituksen. Luettelossa oli 1 001 tiedostoa ja 297 kansiota.
  Asetukset täsmäsivät ennakkoon sidottuun versioon. Verkko ja vGPU olivat
  pois käytöstä. Viisi jakoa oli vain luettavia. Ainoa kirjoitettava jako oli
  etukäteen tyhjäksi tarkistettu kuittikansio. Sieltä luettiin kaksi kuittia.
- **Oikeudet ja havainto.** Välittäjä tarkisti AppContainerin, matalan
  eheystason ja lisäoikeuksien puuttumisen ennen työntekijän jatkamista.
  Valvojan otoksessa molemmat prosessit kuuluivat koetilille. Työntekijän
  prosessi ja CPU-profiili yhdistyivät alustuskuittiin. Otos ei varmistanut
  itsenäisesti kaikkia välittäjän tarkistamia oikeuksia tai LPAC-tilaa.
- **Verrokit ja sulku.** Vieraan paikalliset IPv4- ja IPv6-verrokit toimivat
  ennen sovellusajoa ja sen jälkeen. Neljä estoa koski koetilin erillistä
  prosessia. Mallityöntekijä ei ehtinyt yhteysyritykseen. MCP pysyi kiinni.
  Prosessiryhmät tyhjenivät. Koekopio, tilapäiset säännöt, koetili ja profiili
  poistuivat. Kuuntelijat, niiden omistaja, ohjausyhteys ja vieras sulkeutuivat
  normaalisti. Jälkitarkistus vahvisti vieraan poissaolon ja lukon vapautumisen.

Riippumaton katselmus hyväksyi tämän osanäytön. Säilytä F:n hyväksyntä
ennallaan. Sama koe ei ratkaise yhteysestoja, CUDA:n tilaa tai isännän
palautumista. Älä uusi sitä saman kysymyksen vuoksi.

## Toimitus ja isännän palautuminen

S2:n ja S3:n kokeissa oli eri luettelo. Sido varaus, kertakäyttö ja
keskeytys samaan pakettiin ennen päätöstä. Isännällä
on vielä osoitettava hyväksynnän alkuperä, kertaluonteinen toimitus ja
omistajuuden tarkistus alkuperäisten kahvojen menetyksen jälkeen.
Vieraan hävittäminen ei ratkaise näitä ehtoja. S5 pysyy suljettuna.
Koontiin 199 perustuvissa sääkokeissa luettelo kattoi 995 tiedostoa ja
294 hakemistoa. F:n luettelossa on 1 001 tiedostoa ja 297 hakemistoa.
[Käytä kunkin toimituksen omaa luetteloa](#koontien-ja-tilin-tarkistus-ennen-yhteisajoa).
Aiemmissa vertailuissa eri versioiden koontitietojen ja tiedostoluetteloiden
yhdistäminen hylättiin molempiin suuntiin.

[Omistajan koe 188b](#synteettinen-kertakuitti-ja-electron) pysähtyi kuitin
kulutuksen jälkeen. S2:n käynnistys käytti testi-ikkunaa.
Koesarjassa 200 kumpikaan ajo ei kuluttanut toimituksen kertakuittia.
Sarja 201 osoitti omistajan menetyksen vaikutukset samalla luettelolla.
[Sarja 203](#kertakuitin-ja-verkkolupien-järjestys) yhdisti synteettisen
kertakuitin, sovelluksen ja luvanvaihdon. [F:n erilliset vierasajot](#kertakuitin-käyttö-ja-toistuva-tiedostotunniste)
käyttivät kumpikin omaa varausta. Säilytä epäonnistumisten aineisto. Arvioi
erikseen alkuperäisen hyväksynnän lähde, sen säilyminen koontien yli
sekä oikeus palauttaa tila alkuperäisten kahvojen menetyksen jälkeen.

### Palautuminen ilman alkuperäisiä kahvoja

| Kohde | Mitä vieraskokeista tiedetään | Mitä uusi prosessi ei voi päätellä |
| --- | --- | --- |
| Prosessit | Sarjassa 201 alkuperäinen valvoja havaitsi ryhmän tyhjenevän. Sarjassa 203 myös ohjaus päättyi. | Uudelleen käytettävä prosessitunniste ei yksilöi vanhaa prosessia. |
| Verkkoluvat ja estot | Sarjassa 201 luvan poistuminen ja estojen säilyminen varmistettiin erikseen. | Eston samankaltainen nimi tai sisältö ei todista sen omistajaa eikä oikeuta poistoon. |
| Tili ja profiili | Sarjassa 201 tili oli pois käytöstä ja profiili lataamaton. Sarjassa 203 alkuperäinen valvonta tarkisti tilin tunnisteen ja profiilin poistumisen. | Käyttäjänimi tai profiilin polku ei todista, että poistettava kohde on sama. |
| Pyyntö ja tiedostot | Sarjassa 201 päiväkirja ja pyyntömerkki säilyivät. Sarjassa 203 kuitin tunnistetta ja sisältöä verrattiin saman ajon aikana. | Tiedoston nimi, käytetty merkki tai myöhemmin tyhjä kansio ei yksin osoita omistajuutta eikä uutta hyväksyntää. |

Jos alkuperäinen vertailutieto on menetetty, säilytä epäselvät kohteet
ja estä uusi toimitus. Kertavieraan poistaminen on havaittu siivouskeino
vain vieraskokeessa. S5 edellyttää erikseen todennettua palautumista.

Sarjan 201 molempien keskeytysten [tuloslukija](../../tests/e2e/isolation/weather-payload-results.mjs)
`verifyAttemptRecoveryEvidence` erottaa vieraan havainnot isännän
puuttuvista todisteista. Aktiivisen luvan tapauksessa alkuperäiset
estot säilyivät, molemmat luvat poistuivat ja prosessiryhmä tyhjeni.
Tili oli poistettu käytöstä ja profiili jäi lataamattomana levylle.
Pyyntö ja päiväkirja säilyivät. Uusinta estyi. Vieraan kuitit eivät
oikeuta isännällä poistoon tai uuteen toimitukseen. Uuden omistajan on
ensin pystyttävä vertaamaan jokaista kohdetta poistettavien hakemistojen
ulkopuolella säilyneeseen luotettuun alkuperäiseen tietoon.
