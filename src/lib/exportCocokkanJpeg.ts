import type { CocokkanExportScope, ExportableCocokkanRow } from "@/lib/exportReceiptsPdf";

const ID_MONTHS = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

const SCOPE_META: Record<CocokkanExportScope, { title: string; label: string; suffix: string }> = {
  all: {
    title: "Laporan Pencocokan Pending",
    label: "Semua Kelompok",
    suffix: "",
  },
  matched: {
    title: "Laporan Pencocokan Pending (Ada Cocok)",
    label: "Hanya Ada Cocok",
    suffix: " - Ada Cocok",
  },
  unmatched: {
    title: "Laporan Pencocokan Pending (Kosong)",
    label: "Belum Ada Cocok",
    suffix: " - Kosong",
  },
};

function formatRupiah(nominal: number): string {
  return `Rp ${Math.round(Number(nominal) || 0).toLocaleString("id-ID")}`;
}

export function formatIndonesianDateFileLabel(isoDate: string): string {
  const parts = isoDate.split("-").map(Number);
  if (parts.length === 3 && parts[0] && parts[1] >= 1 && parts[1] <= 12 && parts[2]) {
    const [year, month, day] = parts;
    return `${day} ${ID_MONTHS[month - 1]} ${year}`;
  }
  const now = new Date();
  return `${now.getDate()} ${ID_MONTHS[now.getMonth()]} ${now.getFullYear()}`;
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const raw = (text || "-").trim() || "-";
  if (ctx.measureText(raw).width <= maxWidth) return [raw];

  const words = raw.split(/\s+/);
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      if (ctx.measureText(word).width <= maxWidth) {
        current = word;
      } else {
        // Hard-break overly long single tokens
        let chunk = "";
        for (const ch of Array.from(word)) {
          const next = chunk + ch;
          if (ctx.measureText(next).width > maxWidth && chunk) {
            lines.push(chunk);
            chunk = ch;
          } else {
            chunk = next;
          }
        }
        current = chunk;
      }
    }
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : ["-"];
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export async function exportCocokkanToJpeg(options: {
  rows: ExportableCocokkanRow[];
  date: string;
  totalPending: number;
  totalGroups: number;
  txTotal: number;
  txMatched: number;
  txUnmatched: number;
  scope?: CocokkanExportScope;
}): Promise<string> {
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
  const dateFileLabel = formatIndonesianDateFileLabel(date);

  const fontStack =
    '"Inter", "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  const monoStack =
    '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';

  // Logical dimensions (rendered at 2x for crisp output)
  const scale = 2;
  const W = 1080;
  const padX = 36;
  const tableW = W - padX * 2; // 1008
  const colWidths = [52, 232, 130, 86, 144, 114, 250]; // sum = 1008
  const headerH = 96;
  const summaryTop = headerH + 22;
  const summaryH = 66;
  const tableTop = summaryTop + summaryH + 22;
  const theadH = 44;
  const cellPadX = 12;
  const cellPadY = 11;
  const lineH = 20;
  const footerH = 54;

  // Measure row heights using offscreen canvas context
  const measureCanvas = document.createElement("canvas");
  const mctx = measureCanvas.getContext("2d");
  if (!mctx) {
    throw new Error("Browser tidak mendukung pembuatan gambar JPEG.");
  }

  interface MeasuredRow {
    index: number;
    namaLines: string[];
    groupLines: string[];
    jumlah: string;
    nominal: string;
    jamResiLines: string[];
    jamTxLines: string[];
    hasTx: boolean;
    height: number;
  }

  const measuredRows: MeasuredRow[] = rows.map((r, idx) => {
    mctx.font = `600 14px ${fontStack}`;
    const namaLines = wrapText(mctx, r.nama || "-", colWidths[1] - cellPadX * 2);

    mctx.font = `600 12.5px ${monoStack}`;
    const groupLines = wrapText(mctx, r.groupName || "-", colWidths[2] - cellPadX * 2);

    mctx.font = `500 13px ${monoStack}`;
    const jamResiLines = wrapText(mctx, r.jamResi || "-", colWidths[5] - cellPadX * 2);
    const jamTxLines = wrapText(mctx, r.jamTransaksi || "-", colWidths[6] - cellPadX * 2);

    const maxLines = Math.max(
      namaLines.length,
      groupLines.length,
      jamResiLines.length,
      jamTxLines.length,
      1
    );
    const height = Math.max(44, maxLines * lineH + cellPadY * 2);
    const hasTx = Boolean(r.jamTransaksi && r.jamTransaksi.trim() !== "-");

    return {
      index: idx + 1,
      namaLines,
      groupLines,
      jumlah: r.count > 1 ? `${r.count} resi` : "1 resi",
      nominal: formatRupiah(r.nominal),
      jamResiLines,
      jamTxLines,
      hasTx,
      height,
    };
  });

  const tbodyH = measuredRows.reduce((acc, r) => acc + r.height, 0);
  const H = tableTop + theadH + tbodyH + footerH;

  // Guard against extreme browser canvas height limits
  const maxCanvasDim = 16000;
  const effectiveScale = H * scale > maxCanvasDim ? Math.max(1, maxCanvasDim / H) : scale;

  const canvas = document.createElement("canvas");
  canvas.width = Math.round(W * effectiveScale);
  canvas.height = Math.round(H * effectiveScale);

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Gagal membuat konteks gambar canvas.");
  }

  ctx.scale(effectiveScale, effectiveScale);

  // Background
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);

  // Header brand bar (matches PDF theme)
  ctx.fillStyle = "#0f766e";
  ctx.fillRect(0, 0, W, headerH);

  ctx.fillStyle = "#ffffff";
  ctx.font = `700 26px ${fontStack}`;
  ctx.textBaseline = "top";
  ctx.textAlign = "left";
  ctx.fillText(meta.title, padX, 22);

  const dateFullLabel = new Date(`${date}T00:00:00+07:00`).toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  ctx.fillStyle = "rgba(255,255,255,0.9)";
  ctx.font = `400 14px ${fontStack}`;
  ctx.fillText(`Tanggal Data: ${dateFullLabel}`, padX, 60);

  // Summary strip
  drawRoundedRect(ctx, padX, summaryTop, tableW, summaryH, 10);
  ctx.fillStyle = "#f1f5f9";
  ctx.fill();
  ctx.strokeStyle = "#e2e8f0";
  ctx.lineWidth = 1;
  ctx.stroke();

  const summaryCols = [
    { label: "Filter Export", value: meta.label, x: padX + 20, align: "left" as CanvasTextAlign, color: "#0f172a" },
    { label: "Resi Pending", value: `${totalPending} resi`, x: padX + 240, align: "left" as CanvasTextAlign, color: "#0f172a" },
    { label: "Kelompok", value: `${totalGroups} kelompok`, x: padX + 415, align: "left" as CanvasTextAlign, color: "#0f172a" },
    { label: "Transaksi Masuk", value: `${txTotal} transaksi`, x: padX + 605, align: "left" as CanvasTextAlign, color: "#0f172a" },
    { label: "Status Transaksi", value: `${txMatched} Matched / ${txUnmatched} Unmatched`, x: W - padX - 20, align: "right" as CanvasTextAlign, color: "#0f766e" },
  ];

  for (const col of summaryCols) {
    ctx.textAlign = col.align;
    ctx.fillStyle = "#64748b";
    ctx.font = `500 12px ${fontStack}`;
    ctx.fillText(col.label, col.x, summaryTop + 14);
    ctx.fillStyle = col.color;
    ctx.font = `700 15px ${fontStack}`;
    ctx.fillText(col.value, col.x, summaryTop + 34);
  }

  // Table header
  drawRoundedRect(ctx, padX, tableTop, tableW, theadH, 8);
  ctx.fillStyle = "#0f766e";
  ctx.fill();
  // Square bottom corners of thead
  ctx.fillRect(padX, tableTop + theadH - 8, tableW, 8);

  const heads: Array<{ label: string; align: CanvasTextAlign }> = [
    { label: "No", align: "center" },
    { label: "Nama", align: "left" },
    { label: "Group", align: "center" },
    { label: "Jumlah", align: "center" },
    { label: "Nominal", align: "right" },
    { label: "Jam Resi", align: "center" },
    { label: "Jam Transaksi Masuk", align: "left" },
  ];

  ctx.fillStyle = "#ffffff";
  ctx.font = `700 13px ${fontStack}`;
  ctx.textBaseline = "middle";
  let colX = padX;
  for (let i = 0; i < heads.length; i++) {
    const cw = colWidths[i];
    const h = heads[i];
    ctx.textAlign = h.align;
    const tx =
      h.align === "center"
        ? colX + cw / 2
        : h.align === "right"
          ? colX + cw - cellPadX
          : colX + cellPadX;
    ctx.fillText(h.label, tx, tableTop + theadH / 2);
    colX += cw;
  }

  // Table rows
  let y = tableTop + theadH;
  for (let i = 0; i < measuredRows.length; i++) {
    const row = measuredRows[i];
    ctx.fillStyle = i % 2 === 1 ? "#f8fafc" : "#ffffff";
    ctx.fillRect(padX, y, tableW, row.height);

    // Bottom hairline
    ctx.fillStyle = "#e2e8f0";
    ctx.fillRect(padX, y + row.height - 1, tableW, 1);

    let rx = padX;

    // No
    ctx.fillStyle = "#475569";
    ctx.font = `500 13px ${monoStack}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(row.index), rx + colWidths[0] / 2, y + row.height / 2);
    rx += colWidths[0];

    // Nama
    ctx.fillStyle = "#0f172a";
    ctx.font = `600 14px ${fontStack}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    const namaStartY = y + (row.height - row.namaLines.length * lineH) / 2 + 2;
    row.namaLines.forEach((line, li) => {
      ctx.fillText(line, rx + cellPadX, namaStartY + li * lineH);
    });
    rx += colWidths[1];

    // Group
    ctx.fillStyle = "#334155";
    ctx.font = `600 12.5px ${monoStack}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    const groupStartY = y + (row.height - row.groupLines.length * lineH) / 2 + 3;
    row.groupLines.forEach((line, li) => {
      ctx.fillText(line, rx + colWidths[2] / 2, groupStartY + li * lineH);
    });
    rx += colWidths[2];

    // Jumlah
    ctx.fillStyle = row.jumlah === "1 resi" ? "#475569" : "#0f766e";
    ctx.font = `${row.jumlah === "1 resi" ? "500" : "700"} 13px ${fontStack}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(row.jumlah, rx + colWidths[3] / 2, y + row.height / 2);
    rx += colWidths[3];

    // Nominal
    ctx.fillStyle = "#0f172a";
    ctx.font = `700 13px ${monoStack}`;
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.fillText(row.nominal, rx + colWidths[4] - cellPadX, y + row.height / 2);
    rx += colWidths[4];

    // Jam Resi
    ctx.fillStyle = "#334155";
    ctx.font = `500 13px ${monoStack}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    const jamResiStartY = y + (row.height - row.jamResiLines.length * lineH) / 2 + 2;
    row.jamResiLines.forEach((line, li) => {
      ctx.fillText(line, rx + colWidths[5] / 2, jamResiStartY + li * lineH);
    });
    rx += colWidths[5];

    // Jam Transaksi Masuk
    ctx.fillStyle = row.hasTx ? "#0f766e" : "#94a3b8";
    ctx.font = `${row.hasTx ? "600" : "500"} 13px ${monoStack}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    const jamTxStartY = y + (row.height - row.jamTxLines.length * lineH) / 2 + 2;
    row.jamTxLines.forEach((line, li) => {
      ctx.fillText(line, rx + cellPadX, jamTxStartY + li * lineH);
    });

    y += row.height;
  }

  // Outer table border
  ctx.strokeStyle = "#cbd5e1";
  ctx.lineWidth = 1;
  ctx.strokeRect(padX + 0.5, tableTop + theadH, tableW - 1, tbodyH);

  // Footer
  ctx.fillStyle = "#64748b";
  ctx.font = `500 12px ${fontStack}`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillText(`Resi AH • ${meta.label}`, padX, H - footerH / 2);
  ctx.textAlign = "right";
  ctx.fillText(`Total ${rows.length} kelompok ditampilkan`, W - padX, H - footerH / 2);

  // Export JPEG blob & trigger download
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (b) resolve(b);
        else reject(new Error("Gagal mengonversi laporan ke JPEG."));
      },
      "image/jpeg",
      0.94
    );
  });

  const filename = `Resi ${dateFileLabel}${meta.suffix}.jpg`;
  const url = URL.createObjectURL(blob);
  try {
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return filename;
}
