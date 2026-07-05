import { el, clear } from './dom.js';

const queue = [];
let open = false;

/**
 * Show a modal. If one is already open, queue it (unlock intros can stack up).
 * buttons: [{ label, primary, onClick }] — modal closes after any button click
 * unless onClick returns false.
 */
export function showModal({ title, html, buttons = [{ label: 'Continue', primary: true }] }) {
  queue.push({ title, html, buttons });
  if (!open) next();
}

function next() {
  const root = document.getElementById('modal-root');
  clear(root);
  const item = queue.shift();
  if (!item) {
    open = false;
    return;
  }
  open = true;

  const buttonRow = el('div', { class: 'modal-buttons' });
  for (const b of item.buttons) {
    buttonRow.append(
      el('button', {
        class: b.primary ? 'primary' : '',
        text: b.label,
        onClick: () => {
          if (b.onClick && b.onClick() === false) return;
          next();
        },
      }),
    );
  }
  const modal = el('div', { class: 'modal' }, el('h2', { text: item.title }), el('div', { html: item.html }), buttonRow);
  root.append(modal);
}

export function confirmModal(title, html, onConfirm, confirmLabel = 'Confirm') {
  showModal({
    title,
    html,
    buttons: [
      { label: 'Cancel' },
      { label: confirmLabel, primary: true, onClick: onConfirm },
    ],
  });
}
