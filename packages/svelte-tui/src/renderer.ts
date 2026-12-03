// The custom renderer Svelte compiles every component against
// (see `experimental.customRenderer` in build.ts). Every mutation schedules
// a repaint; the screen module coalesces them into one frame.

import { createRenderer } from 'svelte/renderer';
import { TComment, TElement, TFragment, TText, detach, type TNode, type TParent } from './internal/nodes';
import { scheduleRender } from './internal/schedule';
import { notifyHints } from './internal/input';

export default createRenderer<{
	fragment: TFragment;
	element: TElement;
	text: TText;
	comment: TComment;
}>({
	createFragment: () => new TFragment(),
	createElement: (name) => new TElement(name),
	createText: (data) => new TText(data),
	createComment: (data) => new TComment(data),

	getNodeType: (node) => node.kind,
	getText: (node) => node.data,

	getAttribute: (el, name) => (el.attrs.has(name) ? String(el.attrs.get(name)) : null),
	hasAttribute: (el, name) => el.attrs.has(name),
	setAttribute(el, name, value) {
		if (value == null || value === false) el.attrs.delete(name);
		else el.attrs.set(name, value);
		if (name === 'help') notifyHints();
		scheduleRender();
	},
	removeAttribute(el, name) {
		el.attrs.delete(name);
		if (name === 'help') notifyHints();
		scheduleRender();
	},

	setText(node, text) {
		node.data = text;
		scheduleRender();
	},

	getFirstChild: (parent) => parent.children[0] ?? null,
	getLastChild: (parent) => parent.children.at(-1) ?? null,
	getParent: (node) => node.parent,
	getNextSibling(node) {
		const parent = node.parent;
		if (!parent) return null;
		return parent.children[parent.children.indexOf(node) + 1] ?? null;
	},

	insert(parent, node, anchor) {
		// Inserting a fragment moves its children and leaves it empty.
		const nodes: TNode[] = node.kind === 'fragment' ? [...node.children] : [node];
		if (node.kind === 'fragment') node.children = [];

		for (const n of nodes) {
			detach(n);
			const i = anchor ? parent.children.indexOf(anchor) : -1;
			if (i === -1) parent.children.push(n);
			else parent.children.splice(i, 0, n);
			n.parent = parent as TParent;
		}
		scheduleRender();
	},

	remove(node) {
		detach(node);
		scheduleRender();
	},

	addEventListener(el, type, handler) {
		let set = el.listeners.get(type);
		if (!set) el.listeners.set(type, (set = new Set()));
		set.add(handler);
	},
	removeEventListener(el, type, handler) {
		el.listeners.get(type)?.delete(handler);
	}
});
