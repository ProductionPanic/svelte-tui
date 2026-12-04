# svelte-tui

Build terminal UIs with Svelte 5. Components, runes and `{#each}` work as usual; svelte-tui renders
them to the terminal with flexbox layout, focus and keyboard handling, and a set of ready-made
components: lists, tables, text inputs, scrollable views, spinners, progress bars and a help footer.
Apps run on [Bun](https://bun.sh) and can be compiled to a single executable.

![The file browser example: browsing folders, previewing and scrolling a file, filtering, renaming](https://raw.githubusercontent.com/ProductionPanic/svelte-tui/main/docs/demo.gif)

```svelte
<script lang="ts">
	import { Box, List, Text, KeyHelp } from 'svelte-tui';

	let count = $state(0);
</script>

<Box border="round" title="Hello" padding={1}>
	<Text>Count: <Text bold color="green">{count}</Text></Text>
	<List items={['one', 'two', 'three']} grow={1} onselect={() => count++} />
	<KeyHelp />
</Box>
```

> **Status: experimental (0.x).** svelte-tui relies on Svelte's experimental custom renderer API
> (Svelte ≥ 5.60), which may change between Svelte releases. Tested on macOS and Linux; Windows is
> untested. This is a community project, not affiliated with the Svelte team.

## Getting started

```sh
bun add svelte-tui svelte
```

`src/main.ts`:

```ts
import { run } from 'svelte-tui';
import App from './App.svelte';

run(App);
```

Then:

```sh
bunx svelte-tui dev src/main.ts                  # run from source, no build step
bunx svelte-tui build src/main.ts --compile      # single executable in dist/
bunx svelte-tui build src/main.ts --compile --target bun-linux-x64   # cross-compile
```

Or build from your own script with `build()` / `sveltePlugin()` from `svelte-tui/plugin`.
`.svelte.ts` files can use runes too, e.g. for state shared between components.

## Examples

Each is a small app in [`examples/`](https://github.com/ProductionPanic/svelte-tui/tree/main/examples):

- **files**: a file browser. Browse folders, preview files, open them in `$EDITOR`, rename, delete
  (files and empty folders only), filter, toggle dotfiles.
- **monitor**: a system monitor. Live process table from `ps` (sort, filter), memory and disk
  gauges, a notes area, and a `KeyHelp` footer.
- **todos**: a counter and a todo list.

```sh
git clone https://github.com/ProductionPanic/svelte-tui && cd svelte-tui
bun install
cd examples/files && bun run dev
```

## Components

Import from `svelte-tui`. All props are typed, so your editor gives autocomplete and flags mistakes
(svelte-check and the Svelte language tools understand them).

```svelte
<script lang="ts">
	import { Box, Text } from 'svelte-tui';
</script>

<Box border="round" title="Hello" paddingX={1}>
	<Text>Count: <Text bold color="green">{count}</Text></Text>
</Box>
```

**`<Box>`**: a flex container (column by default).
- Layout: `direction` (`row` | `column` | `row-reverse` | `column-reverse`), `justify` (`start` | `center` | `end` | `between` | `around` | `evenly`), `align` (`start` | `center` | `end` | `stretch`), `alignSelf`, `gap`, `wrap="wrap"`
- Size: `width`, `height`, `min*`/`max*` (cells or `"50%"`), `grow`, `shrink`, `basis`
- Spacing: `padding`, `paddingX`, `paddingY`, `paddingTop`… and the same for `margin`
- Look: `border` (`single` | `round` | `double` | `bold`), `borderColor`, `title`, `color`, `bg`
- Focus and keys: `focusable`, `autofocus`, `onkeydown`, `onfocus`, `onblur` (see below)
- Overflow: `overflow="hidden"` clips the content to the box; `overflow="scroll"` also shifts it by
  `scrollTop` / `scrollLeft`. A clipping box's content doesn't make the box bigger: it takes the
  space flexbox gives it.
- `onlayout={(info) => …}`: called after layout when the box's size changes, with `width`,
  `height`, `innerWidth`/`innerHeight` (inside border and padding) and `contentWidth`/`contentHeight`
  (everything inside, which can be larger when it overflows).

The app's top-level boxes fill the screen unless they set `grow` or `height`.

**`<Text>`**: wrapped text. Takes `color`, `bg`, `bold`, `dim`, `italic`, `underline`, `inverse`,
`strikethrough`, `textAlign` (`left` | `center` | `right`), and `wrap`: `wrap` (default),
`none` (cut long lines with `…`) or `clip` (cut without `…`). Nest `<Text>` inside
`<Text>` for styled spans. Colours are names (`red`, `gray`, `brightCyan`…) or `#rrggbb`.
Style props on a `<Box>` are inherited by everything inside it.

The components are thin wrappers around the renderer's primitive elements (`tuibox`, `tuitext`,
`tuitextbox`), which have deliberately un-HTML-like names so editors don't mistake them for
HTML or SVG.

**`<List>`**: a scrolling, filterable list. Only the visible rows are rendered, so long lists stay fast.

```svelte
<List items={files} bind:selected label={(f) => f.name} onselect={open} grow={1}>
	{#snippet row(file, { active, focused })}
		<Text wrap="none" bold={active} color={active && focused ? 'cyan' : undefined}>{file.name}</Text>
	{/snippet}
</List>
```

Keys: ↑/↓ or j/k, PgUp/PgDn, Home/End or g/G, Enter (`onselect`), `/` to filter (fuzzy: "lsv"
matches "List.svelte"; Enter keeps the filter, Esc clears it). `selected` is an index into `items`,
also while filtering. Without a `row` snippet, rows show `label(item)`. Rows should be one line
tall. Keys the list doesn't handle go to your `onkeydown`. Takes all `Box` props for its frame.

**`<Viewport>`**: scrollable content with a scrollbar, e.g. a file preview or logs.

```svelte
<Viewport grow={1} border="round" bind:scrollTop>
	{#each lines as line}<Text>{line}</Text>{/each}
</Viewport>
```

Keys: ↑/↓ or j/k, PgUp/PgDn or b/space, Home/End or g/G. Props: `scrollTop` (bindable),
`scrollbar` (default true), `scrollbarColor`, and all `Box` props.

**`<Table>`**: rows and columns, built on `List`, so it scrolls, filters (`/`) and only renders
visible rows.

```svelte
<script lang="ts">
	const columns: Column<Proc>[] = [
		{ title: 'PID', value: (p) => p.pid, align: 'right' },
		{ title: 'CPU %', value: (p) => p.cpu.toFixed(1), align: 'right', color: (p) => (p.cpu > 50 ? 'red' : undefined) },
		{ title: 'NAME', value: (p) => p.name, grow: 1 }
	];
</script>

<Table {columns} rows={procs} bind:selected onselect={inspect} grow={1} border="round" />
```

Column options: `width` (fixed; otherwise it fits the widest cell, up to `maxWidth`, default 40),
`grow`, `align`, `color` (a colour or a function of the row). Table props: `rows`, `selected`
(bindable index into `rows`), `highlight` (selected row background, default blue), `filterable`,
`emptyText`, `onselect`, plus `Box` props for the frame.

**`<TextArea>`**: multi-line text field.

```svelte
<TextArea bind:value={notes} lineNumbers grow={1} placeholder="Notes…" onsubmit={save} />
```

Keys: arrows (↑/↓ keep your column across short lines), Home/End and Ctrl+A/E per line, Enter for
a newline, Ctrl+S calls `onsubmit`, Ctrl+K deletes to the end of the line (or joins the next line),
Ctrl+U to its start, plus everything `TextInput` supports. It grows with its content unless
`height`, `maxHeight` or `grow` limit it; then it scrolls to keep the cursor in view.

**`<Spinner>`**: `<Spinner label="Loading" />`. Types: `dots` (default), `line`, `arc`, `bounce`,
`pulse`, `clock`. Takes `color` and other text styles; pass children instead of `label` for
styled text.

**`<ProgressBar>`**: `<ProgressBar value={0.42} color="green" />`. Fills the available width,
with ⅛-cell precision. Props: `value` (0–1), `color`, `trackColor`, `percent` (default true), and
size props like `width` or `grow`.

**`<KeyHelp>`**: a footer showing the shortcuts that apply right now. It follows focus: the focused
element's hints first, then its ancestors', then global ones. Built-in components bring their own
hints (List: "↑/↓ move · / filter", TextArea: "ctrl+s save"…), and change them by mode (a List
that's filtering shows "enter keep filter · esc clear filter"). Add your own with `help`:

```svelte
<List … help={[{ key: 'enter', label: 'open' }, { key: 'd', label: 'delete' }]} />
```

A hint with the same key as a built-in one replaces it, so here "enter: select" becomes "enter: open".
`help` works on any `Box` too, e.g. on a dialog: `help={[{ key: 'y', label: 'delete' }]}`. Global
hints come from `useKeys(handler, { help: [...] })`. Read them yourself with `activeHints()`
(reactive).

**`<TextInput>`**: a single-line text field.

```svelte
<TextInput bind:value={name} placeholder="Your name" grow={1} onsubmit={(v) => save(v)} />
```

Props: `value` (bindable), `placeholder`, `mask` (e.g. `"•"` for passwords), `onsubmit`
(Enter), `onfocus`, `onblur`. Anything else (`grow`, `width`, `color`, `bg`, `autofocus`…) is passed
to the underlying element. Keys: ←/→, Home/End, Backspace/Delete, Option or Ctrl with
←/→/⌫ to work by word, and readline shortcuts (Ctrl+A/E/B/F/D/H/W/U/K, Alt+B/F/D). Long content
scrolls sideways. Keys the field handles don't bubble up, so typing doesn't trigger app shortcuts;
Tab, Esc and ↑/↓ do bubble up.

Note: like HTML, Svelte trims whitespace at the edges of an element, so `<Text>+ </Text>` loses its
space. Use `marginRight` or `{'+ '}`.

## Input and focus

- Elements with `focusable` take part in Tab / Shift+Tab focus order; `autofocus` picks the first one.
- `onkeydown` fires on the focused element and bubbles up to its ancestors. The event has
  DOM-style `key` (`'a'`, `'Enter'`, `'ArrowUp'`…), `ctrl`, `meta`, `shift`, `preventDefault()`
  and `stopPropagation()`.
- `onfocus` / `onblur` fire when focus moves.
- `useKeys(handler, { help? })` listens to every key that wasn't stopped (call it while
  the component initialises).
- Keys are handled one at a time: after each key, Svelte's updates are applied and focus is fixed up
  before the next key, even when several keys arrive at once (fast typing, pasting, SSH).
- Esc followed straight away by a letter is indistinguishable from Alt+letter: terminals send the same
  bytes. svelte-tui treats it as Alt+letter, like other TUI libraries do.
- An element with `autofocus` takes focus when it appears (e.g. a prompt). When the focused element
  goes away, focus returns to the one focused before it.
- `exit()` restores the terminal and quits. Ctrl+C always exits.

## Running other programs

`await exec(['vim', file])` hands the terminal to another program (an editor, pager, shell…) and
waits for it to exit. The app steps aside while it runs and repaints afterwards. Resolves with the
exit code. Options: `cwd`, `env`.

## Testing your app

`svelte-tui/testing` renders an app without a terminal, so you can test it with `bun test`:

```ts
import { expect, test } from 'bun:test';
import { render } from 'svelte-tui/testing';
import App from './App.svelte';

test('filters the list', () => {
	const app = render(App, { width: 60, height: 12 });
	app.type('/42');
	app.press('Enter');
	expect(app.frame()).toContain('item 42');
	app.unmount();
});
```

`frame()` returns the screen as plain text. `press()` takes key names (`'ArrowDown'`, `'Enter'`,
`'ctrl+c'`, `'shift+Tab'`), `type()` types text, and `exited` tells whether the app called `exit()`.
Run tests with the preload and the `browser` condition: a `bunfig.toml` with
`[test] preload = ["svelte-tui/preload"]`, and `bun test --conditions=browser`.

## How it works

- `svelte-tui/plugin` compiles every `.svelte` file with `experimental.customRenderer` pointing at
  `svelte-tui/renderer`, so Svelte builds a plain object tree instead of DOM.
- Text is drawn grapheme by grapheme with real terminal widths; control characters (including
  escape codes in file contents) are drawn as `�` so they can't corrupt the screen.
- Every tree change schedules one frame. Each frame rebuilds a Yoga tree, lays it out,
  and paints it into a cell grid (`internal/layout.ts`). `internal/screen.ts` then writes only the cells that changed
  since the last frame, inside a synchronized-output block so the terminal doesn't tear.

## Roadmap

- Mouse support (clicks, scroll wheel)
- More components: `Tabs`, `Select`, `Confirm`
- `Table`: keep the selection on the same row (by key) when rows re-sort
- `TextArea`: soft wrapping
- Windows support
- A `bun create svelte-tui` starter

## Contributing

```sh
bun install
bun run test      # framework tests (packages/svelte-tui)
bun run check     # type-check everything
bun run build:examples
docs/make-demo.sh # re-record docs/demo.gif (needs vhs)
```

The framework lives in `packages/svelte-tui`: public API in `src/index.ts`, components in
`src/components`, internals (layout, painting, input) in `src/internal`.

## License

[MIT](https://github.com/ProductionPanic/svelte-tui/blob/main/LICENSE)
