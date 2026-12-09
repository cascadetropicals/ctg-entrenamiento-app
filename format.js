// numbers: #,###  (thousands separator, no decimals)
export const fmtNum = v => (v === '' || v == null || isNaN(Number(v)) ? '' : Number(v).toLocaleString('en-US', { maximumFractionDigits: 0 }));
export const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// lower case, no accents, single spaces: used to match typed plant names
export const norm = s => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
// The Pacific calendar day (America/Los_Angeles), never the phone's own time zone
export const pacificDay = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' }).format(new Date());
