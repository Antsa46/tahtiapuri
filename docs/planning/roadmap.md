# Tähtiapurin roadmap

Toteutuksen yksikkö on yksi hyväksyttävä tulos. Päätehtävä voi koota useita
tuloksia. Työnjohtaja valitsee seuraavan työpaketin [suunnan tarkistuksessa](../../AGENTS.md#suunnan-tarkistus-ja-raportointi).
Vaiheen hyväksyminen edellyttää sen omia näyttöjä.

## Tavoite ja omistajuus

Ensimmäinen hyöty on keskusteleva paikallinen tähtitaivaan apuri:
nykyhetken kartta ja yksi yhteinen katsaus, jatkokysymykset, kohdetiedot,
Ilmatieteen laitoksen sää, tallennetut paikat ja paikallinen keskusteluhistoria.
Oppimistavoite on paikallismallin ja rajattujen malliroolien toimiva käyttö
Electronissa.

- Tämä roadmap omistaa vaiheiden järjestyksen, riippuvuudet ja hyväksymisportit.
- [Käyttötapaukset](../product/observing-session-use-cases.md) omistavat käyttäjäpolut;
  [arkkitehtuuri](../architecture/base-architecture.md) ja muut aihedokumentit sopimukset.
- GitHub-issue omistaa yhden toteutustyön rajauksen, tilan ja valmistumisen näytön.
  Projects on samojen issueiden näkymä. Tähän ei kopioida niiden elävää tilaa.
- [README](../../README.md) esittelee projektin; valintojen tilan kokoaa
  [päätöshakemisto](decisions.md).
  [Kehitysmallien työnjako](../ai/development-models.md) on erillinen suositus.

Kalenteriaikataulua ei ole sovittu. Tähtiapurin vaiheet etenevät näytön
ja käytettävissä olevan ajan mukaan. Vaiheistus ei ole sovelluskoodin aloituslupa.

## Eteneminen

### Työpöytäversion työjärjestys

**Käyttöversion maali** on omalle koneelle asennettava apuri. Kartasta ja
illan katsauksesta voi jatkaa keskusteluun myös ilman verkkoa. Sään saa
mukaan hallitusti. [Avoimet tehtävät](https://github.com/Antsa46/tahtiapuri/issues?q=is%3Aissue+is%3Aopen)
kertovat tilanteen. Kaavio näyttää reitin paikallisesta katsauksesta
käyttöversioon. Taulukoissa ovat kaikki edellytykset.

```mermaid
flowchart TD
  A["#36 Paikallinen katsaus"] --> Q["#13 Keskustelu ja kartta"]
  A --> G["#12 Yksi yhteinen katsaus"]
  L["#33 CUDA-profiilin arvio ja valinta"] --> S["#33 Sama paketti verkottomasti"]
  S --> V["#34 Ehdollinen FMI-koe"]
  V --> R["#35 Hyväksymisehdotus"]
  R --> H["#10 Oikeusrajojen hyväksyntä"]
  H --> W["#11 Sään verkkointegraatio"]
  F["#11 Paikallinen sääaineisto"] --> W
  W --> G
  G --> C["#14 Keskusteluhistoria"]
  H --> M["#15 Mallinvaihto"]
  M --> I["#16 Asennin"]
  I --> T["#17 Toimitusversion kokeet"]
  Q --> T
  K["#37 Tähdistöviivat"] --> T
  C --> T
  T --> D["#18 Ohjeet, lisenssit ja koetulokset"]
```

1. **Paikallinen perusta.** [#36](https://github.com/Antsa46/tahtiapuri/issues/36)
   yhdistää kartan ja illan katsauksen. Tehtävän #11 paikallinen osa
   kattaa ennusteen tulkinnan, asetukset ja välimuistin erillisessä
   testiprofiilissa synteettisellä aineistolla.
2. **Yhteinen näyttö.** Aloita [#33:ssa](https://github.com/Antsa46/tahtiapuri/issues/33)
   [CUDA-profiilin arvioinnista](../architecture/model-execution-profiles.md#cuda-ajon-lpac-selvitys).
   Rajaa selvitys ja sen katselmus yhteensä neljään aktiiviseen työtuntiin.
   Tuo suositus päätettäväksi ennen profiilin vaihtamista. Vertaa valitun
   koonnin muutoksia aiempaan näyttöön ja varmista [puuttuvat ehdot](t09-simplification.md#paluu-t09n-verkottomaan-näyttöön)
   verkottomasti. [CPU-osanäyttö](t09-evidence.md#mallin-verkkokokeen-rajat) ei korvaa työntekijän omia yhteysestoja.
   [#34:ssä](https://github.com/Antsa46/tahtiapuri/issues/34) yksi oikea FMI-haku
   hyväksytyn VPN:n kautta edellyttää hyväksyttyjä S2–S4-tuloksia ja voimassa
   olevaa päätöstä kertakokeesta. Hakua ei uusita automaattisesti.
   [#35](https://github.com/Antsa46/tahtiapuri/issues/35) vertaa näyttöä
   [#10:n](https://github.com/Antsa46/tahtiapuri/issues/10) alkuperäisiin ehtoihin.
   Sulje #10 vasta, kun riippumaton tarkistus vahvistaa kaikkien ehtojen
   täyttyvän ja hyväksytty toteutus on julkaistu.
3. **Pidä karttamuutokset erillään yhteispaketista.** Jos yhteiskoe
   pysähtyy, varmista sen siivous ja säilytä tutkittava koonti.
   [#13:n](https://github.com/Antsa46/tahtiapuri/issues/13) jatkokysymys
   ”Entä kahden tunnin päästä?” ja [#37:n](https://github.com/Antsa46/tahtiapuri/issues/37)
   kuvioviivat on testattu erikseen. Tarkista ne uudelleen, kun yhdistät
   muutokset toimitettavaan versioon. Rajaa #33:n uusinnat sen omiin puuttuviin tuloksiin.
4. **Hyväksytyn #10:n jälkeen** viimeistele [#11:n](https://github.com/Antsa46/tahtiapuri/issues/11)
   verkkointegraatio. Liitä sää samaan tervehdykseen (#12) ja lisää historia (#14).
   Mallinvaihto (#15) ja asennin (#16) voivat edetä omana haaranaan.
5. **Kokeile toimitettavaa versiota.** [#17](https://github.com/Antsa46/tahtiapuri/issues/17)
   yhdistää kaikki kahdeksan käyttötapausta, virhepolut ja oikeusrajat. Viimeistele
   [#18:ssa](https://github.com/Antsa46/tahtiapuri/issues/18) ohjeet,
   aineistojen ja ohjelmistojen lisenssit sekä koetulosten rajat.
   Omistaja käynnistää valmiin paketin erillisen Codex Security -tarkistuksen.
   Projects-näkymä (#1) ja lisämallien tutkimus (#19) eivät estä käyttöversiota.

### Milloin suunnitelmaa korjataan

Vertaa jokaisessa [suunnan tarkistuksessa](../../AGENTS.md#suunnan-tarkistus-ja-raportointi)
sovittua käyttäjäpolkua, sitä kattavaa tehtävää ja testatun version tulosta.
Jos jokin puuttuu, nimeä puute ja sille omistaja ennen hyväksyntää.
Jos valmistui vain koonti, kerro mikä käytönaikainen ehto on yhä auki.
Kahden samaan kohtaan päätyneen kierroksen jälkeen ilman uutta tietoa
pysäytä kyseinen haara. Kirjaa seuraava oletus ja havainto, joka kumoaisi sen.
Noudata aina kokeen omaa tiukempaa pysähtymisehtoa ja
[koeympäristön rajoja](../ai/testing-rules.md#työpöytä-ja-kertakäyttöinen-koeympäristö).

## Työpaketit ja hyväksymisportit

Työpaketin tunniste säilyy myös GitHub-issuen otsikossa.
Alla on tavoiteltu tulos, ei toinen tehtävien tilataulu.
Pilko laaja työ ennen toteutusta. Nimeä kullekin osalle tavoite, edellytykset,
hyväksyttävä näyttö ja pysähtymisehto. Avaa oma issue, kun tulos on itsenäisesti
hyväksyttävissä ja sillä on oma jatko tai riippuvuus. Muuten käytä nykyisen
issuen työvaiheita. Osatuloksen hyväksyntä ei sulje päätehtävää.

### P0: Kokeen lähtötiedot ja kehitystyö

| Työ | Rajattu tulos | Edeltävä näyttö |
| --- | --- | --- |
| T00 (#1) — Ota GitHub Projects -työjono ja kehitysyhteys käyttöön | Liitä tämän repon issuet yhteen kehitystyön näkymään. | Ei toteutusriippuvuutta |
| T01 (#2) — Rajaa ensimmäinen mallikoe ja lukitse kokeen lähtötiedot | Määritä toteutuskelpoinen 4B/8B-koe ennen asennuksia ja sovelluskoodia. | Ei toteutusriippuvuutta |

**Vaiheen hyväksyminen:** Tarkka ensimmäinen toteutuspala, koeympäristö, oikeudet, versiot ja hyväksymisaineisto on sovittu. GitHub ei edellytä etä-CI:tä.

### P1: Paikallinen 4B/8B-mallipilotti

| Työ | Rajattu tulos | Edeltävä näyttö |
| --- | --- | --- |
| T02 (#3) — Pystytä Electron–backend-runko ja rajattu IPC | Käynnistä pienin desktop-runko, joka käyttää sovittua kerrosjakoa. | T01 |
| T03 (#4) — Aja hyväksytty GGUF erillisessä malliprosessissa | Kytke oikea mallisovitin backendin rajattuun työjonoon. | T02 |
| T04 (#5) — Vertaa 4B- ja 8B-malleja yhteisellä aineistolla | Hanki toistettava lähtötaso ennen laajaa käyttöliittymää. | T03 |
| T05 (#6) — Toteuta rajattu stdio-MCP-kehitysyhteys | Mahdollista kehityksen koepyynnöt saman mallisovittimen kautta. | T03 |

**Vaiheen hyväksyminen:** Todellinen malli vastaa sovelluksen oman sovittimen kautta. Vertailun ja MCP-polun näyttö on kirjattu; epäonnistuneet ja ajamattomat tapaukset erottuvat.

Kokeessa käytetään synteettisiä taivas- ja säätietoja. Tähtikartan koko
käyttöliittymää ei viimeistellä ennen mallin toimivuuden näyttöä.
T03:n kehitysajossa node-llama-cpp toimii Electronin UtilityProcessissa.
T09:n [Windows-koepaketin ajotavat](../architecture/model-execution-profiles.md)
testataan erikseen. CPU/GPU-ajotapa, RAM/VRAM, lataus,
peruutus ja virheistä palautuminen mitataan. Kehityksen stdio-MCP
kulkee saman sovittimen ja jonon kautta. Tarkka käytäntö on
[testausohjeessa](../ai/testing-rules.md#ensimmäinen-tekninen-hyväksymiskoe).

### P2: Paikallinen tähtilaskenta ja kartta

| Työ | Rajattu tulos | Edeltävä näyttö |
| --- | --- | --- |
| T06 (#7) — Laske taivastiedot ja varmista paikallinen kohdeaineisto | Tuota kohdetiedot deterministisesti mallin selitysten pohjaksi. | T02 |
| T07 (#8) — Toteuta paikallinen tähtikartta ja kohteen valinta | Näytä kevyt todelliseen aikaan ja paikkaan sidottu kartta. | T06 |
| T08 (#9) — Tallenna havaintopaikat ja muista aktiivinen paikka | Tue muutamia nimettyjä käyttäjän määrittämiä sijainteja. | T06 |
| T07-A (#37) — Näytä tärkeät tähdistöviivat | Varmista paikallinen aineisto, viivojen kohdistus ja kohdevalinta. | T06, T07 |

**Vaiheen hyväksyminen:** Paikkaan ja aikaan sidottu kartta sekä kohdetiedot toimivat ilman mallia tai internetiä. Laskentaa on verrattu riippumattomiin arvoihin.

### P3: Oikeusrajat ja Ilmatieteen laitoksen sää

| Työ | Rajattu tulos | Edeltävä näyttö |
| --- | --- | --- |
| T09 (#10) — Todista prosessien verkko- ja tiedostorajaus | Valitse oikeusrajojen toteutus ja varmista se minimaalisessa koepaketissa. | T03, T05 |
| T10 (#11) — Liitä Ilmatieteen laitoksen sääsovitin ja välimuisti | Ensin synteettisen ennusteen tulkinta, sitten asetus ja paikkakohtainen välimuisti, lopuksi oikea haku. | T08 valmisteluun, lisäksi T09 ennen verkkointegraatiota ja hyväksyntää |

**Vaiheen hyväksyminen:** Verkko- ja tiedostorajojen toiminta on todennettu sovituilla prosesseilla ennen oikeaa sääverkkokäyttöä. Ennusteen lähde, ikä ja kattavuus säilyvät.

[T09:n yksinkertaistamissuunnitelma](t09-simplification.md) erottaa valmistelun,
käynnistyksen, palautumisen, verkottoman yhteiskokeen, yhden ehdollisen
FMI-haun ja hyväksynnän. [Näyttökartoitus](t09-evidence.md) erottaa
käyttökelpoisen osanäytön puuttuvasta. Suunnitelma ei valtuuta ajoa.

| Osa | Yksi tulos | Edeltävä näyttö |
| --- | --- | --- |
| T09-S1 (#30) | Aiemman näytön kartoitus | T03, T05 ja kartoituksen rajaus |
| T09-S2 (#31) | Suojattu verkoton käynnistys | S1 |
| T09-S3 (#32) | Palautuminen omistajan menetyksestä | S2 |
| T09-S4 (#33) | Minimipaketin yhteinen verkoton näyttö | S2, S3 |
| T09-S5 (#34) | Yksi ehdollinen FMI-haku | S2–S4 ja voimassa oleva päätös yhdestä hausta |
| T09-S6 (#35) | Hyväksymispäätöksen valmistelu | S4, S5 |

T09 kokeilee Windowsin AppContainer- ja LPAC-rajoja rooleittain.
[Seitsemän päätöstä](decisions.md#seitsemän-päätöstä-käyttöversiosta)
yhdistää käyttäjäpolut niitä koskeviin tehtäviin. Selvitys ja yhteispaketin
hyväksyntä arvioidaan erikseen.

Varhainen koepaketti yhdistää desktop-rungon, backendin, mallimoottorin,
rajatun sääkoetoiminnon ja käytössä olevan MCP-sovittimen. Se ei odota T14:n valmista
mallivalikkoa tai T15:n käyttöversion asenninta. Rajat osoitetaan tässä
koekokoonpanossa myös GPU-ajossa ja virheestä palautuessa.

Aiemmat osakokeet rajaavat uusintoja. Ne kattavat [natiivikäynnistyksen (#24)](../experiments/windows-isolation-probe.md),
[Electronin (#25)](../experiments/electron-isolation-probe.md),
[SDK:n (#26–27)](../experiments/sdk-isolation-probe.md),
[4B-mallin latauksen (#28)](../experiments/model-isolation-probe.md)
ja [CPU-tekstintuoton (#29)](../experiments/inference-isolation-probe.md).
Tarkista [koontierosta](t09-evidence.md#koontiero-illan-katsauksen-jälkeen),
mihin osaan aiempi havainto edelleen pätee.

T15 rakentaa lopullisen asentimen, ja T16 toistaa oikeusrajojen
hyväksymisnäytön lopullisella toimitettavalla kokoonpanolla.
Pelkkä prosessijako, CSP tai työkalujen sallittujen lista ei todista
OS-eristystä. Jos varhaisen koekokoonpanon näyttö puuttuu,
sääkoe jatkuu fixtureilla. Omistaja on [turvallisuussuunnitelma](../architecture/security-and-permissions-plan.md).

### P4: Keskusteleva havaintoilta ja paikalliset tiedot

| Työ | Rajattu tulos | Edeltävä näyttö |
| --- | --- | --- |
| T11-A (#36) — Verkoton illan katsaus | Kartta ensin, yksi paikkaan ja aikaan sidottu katsaus. Ilmoita sään puuttumisesta. | T04, T07, T08 |
| T11 (#12) — Yhdistä käynnistyskartta ja yhteinen illan katsaus | Liitä sää yhteen katsaukseen. Tarkista molemmat hakutavat, ennusteen aukot, aikakatkaisu ja toiminta ilman mallia. | T11-A, T10 |
| T12 (#13) — Ohjaa karttaa keskustelusta ja käsittele jatkokysymykset | Yhdistä keskustelu, kohteen valinta ja tulevan ajan tarkastelu paikallisesti. | T04, T07, T11-A |
| T13 (#14) — Tallenna keskusteluhistoria ja rajaa mallin konteksti | Erota tallennus ja uudelleenavaus, [rajattu konteksti nykyisestä ja aiemmista keskusteluista](../architecture/data-lifecycle-plan.md#keskusteluhistoria-ja-mallin-konteksti) sekä poisto kesken työn. | T09, T11 |
| T14 (#15) — Vaihda paikallismallia asetuksista ja hallitse mallikansiota | Erota ehdokkaan hyväksyntä ja hallittu vaihto. Yksi malli muistissa. | T03, T09 |

T11-A ja T12 voidaan kehittää erillään säästä synteettisellä havaintopaikalla
verkottomassa kehitysympäristössä. Säilytä sovitut tiedosto- ja prosessirajat.
Säätiedon puuttuminen on UC-01:n mukainen lopputulos. T11 käyttää samaa
katsauksen muodostusta ja varmistaa myös säähaaran. P4:n hyväksyntä vaatii
kaikki edellä mainitut tulokset yhdessä. T16 todentaa ne toimitusversiossa.

### P5: Paketoitu paikallinen käyttöversio

| Työ | Rajattu tulos | Edeltävä näyttö |
| --- | --- | --- |
| T15 (#16) — Paketoi desktop ja moottori ulkoisilla mallipainoilla | Toimita Windowsissa käytettävä kokonaisuus ilman erillistä mallipalvelinasennusta. | T09, T14 |
| T16 (#17) — Varmenna käyttöversion E2E, virhepolut ja offline-käyttö | Osoita koko sovitun käyttökokonaisuuden toimivuus. | T05, T07-A, T11, T12, T13, T14, T15 |
| T17 (#18) — Viimeistele käyttöohje, lisenssit ja tutkimusmuistiinpanot | Tee paikallisesta käyttöversiosta toistettava ja sen rajoista ymmärrettävät. | T04, T15, T16 |

**Vaiheen hyväksyminen:** Ohjelma toimii ilman kehitystyökaluja, hyväksytyillä ulkoisilla mallipainoilla. Koko käyttökokonaisuuden ja todellisten oikeusrajojen näyttö on olemassa.

T15 toimittaa ohjelman ja moottorin yhdessä [Windows-asennuksen oikeusrajauksella](../architecture/security-and-permissions-plan.md#suositus-samaan-asennuspakettiin).
T16 tarkistaa päivittäisen käytön ilman korotusta sekä [eristetyt ajotavat](../architecture/model-execution-profiles.md#sovitut-valinnat)
myös päivityksen jälkeen. Varmista [kolmen tarkistusvaiheen](../ai/testing-rules.md#eristyksen-kolme-tarkistusvaihetta)
mukaisesti sekä tuettu ajurimuutos että CUDA:n estyminen epäselvässä tilanteessa.
Mallit pidetään erillisessä paikallisessa kansiossa ja yksi
ladattuna kerrallaan. Päivitystapaa ei tulkita uudeksi ajonaikaiseksi
verkkoluvaksi. Aluksi riittää paikallinen, erikseen tehtävä jakelu.

### E1: Lisämallit, orkestrointi ja tutkimus

| Työ | Rajattu tulos | Edeltävä näyttö |
| --- | --- | --- |
| T18 (#19) — Vertaa lisämalleja ja yhden sekä kahden malliroolin työnkulkua | Tutki lisämallien ja delegoinnin hyöty suhteessa yhden opastajan lähtötasoon. | T04 |

**Vaiheen hyväksyminen:** Lisäkokeiden tulos erotetaan yhden roolin lähtötasosta. Mahdollinen hyöty ja rajoitukset kirjataan.

Suunniteltuja lisäverrokkeja ovat Poro, Ministral ja suurempi Qwen.
Saman 14B:n eri kvantisoinnit erotetaan 4B/8B/14B-kokovertaisuista.
Malliroolien koe vertaa yhtä opastajaa suunnittelija–opastaja-työnkulkuun.
Roolit voivat käyttää samaa mallia vuorotellen; lisärooli säilyy vain,
jos mitattu hyöty perustelee sen. Tämä ei lisää mallille verkkotyökaluja.

## Käyttötapausten jäljitettävyys

| Käyttötapaus | Ensisijaiset työpaketit | Valmistumisen näyttö |
| --- | --- | --- |
| [UC-01: käynnistys ja katsaus](../product/observing-session-use-cases.md#uc-01-käynnistys-ja-illan-katsaus) | T06, T07, T07-A, T08, T11-A, T10, T11 | Kartta ensin. Yksi katsaus käytettävissä olevilla tiedoilla, ennusteen ikä ja aukot näkyvissä. Varmista myös turvallinen käyttö ilman mallia. |
| [UC-02: jatkokysymys](../product/observing-session-use-cases.md#uc-02-jatkokysymys-ja-kartan-ohjaaminen) | T04, T06, T12 | Oikea konteksti, validoidut työkalut, ajan ja kartan hallittu muutos. |
| [UC-03: karttavalinta](../product/observing-session-use-cases.md#uc-03-kohteen-valinta-kartalta) | T07, T07-A, T12 | Valittu kohde ja keskustelukonteksti vastaavat toisiaan. |
| [UC-04: sääpäivitys](../product/observing-session-use-cases.md#uc-04-sääpäivitys) | T09, T10 | Enintään yksi haku sallittua käynnistystä tai painallusta kohti. Näytä ikä, virhe ja aikakatkaisu. Epävarma sulku estää uuden haun. Palautuminen ohittaa automaattihaun kerran. |
| [UC-05: sääasetus](../product/observing-session-use-cases.md#uc-05-sääasetuksen-valinta) | T08, T10 | Aluksi manuaalinen. Valinta säilyy myös palautumisessa. |
| [UC-06: havaintopaikat](../product/observing-session-use-cases.md#uc-06-havaintopaikkojen-tallennus-ja-valinta) | T08 | Paikat säilyvät ja viimeksi käytetty palautuu näkyvästi. |
| [UC-07: keskusteluhistoria](../product/observing-session-use-cases.md#uc-07-keskusteluhistorian-käyttö-ja-poistaminen) | T13 | Backend valitsee tarpeelliset otteet. Poistettu tieto ei palaa keskeneräisestä työstä. |
| [UC-08: mallivalinta](../product/observing-session-use-cases.md#uc-08-paikallisen-mallin-valinta) | T14, T15 | Hyväksytty ulkoinen malli vaihtuu hallitusti; yksi muistissa. |

T16 kokoaa käyttöversion hyväksymisnäytön. MCP, prosessioikeudet ja
paketointi ovat teknisiä vaatimuksia, eivät uusia käyttäjän käyttötapauksia.

## GitHubin työnjako

Repositorio on oma Tähtiapurin kokonaisuus. Julkaistavasta aineistosta
jätetään pois painot, binäärit, tunnukset, oikeat sijainnit ja keskustelut.
Julkisen aineiston rajaus tarkistetaan ennen siirtoa; käyttöönoton
tehtävätila säilyy GitHub-issueissa.

Issueen kirjataan tavoite, työalue, riippuvuudet, omistavat ohjeet,
käyttötapaukset, hyväksymisehdot ja vaadittu testinäyttö. Mallisuositus
ei muuta työistunnon asetuksia. Kriittiset toteutusmuutokset noudattavat
[erillisen tarkastajan käytäntöä](../../AGENTS.md#kehitystyön-roolit-ja-katselmus).

Projects-näkymäksi riittävät aluksi Backlog, Ready, In progress, Review ja Done.
Valmistuminen merkitään vasta sovitun näytön jälkeen. Use case -kuvausta tai
arkkitehtuurisääntöä ei kopioida kokonaisena issueen. GitHubin käyttö ei lisää
Actions-workflowita, etätestejä tai julkaisuputkea tähän projektiin.

## Päätökset ennen riippuvaa toteutusta

Tarkista [päätöshakemistosta](decisions.md) sovitut valinnat ja avoimet
kysymykset ennen kyseistä tehtävää. Erota ensikokeessa käytetty malli ja
laitteisto käyttöversion tuesta. Tarkista säähaun rajat ennen integraatiota
ja mallikansion sekä puuttuvan mallin käsittely ennen mallinvaihtoa.

Vienti ja palautus, havaintopäiväkirja, laajemmat kohdejoukot ja välinetiedot
säilyvät myöhemmiksi rajattuina.
