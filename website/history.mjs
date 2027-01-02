import { setupPayments } from './payments.mjs';
const money = value => 'GH₵ ' + Number(value).toLocaleString('en-GH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const date = value => value ? new Date(typeof value === 'number' ? value : String(value)).toLocaleString('en-GB', { timeZone: 'Africa/Accra', dateStyle: 'medium', timeStyle: 'short' }) + ' GMT' : '—';
const label = value => ({ pending: 'Pending', fulfilled: 'Fuel issued', rejected: 'Rejected', paid: 'Paid', overdue: 'Overdue', verified: 'Verified', disputed: 'Under review' }[value] || value);
function el(tag, text, className) { const node = document.createElement(tag); if (text !== undefined) node.textContent = text; if (className) node.className = className; return node; }
function item(parent, name, value) { const pair = el('div'); pair.append(el('dt', name), el('dd', value)); parent.append(pair); }
export function setupHistory({ call, getSession }) {
  const root = document.querySelector('#customer-history'), summary = document.querySelector('#historySummary'), list = document.querySelector('#historyEntries'), status = document.querySelector('#historyStatus'), more = document.querySelector('#historyMore');
  const tabs = [...root.querySelectorAll('[data-history]')];
  const payments = setupPayments({ call: (type, name, args) => call(type, 'websitePayments:' + name, args), getSession, onPaid: () => refresh() });
  let section = 'credits', cursor = null, version = 0, ready = false, busy = false;
  function clear() { payments.clear(); section = 'credits'; tabs.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.history === section))); version++; ready = false; busy = false; cursor = null; root.hidden = true; summary.replaceChildren(); list.replaceChildren(); status.textContent = ''; more.hidden = true; tabs.forEach(b => b.disabled = false); }
  function card(row) {
    const article = el('article', undefined, 'historyCard'), heading = el('div', undefined, 'historyCardHeading'), details = el('dl', undefined, 'historyDetails');
    if (row.kind === 'credit') {
      heading.append(el('h3', money(row.principalGhs) + ' fuel credit'), el('span', label(row.status), 'historyBadge ' + row.status));
      item(details, 'Fuel issued', date(row.issuedAt)); item(details, 'Due date', date(row.dueAt));
      item(details, 'Amount owing', money(row.remainingGhs)); item(details, 'Repayments applied', money(row.paidGhs));
      item(details, 'Interest', money(row.interestGhs) + (row.interestCollectedUpfront ? ' · collected upfront' : ' · charged'));
      item(details, 'Current penalty', money(row.penaltyGhs));
      if (row.paidAt) item(details, 'Settled', date(row.paidAt));
      if (row.penaltyPausedUntil) item(details, 'Penalty pause until', date(row.penaltyPausedUntil));
      if (row.mondayGraceUntil) item(details, 'Monday penalty grace until', date(row.mondayGraceUntil));
    } else if (row.kind === 'payment') {
      heading.append(el('h3', money(row.amountGhs) + ' payment'), el('span', 'Recorded', 'historyBadge paid'));
      item(details, 'Payment recorded', date(row.recordedAt));
      item(details, 'Method', ({ cash: 'Cash', company_momo: 'Company MoMo', staff_momo: 'Staff MoMo', paystack: 'Paystack online payment', recorded: 'Recorded by your branch' })[row.method] || 'Recorded by your branch');
      if (row.reconciliationStatus) item(details, row.method === 'paystack' ? 'Company payout reconciliation' : 'Reconciliation', label(row.reconciliationStatus));
      if (row.method === 'paystack' && row.externalReference) { item(details, 'Online payment reference', row.externalReference); const receipt = el('button', 'Download online receipt'); receipt.type = 'button'; receipt.addEventListener('click', () => void payments.downloadReceipt(row.externalReference)); article.append(receipt); }
      item(details, 'Fuel credit reference', row.creditReference);
    } else {
      heading.append(el('h3', money(row.amountGhs) + ' fuel request'), el('span', label(row.status), 'historyBadge ' + row.status));
      item(details, 'Requested', date(row.createdAt));
      if (row.token) item(details, 'Your fuel token', row.token);
      if (row.creditReference) item(details, 'Fuel credit reference', row.creditReference);
      if (row.note) item(details, 'Branch response', row.note);
    }
    item(details, 'Reference', row.reference); article.append(heading, details); return article;
  }
  async function entries(reset = true) {
    if (!ready || busy || !getSession()) return;
    const current = ++version, session = getSession(); busy = true;
    more.disabled = true; tabs.forEach(b => b.disabled = true); status.textContent = 'Loading your history…';
    if (reset) { cursor = null; list.replaceChildren(); }
    try {
      const result = await call('query', 'accountHistory', { sessionToken: session, section, paginationOpts: { numItems: 20, cursor } });
      if (current !== version || session !== getSession()) return;
      for (const row of result.page) list.append(card(row));
      cursor = result.isDone ? null : result.continueCursor; more.hidden = result.isDone;
      status.textContent = list.childElementCount ? 'Newest records first. Times shown in Ghana time (GMT).' : 'No ' + ({ credits: 'fuel credits', payments: 'payments', requests: 'online requests' })[section] + ' yet.';
    } catch (error) { if (current === version && session === getSession()) { status.textContent = error.message; more.hidden = true; } }
    finally { if (current === version) { busy = false; more.disabled = false; tabs.forEach(b => b.disabled = false); } }
  }
  async function refresh() {
    const session = getSession(); if (!session) { clear(); return; }
    const current = ++version; root.hidden = false; ready = false; busy = false;
    summary.replaceChildren(); list.replaceChildren(); more.hidden = true; status.textContent = 'Checking your customer account…';
    try {
      const data = await call('query', 'accountOverview', { sessionToken: session });
      if (current !== version || session !== getSession()) return;
      void payments.refresh();
      if (!data.ready) { tabs.forEach(b => b.disabled = true); status.textContent = 'Your registration is ' + label(data.status) + '. Financial history becomes available after your account is verified and linked by your branch.'; return; }
      ready = true; tabs.forEach(b => b.disabled = false);
      const welcome = el('div', undefined, 'historyWelcome'); welcome.append(el('h3', data.customer.name), el('p', data.customer.accountNumber + ' · ' + data.customer.branch + ' · ' + data.customer.vehiclePlate)); summary.append(welcome);
      const cards = el('div', undefined, 'accountSummary');
      for (const [name, value] of [['Amount owing', money(data.outstandingGhs)], ['Earliest due date', data.nextDueAt ? date(data.nextDueAt) : 'Nothing due'], ['Repayments recorded', money(data.repaymentsGhs)], ['Fuel credits', data.creditCount + ' total · ' + data.paidCount + ' paid']]) { const c = el('div'); c.append(el('span', name), el('strong', value)); cards.append(c); }
      summary.append(cards);
      summary.append(el('p', data.overdueCount ? data.overdueCount + ' overdue credit(s) · ' + money(data.overdueGhs) + ' outstanding. Please contact your branch to arrange repayment.' : data.outstandingGhs > 0 ? 'Your next repayment is due on ' + date(data.nextDueAt) + '.' : 'You have no outstanding fuel balance.', data.overdueCount ? 'historyAlert' : 'historyNotice'));
      if (!data.customer.active) summary.append(el('p', 'Your customer account is inactive. Your history remains available; contact your branch for help.', 'historyNotice'));
      summary.append(el('small', 'Balance checked ' + date(data.generatedAt) + '. Current penalties and approved adjustments are included. Upfront interest is shown on each credit; repayments recorded above exclude upfront interest. Refresh for the latest balance.'));
      await entries(true);
    } catch (error) { if (current === version && session === getSession()) { summary.replaceChildren(); list.replaceChildren(); status.textContent = error.message; tabs.forEach(b => b.disabled = true); } }
  }
  tabs.forEach(button => button.addEventListener('click', () => { if (busy) return; section = button.dataset.history; tabs.forEach(b => b.setAttribute('aria-pressed', String(b === button))); void entries(true); }));
  more.addEventListener('click', () => void entries(false));
  document.querySelector('#refreshHistory').addEventListener('click', () => void refresh());
  return { clear, refresh };
}
