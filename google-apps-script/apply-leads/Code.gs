/**
 * EPM landing page – apply form leads → Google Sheet
 *
 * Deploy as a Web App (Execute as: Me, Who has access: Anyone).
 * The Web App URL is public (it ships in the page), so this script:
 *   - only ever APPENDS / marks rows; it never returns sheet data
 *   - re-validates every field server-side and drops anything malformed
 *   - silently drops bot submissions caught by the honeypot field
 *   - rate-limits globally and de-duplicates repeat submits
 *   - neutralises spreadsheet formula injection (=, +, -, @ …)
 *
 * See README.md in this folder for setup steps.
 */

const SHEET_NAME = 'Leads';
const HEADERS = ['Thời gian', 'Họ và tên', 'Số điện thoại', 'Email', 'Liên hệ sau', 'Trang', 'Lead ID'];
const COL = { time: 1, name: 2, phone: 3, email: 4, contactLater: 5, page: 6, leadId: 7 };

const MAX_BODY_BYTES = 2048;
const MAX_PER_MINUTE = 30; // global cap across all visitors
const DUPLICATE_WINDOW_SEC = 120; // same phone+email within this window is ignored
const LEAD_ID_SEARCH_ROWS = 500; // how far back "Liên hệ sau" looks for its row

function doPost(e) {
  try {
    handle_(e);
  } catch (err) {
    console.error(err);
  }
  // Always the same answer: never leak why a request was dropped.
  return ContentService.createTextOutput('ok');
}

function handle_(e) {
  const raw = e && e.postData && e.postData.contents;
  if (!raw || raw.length > MAX_BODY_BYTES) return;

  let data;
  try {
    data = JSON.parse(raw);
  } catch (_) {
    return;
  }
  if (!data || typeof data !== 'object') return;

  // Honeypot: real users never see or fill this field.
  if (data.website) return;

  const lead = validate_(data);
  if (!lead) return;

  if (!allowByRateLimit_()) return;

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return;
  try {
    const sheet = getSheet_();
    if (data.contactLater === true) {
      markContactLater_(sheet, lead);
    } else {
      appendLead_(sheet, lead);
    }
  } finally {
    lock.releaseLock();
  }
}

function validate_(data) {
  const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

  const name = str(data.name, 80).replace(/\s+/g, ' ');
  const phone = str(data.phone, 20).replace(/[\s.\-()]/g, '').replace(/^\+84/, '0');
  const email = str(data.email, 120).toLowerCase();
  const leadId = str(data.leadId, 64);
  const page = str(data.page, 300);

  if (!/^[\p{L}\s.'-]{2,80}$/u.test(name)) return null;
  if (!/^0\d{9}$/.test(phone)) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return null;
  if (!/^[A-Za-z0-9-]{8,64}$/.test(leadId)) return null;

  return { name, phone, email, leadId, page };
}

function allowByRateLimit_() {
  const cache = CacheService.getScriptCache();
  const key = 'rate:' + Math.floor(Date.now() / 60000);
  const count = Number(cache.get(key) || 0);
  if (count >= MAX_PER_MINUTE) return false;
  cache.put(key, String(count + 1), 120);
  return true;
}

function appendLead_(sheet, lead) {
  const cache = CacheService.getScriptCache();
  const dupKey = 'dup:' + Utilities.base64EncodeWebSafe(lead.phone + '|' + lead.email);
  if (cache.get(dupKey)) return;
  cache.put(dupKey, '1', DUPLICATE_WINDOW_SEC);

  const row = sheet.getLastRow() + 1;
  const values = [
    new Date(),
    safe_(lead.name),
    lead.phone,
    safe_(lead.email),
    '',
    safe_(lead.page),
    lead.leadId,
  ];
  // Text format keeps the phone's leading 0.
  sheet.getRange(row, COL.phone).setNumberFormat('@');
  sheet.getRange(row, 1, 1, values.length).setValues([values]);
}

function markContactLater_(sheet, lead) {
  const last = sheet.getLastRow();
  if (last < 2) return;
  const first = Math.max(2, last - LEAD_ID_SEARCH_ROWS + 1);
  const ids = sheet.getRange(first, COL.leadId, last - first + 1, 1).getValues();
  for (let i = ids.length - 1; i >= 0; i--) {
    if (ids[i][0] === lead.leadId) {
      const row = first + i;
      // Only mark when phone matches too, so a guessed ID can't touch other rows.
      if (String(sheet.getRange(row, COL.phone).getValue()) === lead.phone) {
        sheet.getRange(row, COL.contactLater).setValue('✓');
      }
      return;
    }
  }
}

// Prefix values a spreadsheet would treat as a formula.
function safe_(value) {
  return /^[=+\-@\t\r]/.test(value) ? "'" + value : value;
}

function getSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
  }
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold');
    sheet.getRange(2, COL.time, sheet.getMaxRows() - 1, 1).setNumberFormat('dd/MM/yyyy HH:mm:ss');
  }
  return sheet;
}

/** Run once from the editor to create the "Leads" tab with headers. */
function setup() {
  getSheet_();
}
