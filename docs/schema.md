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

Except for `$categories`, each key in `data` identifies a [default food](../src/foods.json) or a user-added food.
Its value can include any of the following fields.

| Field | Meaning | Accepted values |
| --- | --- | --- |
| stock | Current quantity | 0–99999, up to two decimal places |
| target | Weekly target | Integer from 0 through 99999 |
| done | Purchase checked off | Boolean |
| name | Name override for a default food | Same validation as a new food name |
| group | Category override for a default food | Active category ID |
| definition | User-added food | Object with name, group, unit, base, pack and rule |
| deleted | Removed default food | `true`, with no other fields |

User-added IDs start with `u` followed by 12 lowercase hex digits. Names and
units are trimmed and limited to 60 and 10 UTF-16 code units respectively.
Names omit zero-width spaces (U+200B), use NFC normalization and collapse
consecutive ASCII spaces and tabs to a single space for storage and
duplicate checks within a category.
The group must be an existing category. The base is the initial target.
Pack size is an integer from 1 through 99999, fixed at 1 for frozen foods
and staples. Staples also have a fixed base of 1.

The first category edit stores the complete ordered list in
`$categories.categories`, an array of objects with stable `id` and unique
`name` fields. A missing list selects the original categories. An empty array
means all categories were removed. Custom IDs start with `c` followed by 12
lowercase hex digits. Category names use the same normalization as food names
with a limit of 30 UTF-16 code units. Only empty categories can be removed.
Adding a category requires fewer than 100 existing categories. Larger saved
lists remain readable. A new default food is skipped if its original category
has been removed. Explicitly saved moves still require an active destination.

The purchase rule belongs to each food. Defaults specify it in the last
column of the catalog. New definitions store `normal` (whole packs),
`frozen` (one bag at or below one third) or `pantry` (manual selection).
New forms explicitly select `normal` by default. Forms without a rule field
retain the purchase behavior of their original category.
For older definitions without a rule, the reader infers it from the original
group and records it on the first rename or move. Weekly resets preserve
category membership and the category list. Storage adapters must round-trip
the entire JSON object, including the reserved entry, in one revision.

Existing lists need no migration. Default foods remain active unless marked
deleted. Removing a user-added food removes its entire entry. Weekly resets
preserve name overrides, definitions, deletion markers and target overrides.
Renaming a custom food updates its definition in place. Restoring the default
name removes the override. Food IDs stay stable. Catalog edits
use the same revision check as stock edits.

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

1. Add the household key defined below to every save form as a hidden
   `household` field. Keep the hidden `rev` field unchanged.
2. On `POST /save`, require exactly one `household` field matching the
   authenticated household's key. Remove it before forwarding the form
   to `handle()` so the key does not count toward the form size limit.
   Only the authenticated membership determines which pantry to open.
3. After `handle()` succeeds, prefix the page's `data-rev` value or the
   `GET /revision` response body with the same household key. Use the
   revision from that response to avoid a second read. `sync.js` compares
   the resulting digit strings verbatim and reloads if either part changes.

Encode each UTF-16 code unit of `Household.id` as five decimal digits,
padding with leading zeros. Append `99999` to end the key. This marker
exceeds the largest code unit (65535). To decode a sync token, read
five digits at a time until the marker, then read the remaining digits
as the decimal revision. Preserve leading zeros throughout.

For example, ID `A` gives key `0006599999`. At revision 12, both
`data-rev` and `GET /revision` carry `000659999912`. The save form
still sends `rev=12`.

### Pantry storage

`load()` returns a consistent list and revision. In one atomic operation,
`save(list, expectedRevision)` checks the household's revision, replaces the
list and increments the revision by one. A stale revision returns `false`
without changing anything. Missing pantries and storage failures raise errors.

The local development server uses one implicit household and skips member
lookup. The deployment repository owns identity verification, authorization,
physical storage, migrations and administrative tools.
