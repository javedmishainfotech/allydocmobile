// Port of AllyDocReactApp's PrintableInvoiceDocument.jsx layout into a plain HTML string for
// `expo-print` (no live DOM/html2canvas on mobile, so no html2pdf.js / hidden-iframe trick - the
// generated string is handed straight to `Print.printToFileAsync`, same pattern as
// prescriptionPrintHtml.js).

const safeText = (value) => {
  const text = value === undefined || value === null ? '' : String(value).trim();
  return text || '—';
};

const formatMoney = (amount) => `$${Number(amount || 0).toFixed(2)}`;

function formatDate(value) {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function formatDateTime(value) {
  const date = value ? new Date(value) : new Date();
  if (Number.isNaN(date.getTime())) return '—';
  return `${formatDate(date)} ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function statusStyle(status) {
  const normalized = String(status || '').toLowerCase();
  if (normalized === 'success') return { bg: '#f0fdf4', color: '#15803d', label: 'PAID' };
  if (normalized === 'failure') return { bg: '#fee2e2', color: '#b91c1c', label: 'FAILED' };
  return { bg: '#fef3c7', color: '#92400e', label: 'PENDING' };
}

/** @param {object} invoice - `GetPaymentInvoice` response data, same shape web's PrintableInvoiceDocument reads. */
export function buildInvoicePrintHtml(invoice) {
  const inv = invoice || {};
  const isSubscription = !!inv.subscriptionPlanName || String(inv.paymentType || '').toLowerCase().includes('subscription');
  const allowed = inv.subscriptionAllowedAppointments;
  const used = inv.subscriptionUsedAppointments;
  const remaining = allowed != null && used != null ? Math.max(0, Number(allowed) - Number(used)) : null;
  const hasCardDetails = !!(inv.cardType || inv.cardLast4 || inv.gatewayTransId);
  const amountFormatted = formatMoney(inv.amount);
  const status = statusStyle(inv.status);
  const description = isSubscription
    ? `${safeText(inv.subscriptionPlanName)} - ${safeText(inv.paymentType)}`
    : safeText(inv.paymentType);

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  @page { size: A4; margin: 10mm; }
  body { font-family: Helvetica, Arial, sans-serif; color: #1f2937; font-size: 12px; background: #ffffff; }
  table { width: 100%; border-collapse: collapse; }
  .header-row td { vertical-align: top; }
  .brand { font-size: 22px; font-weight: 800; color: #0f172a; }
  .doc-title { font-size: 28px; font-weight: 800; color: #0f172a; letter-spacing: 0.04em; text-align: right; }
  .status-pill { display: inline-block; margin-top: 6px; padding: 4px 14px; border-radius: 20px; font-size: 11px; font-weight: 800; letter-spacing: 0.04em; background: ${status.bg}; color: ${status.color}; }
  .contact { font-size: 12.5px; color: #64748b; }
  .amount-box { background: #eff6ff; border: 1px solid #dbeafe; border-radius: 10px; padding: 12px 24px; text-align: center; }
  .amount-label { font-size: 11px; color: #64748b; font-weight: 600; margin-bottom: 4px; }
  .amount-value { font-size: 24px; font-weight: 800; color: #1d4ed8; }
  .divider { height: 1px; background: #e5e7eb; margin: 16px 0; }
  .summary-strip td { width: 25%; vertical-align: top; padding-right: 10px; }
  .summary-label { font-size: 10.5px; color: #64748b; margin-bottom: 4px; }
  .summary-value { font-size: 13px; font-weight: 700; color: #1f2937; }
  .section-card { border: 1px solid #e2e8f0; background: #f8fafc; border-radius: 10px; padding: 16px; margin-bottom: 14px; }
  .section-title { font-size: 14px; font-weight: 800; color: #1d4ed8; margin-bottom: 10px; }
  .field-label { font-size: 10.5px; color: #64748b; margin-bottom: 3px; }
  .field-value { font-size: 13px; font-weight: 700; color: #1f2937; margin-bottom: 8px; }
  .billed-name { font-size: 14px; font-weight: 700; color: #1f2937; margin-bottom: 6px; }
  .billed-meta { font-size: 12.5px; color: #64748b; margin-bottom: 3px; }
  .summary-table th { background: #0f172a; color: #ffffff; text-align: left; padding: 10px 12px; font-size: 11px; font-weight: 700; }
  .summary-table th.amount, .summary-table td.amount { text-align: right; }
  .summary-table td { padding: 12px; font-size: 13px; border-bottom: 1px solid #e5e7eb; }
  .total-row td { font-weight: 800; color: #1d4ed8; background: #eff6ff; }
  .footer { background: #eff6ff; border-radius: 10px; margin-top: 6px; }
  .footer td { padding: 18px; vertical-align: top; }
  .footer-title { font-size: 14px; font-weight: 800; color: #0f172a; margin-bottom: 6px; }
  .footer-text { font-size: 12px; color: #64748b; }
  .footer-right { text-align: right; }
</style>
</head>
<body>
  <table class="header-row">
    <tr>
      <td><div class="brand">AllyDoc</div></td>
      <td style="text-align:right;">
        <div class="doc-title">INVOICE</div>
        <span class="status-pill">${escapeHtml(status.label)}</span>
      </td>
    </tr>
  </table>

  <table style="margin-top: 16px;">
    <tr>
      <td style="width: 55%; vertical-align: top;">
        <div class="contact">support@mishainfotech.com</div>
      </td>
      <td style="width: 45%; text-align: right;">
        <table style="margin-left: auto; width: auto;"><tr><td class="amount-box">
          <div class="amount-label">Amount Paid</div>
          <div class="amount-value">${escapeHtml(amountFormatted)}</div>
        </td></tr></table>
      </td>
    </tr>
  </table>

  <div class="divider"></div>

  <table class="summary-strip">
    <tr>
      <td><div class="summary-label">Invoice No.</div><div class="summary-value">${escapeHtml(safeText(inv.invoiceNumber))}</div></td>
      <td><div class="summary-label">Payment Date</div><div class="summary-value">${escapeHtml(formatDate(inv.paymentDate))}</div></td>
      <td><div class="summary-label">Payment Type</div><div class="summary-value">${escapeHtml(safeText(inv.paymentType))}</div></td>
      <td><div class="summary-label">Transaction No.</div><div class="summary-value">${escapeHtml(safeText(inv.transactionNumber))}</div></td>
    </tr>
  </table>

  <table>
    <tr>
      <td style="width: ${hasCardDetails ? '49%' : '100%'}; vertical-align: top;">
        <div class="section-card">
          <div class="section-title">Billed To</div>
          <div class="billed-name">${escapeHtml(safeText(inv.patientName))}</div>
          <div class="billed-meta">${escapeHtml(safeText(inv.patientEmail))}</div>
          <div class="billed-meta">${escapeHtml(safeText(inv.patientPhone))}</div>
        </div>
      </td>
      ${hasCardDetails ? '<td style="width: 2%;"></td>' : ''}
      ${
        hasCardDetails
          ? `<td style="width: 49%; vertical-align: top;">
        <div class="section-card">
          <div class="section-title">Payment Details</div>
          <table>
            <tr>
              <td style="width: 50%;"><div class="field-label">Payment Method</div><div class="field-value">${escapeHtml(safeText(inv.cardType))}</div></td>
              <td style="width: 50%;"><div class="field-label">Card Number</div><div class="field-value">${inv.cardLast4 ? `•••• •••• •••• ${escapeHtml(inv.cardLast4)}` : '—'}</div></td>
            </tr>
            <tr>
              <td><div class="field-label">Cardholder</div><div class="field-value">${escapeHtml(safeText(inv.cardholderName))}</div></td>
              <td><div class="field-label">Gateway Txn ID</div><div class="field-value">${escapeHtml(safeText(inv.gatewayTransId))}</div></td>
            </tr>
          </table>
        </div>
      </td>`
          : ''
      }
    </tr>
  </table>

  ${
    isSubscription
      ? `<div class="section-card">
    <div class="section-title">Subscription Details</div>
    <table>
      <tr>
        <td style="width: 33%;"><div class="field-label">Plan</div><div class="field-value">${escapeHtml(safeText(inv.subscriptionPlanName))}</div></td>
        <td style="width: 33%;"><div class="field-label">Valid From</div><div class="field-value">${escapeHtml(formatDate(inv.subscriptionValidFrom))}</div></td>
        <td style="width: 33%;"><div class="field-label">Valid Till</div><div class="field-value">${escapeHtml(formatDate(inv.subscriptionValidTill))}</div></td>
      </tr>
      <tr>
        <td><div class="field-label">Allowed Appointments</div><div class="field-value">${escapeHtml(safeText(allowed))}</div></td>
        <td><div class="field-label">Used Appointments</div><div class="field-value">${escapeHtml(safeText(used))}</div></td>
        <td><div class="field-label">Remaining Appointments</div><div class="field-value">${escapeHtml(remaining == null ? '—' : String(remaining))}</div></td>
      </tr>
    </table>
  </div>`
      : ''
  }

  <div class="section-card">
    <div class="section-title">Invoice Summary</div>
    <table class="summary-table">
      <thead>
        <tr><th>#</th><th>Description</th><th class="amount">Amount</th></tr>
      </thead>
      <tbody>
        <tr>
          <td>1</td>
          <td>${escapeHtml(description)}</td>
          <td class="amount">${escapeHtml(amountFormatted)}</td>
        </tr>
        <tr class="total-row">
          <td colspan="2">Total Paid</td>
          <td class="amount">${escapeHtml(amountFormatted)}</td>
        </tr>
      </tbody>
    </table>
  </div>

  <table class="footer">
    <tr>
      <td style="width: 65%;">
        <div class="footer-title">Thank you for choosing AllyDoc.</div>
        <div class="footer-text">If you have any questions about this invoice, please contact support@mishainfotech.com</div>
      </td>
      <td class="footer-right" style="width: 35%;">
        <div class="footer-text">Generated on</div>
        <div class="field-value">${escapeHtml(formatDateTime())}</div>
        <div class="footer-text" style="font-weight: 700; color: #0f172a;">Powered by AllyDoc</div>
      </td>
    </tr>
  </table>
</body>
</html>`;
}
