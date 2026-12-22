# Suunnittelun lähtökohdat ja avoimet valinnat

Tämä hakemisto kokoaa päätösten tilan. Kunkin aiheen tarkka sopimus
säilyy taulukon osoittamassa omistavassa dokumentissa.
Suunnittelusuunta ei tarkoita asennettua riippuvuutta tai todennettua toteutusta.

Projektin esittely ja yleinen vaihe ovat [READMEssä](../../README.md).
Etenemisjärjestys on [roadmapissa](roadmap.md), ja toteutustöiden tila sekä
valmistumisen näyttö GitHub-issueissa (repositoryn Issues).

## Seitsemän päätöstä käyttöversiosta

Katselmus eteni käyttäjän näkemästä tuloksesta sen edellyttämiin
oikeuksiin ja kokeisiin. Taulukko kertoo, mistä kukin päätös tarkistetaan.
Se ei ole luettelo läpäistyistä kokeista.

| Kohta | Sovittu toiminta | Missä osoitetaan |
| --- | --- | --- |
| 1. Malli ei toimi | [Muut turvalliset toiminnot](../product/observing-session-use-cases.md#sovittu-toiminta-ilman-paikallista-mallia) jatkuvat vasta varmistetun mallisulun jälkeen. Koko sovellusta koskeva epävarmuus pysäyttää sen. | #33, #12, #17 |
| 2. Keskeytys | [Siivoa vain oman istunnon varmennetut jäännökset](../product/observing-session-use-cases.md#kaatuminen-kesken-säähaun). Älä jatka keskeytynyttä hakua. Epävarma siivous estää uuden haun. Onnistuneen palautuksen jälkeen automaattihaku ohitetaan kerran. | #33, #11, #17 |
| 3. Ennusteen sisältö | [Näytä aukot](../product/observing-session-use-cases.md#osittainen-ennuste-katsauksessa). Malli saa vain tarkistetut tiedot aikoineen. | #11, #12 |
| 4. Yhteys ja asennus | [Yksi haku kerrallaan](../architecture/base-architecture.md#säätoiminnon-valvottu-kulkureitti). Sulje haun työntekijät ja varmista lupien poistuminen. Käyttöversiossa vain eristetyt mallit ja päivittäinen käyttö ilman korotusta. | #33–35, #10, #16 |
| 5. Haun hyväksyminen | [Käyttäjän painallus tai valittu käynnistyshaku](../product/observing-session-use-cases.md#uc-04-sääpäivitys). Ehdotus ja vanha keskustelu eivät anna lupaa. | #11, #12, #14 |
| 6. Eristyksen varmistus | [Kolme tarkistusvaihetta](../ai/testing-rules.md#eristyksen-kolme-tarkistusvaihetta). CPU ja CUDA osoitetaan erikseen. Ajurimuutos arvioidaan paikallisesti. | #33, #15–17 |
| 7. Yksinkertaistaminen | [Arvioi tarve muutoksen yhteydessä](../ai/testing-rules.md#testin-tai-apurin-tarve). Säilytä erilliset turvarajat ja riippumaton näyttö. | Jokaisessa muutoksessa ja 4/8 tunnin katselmuksissa |

## Suunnittelun lähtökohdat

| Aihe | Tila | Omistava dokumentti |
| --- | --- | --- |
| Ensimmäinen käyttöversio | Sovittu: kartta, keskusteleva katsaus, kohdetiedot, sää, paikat ja paikallinen historia. | [Tuoterajaus](../product/project-definition.md), [käyttötapaukset](../product/observing-session-use-cases.md) |
| Sovellus ja kerrokset | T02:n statusrunko toteutettu: Electron/TypeScript, React/Vite/CSS Modules, rakenne A ja main–backend-IPC. Laajemmat moduulit myöhemmin. | [Perusarkkitehtuuri](../architecture/base-architecture.md), [tekniikkasuunnitelma](../architecture/technology-and-ui-plan.md) |
| Mallimoottori | T03:n kehitysajossa node-llama-cpp 3.22.2 toimii UtilityProcessissa. T09:n Windows-koepaketissa on erillinen natiivikäynnistys. Käyttöversio hyväksytään T16:ssa. | [Mallisuunnitelma](../architecture/local-model-plan.md) ja [ajotavat](../architecture/model-execution-profiles.md) |
| Tähtilaskenta | T06: Astronomy Engine 2.1.19 ja HYG 4.1:n 5 070 tähden paikallinen aineisto; snapshot. T07 kytkee paikallisen Canvas-kartan ja kohdevalinnan nimettyyn IPC:hen. | [Laskentasopimus](../architecture/sky-calculation.md), [tähtikartta](../architecture/sky-map.md) |
| Mallit ja painot | Qwen3-4B Q4_K_M on otettu käyttöön projektin paikallisesta kansiosta. T04:n 4B/8B-vertailu on tehty; tulos ei vielä hyväksy kumpaakaan havaintoavustajaksi. Mallinvaihto asetuksista on sovittu myöhemmäksi toteutukseksi. Poro–Ministral-verrokit ovat mukana suunnitelmassa; tarkat paketit ja oletusmalli ovat avoimia. | [Mallivalinta ja toimitus](../architecture/local-model-plan.md) |
| Avustajan työnkulku | Sovittu: backend koordinoi, moduulit tarkistavat työkalut ja yksi opastajarooli toimii lähtötasona. Usean roolin hyöty mitataan erikseen. | [Orkestrointi](../architecture/assistant-orchestration-plan.md) |
| Verkon ja tiedostojen oikeudet | Luotettu main ja erikseen rajatut työntekijät. Käyttöversiossa vain eristetty CPU ja CUDA, kummallekin oma näyttö. Tavallinen ajo jää kehitysvertailuun. | [Ajotavat](../architecture/model-execution-profiles.md#sovitut-valinnat), [turvallisuus ja oikeudet](../architecture/security-and-permissions-plan.md) |
| CUDA-työntekijän eristys | Omistaja valitsi #33:n verkottomaan kokeeseen nykyisen AppContainer-profiilin ilman lisäoikeuksia. Käyttöhyväksyntä on avoin. | [Vertailu ja päätös](../architecture/model-execution-profiles.md#cuda-ajon-lpac-selvitys) |
| Koetilin ja mallivälittäjän vastaavuus | Verkottoman kokeen nykyinen valvoja vertaa käyttäjiä saman ajon aikana. Sovellukseen ei lisätä koetilin tunnistetta tai uusia oikeuksia. | [Havainnon rajat](t09-evidence.md#koetilin-ja-mallivälittäjän-vertailu) |
| Eristyksen varmistus | Kolme vaihetta on sovittu. Ajurimuutoksissa valittiin B eli hallittu paikallinen tarkistus. Epävarma CUDA-ajo estetään. | [Tarkistusvaiheet](../ai/testing-rules.md#eristyksen-kolme-tarkistusvaihetta), [ajurimuutos](../architecture/model-execution-profiles.md#ajurimuutoksen-arviointi) |
| Windows-asennus | Ensisijainen B voi vaatia ylläpitäjää konekohtaiseen asennukseen. Päivittäinen käyttö tapahtuu ilman korotusta. Jos oikeusrajat eivät toteudu, arvioidaan C eli tarvittaessa käynnistyvä Windows-palvelu ennen erillistä päätöstä. | [Asennusoikeudet](../architecture/security-and-permissions-plan.md#suositus-samaan-asennuspakettiin) |
| Kehityksen MCP | Sovittu: rajattu stdio-yhteys ja asetusten kytkin, oletuksena pois joka käynnistyksessä. T05 toteuttaa Windowsin capability-kanavan ja omistajuuden tarkistukset. Codex-isännän erillinen käyttöönotto ja OS-eristys säilyvät erillisinä. | [MCP-sopimus](../architecture/local-model-plan.md#kehitys--ja-diagnostiikkarajapinta-paikalliseen-malliin) |
| Sää | Ilmatieteen laitos on valittu tarjoajaksi. Tarkka kysely ja kentät ovat avoimia; Open-Meteota ei toteuteta rinnalle. | [Sääpalvelu](../architecture/technology-and-ui-plan.md), [sään elinkaari](../architecture/data-lifecycle-plan.md) |
| Säähaun käynnistys | Valittu automaattihaku toimii normaalissa käynnistyksessä ilman lisävahvistusta. Avustaja voi ehdottaa päivitystä, jonka käyttäjä hyväksyy sovelluksen omasta painikkeesta. | [UC-04](../product/observing-session-use-cases.md#uc-04-sääpäivitys), [UC-05](../product/observing-session-use-cases.md#uc-05-sääasetuksen-valinta) |
| Säätyöntekijän elinkaari | Yksi sääpyyntö kerrallaan. Työntekijä suljetaan haun päättyessä. | [UC-04](../product/observing-session-use-cases.md#uc-04-sääpäivitys), [säätyöntekijän elinkaari](../architecture/base-architecture.md#säätoiminnon-valvottu-kulkureitti) |
| Säähaun yhteys | Käyttöversiossa Windows valitsee yhteyden jokaista uutta hakua varten. VPN on mahdollinen. Käynnissä olevan haun liitäntä ei saa vaihtua. Kenttäkokeella on erilliset ehdot. | [Säähaun yhteys](../architecture/security-and-permissions-plan.md#säähaun-yhteys-käyttöversiossa) |
| FMI-nimikyselyn oikeudet | Vain säätyöntekijä avaa verkkoyhteyden. Verkoton todentaja muodostaa kyselyn ja varmentaa salatun vastauksen. | [Säätyöntekijän ja todentajan työnjako](../architecture/security-and-permissions-plan.md) |
| Kenttäkokeen apuohjelmat | Valittu A. Yksi poistettava koepaketti sisältää erilliset ohjelmat käynnistykseen, koetilin valvontaan ja verkkolupiin. | [Tehtävät ja hyväksyntäraja](t09-simplification.md#mitä-pidetään-erillään) |
| Kertakäyttöisen sääluvan valmistelu (#33) | Nykyinen valmistelija saa tarkistaa lopullisen sovelluspaketin vain verkottomassa Windows Sandboxissa ennen kertaluvan vahvistamista. Yhteinen lukija tarkisti oikean ja poikkeavan toimituksen. [Isännän valvomat vierasajot hyväksyttiin erikseen. Pakettivertailun hylkäys säilyy.](t09-evidence.md#kertakuitin-käyttö-ja-toistuva-tiedostotunniste) | [Valmistelun rajaus](t09-simplification.md#sääluvan-valmistelu-verkottomassa-kokeessa) |
| Ennustepyynnön elinkaari kenttäkokeessa | Yksi VPN-haku edellyttää hyväksyttyä S2–S4-näyttöä ja voimassa olevaa erillistä päätöstä. Hyväksytyn profiilin tunnisteen saa tarkistaa ja päivittää ennen testikoontia. Päivitys ei anna verkkolupaa. Pyyntöä ei uusita automaattisesti. | [Reitin valinta](../architecture/security-and-permissions-plan.md#säähaun-yhteys-käyttöversiossa), [hyväksymisehdot](t09-simplification.md#kuusi-erikseen-arvioitavaa-tulosta) |
| Paikat, asetukset ja historia | Paikat tallennetaan paikallisesti. Sääasetus ja viimeisin ennuste per paikka on kokeiltu testiprofiilissa. Keskustelut säilyvät käyttäjän poistoon asti. Backend kokoaa [rajatut otteet nykyisestä ja aiemmista keskusteluista](../architecture/data-lifecycle-plan.md#keskusteluhistoria-ja-mallin-konteksti). Ensimmäinen säätila on manuaalinen. | [Tiedon elinkaari](../architecture/data-lifecycle-plan.md), [havaintopaikat](../architecture/observing-places.md) |
| Testaus | Pienet testit lähteen vieressä, laajat testit ja yhteiset aineistot tests/-puussa. Paikalliset ajot ilman etä-CI:tä. Kokeet rajataan ennen ajoa ja suunta tarkistetaan 4 ja 8 aktiivisen työtunnin välein. | [Vaiheistus](roadmap.md#työpöytäversion-työjärjestys), [testausohje](../ai/testing-rules.md#tarkistusten-raportointi) ja [suunnan tarkistus](../../AGENTS.md#suunnan-tarkistus-ja-raportointi) |
| Kehitystyö | Sovittu työnjohtajamalli, rajattu toteutus ja riippumaton kriittisten muutosten katselmus. Työnjohtaja tarkistaa suunnan ja siivoustarpeen oma-aloitteisesti sekä raportoi muutoksen viime käyttäjäraportista. | [Työohje](../../AGENTS.md#suunnan-tarkistus-ja-raportointi), [mallit ja päättelytasot](../ai/development-models.md) |
| T09:n yksinkertaistaminen | Vertailupaketti säilyy. Laskentakutsun mittaus ja CPU-osanäyttö arvioidaan erikseen. [CPU-mittauskopion alustus](t09-evidence.md#cpu-työntekijän-suora-alustushavainto) on todennettu. Työntekijöiden omat yhteysestot vaativat erillisen näytön. | [T09-suunnitelma](t09-simplification.md#paluu-t09n-verkottomaan-näyttöön), [näyttötaulukko](t09-evidence.md) |
| Työskentelyskill | Luonnos tukee myös väliraportointia. Asennusta tai automaattista käynnistymistä ei oleteta. Työohje pätee suoraan. | [task-start-finish](../ai/skills/task-start-finish/SKILL.md) |

[Ajotapojen sopimus ja toteutusjärjestys](../architecture/model-execution-profiles.md)
erottelee hyväksytyt valinnat ajonaikaisesta näytöstä.

## Ennen riippuvaa toteutusta ratkaistavat asiat

- Ensimmäisen kokeen [paketit, työkaluketju ja Windows-kehitysoikeudet](../experiments/model-pilot.md) on määritelty. T03:n [4B-moottorikoe](../experiments/model-runtime-probe.md) todentaa asennuksen ja CPU-/CUDA-ajon; T04:n [4B/8B-vertailu](../experiments/model-comparison.md) on tehty,
  mutta laatu ei riitä havaintokäytön hyväksyntään.
- Varhaisen ja lopullisen kokoonpanon OS-turvanäyttö; muiden malliperheiden tarkat paketit.
- Laajemmin tuettu Windows-/CPU/GPU-kokoonpano; T03:ssa CPU ja CUDA valitaan näkyvästi ilman hiljaista fallbackia.
- T06:n [tähtilaskenta](../architecture/sky-calculation.md) käyttää Astronomy Engine 2.1.19:ää ja HYG 4.1:n paikallista mag≤6-aineistoa. FMI-kysely ja käynnistyskatsauksen aikarajat ovat avoimia.
- Mallivalinnan ja mallikansion muistaminen sekä uuden tiedoston valinta puuttuvan tilalle.
  [Toiminta ilman mallia](../product/observing-session-use-cases.md#sovittu-toiminta-ilman-paikallista-mallia) on sovittu.
- CUDA-profiilin käyttöversio ja tuettujen ajurimuutosten tarkka rajaus.
  [Molempien mallityöntekijöiden yhteysestot](t09-evidence.md#mallin-verkkokokeen-rajat) ovat avoimia.
- Keskustelujen tallennus ja poisto sekä säävälimuistin kytkentä käyttöversioon.
  MCP:n oikeusrajat yhteispaketissa. Erillinen sulkutulos ei ratkaise niitä.
- Ensimmäinen synteettinen aineisto on [kokeen lähtötiedoissa](../experiments/model-pilot.md); T04:n tulokset ovat [vertailuraportissa](../experiments/model-comparison.md). Suorituskyvyn hyväksyttävät rajat ja luotettavan havaintoavustajan mallivalinta ovat avoimia.
- Horisonttiesteiden ja havaintovälineiden tietojen tarkempi käyttötapa.

Ensimmäisen mallikokeen rajaus ja lähtötietojen tarkistus kuuluvat T01 / #2:een.
Projectsia tukevan kehitysyhteyden käyttöönotto on T00 / #1.
Tässä ei ylläpidetä näiden tehtävien elävää tilaa.

Vienti ja palautus, havaintopäiväkirja sekä laajemmat kohde- ja välinetoiminnot
säilyvät myöhemmiksi rajattuina. Käyttäjän kulloinenkin tehtävärajaus
määrää, saako toteutusta jatkaa. Suunnitelma ei valtuuta asennuksia tai ajoja.
Muut projektit pysyvät tarvittaessa luettavina vertailuina.
