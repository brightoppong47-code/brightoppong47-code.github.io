const money = n => 'GH₵ ' + Number(n).toFixed(2);
function el(tag, text) { const node = document.createElement(tag); if (text !== undefined) node.textContent = text; return node; }
export function setupPayments({ call, getSession, onPaid }) {
  const root = el('section'); root.id = 'onlinePayments'; root.className = 'historyCard'; root.hidden = true;
  document.querySelector('#historySummary').after(root);
  let version = 0, busy = false, requestId = crypto.randomUUID();
  function clear() { version++; busy = false; requestId = crypto.randomUUID(); root.replaceChildren(); root.hidden = true; }
  const current = (v, token) => v === version && token && token === getSession();
  async function downloadReceipt(reference) {
    const token = getSession(), v = version;
    try {
      const r = await call('query', 'receipt', { sessionToken: token, reference });
      if (!current(v, token)) return;
      const text = [r.company, 'ONLINE PAYMENT RECEIPT', r.receiptNumber, '', 'Customer: ' + r.customerName, 'Account: ' + r.accountNumber, 'Received: ' + r.paidAt,
        'Payment: ' + money(r.amountGhs), 'Applied to fuel credit: ' + money(r.appliedGhs), 'Awaiting finance review: ' + money(r.unallocatedGhs),
        'Fuel credit: ' + r.creditReference, 'Payment reference: ' + r.reference, 'Method: ' + r.method,
        r.status === 'review' ? 'Contact your branch about this payment. Unapplied money requires finance review; this receipt does not confirm a refund.' : 'Payment verified and applied to your fuel credit.', 'Support: 054 973 7374'].join('\n');
      const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' })), link = el('a', 'Receipt');
      link.href = url; link.download = r.receiptNumber + '.txt'; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch { if (current(v, token)) root.querySelector('[role="status"]').textContent = 'The receipt could not be loaded. Refresh and try again.'; }
  }
  async function refresh() {
    const token = getSession(); if (!token) { clear(); return; }
    const v = ++version; busy = false; root.replaceChildren(); root.hidden = false;
    const status = el('p'); status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite'); root.append(el('h3', 'Pay online & payment receipts'), status);
    const results = await Promise.allSettled([call('query', 'options', { sessionToken: token }), call('query', 'recent', { sessionToken: token })]);
    if (!current(v, token)) return;
    const options = results[0].status === 'fulfilled' ? results[0].value : { enabled: false, credits: [] };
    const rows = results[1].status === 'fulfilled' ? results[1].value : [];
    const setBusy = value => { busy = value; root.querySelectorAll('button,input,select').forEach(node => node.disabled = value); };
    async function check(reference) {
      if (busy || !current(v, token)) return; setBusy(true); status.textContent = 'Checking your payment with Paystack…';
      try {
        const result = await call('action', 'check', { sessionToken: token, reference });
        if (!current(v, token)) return;
        if (result.status === 'applied' || result.status === 'review') { await onPaid(); return; }
        status.textContent = result.status === 'failed' ? 'Checkout was unsuccessful. If your wallet was debited, contact our team before paying again.' : 'Payment is awaiting confirmation. Wait before checking again; do not pay twice.';
      } catch (error) { if (current(v, token)) status.textContent = error.message; }
      finally { if (current(v, token)) setBusy(false); }
    }
    const returned = new URL(location.href).searchParams.get('reference');
    if (/^BBV-PAY-[a-f0-9]{32}$/.test(returned || '')) { const b = el('button', 'Check returned payment'); b.type = 'button'; b.addEventListener('click', () => void check(returned)); root.append(el('p', 'Returning from checkout does not confirm payment. Check its verified status below.'), b); }
    if (options.enabled && options.credits.length && results[1].status === 'fulfilled') {
      root.append(el('p', 'Choose the fuel credit and amount to repay. Approve payment only in Paystack or your mobile money provider’s prompt. We never ask for your MoMo PIN.'));
      const form = el('form'); form.className = 'onlinePaymentForm';
      const select = el('select'); select.id = 'onlinePaymentCredit';
      for (const c of options.credits) { const option = el('option', new Date(c.dueAt).toLocaleDateString('en-GB', { timeZone: 'Africa/Accra' }) + ' · ' + money(c.remainingGhs) + ' owing · ' + c.reference.slice(-8)); option.value = c.reference; select.append(option); }
      const amount = el('input'); amount.id = 'onlinePaymentAmount'; amount.type = 'number'; amount.min = '1'; amount.step = '0.01'; amount.required = true;
      const email = el('input'); email.id = 'onlinePaymentEmail'; email.type = 'email'; email.required = true; email.maxLength = 254; email.autocomplete = 'email';
      const reset = () => { requestId = crypto.randomUUID(); };
      function changeCredit() { const c = options.credits.find(c => c.reference === select.value); amount.value = Number(c.remainingGhs).toFixed(2); amount.max = String(c.remainingGhs); reset(); }
      select.addEventListener('change', changeCredit); amount.addEventListener('input', reset); email.addEventListener('input', reset); changeCredit();
      for (const [text, input] of [['Fuel credit to repay', select], ['Payment amount (GH₵)', amount], ['Email for payment receipt', email]]) { const label = el('label', text); label.htmlFor = input.id; form.append(label, input); }
      const pay = el('button', 'Pay securely with Paystack'); pay.type = 'submit';
      form.append(el('small', 'Your email and payment amount will be sent to Paystack. Your payment credits the amount paid; gateway fees are handled by the company.'), pay);
      form.addEventListener('submit', event => {
        event.preventDefault(); if (busy || !form.reportValidity()) return; setBusy(true); status.textContent = 'Preparing your payment…';
        void (async () => { try {
          const result = await call('action', 'start', { sessionToken: token, transactionId: select.value, amountGhs: Number(amount.value), email: email.value.trim(), requestId });
          if (!current(v, token)) return;
          if (result.checkoutUrl) { const url = new URL(result.checkoutUrl); if (url.origin !== 'https://checkout.paystack.com' || url.username || url.password || url.search || url.hash) throw new Error('Unexpected checkout address. Contact our team.'); location.assign(url.href); }
          else { status.textContent = 'A checkout already exists. Check its status before paying again.'; await refresh(); }
        } catch (error) { if (current(v, token)) status.textContent = error.message; } finally { if (current(v, token)) setBusy(false); } })();
      }); root.append(form);
    } else root.append(el('p', options.enabled ? 'No fuel credit is available for online repayment. Refresh if your recent payments could not be loaded.' : 'Online checkout is being prepared. Contact your branch to arrange payment. Your balances and history remain available.'));
    for (const row of rows) {
      const card = el('article'); card.className = 'historyCard';
      card.append(el('h4', money(row.amountGhs) + ' · ' + ({ applied: 'Payment applied', pending: 'Awaiting confirmation', failed: 'Checkout unsuccessful', review: 'Contact your branch — payment review' })[row.status]), el('p', row.reference));
      if (row.paidAt) { card.append(el('p', 'Applied: ' + money(row.appliedGhs) + (row.unallocatedGhs > 0 ? ' · Awaiting review: ' + money(row.unallocatedGhs) : ''))); const b = el('button', 'Download receipt'); b.type = 'button'; b.addEventListener('click', () => void downloadReceipt(row.reference)); card.append(b); }
      if (row.status === 'pending' || row.status === 'failed') { const b = el('button', 'Check payment status'); b.type = 'button'; b.addEventListener('click', () => void check(row.reference)); card.append(b); }
      root.append(card);
    }
    if (results[1].status === 'rejected') status.textContent = 'Recent online payments could not be loaded. Refresh before starting another payment.';
  }
  return { clear, refresh, downloadReceipt };
}
