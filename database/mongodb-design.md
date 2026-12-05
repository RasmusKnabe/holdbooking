# MongoDB-design

Kort gennemgang af MongoDB som alternativ til Postgres. 

- Users og Workshops oprettes som collections, Bookings embedes i Workshops (Embed af Bookings giver mening her da der altid kun kan være et begændset antal).
- Fordi bookingerne ligger i hold-dokumentet, kan kapacitetstjek og indsættelse ske i én betinget opdatering. MongoDB garanterer, at ændringer af ét dokument er atomare, så der er ikke brug for transaktion eller lås. I Postgres krævede det SELECT … FOR UPDATE.
- Liste over en brugers bookinger er mere besværlig end i Postgres, fordi bookingerne ligger inde i hvert hold i stedet for i deres egen tabel. Med et index på bookings.userId er den stadig hurtig.


Eksempel på Workshop collection med embeded Bookings:
```js
{
  _id: ObjectId("665f1c2a9b1e8a3d4c5b6a70"),
  title: "Keramik for begyndere",
  description: "Description",
  category: "Category",
  startsAt: ISODate("2027-01-08T17:00:00Z"),
  durationMin: 30,
  location: "Location",
  capacity: 10,
  bookings: [
    { userId: ObjectId("665f1c2a9b1e8a3d4c5b6a01"), createdAt: ISODate("2026-12-08T17:00:00Z") },
    { userId: ObjectId("665f1c2a9b1e8a3d4c5b6a02"), createdAt: ISODate("2026-12-08T17:00:00Z") }
  ],
  createdAt: ISODate("2026-12-01T10:00:00Z")
}
```

Eksempel på User collection:
```js
{
  _id: ObjectId("665f1c2a9b1e8a3d4c5b6a01"),
  email: "mail@example.com",
  passwordHash: "$2b$10$…",
  name: "brugernavn",
  role: "member",
  createdAt: ISODate("2026-12-08T17:00:00Z")  
}
```

Query 1: Hold i et datointerval med pagination (GET /workshops)

```js
db.workshops.find(
  { startsAt: { $gte: ISODate("2026-12-01"), $lt: ISODate("2027-01-01") } },
  { bookings: 0 }
).sort({ startsAt: 1 }).skip(0).limit(20)
```

Query 2: Book et hold atomart (POST /workshops/:id/bookings)

```js
db.workshops.updateOne(
  {
    _id: ObjectId("665f1c2a9b1e8a3d4c5b6a70"),
    startsAt: { $gt: new Date() },                                  // ikke startet
    "bookings.userId": { $ne: ObjectId("665f1c2a9b1e8a3d4c5b6a03") }, // ikke booket i forvejen
    $expr: { $lt: [ { $size: "$bookings" }, "$capacity" ] }          // ikke fyldt
  },
  { $push: { bookings: { userId: ObjectId("665f1c2a9b1e8a3d4c5b6a03"), createdAt: new Date() } } }
)
```

Query 3: Mine bookinger (GET /me/bookings)

```js
db.workshops.find(
    { 
        startsAt: { $gte: new Date() }, 
        "bookings.userId": ObjectId("665f1c2a9b1e8a3d4c5b6a03")
    },
    { title: 1, startsAt: 1, location: 1 }
).sort({ startsAt: 1 }).skip(0).limit(20)
```

Query 4: Aflys en booking (DELETE /bookings/:id)

```js
db.workshops.updateOne(
    {
        _id: ObjectId("665f1c2a9b1e8a3d4c5b6a70"),
        startsAt: { $gt: new Date() },
        "bookings.userId": ObjectId("665f1c2a9b1e8a3d4c5b6a03")
    },
    { $pull: { bookings: { userId: ObjectId("665f1c2a9b1e8a3d4c5b6a03") } } }
)

```

## Indexes

```js
db.workshops.createIndex({ startsAt: 1 })
db.workshops.createIndex({ "bookings.userId": 1 })
db.users.createIndex({ email: 1 }, { unique: true })
```
