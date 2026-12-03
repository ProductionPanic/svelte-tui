// The tree Svelte builds through our renderer. Deliberately tiny: an element
// has a name, attributes, listeners and an ordered list of children.

export type TParent = TElement | TFragment;
export type TNode = TElement | TText | TComment | TFragment;

export class TElement {
	readonly kind = 'element' as const;
	parent: TParent | null = null;
	children: TNode[] = [];
	attrs = new Map<string, unknown>();
	listeners = new Map<string, Set<(event: any) => void>>();
	constructor(public name: string) {}
}

export class TFragment {
	readonly kind = 'fragment' as const;
	parent: TParent | null = null;
	children: TNode[] = [];
}

export class TText {
	readonly kind = 'text' as const;
	parent: TParent | null = null;
	constructor(public data: string) {}
}

export class TComment {
	readonly kind = 'comment' as const;
	parent: TParent | null = null;
	constructor(public data: string) {}
}

export function detach(node: TNode) {
	const parent = node.parent;
	if (!parent) return;
	const i = parent.children.indexOf(node);
	if (i !== -1) parent.children.splice(i, 1);
	node.parent = null;
}

/** Boolean-ish attribute: `<text bold>` arrives as '' and should count as true. */
export function flag(el: TElement, name: string): boolean {
	const v = el.attrs.get(name);
	return v === '' || v === true || v === 'true';
}

export function isAttached(node: TNode, root: TElement): boolean {
	let n: TNode | null = node;
	while (n) {
		if (n === root) return true;
		n = n.parent;
	}
	return false;
}
