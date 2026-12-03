<script lang="ts">
	import { Box, Text, TextArea, TextInput, exit, useKeys } from 'svelte-tui';

	let name = $state('');
	let notes = $state('');
	let submitted = $state('');

	useKeys((e) => {
		if (e.key === 'q') exit();
	});
</script>

<Box>
	<TextInput bind:value={name} placeholder="name" onsubmit={(v) => (submitted = v)} />
	<TextArea bind:value={notes} lineNumbers height={3} />
	<Text>submitted: {submitted} · lines: {notes.split('\n').length}</Text>
</Box>
