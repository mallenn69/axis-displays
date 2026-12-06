// Explicit, device-local preview mode. Never infer test traffic from a missing ad tag.
const key = 'axis-book-testing';
let active = false;
const choice = new URLSearchParams(location.search).get('testing');
try {
  if (choice === '1') localStorage.setItem(key, 'yes');
  if (choice === '0') localStorage.removeItem(key);
  active = localStorage.getItem(key) === 'yes';
} catch { active = choice === '1'; }
export function isTestMode() {
  try { return localStorage.getItem(key) === 'yes'; } catch { return active; }
}
export function showTestNotice() {
  if (!isTestMode() || document.querySelector('#testing-notice')) return;
  const notice = document.createElement('aside');
  notice.id = 'testing-notice';
  notice.setAttribute('role', 'status');
  notice.textContent = 'Test mode — booking previews only. No leads, notifications, Meta, Clarity or funnel analytics are sent. ';
  const exit = document.createElement('a');
  const url = new URL(location.href);
  url.searchParams.set('testing', '0');
  exit.href = url.href;
  exit.textContent = 'Exit test mode';
  notice.appendChild(exit);
  document.querySelector('header')?.after(notice);
}
