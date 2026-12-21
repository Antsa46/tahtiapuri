# Havaintoillan käyttötapaukset

Tämä dokumentti omistaa aloituskierroksen kohdan 3 käyttäjäpolut ja
poikkeukset. Tuotteen tavoite ja sovittu rajaus ovat
[projektin määrittelyssä](project-definition.md), tekniset luottamusrajat
[perusarkkitehtuurissa](../architecture/base-architecture.md) ja
suunnittelun valinnat [päätöshakemistossa](../planning/decisions.md).

Käyttäjä hyväksyi pääkäyttötapaukset ja täsmensi nykyhetken kartan,
paikallisen mallin yhteisen aloituskatsauksen, kartan ohjaamisen keskustelusta
sekä sääasetukset. Tarkat tekniset virherajat ja lopun lisäkokeet ovat vielä
ehdotuksia; niitä ei tulkita valmiiksi toteutetuiksi ominaisuuksiksi.

## UC-01: käynnistys ja illan katsaus

### Ensimmäinen verkoton osuus T11-A

Ensimmäinen valmis kartta avaa katsauksen myös silloin, kun käyttäjä
tallentaa ensimmäisen paikan vasta käynnistyksen jälkeen. Kartta näyttää
nykyhetken. Katsauksen vertailuhetki on saman paikallispäivän klo 21 tai
valittu hetki, jos paikallinen aika on jo vähintään 21. Tämä on ensimmäisen
version valinta. Hämärän ajankohta ja todellinen havaittavuus vaihtelevat.

Paikka ja kummankin näkymän aika näkyvät. Sään kohdalla kerrotaan ennusteen
puuttumisesta. Puuttuva malli tai peruutus jättää kartan käyttöön. Ajan tai
aktiivisen paikan vaihtaminen sulkee aiemman katsauksen. Uusi tervehdys
odottaa seuraavaa käynnistystä. Laskennan ja mallin työnjako kuvataan
[karttasopimuksessa](../architecture/sky-map.md#verkoton-illan-katsaus).

### Tavoiteltu käyttäjäpolku säätoiminnon kanssa

Tavoite: käyttäjä saa havaintopaikkansa illan tilanteen ja voi jatkaa keskustelua.

Syötteet: valittu havaintopaikka, aikavyöhyke, nykyhetki ja illan aikaväli
sekä sääpäivityksen asetus.

Tavallinen kulku:

1. Sovellus lataa paikalliset kartta- ja malliresurssit sekä käytössä olevan
   havaintokontekstin.
2. Backend laskee nykyhetken taivaskartan tiedot ja kartta tulee näkyviin
   paikallisten tietojen valmistuttua. Mallin käynnistys, illan laskenta ja
   automaattitilan säähaku voivat valmistua rinnakkain.
3. Kun [UC-04](#uc-04-sääpäivitys) sallii automaattihaun, backend odottaa
   tulosta rajatun ajan. Muulloin käynnistys ei tee ulkoista säähakua.
4. Backend kokoaa tarkistetuista taivas- ja säätiedoista yhden katsauksen
   aineiston ja kertoo mallille [ennusteen puutteista](#osittainen-ennuste-katsauksessa).
5. Paikallinen malli muodostaa yhden yhteisen tervehdyksen ja illan katsauksen.
   Nykyhetken kartan ja illan katsauksen ajankohdat näkyvät erikseen.
   Kartan avaaminen ei odota mallin vastausta tai sääpalvelua.
6. Käyttäjä jatkaa keskustelua tai valitsee kohteen kartalta.

Hyväksymisehto: käyttäjä saa yhden yhteisen käynnistyskatsauksen, jossa
näkyvät paikka, ajankohta ja sääennusteen saatavuus sekä ajantasaisuus.
Valmistelun aikana voidaan näyttää lataustila; erillistä taivaskatsausta
ja sen jälkeistä automaattista sääkatsausta ei tuoteta.

Sovittu valinta: automaattitilassa toimivan säähaun tulos otetaan mukaan
ensimmäiseen yhteiseen katsaukseen. Pyyntötilassa katsaus kertoo sään
puuttumisesta, ellei käyttökelpoista ennustetta ole jo saatavilla.

Virhetilanteen suositus: säähaun aikakatkaisu tai virhe ei estä katsausta
rajattomasti. Yhteinen katsaus annetaan saatavilla olevilla tiedoilla ja
puuttuva sää kerrotaan selvästi. Tarkka aikaraja sovitaan myöhemmin.

Jos havaintopaikka puuttuu, sovellus pyytää valitsemaan sen ennen
paikkasidonnaista katsausta. Tallennetun paikan ja käynnistyksen
paikkavalinnan kuvaa UC-06. Tallennussopimuksen omistaa tiedon elinkaari.

## UC-02: jatkokysymys ja kartan ohjaaminen

Tavoite: käyttäjä voi kysyä kohteesta tai havaintoajasta antamatta
paikkaa ja iltaa uudelleen.

Sovellus käyttää aktiivista kontekstia ja kysymyksen tarvitsemia tarkistettuja
kohdetietoja. Jos kysymys vaihtaa paikkaa tai aikaa, uusi konteksti käsitellään
näkyvästi. Malli ei täydennä puuttuvaa laskentatietoa keksityllä luvulla.

Hyväksymisehto: vastauksen kohde ja ajankohta vastaavat kysymystä ja
voimassa olevaa havaintokontekstia.

Sovittu toiminta: tarkentava kohde- ja aikapyyntö voi näyttää tilanteen
suoraan kartalta nyt tai tulevaisuudessa. Esimerkiksi näytä Jupiter huomenna
klo 22 kohdistaa kartan kyseiseen kohteeseen ja ajankohtaan. Ohjelma käyttää
laskettuja tietoja ja näyttää aktiivisen ajan selvästi.

Jos vastaus vertailee useita ajankohtia, ne erotetaan tekstissä ja kartan
valittu hetki merkitään näkyvästi. Vertailun tarkka esitystapa täsmennetään
teknisessä suunnittelussa. Ajan vaihtaminen ei itsessään laajenna
sääpäivityksen sovittuja käynnistystapoja.

## UC-03: kohteen valinta kartalta

Tavoite: käyttäjä tutkii kartalla näkyvää kohdetta ja keskustelee siitä.

Karttanäkymä välittää kohdetunnisteen rajattua sovellusrajapintaa pitkin.
Backend tarkistaa tunnisteen ja kontekstin. Kohdekortti ja keskustelun
aineisto saavat saman kohteen tarkistetut tiedot.

Hyväksymisehto: valittu kohde, sen kortti ja keskustelu viittaavat samaan
kohteeseen ja ajankohtaan. Kartan valinta ei anna tiedosto- tai verkko-oikeutta.

## UC-04: sääpäivitys

Tavoite: käyttäjä saa pilvisyysennusteen valitulle havaintopaikalle ja illalle.

Säähaun saa käynnistää kahdella tavalla.

- **Käynnistyksessä** sovellus päivittää sään ilman lisävahvistusta vain,
  jos käyttäjä on valinnut automaattihaun [asetuksista](#uc-05-sääasetuksen-valinta).
  [Kaatumisesta palautuminen](#kaatuminen-kesken-säähaun) on poikkeus.
- **Käytön aikana** käyttäjä käynnistää yhden haun sovelluksen omasta
  **Päivitä sääennuste** -painikkeesta kummassakin asetustilassa. Painike
  toimii myös ilman mallia. Avustaja voi ehdottaa päivitystä keskustelussa.
  Sovellus näyttää ehdotuksen yhteydessä saman toiminnon ja havaintopaikan.
  Vasta painallus hyväksyy haun. Se ei muuta käynnistysasetusta.

Pelkkä keskusteluviesti, mallin tai agentin ehdotus, historian avaaminen tai
MCP-kehitysyhteys ei käynnistä hakua. Paikanvaihto tai peruutus mitätöi
aiemman ehdotuksen. Molemmat käynnistystavat käyttävät samaa
[backendin valvomaa säätoimintoa](../architecture/base-architecture.md#säätoiminnon-valvottu-kulkureitti).

Sovellus käsittelee yhden säähaun kerrallaan. Jos käyttäjä pyytää uutta
päivitystä automaattisen tai käsin käynnistetyn haun aikana, näytä, että
haku on jo käynnissä. Älä käynnistä tai jonota toista hakua. Ennusteesta
voi keskustella haun päätyttyä ilman uutta verkkoyhteyttä.

Uusi haku voi käyttää Windowsin valitsemaa yhteyttä myös ilman VPN:ää.
Käyttäjän ei tarvitse valita verkkosovitinta paikan vaihtuessa. Jos
liitäntä vaihtuu kesken haun, päivitys keskeytyy ja käyttäjä voi aloittaa
uuden haun. Katso [yhteyden ehdot](../architecture/security-and-permissions-plan.md#säähaun-yhteys-käyttöversiossa).

Kustakin havaintopaikasta säilyy viimeisin onnistunut ennuste myös seuraavaan
käynnistykseen. Käyttäjä näkee ennusteen iän ja kattaman ajanjakson;
vanhaa ennustetta ei esitetä tuoreena. Välimuistin puute tai vanheneminen
ei itsessään käynnistä säähakua. Tallennussopimuksen omistaa
[tiedon elinkaari](../architecture/data-lifecycle-plan.md).

Hyväksymisehto on, että vain sallittu käynnistys tai käyttäjän painallus
voi johtaa hakuun. Käyttäjä näkee ennusteen lähteen, ennusteajankohdan
ja noutoajan. Pyyntötilan tavallinen käynnistys ei tee sää-API-kutsua.

### Osittainen ennuste katsauksessa

Jos muuten hyväksytystä ennusteesta puuttuu yksittäisiä tunteja, käytä
valitun havaintopaikan tarkistettuja tietoja niiltä tunneilta, jotka
ennuste kattaa. Näytä aukot käyttäjälle. Puuttuva tieto ei tarkoita
nollan prosentin pilvisyyttä. Älä arvioi puuttuvia arvoja viereisistä
tunneista tai täytä aukkoja toisesta ennusteesta.

Backend antaa mallille vain tarkistetut sääarvot aikoineen ja tiedon
puuttuvista tunneista sovitussa rakenteessa. Jätä palvelun alkuperäinen
vastaus ja vapaat tekstit mallin aineiston ulkopuolelle. Jos kysytyltä
tunnilta ei ole tietoa, kerro se myös katsauksessa. Älä anna sen tunnin
säähän perustuvaa havaintosuositusta.

Esimerkiksi jos klo 21 pilvisyysennuste on 50 % ja klo 23 se on 10 %,
mutta klo 22 tieto puuttuu, katsaus voi verrata klo 21 ja 23 ennusteita.
Klo 22 pilvisyys jää tuntemattomaksi.

### Kaatuminen kesken säähaun

Jos sovellus kaatui kesken säähaun, tarkista edellisen istunnon tila ja
siivoa automaattisesti vain varmasti sille kuuluvat väliaikaiset resurssit.
Älä jatka keskeytynyttä pyyntöä. Jos siivousta tai verkkolupien poistumista
ei voida varmistaa, pidä myös käyttäjän pyytämä uusi haku estettynä.

Kun palautuminen onnistuu, ohita automaattihaku vain tällä käynnistyskerralla.
Kerro keskeytyksestä ja tarjoa käyttäjälle mahdollisuus aloittaa uusi
sääpäivitys. Tämä vähentää toistuvien kaatumisten riskiä.
Säilytä käyttäjän sääasetus. Seuraava normaali käynnistys noudattaa sitä.

## UC-05: sääasetuksen valinta

Tavoite: käyttäjä valitsee asetuksista automaattisen säähaun käynnistyksessä
tai sääpäivityksen vain pyydettäessä.

Valittu tapa näytetään asetuksissa ja ohjelma noudattaa sitä.
Mallin vastaus ei muuta asetusta itsenäisesti. Kohdassa 5 sovittiin,
että valinta säilyy käynnistysten yli ja ensimmäisen käynnistyksen
asetus on manuaalinen. Tallennussopimuksen omistaa
[tiedon elinkaari](../architecture/data-lifecycle-plan.md).

Hyväksymisehto: tavallinen käynnistys noudattaa käyttäjän valintaa.
[Kaatumisesta palautuminen](#kaatuminen-kesken-säähaun) ei muuta valintaa.

T10:n verkottomassa kokeessa UC-04 ja UC-05 käyttävät vain
[testiprofiilin esimerkkisäätä](../architecture/data-lifecycle-plan.md#t10n-verkoton-testiprofiili).
Esimerkin lähde, ennustehetki, kattavuus ja noudon ikä näkyvät asetuksissa.
Varsinaista säätä ei näytetä illan katsauksessa ennen T11:tä.

## UC-06: havaintopaikkojen tallennus ja valinta

Tavoite: käyttäjä määrittää asetuksissa muutaman nimetyn havaintopaikan ja
koordinaatit sekä valitsee käyttöön niistä yhden. Paikat säilyvät sulkemisen
ja uudelleenkäynnistyksen yli. Paikkaprofiilit kuuluvat saman käyttäjän
asetuksiin, eivät erilliseen käyttäjähallintaan.

Hyväksymisehto: tallennetut nimet ja koordinaatit löytyvät seuraavalla
käynnistyksellä. Aktiivinen paikka näkyy, ja kartta sekä uudet kohde-,
keskustelu- ja sääpyynnöt käyttävät sitä. Toisen paikan ennustetta ei näytetä
valitun paikan ennusteena.

Tekninen jatko: koordinaatit validoidaan backendissä. Keskeneräisen mallityön
tai säähaun tulos ei saa paikanvaihdon jälkeen muuttaa uuden paikan näkymää.
Käyttäjän valinta kohdassa 5: käynnistys muistaa viimeksi käytetyn paikan,
ja sen nimi näkyy heti kartan yhteydessä. Jos kelvollista paikkaa ei ole,
käyttäjä valitsee sen ennen paikkasidonnaista katsausta.
[Paikkojen tallennus](../architecture/observing-places.md) kuuluu backendille.
Paikanvaihto mitätöi aiemman sääehdotuksen. Se ei käynnistä uutta hakua.
Käyttäjä voi päivittää valitun paikan sään [painikkeella](#uc-04-sääpäivitys).

## UC-07: keskusteluhistorian käyttö ja poistaminen

Käyttäjä valitsi kohdassa 5 paikallisesti tallentuvat keskustelut, jotka
säilyvät, kunnes hän itse poistaa ne. Yksittäisen keskustelun tai koko
historian voi poistaa. Paikallinen malli voi käyttää säilytettyä historiaa
keskustelun kontekstina.

Tavoite: käyttäjä voi palata aiempaan keskusteluun ja keskustella sen
pohjalta. Backend antaa mallille nykyisen keskustelun rajatun kontekstin
ja tarpeelliset otteet aiemmista keskusteluista lähteineen ja aikoineen.
Malli ei lue tietokantaa itse. Historia ei vaihda aktiivista paikkaa
tai aikaa eikä käynnistä säähakua.

Hyväksymisehto: keskustelu löytyy uudelleenkäynnistyksen jälkeen eikä
poistu automaattisesti ajan perusteella. Yhden keskustelun poisto säilyttää
muut keskustelut; koko historian poisto poistaa kaikki keskustelut.
Poistettu keskustelu ei ole enää historian haettavissa tai uuden
mallikontekstin käytettävissä. Historiallinen sää tai kohdetieto ei näy
nykyhetken tietona. Tarkat poistotoiminnot ja teknisen tallennussopimuksen
omistaa [tiedon elinkaari](../architecture/data-lifecycle-plan.md).

## UC-08: paikallisen mallin valinta

Käyttäjä valitsi kohdassa 7 mahdollisuuden vaihtaa paikallismallia
sovelluksen asetuksista. Tavoite: samoja keskustelu- ja havaintotehtäviä
voi käyttää eri paikallismalleilla. Vertailupainot säilyvät erillisessä
mallikansiossa, joten mallivalikoima ei kasvata sovelluksen asennuspakettia.

Ehdotettu asetustoiminto antaa käyttäjän valita paikallisen mallikansion
ja ottaa tarkistetun mallin käyttöön. Käyttäjä näkee hyväksytyt mallit
ja valitsee niistä yhden. Ohjelma näyttää vaihdon tilan sekä aktiivisen mallin.
Vaihto ei muuta tallennettuja keskusteluja, havaintopaikkaa tai
avustajan käyttöoikeuksia. Virheessä ohjelma kertoo, ettei valittu malli
ole käytettävissä. Noudata [turvallisen jatkamisen ehtoja](#sovittu-toiminta-ilman-paikallista-mallia).

Vaihdon ja kesken olevan vastauksen tarkka yhteensovitus on vielä ehdotus.
[Luettelo, lataus ja vaihtosopimus](../architecture/local-model-plan.md#mallien-valinta-asetuksista)
omistetaan mallisuunnitelmassa. Valinnan säilyminen käynnistysten yli on
[tiedon elinkaaressa](../architecture/data-lifecycle-plan.md) avoin päätös.

## Ehdotukset mallin käytön lisäkokeiksi

Nämä ovat Codexin ehdotuksia jatkosuunnitteluun, eivät uusia hyväksyttyjä
ensimmäisen version vaatimuksia:

- Käyttäjä pyytää perustelun: apuri nostaa esiin vastauksessa käytetyt
  kohdetiedot ja sääennusteen sekä kertoo puuttuvista tiedoista.
- Käyttäjä keskeyttää vastauksen tai korjaa pyyntöä: vanhentunut mallityö
  ei myöhemmin vaihda karttaa väärään kohteeseen tai ajankohtaan.
- Käyttäjä pyytää palaamaan nykyhetkeen: paikallisen mallin tulkitsema
  pyyntö palauttaa kartan ajan hallitusti nykyhetkeen.

Näillä voidaan harjoitella mallin ja ohjelman yhteistoimintaa.
Tarkka työkalurakenne suunnitellaan arkkitehtuurikohdassa.

## Puuttuvat tiedot, virheet ja keskeytys

### Sovittu toiminta ilman paikallista mallia

Jos malli ei käynnisty, lakkaa toimimasta tai sen eristystä ei voida
varmistaa, keskeytä mallin käyttö. Varmista, ettei malliprosessia ole
käynnissä ja että muiden toimintojen turvallisuusrajat pitävät.
Tällöin kartta, laskentakortit ja [sääpäivitys](#uc-04-sääpäivitys)
ovat käytettävissä normaalien ehtojensa mukaan. Kerro käyttäjälle,
että mallikeskustelu on poissa käytöstä. Paikallinen karttapyyntö
”Entä kahden tunnin päästä?” toimii edelleen. Mallivirhe ei käynnistä
säähakua eikä muuta [mallin ajotapaa](../architecture/model-execution-profiles.md).

Pidä toiminto suljettuna, jos sen turvallisuutta ei voi varmistaa.
Jos epäselvyys koskee koko sovelluksen suojausta, keskeytä käynnistys
tai sulje käynnissä oleva sovellus hallitusti.

### Ehdotukset muihin poikkeustilanteisiin

- Ilman verkkoa tai säähaun epäonnistuessa paikallinen kartta ja taivastiedot
  toimivat edelleen. Sään tila näkyy puuttuvana tai virheellisenä.
- Peruutus ja sulkeminen keskeyttävät omistetut työt hallitusti.
  Uusia sää- tai mallitehtäviä ei käynnistetä piilossa peruutuksen jälkeen.
- Sääpalvelun teksti tai mallivastaus ei avaa uusia työkaluja tai yhteyksiä.

Tarkat aikarajat, uusinnat, eristystestit ja valmistumisen näyttö
suunnitellaan [testausohjeen](../ai/testing-rules.md) mukaan.
