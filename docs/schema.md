# Households and pantries

```mermaid
erDiagram
    households ||--o{ members : has
    households ||--|| pantry : owns
    households {
        string id PK
        string name
        datetime created_at
    }
    members {
        string id PK
        string household_id FK
        string email UK
        datetime created_at
    }
    pantry {
        string household_id PK,FK
        integer revision
        json data
    }
```

All fields are required. IDs are opaque, stable strings. Creation times are UTC
instants recorded on insertion and omitted from the application interfaces.

- **households** holds a nonblank display name. Names may repeat. Create each
  household and its empty pantry together. A household can have no members.
- **members** links each verified email to one existing household. Trim surrounding
  whitespace and lowercase email addresses before registration and lookup.
  Enforce uniqueness across all households. Removing a member leaves the pantry intact.
- **pantry** holds one shared shopping list per household. Initialize it with
  revision 0 and an empty object. The revision is a nonnegative integer local
  to the household. Never share a fallback pantry between households.

## List contents

Each key in `data` is a food ID from the [catalog](../src/foods.json).
Its value can include any of the following fields.

| Field | Meaning | Accepted values |
| --- | --- | --- |
| stock | Current quantity | 0–99999, up to two decimal places |
| target | Weekly target | Integer from 0 through 99999 |
| done | Purchase checked off | Boolean |

The [food module](../src/food.ts) validates stored lists and calculates purchases.

## Request and storage contracts

The host authenticates each request and passes the verified email to
`HouseholdStore.findByEmail`. A missing membership returns `null` and the host
denies access. A lookup failure raises an error. The host binds a fresh
`PantryStore` to the resolved household before calling `handle`.
All members of that household can read and update its list.

### Host responsibilities for household isolation

`handle()` and `PantryStore` work with one pantry at a time. They compare
numeric revisions and cannot detect a switch between households with equal
revisions. A host that serves more than one household must wrap `handle()`.

1. On each rendered page, attach a stable, unique household identifier to
   every save form. Keep the hidden `rev` field unchanged.
2. Before passing a `POST /save` request to `handle()`, reject a missing
   identifier or one that differs from the current authenticated household.
   Only the authenticated membership determines which pantry to open.
3. Combine the household identifier and revision into the same decimal
   string for the page's `data-rev` and the `GET /revision` response.
   A fixed-width numeric prefix keeps the two parts unambiguous.
   This lets `sync.js` detect a change to either value and reload the list.

### Pantry storage

`load()` returns a consistent list and revision. In one atomic operation,
`save(list, expectedRevision)` checks the household's revision, replaces the
list and increments the revision by one. A stale revision returns `false`
without changing anything. Missing pantries and storage failures raise errors.

The local development server uses one implicit household and skips member
lookup. The deployment repository owns identity verification, authorization,
physical storage, migrations and administrative tools.
