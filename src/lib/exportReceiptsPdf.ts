import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

export interface ExportableReceipt {
  id: string;
  nama: string | null;
  nomor_hp: string | null;
  nominal: number | null;
  jam_transfer: string | null;
  keterangan: string | null;
  status: string | null;
  created_at: string;
  ocr_source?: string | null;
  ocr_status?: string | null;
  receipt_wa_messages?: { group_name?: string | null }[] | null;
}

function getGroupLabel(keterangan: string | null, groupNameRaw?: string | null): string {
  const raw = groupNameRaw || keterangan || "";
  if (!raw) return "-";
  const codeMatch = raw.match(/[Kk]\.?[Aa][Hh]\d+/);
  if (codeMatch) return codeMatch[0];
  const firstReal = raw.trim().split(/\s+/).find((w) => /[a-zA-Z0-9]/.test(w));
  return firstReal || "-";
}

function getOcrLabel(r: ExportableReceipt): string {
  if (r.ocr_status === "OCR_FAILED") return "Gagal OCR";
  if (r.ocr_source === "TESSERACT") return "OCR";
  if (
    r.ocr_source === "9ROUTER" ||
    r.ocr_source === "LOVABLE_AI" ||
    r.ocr_source === "GEMINI_LR"
  ) {
    return "OCR AI";
  }
  return "Belum OCR";
}

function formatRupiah(val: number): string {
  return `Rp ${Number(val || 0).toLocaleString("id-ID")}`;
}

/**
 * Deduplicate receipts across groups:
 * receipts sharing the same normalized nama + nominal + jam (HH:MM)
 * keep only 1 entry even if sent to multiple WhatsApp groups.
 */
export function deduplicateReceiptsForExport(rows: ExportableReceipt[]): {
  unique: ExportableReceipt[];
  duplicateCount: number;
} {
  const seen = new Set<string>();
  const unique: ExportableReceipt[] = [];

  for (const r of rows) {
    const normName = (r.nama || "").trim().toLowerCase().replace(/\s+/g, " ");
    const normNominal = Number(r.nominal) || 0;
    const normJam = String(r.jam_transfer || "").trim().slice(0, 5);
    const key = `${normName}|${normNominal}|${normJam}`;

    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(r);
  }

  // Sort chronologically by transfer time, then name for a neat report
  unique.sort((a, b) => {
    const tA = String(a.jam_transfer || "").trim();
    const tB = String(b.jam_transfer || "").trim();
    if (tA !== tB) return tA.localeCompare(tB);
    return (a.nama || "").localeCompare(b.nama || "");
  });

  return { unique, duplicateCount: rows.length - unique.length };
}

export function exportReceiptsToPdf(options: {
  rows: ExportableReceipt[];
  status: "Pending" | "Approved";
  dateFilter?: string;
}): { uniqueCount: number; duplicateCount: number; filename: string } {
  const { rows, status, dateFilter } = options;
  const { unique, duplicateCount } = deduplicateReceiptsForExport(rows);

  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();

  // Brand accent strip
  doc.setFillColor(15, 118, 110); // teal-700
  doc.rect(0, 0, pageWidth, 24, "F");

  // Header title
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.text(`Laporan Resi ${status}`, 14, 11);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  const dateLabel = dateFilter
    ? new Date(`${dateFilter}T00:00:00+07:00`).toLocaleDateString("id-ID", {
        weekday: "long",
        day: "2-digit",
        month: "long",
        year: "numeric",
      })
    : "Semua Tanggal";
  doc.text(`Tanggal Data: ${dateLabel}`, 14, 17.5);

  const exportedAt = new Date().toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
  doc.text(`Diexport: ${exportedAt}`, pageWidth - 14, 17.5, { align: "right" });

  // Summary strip
  const totalNominal = unique.reduce((sum, r) => sum + (Number(r.nominal) || 0), 0);
  doc.setFillColor(241, 245, 249); // slate-100
  doc.roundedRect(14, 29, pageWidth - 28, 14, 2, 2, "F");

  doc.setTextColor(71, 85, 105);
  doc.setFontSize(8.5);
  doc.setFont("helvetica", "normal");
  doc.text("Total Resi Unik", 19, 34.5);
  doc.text("Duplikat Digabung", 65, 34.5);
  doc.text("Total Nominal", pageWidth - 19, 34.5, { align: "right" });

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(10.5);
  doc.setFont("helvetica", "bold");
  doc.text(`${unique.length} resi`, 19, 40);
  doc.text(`${duplicateCount} duplikat`, 65, 40);
  doc.setTextColor(15, 118, 110);
  doc.text(formatRupiah(totalNominal), pageWidth - 19, 40, { align: "right" });

  // Table body
  const body = unique.map((r, idx) => [
    String(idx + 1),
    r.nama || "-",
    r.nomor_hp || "-",
    formatRupiah(Number(r.nominal) || 0),
    r.jam_transfer ? String(r.jam_transfer).slice(0, 5) : "-",
    getGroupLabel(r.keterangan, r.receipt_wa_messages?.[0]?.group_name),
    getOcrLabel(r),
  ]);

  autoTable(doc, {
    startY: 48,
    head: [["No", "Nama", "No. HP", "Nominal", "Jam", "Grup", "Status OCR"]],
    body,
    theme: "striped",
    headStyles: {
      fillColor: [15, 118, 110],
      textColor: [255, 255, 255],
      fontStyle: "bold",
      fontSize: 8.5,
      halign: "left",
    },
    styles: {
      fontSize: 8,
      cellPadding: 2.5,
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
      lineWidth: 0.1,
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: { cellWidth: 10, halign: "center" },
      1: { cellWidth: 42 },
      2: { cellWidth: 30 },
      3: { cellWidth: 31, halign: "right", fontStyle: "bold" },
      4: { cellWidth: 16, halign: "center" },
      5: { cellWidth: 26 },
      6: { cellWidth: 27, halign: "center" },
    },
    margin: { left: 14, right: 14, bottom: 14 },
    didDrawPage: () => {
      const pageCount = doc.getNumberOfPages();
      const pageHeight = doc.internal.pageSize.getHeight();
      doc.setFontSize(7.5);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(148, 163, 184);
      doc.text(
        `Resi AH • Data tanpa duplikat lintas grup`,
        14,
        pageHeight - 7
      );
      doc.text(
        `Halaman ${doc.getCurrentPageInfo().pageNumber} dari ${pageCount}`,
        pageWidth - 14,
        pageHeight - 7,
        { align: "right" }
      );
    },
  });

  const datePart = dateFilter || "semua-tanggal";
  const filename = `resi-${status.toLowerCase()}-${datePart}.pdf`;
  doc.save(filename);

  return { uniqueCount: unique.length, duplicateCount, filename };
}

export interface ExportableCocokkanRow {
  nama: string;
  count: number;
  nominal: number;
  jamResi: string;
  jamTransaksi: string;
}

export type CocokkanExportScope = "all" | "matched" | "unmatched";

const SCOPE_META: Record<CocokkanExportScope, { title: string; label: string; slug: string }> = {
  all: {
    title: "Laporan Pencocokan Pending",
    label: "Semua Kelompok",
    slug: "semua",
  },
  matched: {
    title: "Laporan Pencocokan Pending (Ada Cocok)",
    label: "Hanya Ada Cocok",
    slug: "cocok",
  },
  unmatched: {
    title: "Laporan Pencocokan Pending (Kosong)",
    label: "Belum Ada Cocok",
    slug: "kosong",
  },
};

export function exportCocokkanToPdf(options: {
  rows: ExportableCocokkanRow[];
  date: string;
  totalPending: number;
  totalGroups: number;
  txTotal: number;
  txMatched: number;
  txUnmatched: number;
  scope?: CocokkanExportScope;
}): string {
  const {
    rows,
    date,
    totalPending,
    totalGroups,
    txTotal,
    txMatched,
    txUnmatched,
    scope = "all",
  } = options;
  const meta = SCOPE_META[scope];

  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();

  // Brand header bar
  doc.setFillColor(15, 118, 110);
  doc.rect(0, 0, pageWidth, 24, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.text(meta.title, 14, 11);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  const dateLabel = new Date(`${date}T00:00:00+07:00`).toLocaleDateString("id-ID", {
    weekday: "long",
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
  doc.text(`Tanggal Data: ${dateLabel}`, 14, 17.5);

  const exportedAt = new Date().toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
  doc.text(`Diexport: ${exportedAt}`, pageWidth - 14, 17.5, { align: "right" });

  // Clean summary strip
  doc.setFillColor(241, 245, 249);
  doc.roundedRect(14, 29, pageWidth - 28, 14, 2, 2, "F");

  doc.setTextColor(71, 85, 105);
  doc.setFontSize(8);
  doc.setFont("helvetica", "normal");
  doc.text("Filter Export", 19, 34.5);
  doc.text("Resi Pending", 58, 34.5);
  doc.text("Kelompok", 94, 34.5);
  doc.text("Transaksi Masuk", 128, 34.5);
  doc.text("Status Transaksi", pageWidth - 19, 34.5, { align: "right" });

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(9.5);
  doc.setFont("helvetica", "bold");
  doc.text(meta.label, 19, 40);
  doc.text(`${totalPending} resi`, 58, 40);
  doc.text(`${totalGroups} kelompok`, 94, 40);
  doc.text(`${txTotal} transaksi`, 128, 40);
  doc.setTextColor(15, 118, 110);
  doc.text(`${txMatched} Matched / ${txUnmatched} Unmatched`, pageWidth - 19, 40, { align: "right" });

  const body = rows.map((r, idx) => [
    String(idx + 1),
    r.nama,
    r.count > 1 ? `${r.count} resi` : "1 resi",
    formatRupiah(r.nominal),
    r.jamResi || "-",
    r.jamTransaksi || "-",
  ]);

  autoTable(doc, {
    startY: 48,
    head: [["No", "Nama", "Jumlah", "Nominal", "Jam Resi", "Jam Transaksi Masuk"]],
    body,
    theme: "striped",
    headStyles: {
      fillColor: [15, 118, 110],
      textColor: [255, 255, 255],
      fontStyle: "bold",
      fontSize: 8.5,
    },
    styles: {
      fontSize: 8,
      cellPadding: 2.5,
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
      lineWidth: 0.1,
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: { cellWidth: 10, halign: "center" },
      1: { cellWidth: 44 },
      2: { cellWidth: 18, halign: "center" },
      3: { cellWidth: 29, halign: "right", fontStyle: "bold" },
      4: { cellWidth: 22, halign: "center" },
      5: { cellWidth: 59 },
    },
    margin: { left: 14, right: 14, bottom: 14 },
    didDrawPage: () => {
      const pageCount = doc.getNumberOfPages();
      const pageHeight = doc.internal.pageSize.getHeight();
      doc.setFontSize(7.5);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(148, 163, 184);
      doc.text(`Resi AH • ${meta.label}`, 14, pageHeight - 7);
      doc.text(
        `Halaman ${doc.getCurrentPageInfo().pageNumber} dari ${pageCount}`,
        pageWidth - 14,
        pageHeight - 7,
        { align: "right" }
      );
    },
  });

  const filename = `cocokkan-pending-${meta.slug}-${date}.pdf`;
  doc.save(filename);
  return filename;
}

