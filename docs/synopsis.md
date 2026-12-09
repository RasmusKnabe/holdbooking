# Holdbooking – synopsis

**Databaser 2 · EK Webudvikling, 2. semester · december 2026**

Rasmus Lindberg Knabe · Repository: https://github.com/RasmusKnabe/holdbooking

## 1. Indledning

Holdbooking er en app, der simulerer tilmelding til hold på fx en aftenskole.

Arkitekturen består af et NestJS REST API med TypeORM og PostgreSQL som backend, en Next.js-webapp til administratorer og en Expo/React Native-app, hvor medlemmer booker hold.

Denne synopsis har fokus på databasedelen: Valg og design af database, transaktioner, indexes, sikkerhed og alternative designs i MongoDB og Neo4j med en migreringsproces.


## 2. Valg af database

Data i holdbooking er stærkt struktureret og har faste relationer mellem brugere, hold og bookinger. Den vigtigste forretningsregel er, at et hold aldrig må blive overbooket, og at et medlem ikke kan booke det samme hold to gange. Det kræver constraints og ACID-transaktioner, og derfor er en relationel database det naturlige valg.

Både MySQL og PostgreSQL kunne bruges, da begge understøtter constraints, transaktioner med rækkelåse og roller. Jeg har valgt PostgreSQL, fordi timestamptz håndterer tidszoner bedre, fordi skemaændringer kan rulles tilbage i en transaktion, og fordi det er den database, vi har brugt med NestJS i Fullstack. Jeg har også overvejet at bygge en Neo4j-database ovenpå til anbefalinger ("deltagere på dette hold tog også …"). Det er kun beskrevet konceptuelt (afsnit 8.2) og ikke implementeret.


## 3. Datamodel

<img src="img/erd.png" width="75%">

*Figur 1: ER-diagram. Booking er en entitet mellem User og Workshop, så User og Workshop tilsammen har en n–m-relation.*

`Booking` er en selvstændig entitet og ikke bare en join-tabel, fordi den har egne data (`created_at`) og egne endpoints (book og afmeld). Reglerne ligger i databasen som sidste forsvar, også hvis backenden har en fejl:

- **UNIQUE** på `users.email` og på kombinationen `(user_id, workshop_id)` i `bookings`, så dobbeltbooking er umulig.
- **CHECK** på `capacity > 0` og `duration_min > 0`. Samme regel ligger i DTO'en (`@Min(1)`), så brugeren får en pæn 400-fejl, mens databasen er sikkerhedsnettet (defense in depth).
- **NOT NULL og ON DELETE CASCADE** på fremmednøglerne. CASCADE er valgt for enkelhedens skyld. I produktion ville jeg i stedet markere hold som aflyste, så historikken bevares.
- Navngivne constraints (`uq_bookings_user_workshop`, `chk_workshops_capacity_positive`), så fejlbeskeder kan læses.

Tabellerne er på 3NF. Ledige pladser gemmes ikke, men beregnes som `capacity − COUNT(bookings)`, så der ikke findes et redundant tal, der kan blive forkert. Rollen er en enum (`admin`/`member`), fordi en bruger i dette tilfælde kun har én rolle.


## 4. Seed-data og integration

Backenden bruger TypeORM med entities og repositories. Alt input valideres med DTO'er og `class-validator`, og alle queries er parametriserede. Seed-scriptet (`npm run seed`) starter Nest uden HTTP-server, så det bruger samme konfiguration og entities som API'et. Det er idempotent (`TRUNCATE … RESTART IDENTITY CASCADE`) og opretter 25 brugere, 25 hold og 77 bookinger. Datoer er relative til "nu", og der er bevidste testtilfælde: ét fuldt hold, ét med én ledig plads og ét i fortiden. Testbrugerne bruger det reserverede domæne `.test`.


## 5. Transaktioner og samtidighed

Booking er et klassisk *check-then-act*-problem: backenden tæller bookinger, tjekker kapaciteten og opretter så bookingen. Hvis to medlemmer booker den sidste plads samtidig, kan begge nå at tælle 9 af 10, før nogen af dem har skrevet. En transaktion alene løser det ikke under Postgres' standard-isolationsniveau READ COMMITTED.

Løsningen er en **pessimistisk lås**: i én transaktion låses holdets række med `SELECT … FOR UPDATE`, derefter tælles der, kapaciteten tjekkes, og bookingen oprettes. I TypeORM sker det med `dataSource.transaction(...)` og `lock: { mode: 'pessimistic_write' }`. Kastes der en exception, rulles alt tilbage. Alternativerne er optimistisk låsning med et versionsfelt eller SERIALIZABLE med retry. Jeg har valgt pessimistisk lås, fordi konflikter om sidste plads er netop det, der skal håndteres.

<img src="img/lock-demo.png" width="100%">

*Figur 2: Session A (venstre) har låst hold 2 med `SELECT … FOR UPDATE`. Session B (højre) venter, indtil A kører `COMMIT`.*

Jeg har bevist låsen på to måder. I psql (figur 2) venter session B på session A. Et bash-script sender to samtidige bookinger af den sidste plads mod API'et: **med lås** får den ene 201 og den anden 409 hver gang, **uden lås** fik begge 201, og holdet blev overbooket. Låsen er row-level, så bookinger på forskellige hold ikke blokerer hinanden, og takket være MVCC kan almindelige læsninger stadig vise holdlisten imens.


## 6. Indexes og query-optimering

Holdlisten filtreres og sorteres på dato (`WHERE starts_at BETWEEN … ORDER BY starts_at LIMIT 20`), så jeg har lagt et B-tree-index på `workshops.starts_at`. For at måle effekten indsatte jeg 100.000 hold med `generate_series` og kørte `ANALYZE` og derefter `EXPLAIN ANALYZE` før og efter.

<table><tr>
<td><img src="img/explain-uden-index.png"></td>
<td><img src="img/explain-med-index.png"></td>
</tr></table>

*Figur 3: Til venstre uden index: Parallel Seq Scan og Sort, ca. 80 ms. Til højre med index: Index Scan uden Sort, ca. 0,2 ms.*

Uden index læser Postgres hele tabellen og smider ca. 99.900 rækker væk (ca. 80 ms ved første kørsel og 5–10 ms med varm cache). Med index hentes kun de 20 relevante rækker på ca. 0,2 ms. Sort-trinnet forsvinder, fordi B-tree-indexet allerede er sorteret og hjælper både `WHERE`, `ORDER BY` og `LIMIT`. Med kun 25 rækker vælger planneren stadig Seq Scan, fordi hele tabellen ligger på én side. Et index er et tilbud til planneren, ikke en ordre. Desuden indekserede jeg `bookings.workshop_id`, fordi Postgres ikke selv laver index på fremmednøgler. Prisen for indexes er langsommere skrivning og mere plads.


## 7. Sikkerhed

**Passwords** gemmes kun som bcrypt-hash med salt og cost factor 10. **SQL injection** forhindres, fordi TypeORM sender værdier som parametre (`WHERE email = $1`) og aldrig sætter brugerinput ind i SQL-teksten.

**Databaseroller:** Admin-kontoen (`holdbooking`) ejer tabellerne og bruges kun til skemaændringer og seed. Appen forbinder som `holdbooking_app`, der oprettes med `database/roles.sql` og kun har `SELECT, INSERT, UPDATE, DELETE` på tabellerne og `USAGE` på sekvenserne (ellers fejler INSERT, fordi id'er hentes med `nextval`). `TRUNCATE`, `DROP`, `ALTER` og `CREATE` er bevidst udeladt (least privilege). En angriber, der overtager appen, kan altså ikke slette tabeller. Adgangskoden står ikke i scriptet, men gives som psql-variabel fra `.env`.

```
holdbooking=> SELECT count(*) FROM workshops;   →  25
holdbooking=> DROP TABLE bookings;              →  ERROR: must be owner of table bookings
holdbooking=> TRUNCATE bookings;                →  ERROR: permission denied for table bookings
holdbooking=> CREATE TABLE hack (id int);       →  ERROR: permission denied for schema public
```

Fordi app-kontoen ikke må ændre skemaet, styres TypeORMs `synchronize` nu af `DB_SYNCHRONIZE` i `.env`. Seed skal køres som admin, og kørt som app-kontoen fejler det med `permission denied` (42501). En begrænsning er, at admin-kontoen i dev også er superuser. Det bør den ikke være i produktion.


## 8. Alternative designs

De fulde designs med eksempeldata, queries og indexes ligger i `database/mongodb-design.md` og `database/neo4j-design.md`.

### 8.1 MongoDB (dokumentdatabase)

Designet har to collections, `users` og `workshops`. Bookinger **embeddes** som et array (`{ userId, createdAt }`) i hold-dokumentet. Arrayet har en øvre grænse (kapaciteten), og hold og bookinger læses ofte sammen. Den vigtigste fordel er, at ændringer af ét dokument er atomare, så kapacitetstjek og booking kan ske i én betinget opdatering uden transaktion eller lås:

```js
db.workshops.updateOne(
  { _id: workshopId, startsAt: { $gt: new Date() },
    "bookings.userId": { $ne: userId },
    $expr: { $lt: [ { $size: "$bookings" }, "$capacity" ] } },
  { $push: { bookings: { userId, createdAt: new Date() } } })
```

Ulemperne er, at `userId` er en reference uden fremmednøgle, at "mine bookinger" kræver søgning i alle holds arrays (et multikey index på `bookings.userId` gør det hurtigt), og at et unique index ikke kan forhindre dubletter inden for ét array. Det klares af `$ne` i queryen. Svaret fortæller desuden kun, at intet blev opdateret, ikke om holdet var fyldt, startet eller allerede booket.

### 8.2 Neo4j (grafdatabase)

Modellen er `(:User)-[:BOOKED {createdAt}]->(:Workshop)-[:IN_CATEGORY]->(:Category)`. Join-tabellen bliver til en **relation**, så `user_id` og `workshop_id` forsvinder, fordi de *er* relationens to ender. Kategori er gjort til en node, så den kan bruges som "vej" i anbefalinger. Neo4j låser ikke noder ved læsning, så booking-queryen skriver først til holdet (`SET w._lock`) for at tage en skrivelås, ligesom `SELECT … FOR UPDATE`.

Neo4j's styrke er relationer over mange led, og det udnytter en simpel booking-app kun lidt. Undtagelsen er anbefalinger:

```cypher
MATCH (me:User {id: $userId})-[:BOOKED]->(:Workshop)<-[:BOOKED]-(other)-[:BOOKED]->(rec:Workshop)
WHERE other <> me AND NOT (me)-[:BOOKED]->(rec)
RETURN rec.title, count(DISTINCT other) AS score ORDER BY score DESC LIMIT 5
```

Den samme query kræver i SQL, at `bookings` joines med sig selv tre gange (se design-filen).


## 9. Sammenligning

| | PostgreSQL | MongoDB | Neo4j |
|---|---|---|---|
| Integritet | FK, UNIQUE, CHECK, fast skema | Ingen FK eller CHECK, intet skema (valgfri `$jsonSchema`) | Unique constraints, ingen CHECK |
| Normalisering | 3NF | Bevidst denormaliseret (embed) | Relationer er data, kategori som node |
| Transaktioner | ACID, `FOR UPDATE` | Atomart pr. dokument, multi-dokument kræver replica set | ACID, skrivelås tages bevidst |
| Komplekse queries | Aggregering og rapporter, men mange joins ved mange led | Simpelt for hold + deltagere | Stærkest til stier og anbefalinger |
| Sikkerhed | Roller og `GRANT` ned på tabelniveau, parametre | NoSQL injection (fx `{ $ne: null }`), roller pr. collection | Cypher injection, parametre |

PostgreSQL er det rigtige valg til holdbooking, fordi bookingreglerne håndhæves af databasen selv. MongoDB ville gøre det let at læse et hold med deltagere, men flytter integriteten ud i applikationen. Neo4j ville være et naturligt supplement (polyglot persistence), hvis appen fik anbefalinger.


## 10. Migreringsproces

Migreringen er en ETL-proces (extract, transform, load), hvor Postgres forbliver kilden. Rækkefølgen er brugere, så hold, så bookinger, fordi bookinger peger på de to andre. Scriptet bør kunne køres igen (upsert eller `MERGE`).

- **Til MongoDB:** `users` kopieres én til én (snake_case til camelCase). Hvert hold bliver ét dokument, hvor bookingerne hentes med et `JOIN` (eller `json_agg`) og lægges i arrayet. Postgres-id'er skal enten beholdes som `_id` eller oversættes til `ObjectId` via en tabel over gamle og nye id'er.
- **Til Neo4j:** Constraints oprettes først. Derefter oprettes `User`- og `Workshop`-noder med Postgres-id'et bevaret, `Category`-noder fra `DISTINCT category`, og til sidst en `BOOKED`-relation for hver række i `bookings`.
- **Validering:** antal (25/25/77) og stikprøver sammenlignes. Udfordringerne er datoformater, `NULL`-felter og regler (FK, CHECK, UNIQUE), der skal flyttes fra databasen ind i applikationen.


## 11. Miljøer

Udviklingsmiljøet kører Postgres 16 i Docker Compose (port 5434), og konfigurationen ligger i `.env`, som ikke er i git. `.env.example` viser variablerne. Produktion er planlagt på en VPS med Docker Compose, hvor `synchronize` er slået fra og skemaændringer køres som TypeORM-migrations af admin-kontoen. Det leveres sammen med Fullstack- og DevEnv-projektet.


## 12. Brug af AI

Jeg har brugt Claude (Claude Code) som vejleder og reviewer under hele projektet. Backend-koden, SQL-scriptet og MongoDB-designet har jeg selv skrevet med vejledning og rettelser. AI har genereret holdenes seed-data og eksempeldata. Alt AI-genereret er gennemgået, testet hvor muligt og omskrevet af mig.


## 13. Konklusion

PostgreSQL med constraints, en pessimistisk lås og et index på `starts_at` opfylder appens krav: overbooking er bevist umulig, holdlisten er hurtig selv med 100.000 hold, og appen kører med en databasekonto, der ikke kan ændre skemaet. MongoDB og Neo4j kan løse de samme opgaver, men flytter integriteten ud i applikationen. Neo4j ville dog være stærkest, hvis appen skulle anbefale hold.


## Litteratur

- PostgreSQL 16 Documentation: *Explicit Locking* og *Using EXPLAIN*. postgresql.org/docs/16
- MongoDB Manual: *Atomicity and Transactions* og *Multikey Indexes*. mongodb.com/docs/manual
- Neo4j Cypher Manual og Operations Manual: *Locks and deadlocks*. neo4j.com/docs
- Undervisningsmateriale, Databaser 2 (EK, efterår 2026): lektion 1–4 og *Data Migration*