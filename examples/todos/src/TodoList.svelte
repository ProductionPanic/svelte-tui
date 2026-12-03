<script lang="ts">
	import { Box, List, Text, TextInput, type KeyEvent } from 'svelte-tui';

	let items = $state([
		{ text: 'Write a custom renderer', done: true },
		{ text: 'Flexbox layout with Yoga', done: true },
		{ text: 'Only repaint changed cells', done: true },
		{ text: 'Ship it as a single binary', done: true },
		{ text: 'Text input component', done: false }
	]);
	let selected = $state(0);
	let draft = $state('');
	let listFocused = $state(false);
	let inputFocused = $state(false);
	let remaining = $derived(items.filter((i) => !i.done).length);

	// List handles ↑/↓, scrolling and `/` filtering; we add toggling and deleting.
	function onkeydown(e: KeyEvent) {
		const item = items[selected];
		if (!item) return;
		if (e.key === ' ') item.done = !item.done;
		if (e.key === 'Delete' || e.key === 'Backspace') {
			items.splice(selected, 1);
			selected = Math.max(0, Math.min(selected, items.length - 1));
		}
	}

	function add(text: string) {
		if (!text.trim()) return;
		items.push({ text: text.trim(), done: false });
		draft = '';
	}
</script>

<Box
	grow={1}
	border="round"
	borderColor={listFocused || inputFocused ? 'cyan' : 'gray'}
	title="Todos · {remaining} left"
	paddingX={1}
>
	<List
		grow={1}
		{items}
		bind:selected
		label={(item) => item.text}
		onselect={(item) => (item.done = !item.done)}
		{onkeydown}
		onfocus={() => (listFocused = true)}
		onblur={() => (listFocused = false)}
	>
		{#snippet row(item, { active, focused })}
			<Text wrap="none" inverse={focused && active} color={item.done ? 'gray' : undefined} strikethrough={item.done}>
				{item.done ? '✔' : '○'} {item.text}
			</Text>
		{/snippet}
	</List>

	<Box direction="row">
		<Text color={inputFocused ? 'cyan' : 'gray'} marginRight={1}>+</Text>
		<TextInput
			grow={1}
			bind:value={draft}
			placeholder="Add a todo…"
			onsubmit={add}
			onfocus={() => (inputFocused = true)}
			onblur={() => (inputFocused = false)}
		/>
	</Box>
</Box>
