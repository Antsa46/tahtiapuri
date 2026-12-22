# Dokumenttien lukureitti

[Projektin README](../README.md) esittelee Tähtiapurin ja sen yleisen vaiheen.
Suunnittelun valinnat ja avoimet asiat kokoaa
[päätöshakemisto](planning/decisions.md). Aihekohtaiset sopimukset ja
perustelut ovat alla nimetyissä omistavissa dokumenteissa.
Yhteiset työrajat ovat [AGENTS.md:ssä](../AGENTS.md).

Lue vain tehtävään liittyvät omistavat dokumentit. Kun tehtävä ylittää
vastuurajan, lue myös toisen osapuolen sopimus.

| Aihe | Omistava dokumentti |
| --- | --- |
| Julkisten tekstien yksityisyys ja paikallinen kehityskonteksti | [privacy/publication.md](privacy/publication.md) |
| Suunnittelun lähtökohdat, päätösten tila ja avoimet valinnat | [planning/decisions.md](planning/decisions.md) |
| Koko projektin vaiheet, työpaketit ja käyttötapausten jäljitettävyys | [planning/roadmap.md](planning/roadmap.md) |
| Verkoton illan katsaus ja koeympäristön valinta | [Työjärjestys](planning/roadmap.md#työpöytäversion-työjärjestys), [UC-01](product/observing-session-use-cases.md#uc-01-käynnistys-ja-illan-katsaus) ja [työpöytäkokeet](ai/testing-rules.md#työpöytä-ja-kertakäyttöinen-koeympäristö) |
| T09:n työjärjestys ja hyväksymisnäyttö | [Seitsemän päätöstä](planning/decisions.md#seitsemän-päätöstä-käyttöversiosta), [jatko](planning/t09-simplification.md#paluu-t09n-verkottomaan-näyttöön), [F-paketin tulos](planning/t09-evidence.md#mallin-käyttäjäpolku-palautusmuutoksen-jälkeen), [CPU-osanäyttö](planning/t09-evidence.md#mallin-verkkokokeen-rajat), [CUDA-selvitys](architecture/model-execution-profiles.md#cuda-ajon-lpac-selvitys) ja [näytön rajat](planning/t09-evidence.md) |
| Kehityksen GPT-mallit, issuekohtaiset tokenit ja projektin kertymä | [ai/development-models.md](ai/development-models.md) |
| Aiemman ratkaisun ja testien etsintä, näytön rajat ja uudelleenkäyttö | [Etsijän tehtävä ja esimerkki](ai/prior-evidence.md) |
| Käyttäjä, paikallisen mallin oppimistavoite, illan katsaus, rajaus ja työmäärän reunaehdot | [product/project-definition.md](product/project-definition.md) |
| Nykyhetken kartta, katsaus, keskustelun karttaohjaus, sääasetukset ja poikkeukset | [product/observing-session-use-cases.md](product/observing-session-use-cases.md) |
| Valittu kansiorakenne A, moduulit, kerrokset ja prosessien kulkureitit | [architecture/base-architecture.md](architecture/base-architecture.md) |
| Osien oikeudet, malliprosessin ajotapa ja eristyksen vaiheistus sekä Windows-/kontti-/VM-vertailu | [architecture/security-and-permissions-plan.md](architecture/security-and-permissions-plan.md) |
| Säähaun yhteys, aloitusviestit ja reitin puuttuminen | [Yhteysvalinta](architecture/security-and-permissions-plan.md#säähaun-yhteys-käyttöversiossa), [viestikoe](planning/t09-evidence.md#suojatut-aloitusviestit) ja [Windows-koe](planning/t09-evidence.md#puuttuva-windows-reitti) |
| Backendin ja MCP:n eristyksen vaiheistus sekä ensimmäisen Node-stdio-kokeen rajaus | [architecture/backend-mcp-isolation.md](architecture/backend-mcp-isolation.md) |
| Pitkäikäinen natiivibackend, suojattu journal, Global Job ja kaatumispalautus | [architecture/native-backend-runtime.md](architecture/native-backend-runtime.md) |
| Natiivibackendin kokeet: taivas, kaatumispalautus, vartioitu siirto sekä Electronin CPU-malliyhteisajo | [experiments/native-backend-runtime.md](experiments/native-backend-runtime.md) |
| Virallisen Noden stdio-, tiedosto- ja sulkukoe ilman mallia: 15 tapauksen matriisi | [experiments/node-stdio-probe.md](experiments/node-stdio-probe.md) |
| Nykyisen backendin synteettinen LPAC-koe, suuret taivasviestit ja pysyvä datajuuri | [experiments/backend-isolation-probe.md](experiments/backend-isolation-probe.md) |
| Saman backend-datan uudelleenkäynnistys sekä täsmälliset EOF-/UTF-8-virheet | [experiments/backend-lifecycle-probe.md](experiments/backend-lifecycle-probe.md) |
| Backendin kesken työn katkaisu, virheelliset natiiviotsakkeet ja vastaanoton tauko | [experiments/backend-adverse-probe.md](experiments/backend-adverse-probe.md) |
| MCP:n autentikoidut streamit, sisäänottorajat, lähtörajat ja sulku | [experiments/mcp-stream-composition.md](experiments/mcp-stream-composition.md) |
| MCP-työntekijän kaksikanavainen viestimuoto, puskurit, sulku ja natiivipaketin rakentaminen | [architecture/mcp-native-transport.md](architecture/mcp-native-transport.md) |
| Liittyneen MCP-sessionin natiivi vapautus, pysyvä intent, poistoprefix ja profiilin näyttöraja | [architecture/mcp-clean-release.md](architecture/mcp-clean-release.md) |
| Natiiviapurien säiekäynnistys, saman omistajan tiedostovalmistelu, valtuusportti sekä Node-koesarjan omistus ja loppuraportti | [architecture/native-launch-supervisor.md](architecture/native-launch-supervisor.md) |
| Natiivin CPU-sovittimen toteutus, rakentaminen, viestirajat ja sulkuportti | [architecture/native-model-runtime.md](architecture/native-model-runtime.md) |
| Natiivin CPU-runtimen rajattu viestiyhteys ilman mallia | [experiments/native-transport-probe.md](experiments/native-transport-probe.md) |
| Oikea 4B-malli natiivissa CPU-työntekijässä: alkuperä, lukot ja elinkaari | [experiments/native-cpu-model-probe.md](experiments/native-cpu-model-probe.md) |
| Käyttöversion eristetyt CPU- ja CUDA-ajot sekä kehitysvertailut | [Mallien ajotavat](architecture/model-execution-profiles.md) ja [CUDA-ajon LPAC-selvitys](architecture/model-execution-profiles.md#cuda-ajon-lpac-selvitys) |
| Eristyksen tarkistukset kehityksessä, asennuksessa, päivityksissä ja käytön aikana | [Kolme tarkistusvaihetta](ai/testing-rules.md#eristyksen-kolme-tarkistusvaihetta) ja [ajurimuutoksen arviointi](architecture/model-execution-profiles.md#ajurimuutoksen-arviointi) |
| Natiivin AppContainer/LPAC-kokeen rajaus, toistaminen, verkkodiagnostiikka ja vain lukeva WFP-tilaus | [experiments/windows-isolation-probe.md](experiments/windows-isolation-probe.md) |
| LPAC:n lapsenluonnin ja Winsock-alustuksen erotettu diagnoosi | [experiments/lpac-startup-probe.md](experiments/lpac-startup-probe.md) |
| ETW-keruu, AC:n pakettipudotukset, LPAC:n socket-käyttöestot ja natiivikokeen hyväksyntänäyttö | [experiments/etw-network-probe.md](experiments/etw-network-probe.md) |
| Electronin Node-tilan eristyskäynnistyksen synteettinen yhteensopivuuskoe | [experiments/electron-isolation-probe.md](experiments/electron-isolation-probe.md) |
| SDK:n CPU-alustus, riippuvuuksien kopiointi ja instrumentoidun binäärilapsen eristyskoe | [experiments/sdk-isolation-probe.md](experiments/sdk-isolation-probe.md) |
| Putkidiagnoosi, mitattu korjattu Node-/SDK-vertailu ja näyttörajat | [experiments/runtime-comparison.md](experiments/runtime-comparison.md) |
| Oikean 4B-painon CPU-lataus, koetiedoston lukitus ja malliprosessin elinkaari | [experiments/model-isolation-probe.md](experiments/model-isolation-probe.md) |
| Pieni CPU-keskustelukonteksti, vastaus, peruutus ja omistajan sulku | [experiments/inference-isolation-probe.md](experiments/inference-isolation-probe.md) |
| Electronin GUI-mainin ja Chromium-lasten eristysyhteensopivuus | [experiments/desktop-isolation-probe.md](experiments/desktop-isolation-probe.md) |
| Havaintopaikkojen asetukset, viimeksi käytetty paikka, observing-IPC ja siirron esivalmistelu | [architecture/observing-places.md](architecture/observing-places.md) |
| Käyttäjätiedot, keskusteluhistoria ja mallin konteksti, poisto, välimuistit ja vienti/palautus | [architecture/data-lifecycle-plan.md](architecture/data-lifecycle-plan.md) |
| Tähtilaskenta, UTC/paikallisaika, koordinaatit, magnitudit ja paikallinen katalogi | [architecture/sky-calculation.md](architecture/sky-calculation.md) |
| Paikallisen tähtikartan projektio, tähtikuviot, kohdevalinta, jatkokysymys, aika ja paikka sekä kartan IPC | [architecture/sky-map.md](architecture/sky-map.md) |
| AI:n sijoittelu, ohjelmakoodin työnkulku, agenttiroolit ja delegointi | [architecture/assistant-orchestration-plan.md](architecture/assistant-orchestration-plan.md) |
| Käyttöliittymätekniikka, sääpalveluvertailu ja riippuvuuskartta | [architecture/technology-and-ui-plan.md](architecture/technology-and-ui-plan.md) |
| Kevyt backend, ensimmäisen rungon vaiheistus ja rakennuksen tarkistukset | [architecture/initial-skeleton-plan.md](architecture/initial-skeleton-plan.md) |
| Mallirajapinta, asetusten mallinvaihto ja mallikansio, vertailukokoelma, moottorin turvatiedot, lisenssit ja Codexin stdio-MCP-yhteys | [architecture/local-model-plan.md](architecture/local-model-plan.md) |
| Asennus, rakentaminen ja paikalliset testikomennot Windowsissa | [development/local-development.md](development/local-development.md) |
| Rajatun stdio-MCP-kehitysyhteyden käyttö ja Codex-isännän erillinen käyttöönotto | [development/mcp.md](development/mcp.md) |
| Käyttöön otetut riippuvuudet ja lisenssikoonti | [legal/dependencies.md](legal/dependencies.md) |
| Työnjohtaja, toteuttaja ja riippumaton tarkastaja | [Roolit ja katselmus](../AGENTS.md#kehitystyön-roolit-ja-katselmus) |
| Automaattinen suunnan tarkistus, raporttien vertailu ja siivous | [Suunnan tarkistus](../AGENTS.md#suunnan-tarkistus-ja-raportointi) ja [siivousraja](../AGENTS.md#siivous-katselmuksessa) |
| Tehtävän aloitus, suunnan tarkistus ja valmistuminen työskentelyskillin luonnoksessa | [ai/skills/task-start-finish/SKILL.md](ai/skills/task-start-finish/SKILL.md) |
| Yhteinen kehitystapa, GitHub-tehtävien ja ohjeiden työnjako, kymmenen aloituskohtaa ja rakennemallin nimitys | [ai/project-start-checklist.md](ai/project-start-checklist.md) |
| Ensimmäisen 4B/8B-kokeen lukitut versiot, syötteet, ajotapa ja tulosmuoto | [experiments/model-pilot.md](experiments/model-pilot.md) |
| 4B/8B-laatuvertailun menetelmä, mittarien rajat ja tulkinta | [experiments/model-comparison.md](experiments/model-comparison.md) |
| Toteutuneen 4B-moottorikokeen kokoonpano, tulokset ja avoimet toimitusehdot | [experiments/model-runtime-probe.md](experiments/model-runtime-probe.md) |
| Paikalliset testit, keskitetty E2E, hyväksymisehdot, aiemman näytön käyttö ja testiapurit | [Testausohje](ai/testing-rules.md), [testin tai apurin tarve](ai/testing-rules.md#testin-tai-apurin-tarve) ja [kokeen rajaus ja raportointi](ai/testing-rules.md#tarkistusten-raportointi) |

product/-kansio kuvaa käyttäjätarpeen ja tavoitellun tuloksen.
architecture/-kansio kuvaa miten sovellus rakennetaan. ai/-kansio ohjaa
kehitystyötä ja sen tarkistamista. Uusi aihe saa oman kansion, kun sille
syntyy todellinen dokumentointitarve. Erillisiä modules/-, decisions/- tai
muita tyhjiä dokumenttipuita ei perusteta varmuuden vuoksi.

Jokaisella sopimuksella on yksi omistaja. Muissa tiedostoissa käytetään
linkkejä; nykytilaa tai työjonoa ei kopioida jokaiseen suunnitelmaan.
