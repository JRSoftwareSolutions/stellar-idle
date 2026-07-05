import { el } from './dom.js';
import { state, createDefaultState } from '../core/state.js';
import { saveLocal, wipeLocal, exportSave, importSave, loadIntoState, serialize } from '../core/saveManager.js';
import { toast } from './toasts.js';
import { confirmModal, showModal } from './modals.js';
import * as api from '../net/api.js';
import { formatNumber } from '../core/format.js';

export function renderSettingsPanel(container, addUpdater) {
  container.append(el('div', { class: 'panel-desc', text: 'Saving, backups and your account. The game autosaves locally every 20 seconds.' }));

  // --- Local save ----------------------------------------------------------
  container.append(el('div', { class: 'branch-label', text: 'Local Save' }));
  container.append(
    el(
      'div',
      { class: 'card' },
      el('div', { class: 'card-row' },
        el('button', {
          class: 'buy',
          text: 'Save now',
          onClick: () => {
            if (saveLocal()) toast('Progress saved locally.', 'good');
            else toast('Local save failed — is storage blocked?', 'bad');
          },
        }),
        el('button', {
          class: 'buy danger',
          text: 'Hard reset',
          onClick: () =>
            confirmModal(
              'Hard Reset',
              '<p>This permanently deletes ALL progress: collectors, Nova Cores, Starlight, milestones — everything. This cannot be undone.</p>',
              () => {
                wipeLocal();
                loadIntoState(createDefaultState());
                saveLocal();
                toast('Universe wiped. A new star ignites.', 'info');
              },
              'Delete everything',
            ),
        }),
      ),
    ),
  );

  // --- Export / import -----------------------------------------------------
  container.append(el('div', { class: 'branch-label', text: 'Export / Import' }));
  const importArea = el('textarea', { placeholder: 'Paste an exported save here…' });
  container.append(
    el(
      'div',
      { class: 'card' },
      el('div', { class: 'card-sub', text: 'Exports are portable text — move progress between browsers or keep backups.' }),
      el('div', { class: 'card-row' },
        el('button', {
          class: 'buy',
          text: 'Export save',
          onClick: async () => {
            const text = exportSave();
            let copied = false;
            try {
              await navigator.clipboard.writeText(text);
              copied = true;
            } catch { /* clipboard may be unavailable */ }
            showModal({
              title: 'Export Save',
              html:
                (copied ? '<p>Copied to clipboard! Backup copy below:</p>' : '<p>Copy the text below:</p>') +
                `<textarea readonly style="width:100%;min-height:110px" onclick="this.select()">${text}</textarea>`,
            });
          },
        }),
      ),
      el('div', { class: 'form-row', style: 'margin-top:8px' }, importArea),
      el('div', { class: 'card-row' },
        el('button', {
          class: 'buy',
          text: 'Import save',
          onClick: () => {
            const text = importArea.value;
            if (!text.trim()) return toast('Paste a save string first.', 'bad');
            confirmModal(
              'Import Save',
              '<p>Importing replaces your current progress with the pasted save. Continue?</p>',
              () => {
                try {
                  importSave(text);
                  importArea.value = '';
                  toast('Save imported successfully.', 'good');
                } catch (err) {
                  toast(err.message, 'bad', 6000);
                }
              },
              'Import',
            );
          },
        }),
      ),
    ),
  );

  // --- Account / cloud -----------------------------------------------------
  container.append(el('div', { class: 'branch-label', text: 'Account & Cloud Save' }));
  const accountCard = el('div', { class: 'card' });
  container.append(accountCard);
  renderAccountSection(accountCard);

  // --- Stats ---------------------------------------------------------------
  container.append(el('div', { class: 'branch-label', text: 'Statistics' }));
  const stats = el('div', { class: 'stat-grid' });
  container.append(stats);
  const sPulses = stat(stats, 'Pulses fired');
  const sComets = stat(stats, 'Comets caught');
  const sConst = stat(stats, 'Constellations');
  const sLifetime = stat(stats, 'Lifetime stardust');
  addUpdater(() => {
    sPulses.textContent = formatNumber(state.totals.pulses);
    sComets.textContent = formatNumber(state.totals.cometsCaught);
    sConst.textContent = formatNumber(state.totals.constellationsSolved);
    sLifetime.textContent = formatNumber(state.totals.stardustEarned);
  });
}

function stat(grid, label) {
  const value = el('div', { class: 'stat-value', text: '0' });
  grid.append(el('div', { class: 'card' }, el('div', { class: 'stat-label', text: label }), value));
  return value;
}

function renderAccountSection(card) {
  card.replaceChildren();

  if (api.session.loggedIn) {
    card.append(
      el('div', { class: 'account-status', text: `Signed in as ${api.session.username}` }),
      el('div', { class: 'card-sub', text: 'Cloud sync runs automatically every minute while signed in.' }),
      el('div', { class: 'card-row' },
        el('button', {
          class: 'buy',
          text: 'Save to cloud',
          onClick: async () => {
            try {
              await api.saveToCloud(serialize());
              toast('Progress saved to the cloud.', 'good');
            } catch (err) {
              toast(err.message, 'bad', 6000);
            }
          },
        }),
        el('button', {
          class: 'buy',
          text: 'Load from cloud',
          onClick: async () => {
            try {
              const save = await api.loadFromCloud();
              if (!save) return toast('No cloud save found yet.', 'info');
              confirmModal(
                'Load Cloud Save',
                '<p>This replaces your current local progress with the cloud copy. Continue?</p>',
                () => {
                  try {
                    loadIntoState(JSON.parse(save));
                    saveLocal();
                    toast('Cloud save loaded.', 'good');
                  } catch {
                    toast('Cloud save was unreadable.', 'bad');
                  }
                },
                'Load',
              );
            } catch (err) {
              toast(err.message, 'bad', 6000);
            }
          },
        }),
      ),
      el('div', { class: 'card-row' },
        el('button', {
          class: 'buy danger',
          text: 'Sign out',
          onClick: async () => {
            try {
              await api.logout();
            } catch { /* session cleared regardless */ }
            toast('Signed out. Progress stays saved locally.', 'info');
            renderAccountSection(card);
          },
        }),
      ),
    );
    return;
  }

  const username = el('input', { type: 'text', placeholder: 'Username (3+ characters)', autocomplete: 'username' });
  const password = el('input', { type: 'password', placeholder: 'Password (6+ characters)', autocomplete: 'current-password' });
  const error = el('div', { class: 'form-error' });

  const doAuth = async (fn, successMsg) => {
    error.textContent = '';
    try {
      await fn(username.value.trim(), password.value);
      toast(successMsg, 'good');
      renderAccountSection(card);
    } catch (err) {
      error.textContent = err.message;
    }
  };

  card.append(
    el('div', { class: 'card-sub', text: 'Create a free account to store progress on the server and play from anywhere.' }),
    el('div', { class: 'form-row', style: 'margin-top:8px' }, username, password),
    error,
    el('div', { class: 'card-row' },
      el('button', { class: 'buy', text: 'Sign in', onClick: () => doAuth(api.login, 'Welcome back!') }),
      el('button', { class: 'buy', text: 'Create account', onClick: () => doAuth(api.register, 'Account created — cloud saving enabled.') }),
    ),
  );
}
