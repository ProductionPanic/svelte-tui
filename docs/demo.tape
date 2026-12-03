# Recorded by docs/make-demo.sh, which sets up $DEMO_HOME and $FILES_BIN.
Output docs/demo.gif

Set Shell "bash"
Set FontSize 18
Set Width 1200
Set Height 640
Set Padding 20
Set Theme "Catppuccin Mocha"
Set TypingSpeed 120ms

Hide
Type 'cd "$DEMO_HOME/my-project" && clear && HOME="$DEMO_HOME" "$FILES_BIN"'
Enter
Sleep 1.5s
Show
Sleep 1.5s

# Browse to the README (.., assets/, src/, config.json, package.json, README.md) and scroll its preview
Down@350ms 5
Sleep 1s
Tab
Sleep 600ms
Down@200ms 8
Sleep 500ms
PageDown
Sleep 1.2s
Tab
Sleep 800ms

# Into src/ (3 up from the README), then components/, then filter
Up@300ms 3
Enter
Sleep 900ms
Down@350ms 1
Enter
Sleep 1s
Type "/mo"
Sleep 1.2s
Enter
Sleep 800ms
Escape
Sleep 800ms

# Rename Header.svelte (2 up from Modal.svelte, where the filter left the selection)
Up@300ms 2
Type "r"
Sleep 800ms
Ctrl+U
Type "Navbar.svelte"
Sleep 600ms
Enter
Sleep 1.5s

# Back up to the project
Left
Sleep 600ms
Left
Sleep 1.5s
Type "q"
Sleep 300ms
