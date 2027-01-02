// Deno-compatible port dari parseBulkPembayaran (tanpa React import)

export interface ParsedEntry {
  kloter: string;    // e.g. "AH1226"
  tanggal: string;   // "YYYY-MM-DD"
  nominal: number;   // total get (nilai bersih)
  adminBank: number; // admin bank (biasanya 0 atau sudah masuk ke nominal)
  potget: number;    // potongan get (Potget :)
  bank: string;
  namaRek: string;
  noRek: string;
  tagRaw: string;    // nama di belakang @ (dari teks)
  tagJid: string;    // JID mentah dari WA
  tagPhone: string;  // nomor HP hasil konversi JID (08xxx)
  note: string;
  raw: string;
  warnings: string[];
}

const BANK_LIST = [
  "BCA","BNI","BRI","Mandiri","CIMB Niaga","Danamon","Permata","BTN","OCBC NISP",
  "Maybank","Panin","BPD Kaltim","SeaBank","Jago","Jenius Pay","BLU","BCA Digital",
  "Krom","Allo Bank","Neo Bank",
];
const EWALLET_LIST = [
  "Dana","GoPay","OVO","ShopeePay","LinkAja","iSaku","DOKU","Sakuku",
];

const ALL_METHODS = [...BANK_LIST, ...EWALLET_LIST];

const BANK_ALIASES: Record<string, string> = {
  "seabank": "SeaBank", "sea bank": "SeaBank", "sea-bank": "SeaBank",
  "seabank indonesia": "SeaBank",
  "bca digital": "BCA Digital", "blu": "BLU", "bca": "BCA",
  "bni": "BNI", "bri": "BRI", "mandiri": "Mandiri",
  "cimb": "CIMB Niaga", "cimb niaga": "CIMB Niaga",
  "jago": "Jago", "krom": "Krom",
  "bpd kaltim": "BPD Kaltim", "kaltim": "BPD Kaltim",
  "bpd kalimantan timur": "BPD Kaltim",
  "dana": "Dana", "gopay": "GoPay", "go pay": "GoPay", "go-pay": "GoPay",
  "gojek": "GoPay",
  "ovo": "OVO", "linkaja": "LinkAja", "link aja": "LinkAja", "link": "LinkAja",
  "shopeepay": "ShopeePay", "shopee pay": "ShopeePay", "shopepay": "ShopeePay",
  "shoppepay": "ShopeePay", "spay": "ShopeePay",
  "mandiri syariah": "Mandiri", "bsi": "BNI",
  "bri syariah": "BRI", "bca syariah": "BCA",
  "isaku": "iSaku", "doku": "DOKU", "sakuku": "Sakuku",
  "jenius": "Jenius Pay", "jenius pay": "Jenius Pay",
};

const MONTHS_ID: Record<string, number> = {
  januari: 1, februari: 2, maret: 3, april: 4, mei: 5, juni: 6,
  juli: 7, agustus: 8, september: 9, oktober: 10, november: 11, desember: 12,
  jan: 1, feb: 2, mar: 3, apr: 4, jun: 6, jul: 7, agu: 8, agt: 8,
  sep: 9, okt: 10, nov: 11, des: 12,
};

function parseTanggal(text: string): string | null {
  const m = text.match(/(\d{1,2})\s+([A-Za-z\u00C0-\u00FF]+)\s+(\d{4})/);
  if (!m) return null;
  const day = parseInt(m[1], 10);
  const monthName = m[2].toLowerCase();
  let year = parseInt(m[3], 10);
  const month = MONTHS_ID[monthName];
  if (!month) return null;
  const today = new Date();
  const candidate = new Date(year, month - 1, day);
  const diffDays = (today.getTime() - candidate.getTime()) / 86400000;
  if (diffDays > 60) {
    const candidates = [today.getFullYear() - 1, today.getFullYear(), today.getFullYear() + 1];
    let bestYear = year;
    let bestDiff = Math.abs(diffDays);
    for (const y of candidates) {
      const d = new Date(y, month - 1, day);
      const diff = Math.abs((today.getTime() - d.getTime()) / 86400000);
      if (diff < bestDiff) { bestDiff = diff; bestYear = y; }
    }
    year = bestYear;
  }
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function parseKloter(text: string): string | null {
  const m = text.match(/K?\.?\s*(AH\s*\d+)/i);
  if (!m) return null;
  return m[1].replace(/\s+/g, "").toUpperCase();
}

function parseNominalFromAmount(s: string): number | null {
  const cleaned = s.trim().toLowerCase().replace(/\s+/g, "");
  const jtMatch = cleaned.match(/^([\d,\.]+)jt$/);
  if (jtMatch) {
    const num = parseFloat(jtMatch[1].replace(",", "."));
    if (!isNaN(num)) return Math.round(num * 1_000_000);
  }
  const kMatch = cleaned.match(/^([\d,\.]+)k$/);
  if (kMatch) {
    const num = parseFloat(kMatch[1].replace(",", "."));
    if (!isNaN(num)) return Math.round(num * 1_000);
  }
  const digits = cleaned.replace(/[\.,]/g, "");
  if (/^\d+$/.test(digits)) return parseInt(digits, 10);
  return null;
}

function parseAdminBank(text: string): number {
  // Coba "Admin bank :" dulu, fallback ke "-" = 0
  const m = text.match(/admin\s*bank\s*[:;]\s*([^\n\r]+)/i);
  if (m) {
    const raw = m[1].trim();
    if (!raw || raw === "-") return 0;
    return parseNominalFromAmount(raw) ?? 0;
  }
  return 0;
}

/** Potget / potongan get — field terpisah dari admin bank */
function parsePotget(text: string): number {
  const m = text.match(/pot\s*get\s*[:;]\s*([^\n\r]+)/i);
  if (!m) return 0;
  const raw = m[1].trim();
  if (!raw || raw === "-") return 0;
  return parseNominalFromAmount(raw) ?? 0;
}

function parseNominal(text: string): number | null {
  // "Total get :" atau "Total get 789.500" (tanpa titik dua) = nilai bersih yang sudah dipotong
  const totalMatch = text.match(/total(?:\s*get)?\s*(?:[:;=]\s*|\s+)(?:rp\.?\s*)?([^\n\r]+)/i);
  if (totalMatch) {
    const v = parseNominalFromAmount(totalMatch[1]);
    if (v !== null) return v;  // pakai !== null agar 0 tetap valid
  }
  // Fallback: ambil dari header misal "500K/Day"
  const headerMatch = text.match(/(\d[\d,\.]*\s*(?:jt|k))\s*\/?\s*\d*\s*(?:day|minggu|week|bulan|hari)/i);
  if (headerMatch) {
    const v = parseNominalFromAmount(headerMatch[1]);
    if (v !== null) return v;
  }
  return null;
}

function levenshtein(a: string, b: string): number {
  const m = a.length, n = b.length;
  if (Math.abs(m - n) > 2) return 99;
  const dp: number[] = Array(n + 1).fill(0).map((_, i) => i);
  for (let i = 1; i <= m; i++) {
    let prev = dp[0]; dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const tmp = dp[j];
      dp[j] = a[i - 1] === b[j - 1] ? prev : 1 + Math.min(prev, dp[j], dp[j - 1]);
      prev = tmp;
    }
  }
  return dp[n];
}

function resolveBankName(raw: string): string | null {
  const candidate = raw.trim().toLowerCase().replace(/[^a-z0-9 ]/g, "").trim();
  if (!candidate) return null;
  if (BANK_ALIASES[candidate]) return BANK_ALIASES[candidate];
  const exact = ALL_METHODS.find((m) => m.toLowerCase() === candidate);
  if (exact) return exact;
  const first2 = candidate.split(/\s+/).slice(0, 2).join(" ");
  if (BANK_ALIASES[first2]) return BANK_ALIASES[first2];
  const firstWord = candidate.split(/\s+/)[0];
  if (BANK_ALIASES[firstWord]) return BANK_ALIASES[firstWord];
  return null;
}

function parseBank(text: string): string | null {
  const labels = ["jenis\\s*bank", "bank", "via", "pakai", "payment", "pembayaran", "rek(?:ening)?", "no\\.?\\s*rek", "norek"];
  for (const lbl of labels) {
    const re = new RegExp(`(?:${lbl})\\s*[:;]\\s*([^\\n\\r]+)`, "i");
    const m = text.match(re);
    if (m) {
      const resolved = resolveBankName(m[1]);
      if (resolved) return resolved;
    }
  }
  const lower = text.toLowerCase();
  const sorted = [...ALL_METHODS].sort((a, b) => b.length - a.length);
  for (const m of sorted) {
    const re = new RegExp(`\\b${m.replace(/\s+/g, "\\s*")}\\b`, "i");
    if (re.test(lower)) return m;
  }
  const aliases = Object.entries(BANK_ALIASES).sort((a, b) => b[0].length - a[0].length);
  for (const [alias, canonical] of aliases) {
    const re = new RegExp(`\\b${alias.replace(/\s+/g, "\\s*")}\\b`, "i");
    if (re.test(lower)) return canonical;
  }
  const FUZZY_STOPWORDS = new Set([
    "data", "nama", "note", "hari", "dari", "bank", "info", "saja", "lunas",
    "done", "aman", "batal", "pada", "total", "admin", "potget", "fullget",
    "potlun", "opslun", "kloter", "link", "date", "time", "spam", "kode",
    "dpa", "dp", "minus", "plus", "sisa", "denda", "kurang", "lebih", "saldo",
    "day", "days", "bunga", "bayar", "refund", "bonus", "cicil", "slot", "late",
    "get", "dan", "ada", "bisa", "nya", "ket", "tgl", "jam", "ref", "non",
  ]);
  const words = lower.split(/[^a-z]+/).filter((w) => w.length >= 3 && !FUZZY_STOPWORDS.has(w));
  const candidates: { name: string; canonical: string }[] = [
    ...ALL_METHODS.map((n) => ({ name: n.toLowerCase(), canonical: n })),
    ...Object.entries(BANK_ALIASES).map(([a, c]) => ({ name: a, canonical: c })),
  ];
  for (const w of words) {
    for (const c of candidates) {
      if (c.name.includes(" ")) continue;
      if (Math.abs(c.name.length - w.length) > 1) continue;
      if (levenshtein(w, c.name) <= 1) return c.canonical;
    }
  }
  return null;
}

function splitBlocks(text: string): string[] {
  const kloterHeader = /(?:^|\n)\s*(?=\*?K?\.?\s*AH\s*\d+)/g;
  const indices: number[] = [];
  let m: RegExpExecArray | null;
  while ((m = kloterHeader.exec(text)) !== null) {
    indices.push(m.index === 0 ? 0 : m.index + 1);
    if (m.index === kloterHeader.lastIndex) kloterHeader.lastIndex++;
  }
  if (indices.length >= 1) {
    const parts: string[] = [];
    for (let i = 0; i < indices.length; i++) {
      const start = indices[i];
      const end = i + 1 < indices.length ? indices[i + 1] : text.length;
      const slice = text.slice(start, end).trim();
      if (slice) parts.push(slice);
    }
    return parts;
  }
  return text.split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
}

function preprocessInput(text: string): string {
  // Hapus markdown formatting, dan hapus kurung kotak [] yang dipakai WA untuk @mention
  return text.replace(/[*_~`]/g, "").replace(/\[(@[^\]]+)\]/g, "$1");
}

function cleanName(s: string): string {
  return s
    // Jangan potong awal kata seperti "Anisa" atau "Andi"
    .replace(/^(?:atas\s+nama|a\/n|a\.\s*n\.?|a\s+n\.?)\s*[:\-]?\s*/i, "")
    .replace(/^an(?:\s+|[:\.]+)\s*/i, "")
    .replace(/^[\-\/|,;:\.\s]+/, "")
    .replace(/[,;:\.\*\-\/]+$/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

const BANK_STRIP_PATTERNS: RegExp[] = [
  ...Object.keys(BANK_ALIASES),
  ...ALL_METHODS.map((m) => m.toLowerCase()),
]
  .filter((v, i, arr) => arr.indexOf(v) === i)
  .sort((a, b) => b.length - a.length)
  .map((name) => {
    const escaped = name
      .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
      .replace(/\s+/g, "\\s*");
    return new RegExp(`(?:\\bbank\\s+)?\\b${escaped}\\b`, "gi");
  });

const MONTH_WORD_RE =
  /\b(januari|februari|maret|april|mei|juni|juli|agustus|september|oktober|november|desember|jan|feb|mar|apr|jun|jul|agu|agt|sep|okt|nov|des)\b/i;

const META_LABEL_RE =
  /^\s*(?:cc|data|sp|note|catatan|total(?:\s*get)?|pot\s*get|potongan|pot\w*|ops\w*|admin(?:\s*bank)?|get\s*ke|status|tgl|tanggal|jam|ket(?:erangan)?|ref|bukti|resi|info|nb|ps|dpa\d*|dp\d*|minus|plus|sisa|lebih|kurang|saldo|denda|fee|bunga|cicilan|cicil|angsuran|setoran|turslot|bayar|kembali|refund|bon|kasbon|titipan|tagihan|piutang|hutang|utang|biaya|lainnya|nominal|jumlah|rp|format|late|terlambat|reward|cashback|bonus|slot|tenor|jp|kloter)\b/i;

const EXPLICIT_NAME_LABEL_RE =
  /^\s*(?:nama(?:\s+rek(?:ening)?|\s+penerima)?|atas\s+nama|a\/n|a\.\s*n\.?|an)\s*[:;]/i;

const EXPLICIT_ACCOUNT_LABEL_RE =
  /^\s*(?:no\.?\s*rek(?:ening)?|norek|rekening|no\.?\s*hp|nomor|no|jenis\s*bank|bank|via|pakai|payment|pembayaran)\s*[:;]/i;

const BOGUS_NAME_RE =
  /^\s*(?:dpa\d*|dp\d*|minus|plus|sisa|lebih|kurang|saldo|denda|fee|bunga|cicilan|angsuran|setoran|potget|pot\s*get|potlun|opslun|fullget|total\s*get|admin\s*bank|turslot|refund|cashback|bonus|note|data|sp|cc)(?:\b|\d)/i;

const NAME_FILLER_WORDS = new Set([
  "bank", "rek", "rekening", "norek", "no", "nomor", "via", "pakai", "ke",
  "an", "a", "n", "atas", "nama", "transfer", "tf", "trf", "lunas", "fullget",
  "potlun", "opslun", "payment", "pembayaran", "masuk", "pending", "approved",
  "dpa", "dp", "minus", "plus", "sisa", "lebih", "kurang", "saldo", "denda",
  "fee", "bunga", "cicil", "cicilan", "potget", "admin", "total", "note", "data",
  "sp", "cc", "refund", "bonus", "cashback", "bayar", "setoran", "angsuran",
]);

function stripBankTokens(line: string): string {
  let out = line;
  for (const re of BANK_STRIP_PATTERNS) {
    out = out.replace(re, " ");
  }
  out = out.replace(/\bbank\b/gi, " ");
  return out.replace(/\s{2,}/g, " ").trim();
}

function isMetadataLineForAccount(rawLine: string): boolean {
  const ln = rawLine.trim();
  if (!ln) return true;
  if (ln.includes("@")) return true;
  if (/^K?\.?\s*AH\s*\d+/i.test(ln)) return true;
  if (/^[\d\s.,kK]+\/\s*\d*\s*(?:day|minggu|week|bulan|hari)\b/i.test(ln)) return true;
  if (/^\d{1,2}\s+[A-Za-z]+\s+\d{4}\b/.test(ln) && MONTH_WORD_RE.test(ln)) return true;
  if (/^\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}$/.test(ln)) return true;
  if (META_LABEL_RE.test(ln)) {
    if (/[:;=]/.test(ln) || /[-+]?\s*\(?-?\d[\d.,]*\)?/.test(ln) || /^(?:dpa\d*|dp\d*|minus|plus|sisa|denda|data|sp|cc|note|potget|admin\s*bank|total\s*get)\s*[-–—]?$/i.test(ln)) {
      return true;
    }
  }
  if (/^[^:\n;]{1,24}\s*[:;]\s*/.test(ln) && !EXPLICIT_NAME_LABEL_RE.test(ln) && !EXPLICIT_ACCOUNT_LABEL_RE.test(ln)) {
    return true;
  }
  if (!/[a-zA-Z0-9]/.test(ln)) return true;
  return false;
}

function findUnlabeledAccountNumber(line: string): { digits: string; rawMatch: string } | null {
  const matches = line.matchAll(/(?<!\d)(?:\+?\d[\d\s\-]{6,22}\d)(?!\d)/g);
  for (const m of matches) {
    const rawMatch = m[0];
    // Abaikan nominal rupiah seperti 100.000 atau 1.500.000
    if (/^\d{1,3}(?:\.\d{3})+$/.test(rawMatch.trim())) continue;
    const digits = rawMatch.replace(/\D/g, "");
    if (digits.length >= 8 && digits.length <= 18) {
      return { digits, rawMatch };
    }
  }
  return null;
}

function extractNameCandidateFromLine(line: string, matchedNumRaw?: string): string {
  let working = line.replace(
    /^\s*(?:nama(?:\s+rek(?:ening)?|\s+penerima)?|jenis\s*bank|bank|via|pakai|rek(?:ening)?|no\.?\s*rek(?:ening)?|norek|no\.?\s*hp|nomor|no)\s*[:;]\s*/i,
    ""
  );
  if (matchedNumRaw) {
    working = working.replace(matchedNumRaw, " ");
  } else {
    working = working.replace(/(?<!\d)(?:\+?\d[\d\s\-]{6,22}\d)(?!\d)/g, " ");
  }
  working = working.replace(/[^\p{L}\p{N}\s'.\-\/]/gu, " ");
  working = stripBankTokens(working);
  working = cleanName(working);
  const letters = working.match(/\p{L}/gu) || [];
  if (letters.length < 2) return "";
  if (BOGUS_NAME_RE.test(working)) return "";
  const words = working
    .toLowerCase()
    .split(/\s+/)
    .map((w) => w.replace(/[^a-z]/g, ""))
    .filter(Boolean);
  if (words.length === 0 || words.every((w) => NAME_FILLER_WORDS.has(w))) return "";
  if (MONTH_WORD_RE.test(working) && /\b20\d{2}\b/.test(line)) return "";
  return working;
}

function lineHasBank(line: string): boolean {
  const lower = line.toLowerCase();
  for (const alias of Object.keys(BANK_ALIASES)) {
    const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s*");
    if (new RegExp(`\\b${escaped}\\b`, "i").test(lower)) return true;
  }
  for (const m of ALL_METHODS) {
    const escaped = m.toLowerCase().replace(/\s+/g, "\\s*");
    if (new RegExp(`\\b${escaped}\\b`, "i").test(lower)) return true;
  }
  return false;
}

function extractUnlabeledAccountFallback(
  text: string,
  existingNoRek: string,
  existingNamaRek: string
): { noRek: string; namaRek: string } {
  const lines = text.split(/\r?\n/);
  const candidates: {
    idx: number;
    num: { digits: string; rawMatch: string } | null;
    hasBank: boolean;
    name: string;
  }[] = [];

  lines.forEach((ln, idx) => {
    const trimmed = ln.trim();
    if (isMetadataLineForAccount(trimmed)) return;
    const num = findUnlabeledAccountNumber(trimmed);
    const hasBank = lineHasBank(trimmed);
    const strippedOnly = stripBankTokens(trimmed).replace(/[^a-zA-Z0-9]/g, "");
    const name = strippedOnly.length === 0 ? "" : extractNameCandidateFromLine(trimmed, num?.rawMatch);
    candidates.push({ idx, num, hasBank, name });
  });

  let noRek = existingNoRek;
  let anchorIdx = -1;
  if (!noRek) {
    const withNum = candidates.find((c) => c.num);
    if (withNum && withNum.num) {
      noRek = withNum.num.digits;
      anchorIdx = withNum.idx;
    }
  } else {
    const match = candidates.find((c) => c.num?.digits === noRek);
    if (match) anchorIdx = match.idx;
  }

  if (anchorIdx === -1) {
    const bankLine = candidates.find((c) => c.hasBank);
    if (bankLine) anchorIdx = bankLine.idx;
  }

  let namaRek = existingNamaRek;
  if (!namaRek) {
    const sameLine = anchorIdx !== -1 ? candidates.find((c) => c.idx === anchorIdx && c.name) : undefined;
    if (sameLine) {
      namaRek = sameLine.name;
    } else {
      const nameCandidates = candidates.filter((c) => c.name);
      if (nameCandidates.length > 0) {
        if (anchorIdx !== -1) {
          nameCandidates.sort((a, b) => Math.abs(a.idx - anchorIdx) - Math.abs(b.idx - anchorIdx));
        }
        namaRek = nameCandidates[0].name;
      }
    }
  }

  return { noRek, namaRek };
}

function parseNamaRek(text: string): string {
  const lines = text.split(/\r?\n/);
  for (const ln of lines) {
    const m = ln.match(/^\s*(?:nama(?:\s+rek(?:ening)?|\s+penerima)?|atas\s+nama|a\/n|a\.\s*n\.?)\s*[:;]?\s*(.+?)\s*$/i);
    if (!m) continue;
    let val = m[1].trim();
    if (!val) continue;
    val = val.replace(/^(rek(?:ening)?|penerima)\s*[:;]?\s*/i, "");
    val = cleanName(val);
    if (val && /[a-zA-Z]{2,}/.test(val)) return val;
  }
  return "";
}

function parseNoRek(text: string): string {
  const lines = text.split(/\r?\n/);
  // Label yang umum dipakai: "Rekening :", "No. Rek :", "No Rek:", "NoRek:", "No. HP:", dll.
  const labelRe = /^\s*(?:no\.?\s*rek(?:ening)?|norek|rekening|no\.?\s*hp|no|nomor)\s*[:;]?\s*(.+?)\s*$/i;
  for (const ln of lines) {
    const m = ln.match(labelRe);
    if (!m) continue;
    const digits = m[1].replace(/\D/g, "");
    if (digits.length >= 6 && digits.length <= 18) return digits;
  }
  // Fallback inline regex
  const labels = [
    /no\.?\s*rek\s*[:;]\s*([^\n\r]+)/i,
    /norek\s*[:;]\s*([^\n\r]+)/i,
    /rekening\s*[:;]\s*([^\n\r]+)/i,
  ];
  for (const re of labels) {
    const m = text.match(re);
    if (!m) continue;
    const digits = m[1].replace(/\D/g, "");
    if (digits.length >= 6 && digits.length <= 18) return digits;
  }
  return "";
}

function parseNote(text: string): string {
  const m = text.match(/note\s*[:;]\s*([^\n\r]+)/i);
  if (!m) return "";
  const val = m[1].trim();
  return /^[-–—⏰🆑]*$/.test(val) ? "" : val;
}

function titleCase(s: string): string {
  return s.toLowerCase().split(/\s+/).map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w)).join(" ");
}

const EWALLET_NAMES = new Set(EWALLET_LIST.map((e) => e.toLowerCase()));

function isEwallet(bank: string): boolean {
  return EWALLET_NAMES.has(bank.toLowerCase());
}

/** Konversi JID (62xxx@s.whatsapp.net) ke nomor HP lokal (08xxx) */
export function jidToPhone(jid: string): string {
  if (!jid) return "";
  const digits = jid.replace(/@.+$/, "").replace(/[^0-9]/g, "");
  if (digits.startsWith("62")) return "0" + digits.slice(2);
  return digits;
}

/** Ambil semua mentionedJid dari berbagai lokasi struktur pesan Evolution.
 *  Juga coba ambil versi @s.whatsapp.net dari participantAlt jika ada. */
export function collectMentionedJids(message: any): string[] {
  if (!message) return [];
  const out: string[] = [];
  const push = (arr: unknown) => {
    if (Array.isArray(arr)) for (const v of arr) if (typeof v === "string") out.push(v);
  };
  push(message.contextInfo?.mentionedJid);
  push(message.extendedTextMessage?.contextInfo?.mentionedJid);
  push(message.imageMessage?.contextInfo?.mentionedJid);
  push(message.videoMessage?.contextInfo?.mentionedJid);
  // nested wrappers
  const wrapped = message.ephemeralMessage?.message || message.viewOnceMessage?.message || null;
  if (wrapped) out.push(...collectMentionedJids(wrapped));
  return out;
}

export function parseBulkPayment(text: string, mentionedJids: string[] = []): ParsedEntry[] {
  const cleaned = preprocessInput(text);
  const today = new Date().toISOString().split("T")[0];
  const results: ParsedEntry[] = [];

  const blocks = splitBlocks(cleaned);

  // Track jumlah @ yang sudah dilewati untuk mapping ke mentionedJids
  let globalAtCount = 0;

  for (const block of blocks) {
    // Skip blok yang tidak dimulai dengan K.AHxxxx di baris pertama
    const firstLine = block.split("\n")[0].replace(/[*_~`]/g, "").trim();
    if (!/^K\.AH\d+/i.test(firstLine)) continue;

    // ── Filter ketat: format valid WAJIB punya Total get (dengan atau tanpa titik dua) ──
    // Nama & Rekening boleh kosong (admin kadang kirim tanpa itu, cukup Total get sebagai penanda)
    // Tambahan: minimal ada satu lagi penanda payment (Potget / Note / Admin bank / GET KE)
    const hasTotalGet = /total\s*get\s*(?:[:;=]|\s+(?:rp\.?\s*)?\d)/i.test(block);
    const hasPaymentMarker =
      /pot\s*get\s*[:;]/i.test(block) ||
      /note\s*[:;]/i.test(block) ||
      /admin\s*bank\s*[:;]/i.test(block) ||
      /get\s*ke\s*[:\s]/i.test(block);
    if (!hasTotalGet || !hasPaymentMarker) continue;

    const kloter = parseKloter(block);
    const tanggal = parseTanggal(block);
    const nominal = parseNominal(block);
    const adminBank = parseAdminBank(block);
    const potget = parsePotget(block);
    let bank = parseBank(block);
    let namaRek = parseNamaRek(block);
    let noRek = parseNoRek(block);
    if (!noRek || !namaRek) {
      const fb = extractUnlabeledAccountFallback(block, noRek, namaRek);
      if (!noRek && fb.noRek) noRek = fb.noRek;
      if (!namaRek && fb.namaRek) namaRek = fb.namaRek;
    }
    const note = parseNote(block);

    // Tag member: strip baris CC terlebih dahulu, lalu cari baris yang dimulai @
    const lines = block.split("\n").map((l) => l.trim());
    // Filter baris CC dari pencarian tagLine (CC : @xxx @yyy)
    const nonCcLines = lines.filter((l) => !/^\s*cc\s*:/i.test(l));
    const tagLineIdx = nonCcLines.findIndex((l) => l.startsWith("@"));
    const tagLine = tagLineIdx >= 0 ? nonCcLines[tagLineIdx] : undefined;
    const tagRaw = tagLine ? tagLine.replace(/^@/, "").trim() : "";

    // tagJid: karena mentionedJids dari WA tidak reliable (bisa berisi riwayat mention),
    // kita tidak bisa mapping by index. Simpan tagJid kosong — resolve di webhook via LID API
    // dengan cara berbeda (resolve semua LID, cocokkan dengan tagRaw digits).
    const tagJid = "";

    // Hitung semua @ di blok ini untuk update counter (tetap track untuk kompatibilitas)
    const atCount = (block.match(/@/g) || []).length;
    globalAtCount += atCount;

    if (!kloter && !tanggal && nominal === null && !bank && !noRek && !namaRek) continue;

    // Minimal harus ada kloter ATAU nominal (termasuk 0 yang valid untuk potget-only entry)
    if (!kloter && nominal === null) continue;

    const warnings: string[] = [];
    if (!kloter) warnings.push("Kloter tidak terdeteksi");
    if (!tanggal) warnings.push("Tanggal tidak terdeteksi");
    if (!nominal) warnings.push("Nominal tidak terdeteksi");
    if (!bank) warnings.push("Bank tidak terdeteksi");
    if (!noRek) warnings.push("No rek tidak terdeteksi");
    if (!namaRek) warnings.push("Nama tidak terdeteksi");

    if (namaRek) namaRek = titleCase(namaRek);

    // Resolusi tagPhone:
    // 1. Coba dari JID dulu (jika bukan @lid format)
    // 2. Fallback: jika bank e-wallet (Dana/GoPay/dll), noRek IS nomor HP
    let tagPhone = "";
    if (tagJid && !tagJid.includes("@lid")) {
      tagPhone = jidToPhone(tagJid);
    }
    if (!tagPhone && noRek && bank && isEwallet(bank)) {
      // noRek e-wallet = nomor HP, normalisasi ke 08xxx
      const digits = noRek.replace(/\D/g, "");
      tagPhone = digits.startsWith("62") ? "0" + digits.slice(2) : digits.startsWith("0") ? digits : "";
    }

    results.push({
      kloter: kloter ?? "",
      tanggal: tanggal ?? today,
      nominal: nominal ?? 0,
      adminBank,
      potget,
      bank: bank ?? "",
      namaRek,
      noRek,
      tagRaw,
      tagJid,
      tagPhone,
      note,
      raw: block,
      warnings,
    });
  }

  return results;
}
