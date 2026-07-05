import { el } from './dom.js';

const MAX_TOASTS = 5;

export function toast(message, type = '', duration = 4500) {
  const root = document.getElementById('toasts');
  const node = el('div', { class: `toast ${type}`, html: message });
  root.append(node);
  while (root.children.length > MAX_TOASTS) root.firstChild.remove();
  setTimeout(() => {
    node.classList.add('fading');
    setTimeout(() => node.remove(), 450);
  }, duration);
}
