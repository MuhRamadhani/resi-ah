const BANK_LIST = [
  "BCA Digital", "CIMB Niaga", "BPD Kaltim", "OCBC NISP", "Jenius Pay",
  "Allo Bank", "Neo Bank", "BCA", "BNI", "BRI", "Mandiri", "Danamon",
  "Permata", "BTN", "Maybank", "Panin", "SeaBank", "Jago", "BLU", "Krom",
];

const EWALLET_LIST = [
  "ShopeePay", "LinkAja", "GoPay", "Dana", "OVO", "iSaku", "DOKU", "Sakuku",
];

const ALL_METHODS = [...BANK_LIST, ...EWALLET_LIST];

const BANK_ALIASES: Record<string, string> = {
  "seabank indonesia": "SeaBank",
  "seabank": "SeaBank",
  "sea bank": "SeaBank",
  "sea-bank": "SeaBank",
  "bca digital": "BCA Digital",
  "bca syariah": "BCA",
  "blu": "BLU",
  "bca": "BCA",
  "bni": "BNI",
  "bri syariah": "BRI",
  "bri": "BRI",
  "mandiri syariah": "Mandiri",
  "mandiri": "Mandiri",
  "cimb niaga": "CIMB Niaga",
  "cimb": "CIMB Niaga",
  "bank jago": "Jago",
  "jago": "Jago",
  "krom": "Krom",
  "bpd kalimantan timur": "BPD Kaltim",
  "bpd kaltim": "BPD Kaltim",
  "kaltim": "BPD Kaltim",
  "dana": "Dana",
  "go pay": "GoPay",
  "go-pay": "GoPay",
  "gopay": "GoPay",
  "gojek": "GoPay",
  "ovo": "OVO",
  "link aja": "LinkAja",
  "linkaja": "LinkAja",
  "link": "LinkAja",
  "shopee pay": "ShopeePay",
  "shopeepay": "ShopeePay",
  "shopepay": "ShopeePay",
  "shoppepay": "ShopeePay",
  "spay": "ShopeePay",
  "bsi": "BSI",
  "isaku": "iSaku",
  "doku": "DOKU",
  "sakuku": "Sakuku",
  "jenius pay": "Jenius Pay",
  "jenius": "Jenius Pay",
};

const BANK_STRIP_PATTERNS: RegExp[] = [
  ...Object.keys(BANK_ALIASES),
  ...ALL_METHODS.map((m) => m.toLowerCase()),
  "bsi",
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

const FILLER_WORDS = new Set([
  "bank", "rek", "rekening", "norek", "no", "nomor", "via", "pakai", "ke",
  "an", "a", "n", "atas", "nama", "transfer", "tf", "trf", "lunas", "fullget",
  "potlun", "opslun", "payment", "pembayaran", "masuk", "pending", "approved",
  "dpa", "dp", "minus", "plus", "sisa", "lebih", "kurang", "saldo", "denda",
  "fee", "bunga", "cicil", "cicilan", "potget", "admin", "total", "note", "data",
  "sp", "cc", "refund", "bonus", "cashback", "bayar", "setoran", "angsuran",
]);

function preprocess(text: string): string {
  return text.replace(/[*_~`]/g, "").replace(/\[(@[^\]]+)\]/g, "$1");
}

function cleanName(s: string): string {
  return s
    // Hati-hati: jangan potong awal kata seperti "Anisa" atau "Andi"
    .replace(/^(?:atas\s+nama|a\/n|a\.\s*n\.?|a\s+n\.?)\s*[:-]?\s*/i, "")
    .replace(/^an(?:\s+|[:.]+)\s*/i, "")
    .replace(/^[-/|,;:.\s]+/, "")
    .replace(/[-/|,;:.\s]+$/, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function titleCase(s: string): string {
  return s
    .toLowerCase()
    .split(/\s+/)
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w))
    .join(" ");
}

function stripBankTokens(line: string): string {
  let out = line;
  for (const re of BANK_STRIP_PATTERNS) {
    out = out.replace(re, " ");
  }
  // Hapus kata "bank" berdiri sendiri jika tersisa
  out = out.replace(/\bbank\b/gi, " ");
  return out.replace(/\s{2,}/g, " ").trim();
}

function isBankNameOnlyLine(line: string): boolean {
  const stripped = stripBankTokens(line).replace(/[^a-zA-Z0-9]/g, "");
  return stripped.length === 0;
}

function isMetadataLine(rawLine: string): boolean {
  const ln = rawLine.trim();
  if (!ln) return true;
  if (ln.includes("@")) return true;
  if (/^K?\.?\s*AH\s*\d+/i.test(ln)) return true;
  if (/^[\d\s.,kK]+\/\s*\d*\s*(?:day|minggu|week|bulan|hari)\b/i.test(ln)) return true;
  if (/^\d{1,2}\s+[A-Za-z]+\s+\d{4}\b/.test(ln) && MONTH_WORD_RE.test(ln)) return true;
  if (/^\d{1,2}[/-]\d{1,2}[/-]\d{2,4}$/.test(ln)) return true;
  // Baris label payment/metadata seperti "DPA1 : 86.000", "Dpa2:-", "Minus : (-14.000)"
  if (META_LABEL_RE.test(ln)) {
    if (/[:;=]/.test(ln) || /[-+]?\s*\(?-?\d[\d.,]*\)?/.test(ln) || /^(?:dpa\d*|dp\d*|minus|plus|sisa|denda|data|sp|cc|note|potget|admin\s*bank|total\s*get)\s*[-–—]?$/i.test(ln)) {
      return true;
    }
  }
  // Baris "label : nilai" generik yang bukan label nama / rekening / bank
  if (/^[^:\n;]{1,24}\s*[:;]\s*/.test(ln) && !EXPLICIT_NAME_LABEL_RE.test(ln) && !EXPLICIT_ACCOUNT_LABEL_RE.test(ln)) {
    return true;
  }
  // Hanya emoji / tanda baca
  if (!/[a-zA-Z0-9]/.test(ln)) return true;
  return false;
}

function detectBankInLine(line: string): string {
  const lower = line.toLowerCase();
  const aliases = Object.entries(BANK_ALIASES).sort((a, b) => b[0].length - a[0].length);
  for (const [alias, canonical] of aliases) {
    const re = new RegExp(`\\b${alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s*")}\\b`, "i");
    if (re.test(lower)) return canonical;
  }
  return "";
}

function findAccountNumberInLine(line: string): { digits: string; rawMatch: string } | null {
  // Cek pola nomor rekening / HP: 8-18 digit (boleh dipisah spasi atau strip)
  const matches = line.matchAll(/(?<!\d)(?:\+?\d[\d\s-]{6,22}\d)(?!\d)/g);
  for (const m of matches) {
    const rawMatch = m[0];
    // Abaikan format nominal rupiah seperti 100.000 atau 1.500.000
    if (/^\d{1,3}(?:\.\d{3})+$/.test(rawMatch.trim())) continue;
    const digits = rawMatch.replace(/\D/g, "");
    if (digits.length >= 8 && digits.length <= 18) {
      return { digits, rawMatch };
    }
  }
  return null;
}

function extractNameCandidateFromLine(line: string, matchedNumRaw?: string): string {
  let working = line;
  // Hapus label depan umum seperti "Rekening :", "Bank :", "Nama :", "No. Rek :"
  working = working.replace(
    /^\s*(?:nama(?:\s+rek(?:ening)?|\s+penerima)?|jenis\s*bank|bank|via|pakai|rek(?:ening)?|no\.?\s*rek(?:ening)?|norek|no\.?\s*hp|nomor|no)\s*[:;]\s*/i,
    ""
  );
  // Hapus nomor rekening jika ada
  if (matchedNumRaw) {
    working = working.replace(matchedNumRaw, " ");
  } else {
    working = working.replace(/(?<!\d)(?:\+?\d[\d\s-]{6,22}\d)(?!\d)/g, " ");
  }
  // Hapus emoji / simbol dekoratif (sisakan huruf, angka ringan, spasi, apostrof, titik, strip)
  working = working.replace(/[^\p{L}\p{N}\s'.-/]/gu, " ");
  // Hapus nama bank
  working = stripBankTokens(working);
  // Hapus prefix a.n / a/n / atas nama
  working = cleanName(working);
  // Buang jika sisa hanya berupa angka / simbol
  const letters = working.match(/\p{L}/gu) || [];
  if (letters.length < 2) return "";
  // Pastikan tidak diawali kata kunci metadata seperti DPA1 / Dpa2 / Minus
  if (BOGUS_NAME_RE.test(working)) return "";
  // Pastikan tidak seluruh kata berupa filler
  const words = working
    .toLowerCase()
    .split(/\s+/)
    .map((w) => w.replace(/[^a-z]/g, ""))
    .filter(Boolean);
  if (words.length === 0 || words.every((w) => FILLER_WORDS.has(w))) return "";
  // Hindari nama yang sebenarnya adalah nama bulan + tahun
  if (MONTH_WORD_RE.test(working) && /\b20\d{2}\b/.test(line)) return "";
  return working;
}

export interface ExtractedAccount {
  bank: string;
  noRek: string;
  namaRek: string;
}

/**
 * Ekstrak bank, noRek, dan namaRek dari teks pesan payment WA,
 * mendukung format berlabel ("Nama :", "No. Rek :") maupun tanpa label:
 * - "Bca 3560172183 nur afiyati"
 * - "Nova faresia novita\n104455453627\nBank jago"
 */
export function extractPaymentAccount(rawText: string): ExtractedAccount {
  if (!rawText || !rawText.trim()) return { bank: "", noRek: "", namaRek: "" };

  const cleaned = preprocess(rawText);
  const allLines = cleaned.split(/\r?\n/);

  let bank = "";
  let noRek = "";
  let namaRek = "";

  // 1. Cek format berlabel eksplisit lebih dulu
  for (const ln of allLines) {
    if (!namaRek) {
      const m = ln.match(/^\s*(?:nama(?:\s+rek(?:ening)?|\s+penerima)?|atas\s+nama|a\/n|a\.\s*n\.?)\s*[:;]?\s*(.+?)\s*$/i);
      if (m) {
        let val = m[1].trim().replace(/^(?:rek(?:ening)?|penerima)\s*[:;]?\s*/i, "");
        val = cleanName(val);
        if (val && /[a-zA-Z]{2,}/.test(val)) namaRek = val;
      }
    }
    if (!noRek) {
      const m = ln.match(/^\s*(?:no\.?\s*rek(?:ening)?|norek|rekening|no\.?\s*hp|no|nomor)\s*[:;]?\s*(.+?)\s*$/i);
      if (m) {
        const digits = m[1].replace(/\D/g, "");
        if (digits.length >= 6 && digits.length <= 18) noRek = digits;
      }
    }
    if (!bank) {
      const m = ln.match(/^\s*(?:jenis\s*bank|bank|via|pakai|payment|pembayaran)\s*[:;]\s*(.+?)\s*$/i);
      if (m) {
        const b = detectBankInLine(m[1]);
        if (b) bank = b;
      }
    }
  }

  // 2. Bangun daftar baris kandidat (skip metadata seperti K.AH, tanggal, Total get, Note, Data, SP, CC, @mention)
  const candidates: { idx: number; text: string; num: { digits: string; rawMatch: string } | null; bank: string; name: string }[] = [];
  allLines.forEach((ln, idx) => {
    const trimmed = ln.trim();
    if (isMetadataLine(trimmed)) return;
    const foundBank = detectBankInLine(trimmed);
    const foundNum = findAccountNumberInLine(trimmed);
    const foundName = isBankNameOnlyLine(trimmed)
      ? ""
      : extractNameCandidateFromLine(trimmed, foundNum?.rawMatch);
    candidates.push({ idx, text: trimmed, num: foundNum, bank: foundBank, name: foundName });
  });

  // Lengkapi bank jika belum ketemu
  if (!bank) {
    const withBank = candidates.find((c) => c.bank);
    if (withBank) bank = withBank.bank;
    else bank = detectBankInLine(cleaned);
  }

  // Lengkapi noRek dari baris tanpa label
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
    const bankLine = candidates.find((c) => c.bank);
    if (bankLine) anchorIdx = bankLine.idx;
  }

  // Lengkapi namaRek dari baris tanpa label:
  // Prioritas: satu baris dengan noRek -> baris terdekat di sekitar noRek/bank -> kandidat nama lain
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

  return {
    bank,
    noRek,
    namaRek: namaRek ? titleCase(namaRek) : "",
  };
}

function isBogusStoredName(name: string | null): boolean {
  if (!name || !name.trim()) return false;
  return BOGUS_NAME_RE.test(name.trim());
}

function isTruncatedAnPrefix(stored: string | null, reparsed: string): boolean {
  if (!stored || !reparsed) return false;
  const s = stored.trim().toLowerCase().replace(/\s+/g, " ");
  const r = reparsed.trim().toLowerCase().replace(/\s+/g, " ");
  if (!s || s === r) return false;
  // Misal DB lama menyimpan "Anda Febriyani" akibat regex lama memotong "an" dari "Ananda Febriyani"
  return r === `an${s}` || r === `a${s}` || r === `n${s}` || r === `a.n ${s}` || r === `a/n ${s}`;
}

/**
 * Lengkapi / perbaiki field nama, norek, dan bank pada payment_entries dari raw_text:
 * - mengisi field yang kosong
 * - memperbaiki nama salah deteksi seperti "Dpa1 86.000", "Dpa2", "Minus 14.000"
 * - memperbaiki nama terpotong dari parser lama seperti "Anda Febriyani" -> "Ananda Febriyani"
 */
export function enrichPaymentEntry<
  T extends { nama: string | null; norek: string | null; bank: string | null; raw_text: string | null }
>(entry: T): T {
  if (!entry.raw_text) return entry;

  const needsNameFix =
    !entry.nama?.trim() || isBogusStoredName(entry.nama) || /^an|^a/i.test(entry.nama.trim());
  const needsNorek = !entry.norek?.trim();
  const needsBank = !entry.bank?.trim();

  if (!needsNameFix && !needsNorek && !needsBank) return entry;

  const parsed = extractPaymentAccount(entry.raw_text);
  let nextNama = entry.nama?.trim() ? entry.nama : parsed.namaRek || null;

  if (isBogusStoredName(entry.nama)) {
    nextNama = parsed.namaRek || null;
  } else if (isTruncatedAnPrefix(entry.nama, parsed.namaRek)) {
    nextNama = parsed.namaRek;
  }

  const nextNorek = entry.norek?.trim() ? entry.norek : parsed.noRek || null;
  const nextBank = entry.bank?.trim() ? entry.bank : parsed.bank || null;
  if (nextNama === entry.nama && nextNorek === entry.norek && nextBank === entry.bank) {
    return entry;
  }
  return {
    ...entry,
    nama: nextNama,
    norek: nextNorek,
    bank: nextBank,
  };
}
