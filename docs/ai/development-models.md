# Kehityksen GPT-mallien työnjako

Työnjohtaja vastaa työpaketista ja sen hyväksymisnäytöstä. Kehitystyön
roolit ja erillisen katselmuksen ehdot ovat
[työohjeessa](../../AGENTS.md#kehitystyön-roolit-ja-katselmus).

## Tehtäväkohtaiset mallisuositukset

Käytä tässä projektissa toistaiseksi kaikissa kehitysrooleissa **GPT-6.3 Astraa**.
Pääagentti johtaa Ultra-tasolla. Valitse aliagentille tehtävän laajuuteen ja
riskiin sopiva päättelytaso. Arvioi työnjako käyttäjän kanssa uudelleen, kun
Sol 6.3 on käytettävissä. Älä vaihda malliperhettä automaattisesti.

| Rooli | Lähtötaso | Tehtävän rajaus |
| --- | --- | --- |
| Työnjohtaja | Ultra | Rajaa tulos, ohjaa toteutusta, tarkista muutokset ja hyväksymisnäyttö. |
| Rajattu vertailu, ohjeteksti tai käyttöliittymän selkeys | Low tai Medium | Kokoa sovitut lähteet ja vastaa yhteen kysymykseen. |
| Toteutus, testit ja tavallinen katselmus | Medium tai High | Yksi vastuu ja sen vaikutukset kerrallaan. |
| Vaativa suunnittelu tai kriittinen riippumaton arvio | High tai korkeampi tarvittaessa | Arvioi ratkaisu ja saman version näyttö itsenäisesti. |

Työnjohtaja voi tehdä pienet tehtävät itse. Tarkista jokaisen delegoidun osuuden
tulos lähteestä. Älä laajenna toimeksiantoa pelkän päättelytason perusteella.

## Käytännön käyttö

Tarkista työistunnosta, mitä malleja ja päättelytasoja pääistuntoon ja
apuagenteille voi valita. Suosittele vain käytettävissä olevaa vaihtoehtoa.
Ilmoita toteutunut malli ja päättelytaso erikseen vahvistetun tiedon mukaan.

Työnjohtaja valitsee tehtävään sopivat aliagentit, mallit ja päättelytasot.
Tavallisesti riittävät työnjohtaja, yksi toteuttaja ja tarvittaessa tarkastaja.
Perustele lisärooli erillisellä tuloksella. Rajaa kirjoitusalueet erilleen.
Anna vain tarvittava konteksti ja lähtönäyttö. Kokoa havainnot yhdeksi
palautteeksi ennen seuraavaa korjauskierrosta. Merkitse tehtävään rooli ja
erityinen tarkastustarve. Pidä vaihtuvat malliversiot tässä taulukossa.

Mallien vertailussa käytetään samoja lähtötietoja ja hyväksymisehtoja.
Arvioidaan myös korjaamiseen ja katselmointiin kuluva työ. Suurempi
päättelytaso ei yksin osoita parempaa tulosta.

Sovelluksen paikalliset 4B/8B-mallit, GGUF-painot ja ajonaikaiset malliroolit
ovat eri asia kuin nämä kehityksen GPT-valinnat. Niiden suunnitelman omistaa
[paikallisen mallin suunnitelma](../architecture/local-model-plan.md).

## Mallin ilmoittaminen ja issuekohtainen tokeniseuranta

Sovittu 3.11.2026: kerro käyttäjälle aina tehtävän alussa suositeltu GPT-malli.
Ilmoita uusi suositus myös, jos työ muuttuu olennaisesti vaativammaksi.
Merkitse issueen suositus ja todellinen käytetty malli erikseen;
käyttäjän ilmoitus ja ajon metatieto ovat eri lähteitä.
Vaihtoa ei väitetä tehdyksi ilman vahvistusta.

Kirjaa jokaisen käsiteltävän issuen valmistumisraporttiin käytetty malli,
mahdollinen tarkastaja sekä tokenikulutus omana kohtanaan.
Käytä issueen rajattua mitattua lukemaa, jos sellainen on saatavilla.
Merkitse lähde, looginen alku- ja loppuraja sekä snapshotin ulkopuolelle jäävä työ.
Tarkat istuntoaikaleimat ja tunnisteet säilyvät paikallisina; julkiseen issueen
kirjataan vain tehtävän koontiluvut [yksityisyyslinjan](../privacy/publication.md) mukaan.
Tämän keskustelun koko historian lukemaa tai tilin käyttörajojen muutosta
ei kirjata yhden issuen kulutukseksi.

Erittele lähteen sallimalla tarkkuudella input, cached input ja output.
Cached input on inputin osa; reasoning output on outputin osa.
Älä summaa näitä alaluokkia uudelleen kokonaistokenien päälle.
Pidä tarkastajan kulutus erillään, jos pääistunnon lukema ei sisällä sitä.
Puuttuva tieto merkitään ”ei saatavilla”, ei nollaksi.
Mahdollinen arvio nimetään arvioksi ja sille kerrotaan laskentatapa.
Tokenimäärää ei muunneta tilauskiintiöksi tai euroiksi ilman vastaavaa tietoa.

### Vertailukelpoinen työpakettiraportti

Tavallinen issue säilyttää yllä sovitun tokenikoontinsa ja kattavuustiedon.
Alla oleva laaja vaihe-, aika- ja mallierittely kuuluu nimettyyn prosessi-
tai mallivertailuun tai pitkän työn sovittuun päiväraporttiin. Sitä ei
rakenneta erikseen jokaiseen pieneen korjaukseen tai apufunktioon.

Laske neljän ja kahdeksan tunnin tarkistusvälit saman työpaketin aktiivisista
jaksoista. Laske rinnakkainen työ vain kerran. Ota valvotut
koeajot mukaan. Vähennä tunnistetut tauot ja pelkkä odotus, kuten käyttäjän
päätöksen odottaminen. Jos jaksoja ei voi erottaa, käytä työn aikaista
kulunutta aikaa tarkistuksen aikaistamiseen ja merkitse aika arvioksi.
Tarkista edellinen merkintä jatkaessa. Älä aloita laskentaa alusta jokaisen
raportin, vuoron tai agenttivaihdon yhteydessä.

Kohdista mittaus nimettyyn työpakettiin ja sen hyväksymisehtoon, ei jokaiseen
apufunktioon. Näytä tehtävä × toteutunut malli/päättelytaso × rooli sekä
input, sen cached-osuus, uusi input (input − cached), output ja vastausmäärä.
Erota toteutus, riippumaton katselmus ja tunnistettavissa oleva alustan
hyväksyntätarkastus. Käytä nykyistä mittauspohjaa; deduplikoi vastaukset ja
kohdista malliasetus samaan vuoroon. Älä päättele toteutunutta tasoa suosituksesta.
Kerro, keiden agenttien työ sisältyy lukuihin ja mistä agenteista tai
työvaiheista mittaus puuttuu kokonaan tai osittain.

Liitä lukuihin valmistunut tulos, hyväksyntänäyttö, ensivirhe ja korjauskierrokset.
Raportoi päächatin vuorojen seinäkelloaika, pitkät testiajot ja omistajapäätöksen
odotus erikseen lähteen sallimalla tarkkuudella. Vuoroaika sisältää työkalut
ja odotukset. Erittele agenttien mitatut kestot, kun lokit kattavat ne.
Laske rinnakkainen aika vain kerran työpaketin seinäkelloaikaan.
Puuttuva erittely merkitään puuttuvaksi. Paikalliset tarkat aikaleimat ja
konekohtaiset mittaukset säilyvät yksityisyyslinjan mukaan paikallisina.

Arvioi tehokkuutta saman rajauksen ja laatukriteerien hyväksytyistä tuloksista.
Vertaa, paljonko seinäkelloaikaa ja työtä hyväksytty tulos vaati ja mitä hyötyä
delegointi toi, kun myös yhdistäminen, katselmointi ja korjaukset lasketaan mukaan.
Pelkkä pienempi tokenimäärä, korkea cache-osuus tai suurempi testimäärä ei
osoita parannusta. Raportointi ei käynnistä uutta koko historian laskentaa,
jos edellisen mittauksen täsmällisestä loppurajasta voi jatkaa.

## Projektin tokenikertymä tulevissa raporteissa

Lisää tulevan valmistumisraportin loppuun muutama rivi:

- **Projektin tähän asti mitattu kertymä:** input, josta cached input, output
  ja yhteensä input + output; reasoning-osuus, jos saatavilla.
- **Laskentapohja:** mukaan lasketut issuet ja muut mitatut suunnittelu-,
  dokumentointi- ja tarkastustyöt sekä nykyisen tehtävän mittausraja.
- **Puuttuva osuus:** mittaamattomat tehtävät, erilliset tarkastajat ja muut
  tunnetut aukot. Merkitse ne puuttuviksi, älä nolliksi.

Summaa vain päällekkäisyydettömät mittausjaksot. Saman työn korvaava tai
laajempi snapshot korvaa vanhan; erillinen lisätyö voidaan lisätä vain
omalla mittausrajallaan. Älä summaa aiempaa projektikertymää uudelleen
issuekohtaisten lukujen päälle. Cached input ja reasoning ovat alaluokkia.
Kutsu lukua koko projektin kokonaiskulutukseksi vain, jos kaikki työ on
katettu; muulloin käytä nimeä **mitattu kertymä** ja kerro puuttuva osuus.
Sovelluksen paikallismallien tokenMeter-luvut pidetään tästä erillään.

Kertymää ei lisätä vanhoihin raportteihin takautuvasti tämän ohjeen perusteella.

## Lähdepohja

Työnjako ja päättelytasot ovat tätä projektia varten sovittuja valintoja.
Työistunnon mallivalikoima tarkistetaan toimeksiannon yhteydessä. Historiallisten
raporttien mallimerkinnät kuvaavat kyseisen työn toteutunutta käyttöä.
