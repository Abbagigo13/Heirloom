const STORAGE_KEY = 'heirloom-dashboard-v1';
const VIEWS = ['overview', 'vault', 'heir', 'activity', 'settings'];
// Sample address the simulated heir picks when signing a claim. The contract stores no payout address at registration.
const DEMO_PAYOUT = '0x3d2b8a4c7e9f105b6d2a8c4e7f913b5d2a6c8e4f';
const PAGE_TITLES = { overview: 'Overview', vault: 'Vault', heir: 'Heir', activity: 'Activity', settings: 'Settings' };

function defaultState() {
  return {
    version: 1,
    day: 1,
    lastCheckInDay: 1,
    inactivityDays: 90,
    challengeDays: 30,
    epoch: 1,
    balance: 2.4,
    released: false,
    ownerHash: '0x8f4d2c9a7e1b6f03d8c5a492e7b6104d2f8c3a9b7e156d04c2f8a6913b21a9f3',
    heir: {
      name: 'Alex Morgan',
      keyHash: '0x7a9c4e2b8d6f103a5c7e9b2d4f6183a0c5e7b9d2f4a6183c0e5b7d9f2a4c42ea',
      initials: 'AM'
    },
    claim: null,
    pendingWithdrawal: null,
    preferences: { notifications: true, guidance: true },
    activity: [
      { id: 'sample-3', type: 'checkin', title: 'Owner checked in', details: 'Inactivity clock restarted · epoch 1', day: 1, status: 'Completed' },
      { id: 'sample-2', type: 'heir', title: 'Heir registered', details: 'Alex Morgan · SLH-DSA key hash committed', day: 1, status: 'Completed' },
      { id: 'sample-1', type: 'deposit', title: 'Vault funded', details: '2.40 OKB deposited into the simulated vault', day: 1, status: 'Completed' }
    ]
  };
}

function loadState() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return defaultState();
    const parsed = JSON.parse(stored);
    const base = defaultState();
    return {
      ...base,
      ...parsed,
      heir: { ...base.heir, ...(parsed.heir || {}) },
      preferences: { ...base.preferences, ...(parsed.preferences || {}) },
      activity: Array.isArray(parsed.activity) ? parsed.activity : base.activity
    };
  } catch {
    return defaultState();
  }
}

let state = loadState();
let activityFilter = 'all';
let confirmResolver = null;
const mobileQuery = window.matchMedia('(max-width: 820px)');

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const escapeHtml = (value) => String(value).replace(/[&<>'"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[char]));
const shortValue = (value, start = 6, end = 4) => value.length > start + end + 2 ? `${value.slice(0, start)}…${value.slice(-end)}` : value;
const formatAmount = (amount) => `${Number(amount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} OKB`;
const formatDay = (day) => `Day ${String(day).padStart(2, '0')}`;

function saveState() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch { /* Storage can be unavailable in private contexts. */ }
}

function getStatus() {
  if (state.released) return { key: 'released', label: 'Released', step: 3, progress: 100 };
  if (state.claim) return { key: 'claimed', label: 'Claimed', step: 2, progress: 70 };
  if (state.day >= state.lastCheckInDay + state.inactivityDays) return { key: 'inactive', label: 'Inactive', step: 1, progress: 38 };
  return { key: 'protected', label: 'Protected', step: 0, progress: 8 };
}

function addActivity(type, title, details, status = 'Completed') {
  state.activity.unshift({ id: `${Date.now()}-${state.activity.length}`, type, title, details, day: state.day, status });
  state.activity = state.activity.slice(0, 60);
}

function toast(title, message, type = 'success') {
  const region = $('#toast-region');
  while (region.children.length >= 3) region.firstElementChild.remove();
  const item = document.createElement('div');
  item.className = `toast ${type}`;
  item.innerHTML = `<svg><use href="#i-${type === 'error' ? 'close' : 'check'}"/></svg><div><strong>${escapeHtml(title)}</strong><p>${escapeHtml(message)}</p></div>`;
  region.append(item);
  setTimeout(() => item.remove(), 4200);
}

function askConfirmation({ title, text, confirmLabel = 'Confirm', danger = false }) {
  $('#confirm-title').textContent = title;
  $('#confirm-text').textContent = text;
  const button = $('#confirm-button');
  button.textContent = confirmLabel;
  button.className = `button ${danger ? 'button-danger' : 'button-ember'}`;
  const dialog = $('#confirm-dialog');
  dialog.returnValue = 'cancel';
  dialog.showModal();
  return new Promise((resolve) => { confirmResolver = resolve; });
}

const activityIcons = { deposit: 'plus', checkin: 'reset', claim: 'key', withdrawal: 'arrow', heir: 'key', system: 'clock' };

function activityMarkup(item) {
  return `<div class="activity-item"><span class="activity-icon"><svg><use href="#i-${activityIcons[item.type] || 'activity'}"/></svg></span><div class="activity-copy"><strong><span class="sim-chip">Simulated</span>${escapeHtml(item.title)}</strong><small>${escapeHtml(item.details)}</small></div><span class="activity-meta">${formatDay(item.day)}</span></div>`;
}

function renderActivity() {
  $('#overview-activity').innerHTML = state.activity.slice(0, 4).map(activityMarkup).join('');
  const filtered = activityFilter === 'all' ? state.activity : state.activity.filter((item) => item.type === activityFilter);
  $('#activity-body').innerHTML = filtered.map((item) => `<div class="activity-row" role="row"><div class="activity-event" role="cell"><span class="activity-icon"><svg><use href="#i-${activityIcons[item.type] || 'activity'}"/></svg></span><span class="sim-chip">Simulated</span>${escapeHtml(item.title)}</div><div class="activity-details" role="cell">${escapeHtml(item.details)}</div><span class="activity-day" role="cell">${formatDay(item.day)}</span><span class="activity-status" role="cell">${escapeHtml(item.status)}</span></div>`).join('');
  $('#activity-count').textContent = `${filtered.length} event${filtered.length === 1 ? '' : 's'}`;
  $('#activity-empty').hidden = filtered.length > 0;
}

function render() {
  const status = getStatus();
  const remaining = Math.max(0, state.lastCheckInDay + state.inactivityDays - state.day);
  const statusClass = status.key === 'protected' ? '' : status.key === 'inactive' ? 'warning' : status.key === 'claimed' ? 'ember' : 'neutral';

  $('#overview-status').textContent = status.label;
  $('#overview-status-note').textContent = status.key === 'protected' ? 'Owner is checking in' : status.key === 'inactive' ? 'Heir may start a claim' : status.key === 'claimed' ? 'Challenge window open' : 'Simulated payout complete';
  $('#overview-balance').textContent = formatAmount(state.balance);
  $('#overview-countdown').textContent = status.key === 'protected' ? `${remaining} days` : status.key === 'inactive' ? 'Elapsed' : status.key === 'claimed' ? `${Math.max(0, state.claim.startedAt + state.challengeDays - state.day)} days` : 'Complete';
  $('#overview-countdown-note').textContent = status.key === 'claimed' ? 'Challenge remaining' : status.key === 'released' ? 'Lifecycle complete' : 'Inactivity window';
  $('#overview-heir').textContent = '1 heir';
  $('#overview-heir-name').textContent = state.heir.name;

  const badge = $('#lifecycle-badge');
  badge.textContent = status.label;
  badge.className = `status-badge ${statusClass}`;
  $('#lifecycle-status').textContent = status.label;
  $('#lifecycle-day').textContent = String(state.day).padStart(2, '0');
  $('#lifecycle-progress').style.width = `${status.progress}%`;
  $$('[data-lifecycle-step]').forEach((step) => {
    const index = Number(step.dataset.lifecycleStep);
    step.classList.toggle('is-active', index === status.step);
    step.classList.toggle('is-complete', index < status.step);
  });

  const help = {
    protected: 'The owner is active. The heir cannot start a claim yet.',
    inactive: 'The inactivity window has elapsed. The heir can start a signed claim, or the owner can check in.',
    claimed: 'A signed heir claim is active. The owner can still cancel it by checking in before the challenge window closes.',
    released: 'The challenge window closed and the simulated balance was released to the signed heir payout address.'
  };
  $('#lifecycle-help').textContent = help[status.key];
  $('#lifecycle-help').hidden = !state.preferences.guidance;
  const primaryLabels = { protected: 'Advance 90 days', inactive: 'Heir starts claim', claimed: 'Complete challenge', released: 'Run it again' };
  $('#lifecycle-primary').innerHTML = `${primaryLabels[status.key]} <svg><use href="#i-arrow"/></svg>`;
  $('#overview-checkin').hidden = !['inactive', 'claimed'].includes(status.key);

  const nextActions = {
    protected: ['Keep your vault active', 'Check in before the inactivity window closes to reset the timer.'],
    inactive: ['Choose the next step', 'The heir can begin a claim, or the owner can restore protection with a check-in.'],
    claimed: ['Review the challenge', 'The owner can cancel the claim now. Otherwise, the heir can complete it after 30 days.'],
    released: ['Start a new story', 'Reset the simulation to explore the lifecycle again with a fresh sample vault.']
  };
  $('#next-action-title').textContent = nextActions[status.key][0];
  $('#next-action-text').textContent = nextActions[status.key][1];

  $('#vault-status').textContent = status.label;
  $('#vault-status').className = `status-badge ${statusClass}`;
  $('#vault-owner-hash').textContent = shortValue(state.ownerHash);
  $('#vault-epoch').textContent = state.epoch;
  $('#vault-last-checkin').textContent = formatDay(state.lastCheckInDay);

  const pending = state.pendingWithdrawal;
  $('#pending-withdrawal-card').hidden = !pending;
  if (pending) {
    $('#pending-to').textContent = shortValue(pending.to, 10, 6);
    $('#pending-amount').textContent = formatAmount(pending.amount);
    $('#pending-after').textContent = formatDay(pending.scheduledAt + state.challengeDays);
    $('#execute-withdrawal').disabled = Boolean(state.claim) || state.day < pending.scheduledAt + state.challengeDays;
  }
  $('#withdrawal-form button[type="submit"]').disabled = Boolean(state.claim) || Boolean(pending) || state.balance <= 0;
  $('#deposit-amount').disabled = state.released;
  $('#deposit-form button[type="submit"]').disabled = state.released;

  $('#heir-status').textContent = state.claim ? 'Claim active' : 'Registered';
  $('#heir-status').className = `status-badge ${state.claim ? 'ember' : ''}`;
  $('#heir-profile-name').textContent = state.heir.name;
  $('.heir-avatar').textContent = state.heir.initials || state.heir.name.split(/\s+/).map((part) => part[0]).join('').slice(0, 2).toUpperCase();
  $('#heir-key-hash').textContent = shortValue(state.heir.keyHash, 10, 6);
  $('#heir-payout').textContent = state.claim ? shortValue(state.claim.payout, 10, 6) : 'Chosen when a claim is signed';
  $('#heir-claim-state').textContent = state.claim ? `Claim #${state.claim.id} active` : 'No active claim';
  $('#heir-form button[type="submit"]').disabled = Boolean(state.claim);

  $('#pref-notifications').checked = state.preferences.notifications;
  $('#pref-guidance').checked = state.preferences.guidance;
  $('#notification-button').hidden = !state.preferences.notifications;
  if (!state.preferences.notifications) closeNotifications();
  renderActivity();
}

function setView(view, updateHash = true) {
  const target = VIEWS.includes(view) ? view : 'overview';
  VIEWS.forEach((name) => {
    const section = $(`#view-${name}`);
    section.hidden = name !== target;
    section.classList.toggle('is-active', name === target);
  });
  $$('[data-view]').forEach((link) => {
    const active = link.dataset.view === target;
    link.classList.toggle('is-active', active);
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  $('#page-title').textContent = PAGE_TITLES[target];
  document.title = `${PAGE_TITLES[target]} — Heirloom`;
  if (updateHash && location.hash !== `#${target}`) location.hash = target;
  closeMobileNav();
}

function openMobileNav() {
  $('#sidebar').classList.add('is-open');
  $('#sidebar-overlay').hidden = false;
  $('#menu-button').setAttribute('aria-expanded', 'true');
  $('#menu-button').setAttribute('aria-label', 'Close navigation');
  document.body.classList.add('nav-open');
  syncSidebarAccessibility();
  requestAnimationFrame(() => $('.side-nav a', $('#sidebar'))?.focus());
}

function closeMobileNav(restoreFocus = false) {
  const wasOpen = $('#sidebar').classList.contains('is-open');
  $('#sidebar').classList.remove('is-open');
  $('#sidebar-overlay').hidden = true;
  $('#menu-button').setAttribute('aria-expanded', 'false');
  $('#menu-button').setAttribute('aria-label', 'Open navigation');
  document.body.classList.remove('nav-open');
  syncSidebarAccessibility();
  if (restoreFocus && wasOpen) $('#menu-button').focus();
}

function syncSidebarAccessibility() {
  const sidebar = $('#sidebar');
  const hiddenOnMobile = mobileQuery.matches && !sidebar.classList.contains('is-open');
  sidebar.inert = hiddenOnMobile;
  if (hiddenOnMobile) sidebar.setAttribute('aria-hidden', 'true');
  else sidebar.removeAttribute('aria-hidden');
}

function closeNotifications() {
  $('#notification-panel').hidden = true;
  $('#notification-button').setAttribute('aria-expanded', 'false');
}

async function resetDemo() {
  const confirmed = await askConfirmation({ title: 'Reset the simulation?', text: 'This restores the sample vault, heir, balance, and activity history in this browser.', confirmLabel: 'Reset simulation', danger: true });
  if (!confirmed) return;
  state = defaultState();
  activityFilter = 'all';
  $$('[data-filter]').forEach((button) => button.classList.toggle('is-active', button.dataset.filter === 'all'));
  saveState();
  render();
  toast('Simulation reset', 'The sample vault has been restored.');
}

async function handleLifecyclePrimary() {
  const status = getStatus().key;
  if (status === 'protected') {
    state.day = state.lastCheckInDay + state.inactivityDays;
    addActivity('system', 'Inactivity window elapsed', `${state.inactivityDays} days without an owner check-in`, 'Elapsed');
    saveState();
    render();
    toast('Vault inactive', 'The heir can now start a claim, or the owner can check in.');
    return;
  }
  if (status === 'inactive') {
    if (state.pendingWithdrawal) {
      addActivity('withdrawal', 'Withdrawal superseded', 'An eligible heir claim cancelled the pending owner withdrawal', 'Cancelled');
      state.pendingWithdrawal = null;
    }
    state.claim = { id: state.epoch * 1000 + state.activity.length, payout: DEMO_PAYOUT, startedAt: state.day, epoch: state.epoch };
    addActivity('claim', 'Heir claim started', `Claim #${state.claim.id} · payout ${shortValue(DEMO_PAYOUT, 6, 4)} signed by heir · ${state.challengeDays}-day window`, 'Active');
    saveState();
    render();
    toast('Claim started', 'The challenge window is open. The owner can still cancel with a check-in.');
    return;
  }
  if (status === 'claimed') {
    state.day = state.claim.startedAt + state.challengeDays;
    const claimId = state.claim.id;
    state.balance = 0;
    state.released = true;
    state.claim = null;
    addActivity('claim', 'Heir payout completed', `Claim #${claimId} · remaining balance released`, 'Completed');
    saveState();
    render();
    toast('Payout complete', 'The simulated vault balance was released to the signed heir address.');
    return;
  }
  await resetDemo();
}

async function handleCheckIn() {
  if (!['inactive', 'claimed'].includes(getStatus().key)) return;
  const hadClaim = Boolean(state.claim);
  state.lastCheckInDay = state.day;
  state.epoch += 1;
  state.claim = null;
  addActivity('checkin', 'Owner checked in', hadClaim ? 'Active claim cancelled · epoch advanced' : 'Inactivity clock restarted', 'Completed');
  saveState();
  render();
  toast('Check-in complete', hadClaim ? 'The claim was cancelled and the epoch advanced.' : 'The inactivity clock has restarted.');
}

$('#lifecycle-primary').addEventListener('click', handleLifecyclePrimary);
$('#overview-checkin').addEventListener('click', handleCheckIn);
$('#overview-reset').addEventListener('click', resetDemo);
$('#settings-reset').addEventListener('click', resetDemo);

$('#deposit-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const amount = Number($('#deposit-amount').value);
  const error = $('#deposit-error');
  if (!Number.isFinite(amount) || amount <= 0) {
    error.textContent = 'Enter an amount greater than 0.';
    $('#deposit-amount').focus();
    return;
  }
  error.textContent = '';
  state.balance = Math.round((state.balance + amount) * 100) / 100;
  addActivity('deposit', 'Simulated deposit', `${formatAmount(amount)} added to the simulated vault`, 'Completed');
  saveState();
  render();
  event.target.reset();
  toast('Deposit simulated', `${formatAmount(amount)} was added to the simulated balance. Nothing was sent on-chain.`);
});

$('#withdrawal-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const to = $('#withdrawal-to').value.trim();
  const amount = Number($('#withdrawal-amount').value);
  const error = $('#withdrawal-error');
  if (!/^0x[a-fA-F0-9]{40}$/.test(to)) {
    error.textContent = 'Enter a valid 0x address with 40 hexadecimal characters.';
    $('#withdrawal-to').focus();
    return;
  }
  if (!Number.isFinite(amount) || amount <= 0 || amount > state.balance) {
    error.textContent = 'Enter an amount greater than 0 and no larger than the vault balance.';
    $('#withdrawal-amount').focus();
    return;
  }
  if (state.claim || state.pendingWithdrawal) {
    error.textContent = 'A claim or withdrawal is already active.';
    return;
  }
  error.textContent = '';
  const confirmed = await askConfirmation({ title: 'Schedule withdrawal?', text: `${formatAmount(amount)} will be locked for ${shortValue(to, 10, 6)} and can execute after the ${state.challengeDays}-day challenge period.`, confirmLabel: 'Schedule withdrawal' });
  if (!confirmed) return;
  state.pendingWithdrawal = { to, amount, scheduledAt: state.day, nonce: state.epoch * 1000 + state.activity.length };
  addActivity('withdrawal', 'Withdrawal scheduled', `${formatAmount(amount)} to ${shortValue(to, 10, 6)} · executes ${formatDay(state.day + state.challengeDays)}`, 'Pending');
  saveState();
  render();
  event.target.reset();
  toast('Withdrawal scheduled', 'The recipient and amount are fixed until execution or cancellation.');
});

$('#execute-withdrawal').addEventListener('click', async () => {
  const pending = state.pendingWithdrawal;
  if (!pending || state.claim || state.day < pending.scheduledAt + state.challengeDays) return;
  const confirmed = await askConfirmation({ title: 'Execute withdrawal?', text: `${formatAmount(pending.amount)} will be sent to ${shortValue(pending.to, 10, 6)} in this simulation.`, confirmLabel: 'Execute withdrawal' });
  if (!confirmed) return;
  state.balance = Math.round((state.balance - pending.amount) * 100) / 100;
  state.pendingWithdrawal = null;
  addActivity('withdrawal', 'Withdrawal completed', `${formatAmount(pending.amount)} sent to ${shortValue(pending.to, 10, 6)}`, 'Completed');
  saveState();
  render();
  toast('Withdrawal complete', 'The simulated balance and activity timeline were updated.');
});

$('#cancel-withdrawal').addEventListener('click', async () => {
  if (!state.pendingWithdrawal) return;
  const confirmed = await askConfirmation({ title: 'Cancel withdrawal?', text: 'The scheduled recipient and amount will be discarded. The funds remain in the simulated vault.', confirmLabel: 'Cancel withdrawal', danger: true });
  if (!confirmed) return;
  state.pendingWithdrawal = null;
  addActivity('withdrawal', 'Withdrawal cancelled', 'Owner cancelled the pending withdrawal', 'Cancelled');
  saveState();
  render();
  toast('Withdrawal cancelled', 'The funds remain in the simulated vault.');
});

$('#heir-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const name = $('#heir-name').value.trim();
  const keyHash = $('#heir-hash').value.trim();
  const error = $('#heir-error');
  if (state.claim) {
    error.textContent = 'The heir cannot be changed while a claim is active.';
    return;
  }
  if (name.length < 2) {
    error.textContent = 'Enter the heir name.';
    $('#heir-name').focus();
    return;
  }
  if (!/^0x[a-fA-F0-9]{64}$/.test(keyHash)) {
    error.textContent = 'Enter a 0x public-key hash with 64 hexadecimal characters.';
    $('#heir-hash').focus();
    return;
  }
  error.textContent = '';
  const confirmed = await askConfirmation({ title: 'Replace the heir?', text: `${name} will become the registered simulated heir. In production, this requires an owner ML-DSA signature.`, confirmLabel: 'Update heir' });
  if (!confirmed) return;
  state.heir = { name, keyHash, initials: name.split(/\s+/).map((part) => part[0]).join('').slice(0, 2).toUpperCase() };
  addActivity('heir', 'Heir updated', `${name} · new SLH-DSA key hash committed`, 'Completed');
  saveState();
  render();
  event.target.reset();
  toast('Heir updated', 'The simulated heir key commitment was replaced.');
});

$('#preferences-form').addEventListener('submit', (event) => {
  event.preventDefault();
  state.preferences.notifications = $('#pref-notifications').checked;
  state.preferences.guidance = $('#pref-guidance').checked;
  saveState();
  render();
  toast('Preferences saved', 'Your local dashboard preferences were updated.');
});

$$('[data-filter]').forEach((button) => button.addEventListener('click', () => {
  activityFilter = button.dataset.filter;
  $$('[data-filter]').forEach((item) => item.classList.toggle('is-active', item === button));
  renderActivity();
}));

$('#export-activity').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(state.activity, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'heirloom-simulation-activity.json';
  link.click();
  URL.revokeObjectURL(url);
  toast('Activity exported', 'The simulated activity log was downloaded as JSON.');
});

$('#menu-button').addEventListener('click', () => $('#sidebar').classList.contains('is-open') ? closeMobileNav(true) : openMobileNav());
$('#sidebar-overlay').addEventListener('click', () => closeMobileNav(true));
$('#notification-button').addEventListener('click', () => {
  const panel = $('#notification-panel');
  panel.hidden = !panel.hidden;
  $('#notification-button').setAttribute('aria-expanded', String(!panel.hidden));
});
$('#mark-read').addEventListener('click', () => {
  $('#notification-dot').hidden = true;
  closeNotifications();
  toast('Notifications read', 'There are no unread simulation notifications.');
});
document.addEventListener('click', (event) => {
  if (!event.target.closest('.notification-wrap')) closeNotifications();
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    if ($('#sidebar').classList.contains('is-open')) closeMobileNav(true);
    closeNotifications();
    return;
  }
  if (event.key === 'Tab' && mobileQuery.matches && $('#sidebar').classList.contains('is-open')) {
    const focusable = $$('a, button, input, [tabindex]:not([tabindex="-1"])', $('#sidebar')).filter((element) => !element.disabled && element.getClientRects().length);
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }
});
$('#confirm-dialog').addEventListener('close', () => {
  const confirmed = $('#confirm-dialog').returnValue === 'confirm';
  if (confirmResolver) confirmResolver(confirmed);
  confirmResolver = null;
});
$('#confirm-dialog').addEventListener('click', (event) => {
  if (event.target === $('#confirm-dialog')) {
    const rect = $('#confirm-dialog').getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) $('#confirm-dialog').close('cancel');
  }
});

window.addEventListener('hashchange', () => {
  setView(location.hash.slice(1), false);
  window.scrollTo({ top: 0, behavior: 'auto' });
  $('#dashboard-content').focus({ preventScroll: true });
});
mobileQuery.addEventListener('change', () => {
  if (!mobileQuery.matches) closeMobileNav();
  else syncSidebarAccessibility();
});
syncSidebarAccessibility();
setView(location.hash.slice(1) || 'overview', false);
render();
