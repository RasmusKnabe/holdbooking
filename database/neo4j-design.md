# Neo4j-design

Jeg er i tvivl om hvad jeg skal skrive af begrundelse.. Det er mit indtryk at Neo4j's styrke ligger på andre områder en den App jeg laver her.. Specielt når man skal finde realtione rud i mange led der ville føre medføre mange niveauer af Joins i SQL og derfor være langsom og tung.

```
(:User)-[:BOOKED {createdAt}]->(:Workshop)-[:IN_CATEGORY]->(:Category)
```

## :User (node)

- `id`, `email` (unik), `passwordHash`, `name`, `role`, `createdAt`


## :Workshop (node)

- `id`, `title`, `description`, `startsAt`, `durationMin`, `capacity`, `location`, `createdAt`

## :Category (node)

- `name` (unik)

## [:BOOKED] (relation)

- `createdAt`


## Eksempeldata

> Eksempeldata, constraints og queries herfra og ned er skrevet med AI (Claude) og gennemgået af udvikleren.

Tre brugere, tre hold og to kategorier. Anna, Bo og Carl har alle booket *Keramik for begyndere*. Anna har også booket *Raku-brænding*, og Bo har også booket *Surdejsbrød*. Det giver et mønster, som anbefalingsqueryen (Query 5) kan bruge.

```cypher
CREATE (anna:User { id: 1, name: "Anna", email: "anna@holdbooking.test", role: "member", createdAt: datetime() })
CREATE (bo:User   { id: 2, name: "Bo",   email: "bo@holdbooking.test",   role: "member", createdAt: datetime() })
CREATE (carl:User { id: 3, name: "Carl", email: "carl@holdbooking.test", role: "member", createdAt: datetime() })

CREATE (keramik:Category    { name: "Keramik" })
CREATE (madlavning:Category { name: "Madlavning" })

CREATE (w1:Workshop { id: 1, title: "Keramik for begyndere",  startsAt: datetime("2027-01-08T17:00:00Z"), durationMin: 120, capacity: 10 })
CREATE (w2:Workshop { id: 2, title: "Raku-brænding",          startsAt: datetime("2027-01-15T10:00:00Z"), durationMin: 300, capacity: 6 })
CREATE (w3:Workshop { id: 3, title: "Surdejsbrød fra bunden", startsAt: datetime("2027-01-12T18:00:00Z"), durationMin: 150, capacity: 10 })

CREATE (w1)-[:IN_CATEGORY]->(keramik)
CREATE (w2)-[:IN_CATEGORY]->(keramik)
CREATE (w3)-[:IN_CATEGORY]->(madlavning)

CREATE (anna)-[:BOOKED { createdAt: datetime() }]->(w1)
CREATE (bo)-[:BOOKED   { createdAt: datetime() }]->(w1)
CREATE (carl)-[:BOOKED { createdAt: datetime() }]->(w1)
CREATE (anna)-[:BOOKED { createdAt: datetime() }]->(w2)
CREATE (bo)-[:BOOKED   { createdAt: datetime() }]->(w3)
```

## Constraints og indexes

```cypher
CREATE CONSTRAINT user_id        FOR (u:User)     REQUIRE u.id IS UNIQUE;
CREATE CONSTRAINT user_email     FOR (u:User)     REQUIRE u.email IS UNIQUE;
CREATE CONSTRAINT workshop_id    FOR (w:Workshop) REQUIRE w.id IS UNIQUE;
CREATE CONSTRAINT category_name  FOR (c:Category) REQUIRE c.name IS UNIQUE;
CREATE INDEX workshop_starts_at  FOR (w:Workshop) ON (w.startsAt);
```

Et unique constraint laver automatisk et index, så opslag på `id` og `email` er hurtige. Der findes ingen `CHECK` (fx `capacity > 0`) og ingen regel om højst én `BOOKED` mellem to noder. Begge dele skal håndhæves i queries.

## Eksempelqueries

`$userId` og `$workshopId` er **parametre**. Ligesom parametriserede queries i SQL beskytter de mod injection, fordi input aldrig bliver en del af selve query-teksten.

### Query 1: Hold i et datointerval med pagination (`GET /workshops`)

```cypher
MATCH (w:Workshop)
WHERE w.startsAt >= datetime("2026-12-01") AND w.startsAt < datetime("2027-01-01")
OPTIONAL MATCH (w)-[:IN_CATEGORY]->(c:Category)
RETURN w { .*, category: c.name }
ORDER BY w.startsAt
SKIP 0 LIMIT 20
```

`OPTIONAL MATCH` svarer til `LEFT JOIN`: hold uden kategori kommer stadig med.

### Query 2: Book et hold (`POST /workshops/:id/bookings`)

```cypher
MATCH (u:User { id: $userId }), (w:Workshop { id: $workshopId })
SET w._lock = true                                   // tager skrivelås på holdet (som SELECT … FOR UPDATE)
WITH u, w
WHERE w.startsAt > datetime()                        // ikke startet
  AND NOT (u)-[:BOOKED]->(w)                         // ikke booket i forvejen
  AND COUNT { (w)<-[:BOOKED]-() } < w.capacity       // ikke fyldt
CREATE (u)-[:BOOKED { createdAt: datetime() }]->(w)
REMOVE w._lock
```

Neo4j låser ikke noder, man kun læser. Uden låsen kunne to samtidige transaktioner begge tælle 9 af 10 og begge oprette en booking, altså samme race condition som i Postgres uden lås. Tricket er at *skrive* til holdet først (`SET w._lock`). Det giver en skrivelås, som holdes til transaktionen slutter. Den næste booking venter, ligesom med `SELECT … FOR UPDATE`. Ligesom i MongoDB oprettes der bare ingenting, hvis en betingelse fejler, uden at man får at vide hvorfor.

### Query 3: Mine bookinger (`GET /me/bookings`)

```cypher
MATCH (:User { id: $userId })-[b:BOOKED]->(w:Workshop)
RETURN w.title, w.startsAt, w.location, b.createdAt
ORDER BY w.startsAt
```

### Query 4: Aflys en booking (`DELETE /bookings/:id`)

```cypher
MATCH (:User { id: $userId })-[b:BOOKED]->(w:Workshop { id: $workshopId })
WHERE w.startsAt > datetime()
DELETE b
```

Da relationen starter ved brugeren selv, kan man kun slette sin egen booking (IDOR-beskyttelse). Som i MongoDB har en booking intet eget id, så endpointet ville naturligt være `DELETE /workshops/:id/bookings`.

### Query 5: Anbefalinger, "deltagere på dine hold tog også …"

```cypher
MATCH (me:User { id: $userId })-[:BOOKED]->(:Workshop)<-[:BOOKED]-(other:User)-[:BOOKED]->(rec:Workshop)
WHERE other <> me
  AND NOT (me)-[:BOOKED]->(rec)
  AND rec.startsAt > datetime()
RETURN rec.title, count(DISTINCT other) AS score
ORDER BY score DESC
LIMIT 5
```

For Carl (`id: 3`) giver den *Raku-brænding* (via Anna) og *Surdejsbrød* (via Bo). Det er grafens styrke: mønsteret læses næsten som sætningen "mig → booket → hold ← booket af → andre → booket → anbefaling".

Samme query i SQL kræver, at `bookings` joines med sig selv tre gange:

```sql
SELECT rec.title, COUNT(DISTINCT other.user_id) AS score
FROM bookings me
JOIN bookings other ON other.workshop_id = me.workshop_id AND other.user_id <> me.user_id
JOIN bookings ob    ON ob.user_id = other.user_id
JOIN workshops rec  ON rec.id = ob.workshop_id
WHERE me.user_id = $1
  AND rec.starts_at > now()
  AND NOT EXISTS (SELECT 1 FROM bookings x WHERE x.user_id = $1 AND x.workshop_id = rec.id)
GROUP BY rec.title
ORDER BY score DESC
LIMIT 5;
```

Hvert ekstra led ("venners venner") giver endnu et join i SQL. I Neo4j er det bare en længere sti.

### Query 6: Andre hold i de kategorier, du har booket

```cypher
MATCH (me:User { id: $userId })-[:BOOKED]->(:Workshop)-[:IN_CATEGORY]->(c:Category)<-[:IN_CATEGORY]-(rec:Workshop)
WHERE NOT (me)-[:BOOKED]->(rec) AND rec.startsAt > datetime()
RETURN DISTINCT rec.title, c.name
```

Det er her, det betaler sig, at kategori er en node og ikke en property.
