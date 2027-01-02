# tari

English | [日本語](README.ja.md)

tari turns the groceries you have at home into a shopping list for the week.
It runs on your computer and opens in your browser. The interface is in Japanese.

## Features

- Set weekly targets once, then enter your stock to see how much to buy.
- Round purchases up to whole packs and restock frozen foods when supplies run low.
- Organize foods into categories and keep your catalog and targets from week to week.

## Demo

If you use three tomatoes a week and have one left, tari adds two to your shopping list.

![Add tomatoes, remove cabbage, enter one tomato in stock and check off the other two.](docs/demo/tari-foods-en.gif)

## Requirements

Use Linux or WSL with Git and [mise](https://mise.jdx.dev/getting-started.html).
tari requires Node.js 24 or later. mise installs Node.js, pnpm, and Biome.

Install mise and add it to your current Bash session with the following commands.

```bash
curl -fsSL https://mise.run | sh
export PATH="$HOME/.local/bin:$PATH"
```

## Getting started

```bash
git clone https://github.com/gkzz/tari.git
cd tari
cat mise.toml
```

Review the tools and tasks in `mise.toml`. If you trust them, install the tools and start the server.

```bash
mise trust
mise install
mise run dev
```

Open [localhost:8787](http://localhost:8787). The server listens only on
`127.0.0.1`. If the port is busy, run `PORT=8888 mise run dev` and open
[localhost:8888](http://localhost:8888). Press Ctrl+C to stop the server.

## Usage

1. Open **基準量 → 食材の管理** to add tomatoes (トマト). Pick a category,
   keep the default rule (**通常**) and enter 個 for the unit, 3 for the
   weekly target and 1 for the quantity per pack. Select **追加する** to save.
2. On **残量入力**, enter 1 for tomatoes. Select **保存して買い物リストを見る**
   to save and open the shopping list. You should see two tomatoes to buy.
3. Select the food name to check it off. This saves the check mark and
   leaves your stock unchanged.

Use **次の週へ** to reset stock and check marks for the next week.
Your foods, categories and targets carry over.

### Purchase rules

| Rule | When to buy | Example |
| --- | --- | --- |
| 通常 (default) | Buy the shortfall, rounded up to whole packs. | If you need two more and each pack holds three, buy one pack. |
| 冷凍品 (frozen) | Buy one bag when a third or less of the target remains. | For a 300 g bag, restock at 100 g or less. |
| 常備品 (staples) | Select items on the stock page when you need them. | Check soy sauce only when it runs low. |

### Manage foods and categories

Open **基準量 → 食材の管理** to manage up to 300 foods. Names must be unique
within a category. Choose a purchase rule when adding a food. The rule is permanent.

- Enter the pack quantity in the same unit as the target. Use 1 for loose
  items, frozen foods and staples. For frozen foods, set the target to the
  amount in one bag. For staples, set it to 1.
- Select **編集** to rename a food or move it to another category.
  Its stock, target and check mark stay intact.
- To skip a food, set its target to zero or clear its checkbox for staples.
  Save your changes.
- To delete a food, expand its row and confirm the name. This clears its
  stock, target and check mark. Adding the name again starts fresh.

Open **基準量 → カテゴリの管理** to add or rename categories (up to 100).
Only empty categories can be deleted. If you delete the last category,
create one here before adding a food.

The shopping list refreshes when another tab saves a change. If tari rejects
a save because your form is out of date, reload the page and reapply your edits.

## Data storage

tari creates `data/tari.sqlite` on first launch. All browsers on the same
machine share this database. These instructions cover the local SQLite server.

### Before upgrading

1. Note the current app version, a few stock values, targets and check marks.
2. Close all tari tabs and stop the server. Copy the entire `data/` directory
   to a private location outside the repository. Label the copy with the
   version and date. Confirm that it contains `tari.sqlite`.
3. Start the new version with the original directory. Check the values you
   noted before making changes. Existing lists need no manual migration.

### Rolling back

Older versions may reject custom categories, lose moves or apply the wrong
purchase rules. Keep the upgraded database separate from the older app.

Even versions that support adding and deleting foods can ignore renamed
default foods and discard their name overrides on save. Restore the backup
that matches the older version using the steps below.

Never let the old version save to the upgraded database. It can drop added
foods and bring back deleted defaults. Restoring a backup returns the list
to the time of the backup, including stock, targets and check marks.

If you have no pre-upgrade backup, stay on the newer version with its current data.

1. Close all tabs and stop the server. Move the current `data/` directory
   to a separate private location. Keep both copies.
2. Switch to the matching older version. Copy the entire pre-upgrade backup
   into place as `data/`. Check that `data/tari.sqlite` exists before starting
   the server. Do not combine files from different copies.
3. Run `mise run dev` and open a fresh tab. Verify the stock, targets and
   check marks you noted. If the list looks wrong, stop before saving and
   check the version and backup path.

To return to the newer list, stop the server, keep the rollback directory
separate and restore a copy of the newer directory with the newer app.
The two copies do not merge changes.

See the [household and pantry model](docs/schema.md) for membership and storage rules.

## Development

```bash
mise run lint              # Check formatting, imports, and lint rules
mise run format            # Format files and apply safe Biome fixes
mise run test:unit         # Run unit tests
mise run test:integration  # Run HTTP and SQLite integration tests
mise run test              # Run both test suites
mise run typecheck         # Check application and test types
mise run check:static      # Run Biome and type checks
mise run check             # Run Biome, tests, and type checks
mise run check:all         # Include E2E and visual tests (requires Docker)
```

Node.js runs the TypeScript server directly without a build or `node_modules`.
Vitest runs the unit and integration suites. The mise tasks install development
dependencies as needed. Run `mise run install` to install them separately.

`tsconfig.json` enables strict checks for `src/` and `test/` without emitting
JavaScript. The browser loads `public/sync.js` and `public/target.js` directly
without a build step.

### Reuse the request handler

The package exports TypeScript source. Use a TypeScript-aware bundler
that processes dependencies and supports JSON imports.

```ts
import { handle, type PantryStore } from "tari";

export function respond(request: Request, store: PantryStore) {
  return handle(request, store);
}
```

`src/app.ts` handles HTTP requests, form validation, and HTML responses.
It uses the shopping rules in `src/food.ts` and the templates in `src/view.ts`.
The host validates the request host and controls access before calling
`handle`. Pass the original URL and Origin header through for form submissions.
Serve `public/` separately or pass an async function as the third argument
to return a `Response` for `/style.css`, `/basket.svg`, `/sync.js`, and `/target.js`.

Other storage backends must follow the `PantryStore` contract in `src/store.ts`.

- `load()` returns a consistent snapshot of `{ list, revision }`. Use the
  exported `parseList` to check and decode a list stored as JSON.
- `save(list, expectedRevision)` must check the revision, replace the list,
  and increment the revision in one atomic operation. Return `true` on
  success or `false` on a conflict. Throw on storage errors.

The local server in `src/server.ts` supplies the SQLite adapter from
`src/sqlite.ts`. Importing the handler does not start a server or open a database.

### Browser tests

Run the Chromium tests separately from unit and integration tests.
Only `test/e2e/tsconfig.json` adds DOM types for Playwright.

```bash
mise run test:e2e:install  # Install Chromium after setup or a Playwright upgrade
mise run test:e2e
```

If Chromium reports missing shared libraries on Linux or WSL, install
the system dependencies and rerun the tests. The installer may prompt
for your sudo password.

```bash
mise exec -- pnpm exec playwright install-deps chromium
mise run test:e2e
```

Each test starts a loopback server with a temporary SQLite database.
The suite covers shopping, weekly resets, touch input, forms without
JavaScript, and updates across tabs. On failure, check `test-results/`
for screenshots and traces. CI uploads them as a workflow artifact.

### Visual regression tests

Start Docker before running visual tests. The first run downloads the
Playwright image that matches the installed package. Chromium compares
the stock page at widths of 375 and 1280 pixels against the screenshots
in `test/e2e/snapshots/`. Viewport screenshots capture the sticky save
button. Full-page screenshots move it below the inputs so every row is visible.

```bash
mise run test:visual         # Compare screenshots
mise run test:visual:update  # Refresh baselines after intentional UI changes
```

Review the updated images before committing them. CI runs static checks,
unit tests, integration tests, visual tests, and E2E tests as separate jobs.
