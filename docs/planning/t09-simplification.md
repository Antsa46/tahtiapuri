# T09 / #10 – yksinkertaistamissuunnitelma

[Näyttötaulukko](t09-evidence.md) kokoaa S1–S3:n tulokset ja S4:n
koontivertailun. S4–S6 käsitellään erillisinä päätöskohtina.
[Roadmap](roadmap.md) määrittelee työn järjestyksen. Päätehtävän
hyväksymisehdot ovat GitHub-tehtävässä #10.

## Mikä aiemmin hämäsi

Sama tehtävä sisälsi sekä kokeen rakentamisen että sovelluksen toimivuuden.
Onnistunut valmistelu ja käsitelty virhe todistivat kumpikin jotakin,
mutta kummastakaan ei seurannut onnistunutta ennustetta. Siksi jokaisella
osalla on yksi tulos ja jokaisella lisäkokeella nimetty puute, jonka se ratkaisee.

| Pääehto | Mitä voi käyttää | Mitä vielä tarvitaan |
| --- | --- | --- |
| Mallipainojen tiedostoraja | Hyväksytty rajatuille luku- ja kirjoitustapauksille. | Säilytä hyväksyntä. Tarkista vaikutus, jos tiedosto, oikeus tai lukupolku muuttuu. |
| Verkkoraja | Verkottomat lupien poisto- ja peruutushavainnot omissa kokoonpanoissaan. | Saman paketin estot, luotettava palautuminen ja yksi todellinen, rajattu onnistuminen. |
| Minimaalinen sovelluspaketti | CPU-, CUDA- ja MCP-osakokeet sekä erilliset käynnistys- ja sulkuhavainnot. | Kohdekoonnin vertailu, täysin tunnistettu käynnistys ja jäljellä oleva yhteisnäyttö. |

Aiemmat verkottomat kokeet osoittivat valmistelun keskeytyksen ja
kertakäytön. Niissä ei käynnistetty koko kenttäketjua. Mittauksilla muutettu
ohjelma, vieraan oma hyväksyntä ja alkuperäinen ohjelma kirjataan erikseen.
[Verkkokäytön ehdot](../architecture/security-and-permissions-plan.md#hyväksymisnäyttö-ennen-verkkokäyttöä)
säilyvät voimassa.

## Mitä yksinkertaistetaan

Arvioi tarve aina kyseisen osan muuttuessa. Käytä [testin tai apurin
säilytysperusteita](../ai/testing-rules.md#testin-tai-apurin-tarve).
Muutos ei edellytä erillistä siivousprojektia.

| Kohde | Ehdotus ja päätösraja |
| --- | --- |
| Toistuvat ajot | Yksi taulukko yhdistää pääehdon, paketin ja sen osien tunnisteet, ympäristön, havainnon, puutteen ja seuraavan päätöksen. Käytä muuttumaton havainto vain sen kattamassa osassa. Kohdista uusinta muuttuneeseen kohtaan ja sen vaikutuksiin. |
| Testien sulku ja profiilit | [S1:n siivouspäätökset](t09-evidence.md#siivouspäätökset) erottavat kaksi tarkoituksella erilaista sulkua ja yhden myöhemmin yhdistettävän ehdokkaan. Tarkista päätös uudelleen, jos käyttötapa muuttuu. |
| Koonnit | Erota [käyttöversion yhteysvalinta](../architecture/security-and-permissions-plan.md#säähaun-yhteys-käyttöversiossa) kenttäkokeen VPN-vaatimuksesta. Pidä yhteinen ohjelmakoonti ja hakukohtainen liitäntä erillään. Osoita uuden sidonnan toimivuus ennen vanhan korvaamista. |
| Laajuus | Sääsisällön tulkinta ja välimuisti kuuluvat T10:een, asennin T15:een ja toimitusversion uusintanäyttö T16:een. T11-A voi tuottaa verkottoman iltakatsauksen erikseen. |

Jos yhteinen apukoodi ei poista todellista ylläpitotyötä tai peittää eron,
jätä polut erilleen. Mahdollinen muutos rajataan erikseen. Tämän
suunnitelman hyväksyntä ei velvoita tekemään uudelleenkirjoitusta.

## Mitä pidetään erillään

Pidä kolme apuohjelmaa yhdessä poistettavassa kenttäkoepaketissa.
Käyttöversion asennukseen ei siirretä niitä eikä väliaikaista koetiliä. Käynnistyksen vahvistus
(`weather-consent.exe`), tilin ja työpöydän valvonta (`weather-field-host.exe`)
sekä lupien hallinta ja erillinen tarkkailu (`account-field.exe`) säilyttävät
omat tarkistuksensa. Vain säätyöntekijä saa avata sovitut ulkoiset yhteydet.
Säilytä verkoton nimivastauksen todennus, määräajat ja omistajuuden tarkistus.
Älä siirrä vieraan valtuuksia isännälle tai käytä päättyneen yrityksen lupaa.

## Kuusi erikseen arvioitavaa tulosta

| Työ | Hyväksyttävä tulos | Milloin työ pysähtyy |
| --- | --- | --- |
| T09-S1 (#30) – Näytön kartoitus | Luokittele vanha näyttö pääehdoittain. Merkitse käytettävä, rajattu, vanhentunut tai puuttuva sekä perustelu. Ehdota pienin puuttuva koe. | Lopeta kartoitukseen. Ei koodia, koontia tai ajoa. |
| T09-S2 (#31) – Verkoton käynnistys | Sama suojattu varaus säilyy tavallisen käyttäjän koontien yli. Tarkistettu käynnistin hyväksyy lopulliset tiedostot. Osoita ketju Electronin käynnistykseen asti sekä hylkäys ja siivous. | Keskeytä ristiriitaiseen omistajaan, tiedostoon tai kuittiin. Pelkkä tarkistusfunktion vastaus ei osoita prosessin toimintaa. |
| T09-S3 (#32) – Palautuminen | Osoita verkottomasti valvojan ja viimeisen omistajan menetyksen vaikutukset. Varmista lupien, tunnisteiden, tilin, profiilin ja omien prosessien tila. Selvitä aiempi keskeytys 2845 tai rajaa sen vaikutus näytöllä. | Epävarma omistajuus johtaa turvalliseen pysähdykseen. Se voi osoittaa hylkäyksen. Selittämätön jäännös estää verkkokokeen. |
| T09-S4 (#33) – Yhteinen koepaketti | Samasta yksilöidystä paketista eristetty 4B CPU:lla ja CUDA:lla, Electron, backend, sääpolku ja erikseen avattava MCP. Osoita estot, peruutus ja seuraava pyyntö, virhe, uudelleenavaus sekä sulku. Tarkista isäntävalmius ja palautus riippumattomasti. | Puuttuva näyttö tai vaihtunut paketti palauttaa vain vaikutusalueen tarkistukseen. Ei ulkoyhteyttä. |
| T09-S5 (#34) – Ehdollinen kenttäkoe | Vasta kaikkien ennakkoehtojen täyttyessä yksi sovittu VPN-haku. Nimikysely ja FMI-haku saavat erilliset peräkkäiset luvat. Todista vastaus alkuperäiseen Electron-pyyntöön ja siivous riippumattomasti. | Reitin tai sidonnan muutos keskeyttää työn. Ei automaattista uusintaa tai varareittiä. `unavailable` ei osoita onnistumista. |
| T09-S6 (#35) – Päätös | Tarkastaja ja työnjohtaja vertaavat koko aineistoa alkuperäisiin ehtoihin ja käsittelevät avoimet havainnot. Kokoa julkaisukelpoinen yhteenveto sekä mittauksen kattavuus. | Jos näyttö puuttuu, nimeä vain puuttuva osa. Sulje #10 vasta hyväksytyn toteutuksen julkaisun ja kaikkien ehtojen jälkeen. |

Ennen S5:tä varmista S2–S4:n hyväksytty näyttö kyseiselle kokoonpanolle
sekä erikseen käyttäjän voimassa oleva päätös yhdestä oikeasta pyynnöstä.
Suunnitelman hyväksyntä ei yksin ole verkkolupa.

Sama paketti voi vaatia monta rajattua ajoa. Säilytä paketin tunniste ja
erota yritykset. Kriittinen muutos katselmoidaan ennen sitä edellyttävää
ajoa. Käytä [testausohjetta](../ai/testing-rules.md#tarkistusten-raportointi)
ja [suunnan tarkistusta](../../AGENTS.md#suunnan-tarkistus-ja-raportointi).
Osatehtävien tokenit lasketaan projektisummaan vain kerran.

## Paluu T09:n verkottomaan näyttöön

Pidä [F-paketin käyttäjäpolku](t09-evidence.md#mallin-käyttäjäpolku-palautusmuutoksen-jälkeen)
vertailuna. Tehtävän #33 ehdosta 1 on näyttö F:llä. Ehtojen 2 ja 3 ratkaisu puuttuu.
Vertailukoonnin 199 tulokset ja myöhempi työpuu eivät kuulu F:ään.

1. Pidä F ennallaan. Omistaja valitsi CUDA-työntekijän verkottomaan kokeeseen
   [nykyisen AppContainer-profiilin](../architecture/model-execution-profiles.md#cuda-ajon-lpac-selvitys)
   ilman lisäoikeuksia. Kummankin työntekijän oikeudet osoitetaan erikseen.
2. Ennen uutta koontia nimeä valittu profiili, muuttuneet osat ja
   säilyvä näyttö. Erota [hyväksytty CPU-osanäytön toteutussuunnitelma](t09-evidence.md#mallin-verkkokokeen-rajat)
   puuttuvasta mittauksesta ja kummankin työntekijän omista IPv4- ja IPv6-estoista.
   Tarkista [koetilin vastaavuus](t09-evidence.md#koetilin-ja-mallivälittäjän-vertailu)
   nykyisellä koevalvojalla erikseen kummallekin ajotavalle.
3. Tarkista [alkuperäisen pyynnön kuitti](t09-evidence.md#kertakuitin-kulutus-alkuperäiselle-pyynnölle),
   luvanvaihto, peruutuksen kuittaus ja [isännän palautuminen](t09-evidence.md#toimitus-ja-isännän-palautuminen).
   Varmenna omien resurssien sulku joka polulla. Käytä alla olevaa taulukkoa
   kattavuuden tarkistukseen. Uusi vain puuttuva tai muuttunut näyttö.

| Järjestys | Tulos ja yhteys #33:n ehtoihin | Milloin palataan arvioon |
| --- | --- | --- |
| 1. Toimitus ja elinkaari (ehto 3, osanäyttö) | Varmista paketin alkuperä, sisältö, oikeudet ja sulun tarkistus. Osoita verkoton käynnistys ja hallittu sulku MCP suljettuna. | Käytetty toimitus- tai siivouspolku olettaa vanhan sisällön, tunniste poikkeaa tai omistajuus jää epäselväksi. |
| 2. Malli (ehto 1) | Varmista ensin CPU ja sitten CUDA oikealla 4B-mallilla. Tarkista virhe, peruutus ja seuraava pyyntö samassa istunnossa, uudelleenavaus sekä normaali ja pakotettu sulku. | Ajotapaa tai tulosta ei voi yhdistää kyseiseen pakettiin. CPU-asetuksen sisältävä luettelo ei todista CUDA-toimitusta. |
| 3. Oikeusrajat (ehto 2) | Osoita osien omat tiedosto- ja verkkoestot sekä sääpyynnön luvanvaihto ja peruutus verkottomasti. Varmista erillisessä MCP-kokeessa myös käynnistimen sulku. | Toisen prosessin esto, mittausversio tai pelkkä aikakatkaisu jättää alkuperäisen osan tuloksen auki. |
| 4. Kokonaisuus (ehto 3) | Tarkastaja vertaa koontia, suojattua toimitusta, S2–S3:n soveltuvuutta, siivousta ja isännän palautumista. Työnjohtaja tarkistaa kaikki kolme ehtoa. | Vieraan sulkeminen yksin jättää isännän tilanteen auki. Selvittämätön jäännös estää jatkon. |

Ehdossa 1 hyväksytään [sovelluksesta tehty peruutus ja seuraava vastaus](t09-evidence.md#mallin-käyttäjäpolku-palautusmuutoksen-jälkeen)
samassa istunnossa. Säilytä yhteispaketti muuttumattomana. Tarkista
yksittäisen laskentakutsun keskeytys erillisessä mittausversiossa ja
rajaa tulos siihen versioon. Ehdot 2 ja 3 arvioidaan edelleen erikseen.

Käytä [työjärjestystä](roadmap.md#työpöytäversion-työjärjestys) ja
[koontieroa](t09-evidence.md#koontiero-illan-katsauksen-jälkeen) uusintojen
rajaamiseen. Pidä häiriökokeet verkottomassa kertakäyttöympäristössä.
Jätä uusi apuohjelma tekemättä, jos sama havainto saadaan sovelluksesta.

### Sääluvan valmistelu verkottomassa kokeessa

Valmistelija ja käynnistin käyttävät samaa vain lukevaa tarkistusta.
Kumpikin tarkistaa toimituksen itse. Valmistelija käyttää sitä vain
verkottomassa Windows Sandboxissa. Omistajuus ja oikeuksien muutos
kuuluvat edelleen käynnistimen omaan vaiheeseen.
Säilytä [alkuperäinen varaus](t09-evidence.md#normaalin-sulun-ja-peruutuksen-erilliset-varaukset)
koontien yli. Vertaa lopullisia ohjelmia ja koko sovelluksen tiedostoja
ennalta sidottuun toimitukseen ennen kertaluvan vahvistamista. Käytä
olemassa olevia tiedosto- ja roolitarkistuksia. Säilytä käynnistimen oma
toimituksen ja alkuperäisen pyynnön tarkistus ennen luvan kulutusta.

[Kahden erillisen varauksen kokeessa](t09-evidence.md#toimituksen-tarkistus-ennen-sääluvan-vahvistusta)
oikea toimitus tuotti yhden kuitin ja poikkeava pysähtyi ennen vahvistusta.
Jälkimmäisessä tapauksessa tarkista hylkäyksen syy, käyttökelpoisen
kuitin puuttuminen ja siivous. Pelkkä käynnistymättä jääminen ei riitä.
[Peruutus ja normaali sulku](t09-evidence.md#kertakuitin-käyttö-ja-toistuva-tiedostotunniste)
arvioidaan erillisinä vierasajoina. Vaadi isännän vahvistama käynnistys,
yksi tunnistettu vieras, alkuperäinen varaus ja kuitti, pyyntö,
sulku ja jälkitarkistus. Yritysten, vieraiden ja päätösten tunnusten
tulee erota. Tarkista tiedostotunnisteet kunkin vieraan sisällä.
Säilytä pakettivertailun hylkäys. Vieraskohtainen tulos ei muuta
isäntäkoneen tunnistusvaatimuksia. Koetili ja verkkoluvat pysyvät omien
valvojiensa vastuulla. Isäntäkoneen oikeudet säilyvät ennallaan.
Oikea sääpyyntö kuuluu erikseen vaiheeseen S5.

### Mitä vertailukoonnista säilyy

[Koonti 199](t09-evidence.md#yhteisen-koepaketin-työntekijät) yhdistää
työntekijöiden, mallien ja [sääpolun](t09-evidence.md#koonnin-199-sääpyynnöt)
aiempia havaintoja. Ne koskevat mitattua versiota.

1. [Ohjausputken sulku ja pakkosulku](t09-evidence.md#omistajan-sulku-ja-pakkosulun-palautuminen)
   ovat eri tapahtumia. Hallittu sulku onnistui. Pakkosulku jätti
   keskeneräistä tilaa. Palautumisen erillinen tarkistus ei muuta
   alkuperäistä hylkäystä. Älä poista työtilaa päiväkirjan perusteella.
2. [Viimeisen omistajan menetys](t09-evidence.md#viimeisen-omistajan-menetys-koonnilla-199)
   tarkistettiin luvan päätyttyä ja ennen sen kuittausta. Käytä
   tätä näyttöä vieraan osalta. [Mallin mittauskokeessa](t09-evidence.md#mallin-verkkokokeen-rajat)
   CPU ei edennyt yhteysyritykseen ja CUDA-virheen vaihe jäi avoimeksi.
   Älä toista samaa ajoa tai lisää mallin oikeuksia tuloksen saamiseksi.
   Koetilin esto tai onnistunut siivous ei osoita mallin verkkokieltoa.
3. [Synteettinen kertakuitti ja Electron](t09-evidence.md#synteettinen-kertakuitti-ja-electron)
   yhdistyivät koonnilla 199. Arvioi vielä [alkuperäisen hyväksynnän
   toimitus ja isännän palautuminen](t09-evidence.md#toimitus-ja-isännän-palautuminen).
   Vieraan hävittämisestä ei voi päätellä isännän jälkien poistumista.

[Suojatut aloitusviestit](t09-evidence.md#suojatut-aloitusviestit) ja
[puuttuva reitti](t09-evidence.md#puuttuva-windows-reitti) säilyvät
rajattuina tuloksina. Sovelluksen ulkoyhteyttä ei avata S4:ssä.
