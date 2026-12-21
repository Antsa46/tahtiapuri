# Paikallinen tähtikartta

Tämä dokumentti omistaa T07:n piirron, valinnan ja käyttöliittymän
havaintokontekstin. [Tähtilaskenta](sky-calculation.md) omistaa laskennan,
koordinaatit, aineiston ja tieteelliset rajat. [Turvallisuussuunnitelma](security-and-permissions-plan.md)
omistaa yleisen oikeusrajan. Paikkojen tallennuksen omistaa [observing](observing-places.md).

## Piirtoadapterin valinta

T07 käyttää omaa rajattua Canvas 2D -sovitinta.
Canvas käyttää suoraan backendin laskemia korkeuksia ja atsimuutteja.
Se ei laske efemeridejä tai lataa omaa tähtikatalogia. React omistaa
näkymän tilan ja Canvas-adapteri oman piirtoalueensa, kuuntelijan ja sulun.
Tila päivitetään adapteriin; sitä ei rakenneta uudelleen keskustelun viesteistä.

D3-Celestialin luettu 0.7.35-package.json nimeää riippuvuudeksi D3 ^3.5.17;
sen ohje kuvaa erilliset D3-/projektiokirjastot ja JSON-karttaresurssit.
Se tarjoaa myös paljon tämän ensimmäisen näkymän ulkopuolisia ominaisuuksia.
Omaan rajattuun koko taivaan näkymään niitä ei vielä tarvita.
Canvas-vaihtoehdon valinta perustuu toteutettuun projektio-/valintakokeeseen
ja oikean Electronin käyttäjäpolkuun, ei D3-Celestialin ajettuun
suorituskykyvertailuun tai yleiseen turvallisuusväitteeseen.

Lähteet, luettu 3.11.2026:
[D3-Celestialin manifesti](https://github.com/ofrohn/d3-celestial/blob/master/package.json)
ja [käyttöohje](https://github.com/ofrohn/d3-celestial#usage).
D3-Celestialia, D3:a, niiden koodia tai katalogeja ei toimiteta tässä toteutuksessa.
Uusia ulkopuolisia riippuvuuksia ei lisätä. Piirtosovittimen voi vaihtaa
ilman backendin laskentasopimuksen muuttamista.

## Kartta, tarkkuus ja kohdevalinta

Näkymä on zeniittiin keskitetty atsimutaalinen tasavälinen projektio:

- Keskellä korkeus 90°, reunalla geometrinen horisontti 0°.
- Pohjoinen ylhäällä, itä vasemmalla, etelä alhaalla, länsi oikealla.
  Tämä on ylöspäin katsova tähtikartta. Kehät ovat korkeuksilla 30° ja 60°.
- Piirtosäde on `(90 − korkeus) / 90`; kulma on backendin atsimuutti.
  Koordinaateissa `x = −säde × sin(atsimuutti)`, `y = −säde × cos(atsimuutti)`.
- Horisontin alapuolisia kohteita ei piirretä. Niitä voi hakea ja valita
  luettelosta; kortti näyttää negatiivisen korkeuden selvästi.
- Zeniitissä määrittelemätön atsimuutti sijoitetaan keskelle. Muuta
  määrittelemätöntä suuntaa ei arvata. Nadiiri jää näkymän ulkopuolelle.
- Pisteen koko kuvaa magnitudia tai Aurinkokunnan kohdeluokkaa.
  Se ei ole oikea kulmaläpimitta, kuuvaiheen kuva tai fotometrinen simulaatio.
  Kartta näyttää kohteet myös päivänvalossa; päivänvalo ei hävitä katalogia.
- Piirto käyttää laskennan lukuja pyöristämättä. Kohdekortti näyttää
  korkeuden/atsimuutin 0,1°, deklinaation 0,01°, RA:n 0,001 h ja
  magnitudin 0,01 välein. Pyöristys ei lupaa vastaavaa havaintotarkkuutta.
  Ilmakehä, havaintopaikan esteet, sää ja käytännön havaittavuus eivät kuulu
  tähän geometriseen näkymään. Laskennan vertailutoleranssit ovat omistavassa ohjeessa.

Napsautus valitsee lähimmän piirretyn pisteen enintään 12 CSS-pikselin
päästä. Tyhjän taivaan napsautus ei luo kohdetta. Hakuluettelo tarjoaa
samat tunnisteet näppäimistöllä: ilman hakua Aurinkokunta, haulla tähdet
ja planeetat nimellä tai HYG-tunnisteella, enintään 100 tulosta kerrallaan.
Taustakuvana ei käytetä keksittyjä tähtiä tai ulkoista kuvaa.
Nimet ja lähdemerkinnät näytetään tekstinä, ei HTML:nä tai avattavina URL:eina.

## Tähtikuvioiden viivat

[T07-A](https://github.com/Antsa46/tahtiapuri/issues/37) näyttää Otavan,
Orionin vyön ja Kesäkolmion. Nämä ovat taivaan tunnistamista helpottavia
kuvioita. Kartta ei esitä tähdistöjen virallisia rajoja. Käyttäjä voi
piilottaa ja palauttaa kunkin kuvion erikseen. Valinta säilyy aikaa ja
paikkaa vaihdettaessa saman karttanäkymän ajan.

Canvas yhdistää [paikallisen viiva-aineiston](../../resources/catalogs/README.md#tähtikuviot)
vierekkäiset HYG-tunnisteet saman kartan laskettuihin pisteisiin. Kun tähti
puuttuu tai jää horisontin alle, molemmat siihen päättyvät viivat jäävät pois.
Uusi kartta muodostaa yhteydet uudelleen. Viivat piirretään ennen tähtiä.
Osuma valitsee edelleen tähden ja sen kohdekortin. Valintaruudut eivät
lähetä pyyntöjä backendille eivätkä muuta aikaa, paikkaa tai keskustelua.

## Ajan ja paikan käyttö

Ilman käyttäjän antamaa kelvollista havaintopaikkaa ei esitetä oletettua
paikkasidonnaista karttaa. T08:n asetuksista valittu tallennettu paikka
antaa nimen, koordinaatit, korkeuden ja aikavyöhykkeen. Käynnistys laskee
nykyhetken kartan; paikan vaihtaminen säilyttää viimeisimmän validoidun
karttapyynnön UTC-hetken ja vaihtaa paikallisen näyttöajan uuden vyöhykkeen mukaan.

Kartan aika annetaan paikallisena kellonaikana ja eksplisiittisenä
UTC-poikkeamana minuutteina; IANA-aikavyöhyke tulee valitusta paikasta. Domainin `resolveLocalTime` hylkää kesäajan
puuttuvan kellonajan ja ristiriitaisen poikkeaman. Syksyn toistuva kellonaika
erottuu poikkeamalla. Käytetty paikka, paikallisaika, vyöhyke ja poikkeama
näytetään palautetusta snapshotista. UTC-vuosiväli on 2000–2100.
Nyt käyttää paikallista järjestelmäkelloa; ±1 h siirtää UTC-hetkeä ja laskee
uuden paikallisen näyttöajan. Aika ei etene huomaamatta taustalla.

Kartan ajan muutos sekä tallennetun aktiivisen paikan muutos poistavat
vanhan kartan ja valinnan. Paikan asetusten tallentamaton luonnos ei muuta karttaa. Uusi snapshot hyväksytään
vain samaan pyyntöön ja kontekstiin. Kohdevalinnan myöhäinen vastaus ei saa
korvata uutta havaintokontekstia tai suljettua näkymää.

## Valitun kohteen jatkokysymys

T12:n ensimmäinen [jatkokysymys](../product/observing-session-use-cases.md#uc-02-jatkokysymys-ja-kartan-ohjaaminen)
on ”Entä kahden tunnin päästä?”. Kohdekortin painike ja keskusteluun
kirjoitettu kysymys käyttävät samaa laskentaa. Kysymyskenttä näyttää
valitun kohteen ja vaihtaa painikkeen tekstiksi ”Kysy kartalta”.
Vain rajattu kokonainen ilmaus tunnistetaan. Muut kysymykset menevät
mallille ilman karttatietoja. Mallin vastaus ei käynnistä karttatoimintoa.

Main ja backend hyväksyvät `sky.select`-pyyntöön valinnaisen kentän
`followUp`, jonka ainoa sallittu arvo on `two-hours-later`. Backend hyväksyy
sen vain viimeisimmän kartan ajan, paikan, aikavyöhykkeen ja viimeksi
kartalta valitun tunnisteen kanssa. Se lisää UTC-hetkeen kaksi tuntia ja
laskee kohteen uudelleen. Paikallinen kellonaika huomioi kesäajan.
Esikatselu ei vaihda karttaa eikä sen valintaa. Peruuttaminen hylkää
myöhäisen tuloksen. Paikan, ajan tai kohteen vaihtaminen poistaa vastauksen.

”Näytä kartalla” hakee esikatselun hetken kartan ja valitsee saman kohteen
uudelleen. Jos valinta epäonnistuu uuden kartan valmistuttua, kartta näyttää
uuden ajan ja tyhjän valinnan. Vanha kortti poistuu. Käyttäjä voi valita
kohteen uudelleen. Uusi karttapyyntö tyhjentää backendin valinnan myös
silloin, kun kartta saadaan välimuistista. Erillistä keskusteluhistoriaa
ei vielä tallenneta.

## Verkoton illan katsaus

T11-A:ssa kartta valmistuu ensin. Käyttöliittymä pyytää samalle paikalle
ja karttahetkelle yhden katsauksen rajatulla `assistant.evening`-kutsulla.
Main tarkistaa lähettäjän ja havaintopyynnön sekä valitsee istunnon
eristetyn ajotavan. Backend vertaa pyyntöä viimeiseen valmistuneeseen
karttaan. Keskeneräinen karttakysely estää käynnistyksen. Backend hyväksyy
yhden tervehdyksen istunnossa ja käyttää mainin pyyntötunnistetta työn
tunnisteena, jotta main voi perua työn myös kuittauksen viivästyessä.

Domain ratkaisee [katsaushetken](../product/observing-session-use-cases.md#ensimmäinen-verkoton-osuus-t11-a)
paikallisajassa ja tarkistaa aikavyöhykkeen siirtymät. Jos yksiselitteistä
hetkeä ei saada, kartta jää käyttöön. Backend laskee uudelle hetkelle vain
aurinkokunnan kohteet. Mallille kootaan paikallinen päivä ja kellonaika,
Kuun asema ja valaistu osuus sekä horisontin yläpuolella olevista
paljain silmin tarkasteltavista planeetoista kirkkaimman sijainti.
Paikan nimi, koordinaatit ja koko tähtiluettelo jäävät pois mallipyynnöstä.
Ennustetta ei haeta. Malli valitsee yhden tervehdyksen saamansa koosteen
pohjalta. Backend hyväksyy vain vastauksen alussa erillisenä olevan
tervehdyksen `Hei!` tai `Hyvää iltaa!`. Katsauksen loppu tulee suoraan
laskennasta. Näin mallin mahdolliset lisäväitteet eivät muuta tietoja.
Jos tervehdys puuttuu, katsaus ilmoittaa virheestä. Vapaa keskustelu on
erillinen toiminto. Mallin vastaus ei ohjaa karttaa.
Havaintokontekstin vaihto poistaa vastauksen ja peruu keskeneräisen työn.

## Nimetty IPC ja resurssit

Preloadin `sky.snapshot(observation)` ja `sky.select({ observation, objectId })`
välittävät vain nimetyt karttakyselyt. Main tarkistaa oman ikkunan
pääkehyksen, tarkan argumenttimäärän ja syöteskeeman. Backend tarkistaa
istunnon, operaation, voimassaoloajan, duplikaatin ja syötteen uudelleen.
Kohde haetaan tarkistetun katalogin tunnisteesta samassa havaintokontekstissa.
Syntaktisesti oikea mutta puuttuva tunniste hylätään.

UI jonottaa vain uusimman paikkakontekstin käynnissä olevan karttapyynnön jälkeen.
Main ja backend sallivat kumpikin yhden karttakyselyn kerrallaan;
samalla heartbeat ja sulku säilyttävät kapasiteettinsa. Sulku estää
myöhäisen vastauksen. Backend pitää muistissa yhden laskentatuloksen ja
korvaa sen seuraavan kontekstin myötä; se ei kirjoita havaintopaikkaa levylle.
Vastaukset tarkistetaan kuljetuksessa ja UI-asiakkaassa: 5 079 yksilöllistä
kohdetta, oikeat yksiköt, yhtenäinen aika sekä lähdeviitteet ja rajatut tekstikentät.

Katalogin sijainti tulee backendin oman moduulin resurssipolusta. UI,
paikallinen malli ja MCP eivät voi antaa polkua, URL:ia tai lähteen koodia.
Renderer ei saa tiedostorajapintaa tai tähtikatalogin raakadataa.
Canvas ja tekstit käyttävät rakennettuja JS-/CSS-resursseja; CSP:n
`connect-src 'none'`, navigointirajat ja paikallisen protokollan JS/CSS-lista
säilyvät. UI:n paikallisuus ei ole backendin tai malliprosessin OS-eristysnäyttö.
MCP:n operaatiot eivät laajene tämän muutoksen mukana.

Katalogin puuttuminen tai eheysvirhe palauttaa `CATALOG_UNAVAILABLE` ilman
polkua tai poikkeustekstiä. UI näyttää virheen ja uusintapainikkeen.
Virheellinen aika/paikka hylätään, suljettu yhteys näkyy saatavuusvirheenä.
Piirtovirhe ilmoitetaan erikseen sekä alustuksessa että päivityksessä:
kohdeluettelo toimii edelleen.
Kartta ei tarvitse mallia tai verkkoa eikä niiden virhe estä laskentakortteja.

## Aineiston oikeudet ja näyttö

Kartta käyttää vain T06:n 5 070 tähden HYG 4.1 -johdannaista sekä
Astronomy Engine 2.1.19:n Aurinkokunnan kohteita. Lähde, tekijät,
CC BY-SA 4.0, rajaus/muunnos ja lähderevisio näytetään kartan aineistotiedoissa.
Alkuperäinen lisenssiteksti ja muunnostiedot ovat
[resources/catalogs](../../resources/catalogs/README.md)-puussa.
Viivaketjut käyttävät saman katalogin tunnisteita. Testi vertaa jokaisen
viivan päätepisteiden nimiä katalogiin. Electronissa piirto tarkistetaan
Otavan Dubhen ja Merakin väliltä, myös ajan ja havaintopaikan vaihdon jälkeen.

Kohdistetut testit kattavat suunnat, korkeudet, horisonttirajan, osumat,
UTC/DST:n, muuttuvan paikan, validoinnin, aikaleimat ja aineiston virheen.
Electron-kokeessa varmennetaan todellinen preload/main/backend-polku,
karttanapsautus, kohdeluettelo, ajan/paikan päivitys, kapea näkymä ja vain
paikalliset renderer-resurssit. Testiaineisto on synteettistä ja käyttää
samoja hyväksyttyjä koepaikkoja kuin T06.
Käynnistys, sulku ja muut muuttumattomat prosessirajat säilyvät olemassa olevissa
E2E-regressioissa. Oikeaa mallia tai sääpalvelua ei tarvita tähän kokeeseen.
