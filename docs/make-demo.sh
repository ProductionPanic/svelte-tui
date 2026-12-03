#!/usr/bin/env bash
# Regenerates docs/demo.gif from docs/demo.tape. Needs vhs: brew install vhs
set -euo pipefail
cd "$(dirname "$0")/.."

(cd examples/files && bun run build >/dev/null)

# A small made-up project to browse. HOME points at its parent so the header shows ~/my-project.
# `pwd -P` resolves symlinks (macOS: /var -> /private/var) so the path matches the app's cwd.
DEMO_HOME="$(cd "$(mktemp -d)" && pwd -P)"
trap 'rm -rf "$DEMO_HOME"' EXIT
P="$DEMO_HOME/my-project"
mkdir -p "$P/src/components" "$P/assets"

cat > "$P/README.md" <<'MD'
# my-project

A tiny app, here to have something to browse.

## Getting started

    bun install
    bun run dev

## Features

- Fast startup
- Works offline
- Keyboard first: every action has a shortcut
- Themes: light, dark and high contrast

## Layout

    src/
      main.ts          entry point
      App.svelte       the root component
      components/      buttons, headers, lists

## Configuration

Settings live in `config.json`. Every option has a sensible
default, so the file can stay empty until you need it.

## License

MIT
MD
printf '{\n  "name": "my-project",\n  "version": "1.0.0",\n  "type": "module"\n}\n' > "$P/package.json"
printf '{\n  "theme": "dark",\n  "startup": "fast"\n}\n' > "$P/config.json"
printf 'call the dentist\nbuy coffee beans\nfinish the demo gif\n' > "$P/todo.txt"
printf "import { run } from 'svelte-tui';\nimport App from './App.svelte';\n\nrun(App);\n" > "$P/src/main.ts"
printf '<script>\n\timport Header from "./components/Header.svelte";\n</script>\n\n<Header title="Hello" />\n' > "$P/src/App.svelte"
for c in Button Header List Modal Tooltip; do printf '<script>\n\tlet { title = "%s" } = $props();\n</script>\n\n<p>{title}</p>\n' "$c" > "$P/src/components/$c.svelte"; done
head -c 3000 /dev/urandom > "$P/assets/logo.png"; printf '\0' >> "$P/assets/logo.png"
printf 'node_modules\ndist\n' > "$P/.gitignore"

DEMO_HOME="$DEMO_HOME" FILES_BIN="$PWD/examples/files/dist/files" vhs docs/demo.tape
