# Aiemman näytön etsijä

Kokeilun tavoite on löytää aiempi ratkaisu myös silloin, kun tekijä vaihtuu.
Työnjohtaja antaa yhdelle kehitysagentille yhden rajatun kysymyksen ennen
päätöstä uudesta työstä. Käytä [pääohjeen käynnistyskriteerejä](../../AGENTS.md#kehitystyön-roolit-ja-katselmus).
Selvään pieneen muutokseen riittää työnjohtajan oma lähdetarkistus.

## Kopioitava toimeksianto

> Selvitä, mitä tiedämme jo asiasta **[oire, virhekoodi tai toiminto]**.
> Tavoitteena on päättää **[mitä tehtäisiin seuraavaksi]**.
> Vertaa lähteitä ehtoon **[hyväksymisehto]** versiossa **[versio ja ympäristö]**.
> Rajaa haku **[sallitut lähteet]**. Lue vain. Älä muuta tiedostoja,
> käynnistä kokeita, jaa aineistoa tai tilaa uutta selvitystä.
> Palauta lyhyt vastaus lähdeviitteineen ja kerro, mikä havainto puuttuu.

## Miten haet ja vastaat

1. Aloita tehtävän päätöksistä ja viimeisestä jatkopisteestä. Etsi myös
   oireen, kooditunnisteen ja testin nimellä. Seuraa viitteitä alkuperäiseen
   kokeeseen, tulokseen ja toteutukseen. Tarkista tarvittaessa muutoshistoria.
2. Vertaa testattua polkua, syötettä, oikeuksia, koontia ja ympäristöä nykyiseen.
   Selvitä, mitä testi oikeasti mittasi. Nosta esiin ristiriidat myös silloin,
   kun vanha yhteenveto näyttää lupaavalta.
3. Vastaa lyhyesti. **Lähde ja versio** · **mikä pätee ja miksi** ·
   **mikä jää auki** · **pienin seuraava havainto ja mihin päätökseen se vaikuttaa**.
   Jos osumaa ei löydy, kerro hakusanat ja tarkistettu alue. Haku voi jäädä
   vajaaksi esimerkiksi puuttuvan ajotuloksen vuoksi.

## Miten tulos jää käyttöön

Työnjohtaja tarkistaa alkuperäislähteet. Hän voi käyttää pätevää tulosta,
rajata uusinnan muuttuneeseen osaan tai perustella uuden kokeen.
Säilytä pakolliset tarkistukset ja erillinen riippumaton katselmus.
Etsijä ei hyväksy muutosta tai päätä uusista oikeuksista.

Työnjohtaja kirjaa uuden tiedon kerran aihetta ylläpitävään ohjeeseen tai
koeraporttiin ja linkittää siihen jatkopisteestä. Otsikosta pitää löytyä
ilmiön nimi tai virhekoodi. Myös tuloksettomasta kokeesta säilytetään
rajaus ja tieto siitä, mikä muutos perustelisi uusinnan. Raakadata ja
konekohtaiset viitteet pysyvät paikallisina.

Kerro 4 tunnin tarkistuksessa, muuttiko haku seuraavaa toimenpidettä.
Arvioi 8 tunnin katselmuksessa myös haun hyöty suhteessa työmäärään.
Käytä nykyistä raporttia. Jos toistolla ei saatu uutta tietoa, noudata
[pysähtymisehtoa](../../AGENTS.md#suunnan-tarkistus-ja-raportointi).

## Esimerkki ja soveltaminen muualla

Tähtiapurissa hakusanat `WSAStartup` ja `10107` yhdistävät
[erillisen vertailukokeen](../experiments/lpac-startup-probe.md)
[CPU-mallin mittaukseen](../planning/t09-evidence.md#wsastartup-10107-ja-aiemman-näytön-käyttö).
Voimme hyödyntää vertailua tutkittaessa alustusta. Mallin omien yhteyksien
estymisestä tarvitaan edelleen suora näyttö.

Toiseen projektiin riittävät toimeksianto, vastausmuoto ja tieto siitä,
missä päätökset, testit ja tulokset sijaitsevat. Käytä projektin omaa
katselmusrytmiä ja tietosuojarajoja. Älä siirrä kokeiden aineistoa mukana.
