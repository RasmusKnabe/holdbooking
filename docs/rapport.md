# Holdbooking – databaserapport

**Databaser 2 · EK Webudvikling, 2. semester · december 2026**
Rasmus Lindberg Knabe

Repository: *(link indsættes)*

---

<!--
SKRIVEVEJLEDNING (fjernes inden aflevering)
- Stikord i punktform → skrives om til brødtekst, når afsnittet står på dagsplanen.
- Mål: ca. 10 sider i alt. Sidetal i parentes ved hver overskrift er et cirka-budget.
- Figurer: læg billedet i img/ og skriv ![Figur N: tekst](img/fil.png) + en kursiv figurtekst.
- Eksport: VS Code → højreklik → "Markdown PDF: Export (pdf)".
-->

## Indholdsfortegnelse

*(Genereres til sidst med "Markdown All in One: Create Table of Contents")*

---

## 1. Indledning *(½ side · skrives 7/12)*

- Projektet: holdbooking. Admin opretter hold (web), medlemmer booker og afmelder (mobil)
- Arkitektur kort: Next.js + React Native → NestJS REST API → PostgreSQL
- Rapportens formål og opbygning

## 2. Valg af database *(½–1 side · skrives 28/11)*

- Hvorfor relationel database (PostgreSQL) til booking:
  - Data er stærkt struktureret og har faste relationer
  - Integritet er kritisk: ingen overbooking og ingen dobbeltbooking → constraints og transaktioner (ACID)
- Hvorfor PostgreSQL frem for MySQL eller andre:
  - `timestamptz`: gemmer tidspunkter i UTC og konverterer selv. MySQL's `TIMESTAMP` har år 2038-grænsen, og `DATETIME` har ingen tidszone
  - CHECK-constraints (`capacity > 0`) har altid virket i Postgres. MySQL ignorerede dem indtil version 8.0.16
  - Ægte enum-typer, rige index-typer og transaktionel DDL (skemaændringer kan rulles tilbage)
  - Open source under PostgreSQL-licensen (ingen ejer som Oracle bag MySQL)
  - Det er databasen, vi har brugt i undervisningen, og den er standard i NestJS/TypeORM-eksemplerne
- Hvorfor ikke en dokument- eller grafdatabase som primær database: kort henvisning til afsnit 9–11

## 3. Datamodel *(1–1½ side · skrives 29/11)*

![Figur 1: ER-diagram for holdbooking](img/erd.png)

*Figur 1: ER-diagram for holdbooking. Booking er en join-entitet mellem User og Workshop. Kombinationen (user_id, workshop_id) er unik, så et medlem ikke kan booke det samme hold to gange, og workshops.starts_at er indekseret for at gøre datofiltrering hurtig.*

**Entiteter**
- User: email unik, password gemmes kun som bcrypt-hash, rolle er enum (admin/member)
- Workshop: en workshop eller et kursus med tidspunkt, varighed og kapacitet
- Booking: kobler en user og en workshop sammen og har sin egen `created_at`

**Relationer**
- User 1–n Booking og Workshop 1–n Booking giver tilsammen User n–m Workshop
- Hvorfor Booking er en rigtig entitet og ikke en ren join-tabel: den har egne data og egne endpoints (book og afmeld)

**Constraints, og hvorfor de ligger i databasen**
- NOT NULL på fremmednøglerne, så en booking aldrig kan mangle en ejer eller et hold
- UNIQUE på email og på (user_id, workshop_id). Databasen er sidste forsvar, også hvis backenden har en fejl.
- CHECK: `capacity > 0` og `duration_min > 0`. Samme regel ligger også i DTO'en (`@Min(1)`), så brugeren får en pæn 400-fejl, og databasen er sidste sikkerhedsnet (defense in depth)
- Navngivne constraints og indexes (`uq_bookings_user_workshop`, `chk_workshops_capacity_positive` …) i stedet for TypeORMs autogenererede hash-navne, så fejlbeskeder og `\d` er til at læse
- ON DELETE CASCADE: sletter man et hold, forsvinder dets bookinger. Tre muligheder blev overvejet:
  - CASCADE (valgt): simpelt, ingen forældreløse bookinger. Ulempe: historikken forsvinder, og medlemmerne får ikke besked
  - RESTRICT: databasen nægter at slette et hold med bookinger. Sikkert, men admin skal afmelde alle manuelt først
  - Status "aflyst" (`cancelled_at`): holdet slettes aldrig. Det, man ville gøre i produktion, men det kræver ekstra logik overalt
- Index på `bookings.workshop_id`: Postgres laver ikke automatisk index på fremmednøgler, og den kolonne bruges ved hver optælling af bookinger

**Normalisering**
- Ledige pladser gemmes ikke. De beregnes som capacity − COUNT(booking), fordi et gemt tal kan blive forkert, så der ikke er redundant data.
- Tabellerne er på 3NF: hvert felt afhænger kun af sin egen primærnøgle.
- Category er et simpelt felt og ikke en tabel. Det er en bevidst forenkling, og en tabel ville være en naturlig udvidelse.

**Datatyper**
- `timestamptz` i stedet for `timestamp` eller Unix-timestamp (int): gemmes som UTC, kan sammenlignes og filtreres direkte i SQL, og datoen kan læses i databasen
- Rolle som enum på users i stedet for en roller-tabel: en bruger har præcis én rolle, og der er kun to. En tabel ville være nødvendig ved flere roller pr. bruger

## 4. Seed-data *(¼ side · skrives 28/11)*

- Seed-script: `npm run seed` (`backend/src/seed/seed.ts`). Starter Nest uden HTTP-server (`createApplicationContext`), så det bruger samme config og entities som API'et
- Idempotent: `TRUNCATE … RESTART IDENTITY CASCADE` først, så det kan køres igen og igen med samme udgangspunkt
- 25 brugere (1 admin + 24 medlemmer), 25 workshops, ca. 75 bookinger
- Medlemmernes navne genereres med Faker (dansk locale). Workshop-data er genereret med AI og gennemgået manuelt
- Datoer er relative til "nu", så holdene altid ligger i fremtiden, uanset hvornår der seedes
- Bevidste testtilfælde: ét fuldt hold, ét hold med én ledig plads (race condition-test), ét hold i fortiden
- Testbrugere bruger det reserverede domæne `.test` (RFC 2606), så der aldrig kan sendes mails til rigtige personer
- Én fælles adgangskode, hashet én gang (bcrypt er langsom med vilje)
- Ekstra datasæt med ~10.000 hold til index-test (se afsnit 7)

## 5. Integration med backend *(½ side)*

- TypeORM: entities, repositories og relationer
- DTO'er og validering (`class-validator` + `ValidationPipe`)
- Parametriserede queries (se afsnit 8)

## 6. Transaktioner og samtidighed *(1 side · skrives 1/12)*

- Problemet: race condition af typen check-then-act. To medlemmer booker den sidste plads samtidig. *(tidslinje-figur)*
- En transaktion alene løser det ikke under READ COMMITTED
- Løsning: pessimistisk lås (`SELECT … FOR UPDATE`) på holdet, tæl, tjek kapacitet, opret, commit
- Alternativer: optimistisk lås (versionsfelt), SERIALIZABLE med retry
- Bevis 1: to psql-sessioner, hvor `SELECT … FOR UPDATE` i session B venter, til session A committer

![Figur 2: Låsen i to psql-sessioner](img/lock-demo.png)

*Figur 2: Session A (til venstre) har låst hold 2 med `SELECT … FOR UPDATE`. Session B (til højre) forsøger det samme og venter, indtil A kører `COMMIT`.*

- Bevis 2: script, der sender to samtidige bookinger af den sidste plads mod API'et. Præcis én får 201 og én 409
  - Resultat (30/11): med lås giver hver kørsel én 201 og én 409. **Uden lås (lock-linjen udkommenteret) fik begge 201**, så holdet med 1 plads fik 2 bookinger. Det er race conditionen demonstreret i praksis
  - Vinderen er næsten altid den request, der startes først: låsen garanterer ikke *hvem* der vinder, kun at der aldrig bliver to vindere
- MVCC: en almindelig `SELECT` (uden `FOR UPDATE`) venter ikke på låsen. Læsere blokerer ikke, så holdlisten kan vises, mens nogen booker
- Row-level lock: `FOR UPDATE` på hold 3 venter ikke, mens hold 2 er låst. Bookinger på forskellige hold blokerer ikke hinanden
- Hvorfor dobbeltbooking-tjekket (samme bruger, samme hold) også er sikkert: låsen på holdet tvinger også to requests fra samme bruger i kø. UNIQUE-constraintet er sidste sikkerhedsnet
- TypeORM: `dataSource.transaction(async (manager) => …)` giver BEGIN/COMMIT, og en kastet exception giver automatisk ROLLBACK. Alt skal gå via `manager`, ellers kører det uden for transaktionen

## 7. Indexes og query-optimering *(¾ side · skrives 2/12)*

- Index på `workshops.starts_at` til filteret `?from=&to=`
- `EXPLAIN ANALYZE` før og efter med **100.000 hold** (indsat med `INSERT … SELECT … FROM generate_series(1, 100000)`, efterfulgt af `ANALYZE`)

![Figur 3: Query-plan uden index](img/explain-uden-index.png)

*Figur 3: Uden index. Postgres læser hele tabellen (Parallel Seq Scan med to workers, hver fjerner ~49.500 rækker) og sorterer bagefter. Execution Time: 80 ms.*

![Figur 4: Query-plan med index](img/explain-med-index.png)

*Figur 4: Med index på `starts_at`. Index Scan henter kun de 20 relevante rækker, allerede sorteret, så Sort-trinnet forsvinder. Execution Time: 0,2 ms.*

  - Query: samme som `GET /workshops?from=&to=`: `WHERE starts_at BETWEEN … ORDER BY starts_at LIMIT 20`
  - Uden index: Parallel Seq Scan (2 workers, `loops=2`, så `Rows Removed` skal ganges med 2) + Sort, ~99.900 rækker læst forgæves (`Rows Removed by Filter`), **~80 ms** (første kørsel, kold cache; gentagne kørsler ~5–10 ms)
  - Med index: Index Scan, intet Sort-trin, **~0,2 ms**
  - Sort forsvinder, fordi et B-tree-index allerede er sorteret: indexet hjælper både `WHERE` og `ORDER BY`, og Postgres kan stoppe efter 20 rækker (`LIMIT`)
  - 10.000 rækker gav kun ~1 ms mod ~0,5 ms. Effekten af et index vokser med tabellens størrelse
- Med kun 25 rækker vælger planneren Seq Scan, selv om indexet findes: hele tabellen ligger på én side. Et index er et tilbud til query-planneren, ikke en ordre
- `ANALYZE` opdaterer plannerens statistik. Uden den tror planneren, at tabellen stadig er lille
- Selektivitet: et bredt filter (`starts_at >= now() - 1 dag`, rammer næsten alle rækker) giver Seq Scan trods index, fordi det er billigere at læse hele tabellen i ét stræk
- Den unikke index på (user_id, workshop_id) dækker også opslag på user_id (`GET /me/bookings`)
- Ulempe ved indexes: langsommere skrivning og mere plads

## 8. Sikkerhed *(1 side · skrives 3/12)*

- Hashing: bcrypt med salt, aldrig klartekst
- SQL injection: TypeORM bruger parametriserede queries *(eksempel på sårbar vs. sikker kode)*
- DB-roller: admin-konto (ejer af skemaet) og app-konto med minimale rettigheder (`GRANT SELECT, INSERT, UPDATE, DELETE`)
  - Script: `database/roles.sql`. Køres som admin, efter at tabellerne findes (`ALL TABLES` dækker kun eksisterende tabeller)
  - Admin = `holdbooking` (fra docker-compose, ejer tabellerne). Bruges kun til skemaændringer og seed, aldrig af appen
  - App = `holdbooking_app`: `CONNECT` på databasen, `USAGE` på skemaet, `SELECT/INSERT/UPDATE/DELETE` på tabeller, `USAGE/SELECT` på sekvenser (ellers fejler INSERT, fordi id hentes med `nextval`)
  - Bevidst udeladt: `TRUNCATE`, `DROP`, `ALTER`, `CREATE`. Least privilege: en angriber, der overtager appen (fx via SQL injection), kan højst det, appen selv kan
  - Adgangskoden står ikke i scriptet (det ligger i git). Den gives som psql-variabel (`-v app_password=…` → `PASSWORD :'app_password'`) og hentes fra `.env`. Genereret med `openssl rand -hex 24`
- Konsekvens for TypeORM: `synchronize` laver `CREATE/ALTER TABLE` ved opstart, hvilket app-kontoen ikke må → styres nu af `DB_SYNCHRONIZE` i `.env` (`=== 'true'`, fordi `.env`-værdier er strenge og `Boolean('false')` er `true`). Fail-safe: mangler variablen, ændres skemaet ikke
- Seed bruger `TRUNCATE` → skal køres som admin: `DB_USER=holdbooking DB_PASSWORD=… npm run seed`. Kørt som app-kontoen: `permission denied for table bookings` (fejlkode 42501, insufficient_privilege). Endnu et bevis
- Bevis (psql som `holdbooking_app`): `SELECT` virker, `DROP TABLE`, `TRUNCATE` og `CREATE TABLE` afvises (Figur 5a–d). Backenden kører normalt som app-kontoen (login, hent, book, aflys testet i Postman)
- Note: psql inde i containeren spørger ikke om adgangskode (Postgres-imaget stoler på lokale forbindelser). Testen viser rettigheder, ikke login. Login med adgangskode er vist ved, at backenden forbinder udefra på port 5434
- Begrænsning: admin-kontoen er her også superuser (sådan opretter Postgres-imaget `POSTGRES_USER`). I prod bør skemaejeren være en almindelig rolle, og superuser kun bruges til drift

![Figur 5a: SELECT som app-kontoen](img/roller-select.png)
![Figur 5b: DROP TABLE som app-kontoen](img/roller-drop-table.png)
![Figur 5c: TRUNCATE som app-kontoen](img/roller-truncate.png)
![Figur 5d: CREATE TABLE som app-kontoen](img/roller-create-table.png)

*Figur 5: App-kontoen `holdbooking_app` i psql. (a) Læsning er tilladt. (b) `DROP TABLE` afvises, fordi kun ejeren må slette tabeller. (c) `TRUNCATE` afvises, fordi rettigheden ikke er givet. (d) Kontoen må ikke oprette nye tabeller i skemaet `public`.*

## 9. Alternativt design: dokumentdatabase (MongoDB) *(1 side · skrives 4/12)*

Fuldt design med dokumenter, queries og indexes: `database/mongodb-design.md`

- To collections: `users` og `workshops`. Bookinger **embeddes** som array i hold-dokumentet (`{ userId, createdAt }`)
- Hvorfor embed:
  - Arrayet har en øvre grænse (`capacity`, maks ~20) → vokser aldrig ukontrolleret (tommelfingerregel fra Lecture 4)
  - Hold og bookinger læses ofte sammen
  - **Vigtigst:** ændringer af ét dokument er atomare i MongoDB → kapacitetstjek + indsættelse i én betinget `updateOne` (filter: ikke startet, `$ne` på `bookings.userId`, `$expr` med `$size < capacity`, derefter `$push`). Ingen transaktion og ingen lås, hvor Postgres skal bruge `SELECT … FOR UPDATE`
- Hvorfor users ikke embeddes: en bruger har bookinger på mange hold → navn og email ville blive kopieret mange steder
- `userId` er en reference uden fremmednøgle. MongoDB tjekker ikke, at brugeren findes, og sletning af en bruger fjerner ikke dennes bookinger (ingen `ON DELETE CASCADE`) → skal håndteres i applikationen
- Ulemper:
  - "Mine bookinger" er mere besværlig: bookingerne ligger spredt i hvert hold i stedet for i én tabel. Hurtig med et multikey index på `bookings.userId`
  - Den betingede booking svarer kun "matchede 0 dokumenter". Den siger ikke *hvorfor* (fyldt, allerede booket eller startet). Postgres-versionen giver tre forskellige fejl
  - Dobbeltbooking kan ikke forhindres med et unique index, fordi unikhed i Mongo gælder på tværs af dokumenter, ikke inden for ét array → klares med `$ne` i queryen (i Postgres: `UNIQUE (user_id, workshop_id)`)
  - Intet skema → en tastefejl i et feltnavn (`iserID`) giver ingen fejl, bare et tomt resultat
  - Embeddede bookinger har intet eget id → `DELETE /bookings/:id` bliver naturligt til `DELETE /workshops/:id/bookings` (fjern *min* booking)
- 4 queries, én pr. endpoint: hold i datointerval med pagination (`find` + `$gte/$lt` + projection + `sort/skip/limit`), book (betinget `updateOne` + `$push`), mine bookinger (`find` på `"bookings.userId"`), aflys (`updateOne` + `$pull`, med `userId` i betingelsen = IDOR-beskyttelse)
- Indexes: `startsAt`, `bookings.userId` (multikey) og `users.email` (unique). Leftmost prefix-reglen: et sammensat index med `title` forrest kunne ikke bruges af "mine bookinger"

## 10. Alternativt design: grafdatabase (Neo4j) *(1 side · skrives 5/12)*

Fuldt design med eksempeldata, constraints og queries: `database/neo4j-design.md`

- Model: `(:User)-[:BOOKED {createdAt}]->(:Workshop)-[:IN_CATEGORY]->(:Category)`
- Booking = **relation**, ikke node: join-tabellen fra Postgres bliver til en kant. `userId`/`workshopId` forsvinder, fordi de *er* relationens to ender. Ulempe: en relation kan ikke selv have relationer (fx en betaling) → så skulle booking være en node
- Kategori = **node**, ikke property → bliver en "vej" i grafen, som anbefalinger kan gå ad (Query 6)
- Egen vurdering: Neo4j's styrke er relationer over mange led, hvor SQL kræver mange joins. En simpel booking-app udnytter den kun lidt. **Undtagelsen er anbefalinger**
- Constraints: unique på `User.id`, `User.email`, `Workshop.id`, `Category.name`. Index på `Workshop.startsAt`. Ingen `CHECK` og ingen "højst én relation mellem to noder" → håndhæves i queries
- Booking-query: `SET w._lock` giver en skrivelås på holdet (svarer til `SELECT … FOR UPDATE`). Uden den kan to transaktioner begge tælle 9/10. Kapacitet via `COUNT { (w)<-[:BOOKED]-() } < w.capacity`, dobbeltbooking via `NOT (u)-[:BOOKED]->(w)`
- Anbefalingsquery ("deltagere på dine hold tog også …"): én sti i Cypher vs. `bookings` joinet med sig selv 3 gange i SQL. Begge versioner i design-filen → god til eksamen
- Parametre (`$userId`) beskytter mod Cypher injection, ligesom parametriserede SQL-queries
- Neo4j's interne `elementId` kan genbruges efter sletning → behold eget `id` (gør også migrering nem)

## 11. Sammenligning *(¾ side · skrives 6/12)*

| | PostgreSQL | MongoDB | Neo4j |
|---|---|---|---|
| Dataintegritet | Stærkest: FK, `UNIQUE (user_id, workshop_id)`, `CHECK (capacity > 0)`, `NOT NULL`, fast skema, `ON DELETE CASCADE` | Ingen FK, ingen CHECK, intet skema (kan tilføjes med `$jsonSchema`-validering) | Unique constraints og (Enterprise) existence constraints. Relationer kan ikke pege på noget, der ikke findes, men ingen CHECK, og "højst én booking" skal klares i query |
| Normalisering | Normaliseret (3NF): hver oplysning ét sted | Bevidst denormaliseret: bookinger embeddet i hold | Ikke relevant på samme måde: relationer er data. Kategori som node fjerner gentagne kategori-strenge |
| Transaktioner | ACID, `SELECT … FOR UPDATE`, isolationsniveauer | Ét dokument er atomart → booking uden transaktion. Multi-dokument-transaktioner findes, men kræver replica set | ACID-transaktioner. Ingen læselås → skrivelås skal tages bevidst (`SET w._lock`) |
| Komplekse queries | Stærk til aggregering og rapporter. Mange led → mange joins | Simpelt for hold + bookinger. "Mine bookinger" kræver søgning i arrays | Stærkest til stier og anbefalinger. Svagere til tabelagtige rapporter |
| Sikkerhed | Roller og `GRANT` helt ned på tabel/kolonne (vist med app-kontoen). Parametriserede queries mod SQL injection | NoSQL injection (fx `{ $ne: null }` som input), roller pr. database/collection | Cypher injection → parametre. Rollebaseret adgang (finkornet kun i Enterprise) |
| Passer til holdbooking | **Valgt:** kapacitet og dobbeltbooking håndhæves af databasen | Godt til at læse hold med deltagere i ét opslag | Godt som supplement til anbefalinger (polyglot persistence) |

- Konklusion til afsnittet: Postgres valgt, fordi bookingreglerne kræver integritet og sikre transaktioner. Neo4j ville være det naturlige supplement, hvis appen fik anbefalinger

## 12. Migreringsproces *(½ side · skrives 6/12)*

- Generelt: ETL (extract → transform → load). Postgres forbliver kilden ("sandheden"), og migreringen kan køres igen (idempotent: ryd eller brug `MERGE`/upsert)
- Rækkefølge: brugere først, så hold, så bookinger, fordi bookinger peger på de to andre
- **PostgreSQL → MongoDB:**
  1. `users` → `users`-collection, én til én (snake_case → camelCase, `password_hash` følger med)
  2. Hver række i `workshops` → ét dokument. Bookingerne hentes med `JOIN` (eller `json_agg` i Postgres) og lægges i arrayet `bookings`
  3. Id'er: Postgres-id'er → nye `ObjectId`'er. Kræver en tabel over gammelt id → nyt id, så `userId` i bookingerne kan oversættes. Alternativ: behold talværdierne som `_id`
  4. Opret indexes (`startsAt`, `bookings.userId`, unik `email`) *før* data indsættes, så dubletter afvises
- **PostgreSQL → Neo4j:**
  1. Opret constraints først (unique `id`, `email`, `Category.name`)
  2. `users` → `(:User)`-noder og `workshops` → `(:Workshop)`-noder. Behold Postgres-id'et som `id` → ingen oversættelsestabel nødvendig
  3. `DISTINCT category` → `(:Category)`-noder, derefter `[:IN_CATEGORY]` fra hvert hold (hold med `NULL` får ingen)
  4. Hver række i `bookings` → `MATCH` bruger og hold på `id`, `CREATE` en `[:BOOKED {createdAt}]`
  5. Værktøj: script med `pg`- og `neo4j-driver` (som i `Databases2/Data Migration`), eller CSV-eksport + `LOAD CSV`
- Validering bagefter: sammenlign antal (25 brugere, 25 hold, 77 bookinger) og stikprøver
- Udfordringer: id'er, datoer (`timestamptz` → `ISODate`/`datetime`), `NULL`-felter, og regler, der før lå i databasen (FK, CHECK, UNIQUE), skal nu ligge i applikationen eller i queries

## 13. Miljøer *(½ side · skrives 7/12)*

- Dev: docker-compose med Postgres (port 5434), `.env`, `synchronize` kun i dev
- Prod: ikke et krav til DB-afleveringen. Beskriv kort, hvordan prod er tænkt (VPS, Docker Compose, ingen `synchronize`, migrations), og at det kommer med Fullstack/DevEnv

## 14. Brug af AI *(¼ side · skrives 8/12)*

- Hvilke værktøjer, og til hvad (fx seed-data, ERD-kode, review)
- Hvad jeg selv har skrevet og kontrolleret

## 15. Konklusion *(¼ side · skrives 7/12)*

- 

## Litteratur

- 
