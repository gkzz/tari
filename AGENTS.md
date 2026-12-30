# Repository instructions

## Development

- Use Node.js 24 or later. Manage tool versions and tasks in `mise.toml`.
- Run `mise install` to set up the tools and `mise run dev` to start the server.
- Use Vitest. Run `mise run test:unit` for unit tests and `mise run test:integration` for
  HTTP and SQLite integration tests. `mise run test` runs both.
- Run `mise run lint` to check code with Biome. Use `mise run format` for formatting and safe fixes.
- Run `mise run typecheck` for type checking. `mise run check` runs Biome, unit tests,
  integration tests, and type checks. `mise run check:static` runs only Biome and type checks.
- Start Docker for `mise run test:visual` and `mise run check:all`. Review screenshot changes
  after running `mise run test:visual:update` for intentional UI changes.
- Run `mise run test:e2e:install` to install Chromium and `mise run test:e2e`
  to run the separate Playwright suite.
- Bind the server only to a loopback address.
- Never run tests against live data in `data/`. Use an isolated copy without that directory.

## Language

- Write documentation, templates, code comments, test descriptions, and commit messages in English.
- Use English for identifiers, developer diagnostics, task descriptions, and CI workflows.
- Keep the application UI, user-facing errors, and grocery item names in Japanese.
- Respond to the user in their preferred language.
