# Repository instructions

## Development

- Use Node.js 24 or later. Manage tool versions and tasks in `mise.toml`.
- Run `mise install` to set up the tools and `mise run dev` to start the server.
- Run `mise run test` for unit tests, `mise run typecheck` for type checking,
  or `mise run check` for both.
- Run `mise run test:e2e:install` to install Chromium and `mise run test:e2e`
  to run the separate Playwright suite.
- Bind the server only to a loopback address.
- Never run tests against live data in `data/`. Use an isolated copy without that directory.

## Language

- Write documentation, templates, code comments, test descriptions, and commit messages in English.
- Use English for identifiers, developer diagnostics, task descriptions, and CI workflows.
- Keep the application UI, user-facing errors, and grocery item names in Japanese.
- Respond to the user in their preferred language.
