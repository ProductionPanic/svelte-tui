# svelte-tui

Svelte 5 → terminal renderer, on Bun. Monorepo with Bun workspaces.

- `packages/svelte-tui`: the framework.
  - `src/index.ts`: public API (`run`, `exec`, `exit`, `useKeys`, components). Keep internals out of it.
  - `src/renderer.ts`: the `svelte/renderer` custom renderer; builds the node tree in `internal/nodes.ts`.
  - `src/plugin.ts`, `src/preload.ts`, `src/cli.ts`: compiling `.svelte` against the renderer (build, run from source, CLI).
  - `src/testing.ts`: headless `render()` for tests.
  - `src/components/*.svelte`: components; thin wrappers around the primitives `tuibox`, `tuitext`, `tuitextbox`, `tuitextarea`.
  - `src/internal/`: layout (Yoga) and painting, screen diffing, keyboard/focus/hints, text editing, text measurement.
- `examples/*`: apps that use the package exactly like a user would (`svelte-tui dev` / `build`).

Commands (from the root): `bun run test`, `bun run check`, `bun run build:examples`.
Tests need `--conditions=browser` (already in the package's test script) so `svelte` resolves to its client runtime.

Gotchas:
- Never name a primitive attribute `value`: Svelte gives it form-input handling even with a custom renderer.
- `notifyHints()` must stay deferred: it can run while Svelte applies attributes, where writing state is forbidden.
- Svelte trims whitespace at element edges (`<Text>+ </Text>` loses the space).
- Clipping boxes (`overflow`) put their children in an absolute Yoga node so content doesn't size the box.
- Esc followed immediately by a character is parsed as Alt+character (same bytes).
