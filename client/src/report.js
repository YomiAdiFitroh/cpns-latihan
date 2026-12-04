import ExcelJS from "exceljs";

// Membangun laporan perkembangan latihan dari riwayat sesi dan data per materi.
// Semua pesan dibuat dari aturan sederhana berdasarkan data, bukan penilaian manusia.

const MAX_PER_Q = 5;
const CATS = ["TWK", "TIU", "TKP"];
const FULL_SIZE = 110;
const MIN_TOPIC = 3; // minimal soal per materi supaya layak dinilai
const MIN_SESSIONS = 2; // minimal sesi per subtes supaya layak dinilai

// Ambang resmi SKD 2026 (Kepmen PANRB 674/2026, kebutuhan umum) dan batas kuat/lemah per materi
const BENCH = {
  TWK: { max: 150, passing: 65, weak: 55, strong: 80 },
  TIU: { max: 175, passing: 80, weak: 55, strong: 80 },
  TKP: { max: 225, passing: 166, weak: 78, strong: 90 },
};
const passingPct = (c) => (BENCH[c].passing / BENCH[c].max) * 100;
const safePct = (c) => Math.min(passingPct(c) + 15, 95);

const pct = (score, max) => (max > 0 ? (score / max) * 100 : null);
const r0 = (v) => (v === null || v === undefined ? "-" : `${Math.round(v)}%`);
const avg = (a) => a.reduce((s, v) => s + v, 0) / a.length;
const pad = (n) => String(n).padStart(2, "0");
const fmtDateTime = (d) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
const fmtDate = (d) => d.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });

// ---------- Perhitungan ----------
function buildSessions(attempts) {
  const sorted = [...attempts].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
  const totals = sorted.map((a) => pct(a.totalScore, a.totalQuestions * MAX_PER_Q));
  return sorted.map((a, i) => {
    const per = {};
    for (const c of CATS) {
      const k = c.toLowerCase();
      const n = a[`${k}Total`] || 0;
      per[c] = n > 0 ? { n, score: a[`${k}Score`], pct: pct(a[`${k}Score`], n * MAX_PER_Q) } : null;
    }
    let passedAll = null;
    if (CATS.every((c) => per[c])) {
      passedAll = CATS.every((c) => {
        const t = per[c];
        return t.score >= Math.ceil((BENCH[c].passing * t.n * MAX_PER_Q) / BENCH[c].max);
      });
    }
    const win = totals.slice(Math.max(0, i - 2), i + 1).filter((v) => v !== null);
    return {
      index: i + 1,
      date: new Date(a.createdAt),
      questions: a.totalQuestions,
      score: a.totalScore,
      max: a.totalQuestions * MAX_PER_Q,
      pct: totals[i],
      ma3: win.length ? avg(win) : null,
      per,
      passedAll,
    };
  });
}

function buildSubtes(sessions) {
  const out = {};
  for (const c of CATS) {
    const vals = sessions.filter((s) => s.per[c]).map((s) => s.per[c].pct);
    const n = vals.length;
    const a = n ? avg(vals) : null;
    let status = "Belum ada data";
    if (n === 1) status = "Data baru satu sesi";
    else if (n >= MIN_SESSIONS) {
      status = a < passingPct(c) ? "Di bawah ambang" : a < safePct(c) ? "Tipis di atas ambang" : "Aman di atas ambang";
    }
    out[c] = {
      n,
      avg: a,
      best: n ? Math.max(...vals) : null,
      last: n ? vals[n - 1] : null,
      passing: passingPct(c),
      safe: safePct(c),
      status,
    };
  }
  return out;
}

function buildTopics(topics) {
  return topics
    .map((t) => {
      const max = t.total * MAX_PER_Q;
      const p = pct(t.score, max);
      const b = BENCH[t.category];
      let verdict = "Data belum cukup";
      if (t.total >= MIN_TOPIC) verdict = p >= b.strong ? "Kuat" : p < b.weak ? "Perlu ditingkatkan" : "Cukup";
      return {
        category: t.category,
        subCategory: t.subCategory || "Umum",
        total: t.total,
        answered: t.answered,
        score: t.score,
        max,
        pct: p,
        verdict,
      };
    })
    .sort(
      (a, b) =>
        CATS.indexOf(a.category) - CATS.indexOf(b.category) || a.subCategory.localeCompare(b.subCategory)
    );
}

function trendOf(sessions) {
  const v = sessions.map((s) => s.pct).filter((x) => x !== null);
  if (v.length >= 6) {
    return { d: Math.round(avg(v.slice(-3)) - avg(v.slice(-6, -3))), unit: "3 sesi sebelumnya (rata-rata 3 sesi terakhir)" };
  }
  if (v.length >= 2) return { d: Math.round(v[v.length - 1] - v[v.length - 2]), unit: "sesi sebelumnya" };
  return null;
}

function buildMessages({ sessions, subtes, topicRows, trend, now, topicsOk }) {
  const strengths = [];
  const weaknesses = [];
  const recs = [];

  const totalQuestions = sessions.reduce((s, x) => s + x.questions, 0);
  const fullCount = sessions.filter((s) => s.questions >= FULL_SIZE).length;
  const weekAgo = now.getTime() - 7 * 24 * 3600 * 1000;
  const lastWeek = sessions.filter((s) => s.date.getTime() >= weekAgo).length;
  const mixed = sessions.filter((s) => s.passedAll !== null);

  const topicSumTotal = topicRows.reduce((s, t) => s + t.total, 0);
  const topicSumAnswered = topicRows.reduce((s, t) => s + t.answered, 0);
  const blankCount = topicSumTotal - topicSumAnswered;
  const blankRatio = topicSumTotal > 0 ? blankCount / topicSumTotal : 0;

  const label = (t) => `${t.category} - ${t.subCategory}`;
  const describe = (t) =>
    t.category === "TKP"
      ? `rata-rata ${r0(t.pct)} dari skor maksimal (${t.total} soal)`
      : `${r0(t.pct)} benar (${Math.round(t.score / MAX_PER_Q)} dari ${t.total} soal)`;
  const strongTopics = topicRows.filter((t) => t.verdict === "Kuat").sort((a, b) => b.pct - a.pct || b.total - a.total);
  const weakTopics = topicRows.filter((t) => t.verdict === "Perlu ditingkatkan").sort((a, b) => a.pct - b.pct || b.total - a.total);

  // ----- Kekuatan -----
  if (trend && trend.d >= 3) {
    strengths.push(`Skormu cenderung naik: naik ${trend.d} poin persentase dibanding ${trend.unit}.`);
  }
  for (const c of CATS) {
    const s = subtes[c];
    if (s.n >= MIN_SESSIONS && s.status === "Aman di atas ambang") {
      strengths.push(`${c} sudah aman: rata-rata ${r0(s.avg)} dalam ${s.n} sesi, jauh di atas ambang ${r0(s.passing)}.`);
    }
  }
  for (const t of strongTopics.slice(0, 5)) {
    strengths.push(`Kuat di ${label(t)}: ${describe(t)}.`);
  }
  if (lastWeek >= 3) strengths.push(`Kamu rutin berlatih: ${lastWeek} sesi dalam 7 hari terakhir.`);
  if (fullCount >= 1) strengths.push(`Kamu sudah mencoba simulasi penuh 110 soal sebanyak ${fullCount} kali, bagus untuk melatih stamina.`);
  const lastMixed = mixed.slice(-3);
  if (lastMixed.length === 3 && lastMixed.every((s) => s.passedAll)) {
    strengths.push("Tiga sesi campur terakhir semuanya lewat ambang di semua subtes.");
  }
  if (strengths.length === 0) {
    strengths.push("Belum ada kekuatan yang menonjol dari data ini. Itu wajar kalau jumlah sesinya masih sedikit.");
  }

  // ----- Yang perlu ditingkatkan -----
  for (const c of CATS) {
    const s = subtes[c];
    if (s.n >= 1 && s.avg < s.passing) {
      weaknesses.push(`${c} masih di bawah ambang: rata-rata ${r0(s.avg)} sedangkan ambangnya ${r0(s.passing)}.`);
    } else if (s.n >= MIN_SESSIONS && s.status === "Tipis di atas ambang") {
      weaknesses.push(`${c} baru tipis di atas ambang (rata-rata ${r0(s.avg)} vs ambang ${r0(s.passing)}), belum aman.`);
    } else if (s.n === 0 && sessions.length > 0) {
      weaknesses.push(`Belum ada data ${c}. Latih subtes ini agar tidak jadi titik buta.`);
    }
  }
  for (const t of weakTopics.slice(0, 6)) {
    weaknesses.push(`Perlu ditingkatkan di ${label(t)}: baru ${describe(t)}.`);
  }
  if (trend && trend.d <= -3) {
    weaknesses.push(`Skor menurun ${-trend.d} poin persentase dibanding ${trend.unit}. Cek apakah materinya lebih sulit atau kamu sedang kelelahan.`);
  }
  if (topicSumTotal > 0 && blankRatio >= 0.03) {
    weaknesses.push(`${Math.round(blankRatio * 100)}% soal dibiarkan kosong (${blankCount} dari ${topicSumTotal} soal).`);
  }
  if (sessions.length > 0 && fullCount === 0) {
    weaknesses.push("Belum pernah mencoba simulasi 110 soal, padahal ujian asli berlangsung 100 menit tanpa jeda.");
  }
  if (sessions.length > 0 && totalQuestions < 220) {
    weaknesses.push(`Volume latihan masih sedikit (${totalQuestions} soal). Targetkan beberapa kali ujian penuh sebelum hari ujian.`);
  }
  if (!topicsOk) {
    weaknesses.push("Data per materi tidak berhasil diambil saat laporan dibuat, jadi analisis per materi dilewati.");
  } else if (topicRows.length === 0 && sessions.length > 0) {
    weaknesses.push("Belum ada data per materi. Data ini baru tercatat mulai sesi setelah fitur laporan aktif.");
  }
  if (weaknesses.length === 0) weaknesses.push("Tidak ada kekurangan yang menonjol dari data saat ini.");

  // ----- Rekomendasi -----
  if (weakTopics.length > 0) {
    recs.push(`Prioritas latihan: ${weakTopics.slice(0, 3).map(label).join(", ")} (urut dari yang paling lemah).`);
  }
  const problem = CATS.filter((c) => subtes[c].n >= 1 && subtes[c].avg < subtes[c].safe).sort(
    (a, b) => subtes[a].avg - subtes[b].avg
  )[0];
  if (problem) {
    recs.push(`Fokuskan mode ${problem} dulu sampai rata-ratanya konsisten di atas ${r0(subtes[problem].safe)} agar ada margin aman dari ambang.`);
  }
  if (topicSumTotal > 0 && blankRatio >= 0.03) {
    recs.push("Jangan biarkan soal kosong: di TWK dan TIU jawaban salah dan kosong sama-sama bernilai 0, dan di TKP setiap jawaban minimal bernilai 1, jadi menebak tidak merugikan.");
  }
  if (sessions.length > 0 && fullCount === 0) {
    recs.push("Jadwalkan simulasi 110 soal (mode Campur) minimal sekali seminggu menjelang ujian.");
  }
  if (sessions.length < 5) {
    recs.push("Data masih sedikit. Kerjakan minimal 5 sesi supaya laporan ini lebih akurat.");
  }
  recs.push("Baca pembahasan setiap soal yang salah sebelum lanjut, lalu ulangi materi yang sama di sesi berikutnya.");
  recs.push("Coba juga simulasi CAT resmi BKN (cat.bkn.go.id/simulasi) untuk terbiasa dengan sistem ujian yang sebenarnya.");

  return { strengths, weaknesses, recs };
}

// ---------- Excel workbook ----------
const COLORS = {
  ink: "FF1B1F3B",
  paper: "FFEEF1F8",
  sheet: "FFFFFFFF",
  alternate: "FFF7F8FC",
  line: "FFD3D9E8",
  graphite: "FF565C7A",
  yellow: "FFFFD84D",
  green: "FFD9F3E6",
  red: "FFFDE1E4",
};
const borderBottom = { style: "thin", color: { argb: COLORS.line } };
const percentageFormat = "0.0%";

function addReportSheet(workbook, { name, title, subtitle, headers, rows, widths, percentColumns = [], dateColumns = [], messageRows = false }) {
  const sheet = workbook.addWorksheet(name);
  const lastColumn = headers.length;
  sheet.mergeCells(1, 1, 1, lastColumn);
  sheet.getCell(1, 1).value = title;
  sheet.getCell(1, 1).font = { name: "Arial", size: 18, bold: true, color: { argb: "FFFFFFFF" } };
  sheet.getCell(1, 1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: COLORS.ink } };
  sheet.getCell(1, 1).alignment = { vertical: "middle" };
  sheet.getRow(1).height = 34;

  sheet.mergeCells(2, 1, 2, lastColumn);
  sheet.getCell(2, 1).value = subtitle;
  sheet.getCell(2, 1).font = { name: "Arial", size: 10, color: { argb: COLORS.graphite } };
  sheet.getCell(2, 1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: COLORS.paper } };
  sheet.getCell(2, 1).alignment = { vertical: "middle", wrapText: true };
  sheet.getRow(2).height = 28;
  sheet.getRow(3).height = 8;

  const header = sheet.getRow(4);
  header.values = headers;
  header.height = 28;
  header.eachCell((cell) => {
    cell.font = { name: "Arial", bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: COLORS.ink } };
    cell.alignment = { vertical: "middle", wrapText: true };
    cell.border = { bottom: { style: "medium", color: { argb: COLORS.yellow } } };
  });

  rows.forEach((values, index) => {
    const row = sheet.addRow(values);
    row.height = messageRows ? 38 : 24;
    row.eachCell({ includeEmpty: true }, (cell, column) => {
      cell.font = { name: "Arial", size: 10, color: { argb: COLORS.ink } };
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: index % 2 === 0 ? COLORS.sheet : COLORS.alternate },
      };
      cell.alignment = { vertical: "middle", wrapText: messageRows || column === 1 };
      cell.border = { bottom: borderBottom };
      if (percentColumns.includes(column)) cell.numFmt = percentageFormat;
      if (dateColumns.includes(column) && cell.value instanceof Date) cell.numFmt = "dd mmm yyyy hh:mm";
    });
  });

  sheet.columns = widths.map((width) => ({ width }));
  sheet.views = [{ state: "frozen", ySplit: 4 }];
  if (rows.length) sheet.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4 + rows.length, column: lastColumn } };
  sheet.pageSetup = { orientation: lastColumn > 6 ? "landscape" : "portrait", fitToWidth: 1, fitToHeight: 0 };
  return sheet;
}

export function buildReportWorkbook(attempts, topics, opts = {}) {
  const now = opts.now || new Date();
  const topicsOk = opts.topicsOk !== false;

  const sessions = buildSessions(attempts);
  const subtes = buildSubtes(sessions);
  const topicRows = buildTopics(topics || []);
  const trend = trendOf(sessions);
  const msg = buildMessages({ sessions, subtes, topicRows, trend, now, topicsOk });

  const pcts = sessions.map((s) => s.pct).filter((v) => v !== null);
  const bestIdx = pcts.length ? sessions.findIndex((s) => s.pct === Math.max(...pcts)) : -1;
  const scope = sessions.length
    ? `${sessions.length} sesi, ${fmtDate(sessions[0].date)} sampai ${fmtDate(sessions[sessions.length - 1].date)}`
    : "Belum ada sesi";
  const subtitle = `Dibuat ${fmtDateTime(now)}  |  Cakupan: ${scope}`;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Latihan SKD CPNS";
  workbook.created = now;
  workbook.modified = now;

  addReportSheet(workbook, {
    name: "Ringkasan",
    title: "Laporan Perkembangan Latihan SKD CPNS",
    subtitle,
    headers: ["Indikator", "Nilai"],
    widths: [42, 72],
    rows: [
      ["Jumlah sesi", sessions.length],
      ["Total soal dikerjakan", sessions.reduce((sum, session) => sum + session.questions, 0)],
      ["Rata-rata persentase skor total", pcts.length ? avg(pcts) / 100 : null],
      ["Sesi terbaik", bestIdx >= 0 ? `${r0(sessions[bestIdx].pct)} (${fmtDate(sessions[bestIdx].date)})` : "Belum ada data"],
      ["Sesi terakhir", sessions.length ? r0(sessions[sessions.length - 1].pct) : "Belum ada data"],
      [
        "Tren",
        trend
          ? trend.d > 0
            ? `Naik ${trend.d} poin persentase dibanding ${trend.unit}`
            : trend.d < 0
              ? `Turun ${-trend.d} poin persentase dibanding ${trend.unit}`
              : `Stabil dibanding ${trend.unit}`
          : "Belum cukup data",
      ],
      ["Simulasi penuh 110 soal", sessions.filter((session) => session.questions >= FULL_SIZE).length],
    ],
  });
  workbook.getWorksheet("Ringkasan").getCell("B7").numFmt = percentageFormat;

  addReportSheet(workbook, {
    name: "Ambang SKD",
    title: "Posisi Terhadap Ambang Batas",
    subtitle,
    headers: ["Subtes", "Jumlah sesi", "Rata-rata", "Terbaik", "Terakhir", "Ambang", "Selisih (poin persentase)", "Status"],
    widths: [14, 14, 14, 14, 14, 14, 25, 28],
    percentColumns: [3, 4, 5, 6],
    rows: CATS.map((category) => {
      const result = subtes[category];
      return [
        category,
        result.n,
        result.avg === null ? null : result.avg / 100,
        result.best === null ? null : result.best / 100,
        result.last === null ? null : result.last / 100,
        result.passing / 100,
        result.avg === null ? null : Math.round(result.avg - result.passing),
        result.status,
      ];
    }),
  });
  for (let row = 5; row <= 7; row += 1) {
    workbook.getWorksheet("Ambang SKD").getCell(row, 7).numFmt = '+0" pp";-0" pp";0" pp"';
  }

  const analysisRows = [
    ...msg.strengths.map((message, index) => ["Kekuatan", index + 1, message]),
    ...msg.weaknesses.map((message, index) => ["Perlu ditingkatkan", index + 1, message]),
    ...msg.recs.map((message, index) => ["Rekomendasi", index + 1, message]),
  ];
  const analysisSheet = addReportSheet(workbook, {
    name: "Analisis",
    title: "Analisis & Rekomendasi",
    subtitle,
    headers: ["Bagian", "No.", "Pesan"],
    widths: [24, 10, 110],
    rows: analysisRows,
    messageRows: true,
  });
  analysisRows.forEach((row, index) => {
    if (row[0] === "Kekuatan") analysisSheet.getCell(index + 5, 1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: COLORS.green } };
    if (row[0] === "Perlu ditingkatkan") analysisSheet.getCell(index + 5, 1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: COLORS.red } };
    if (row[0] === "Rekomendasi") analysisSheet.getCell(index + 5, 1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFF4BF" } };
  });

  addReportSheet(workbook, {
    name: "Per Materi",
    title: "Performa Per Materi",
    subtitle,
    headers: ["Subtes", "Materi", "Jumlah soal", "Dijawab", "Skor", "Skor maksimal", "Persentase", "Penilaian"],
    widths: [14, 34, 16, 14, 12, 16, 15, 26],
    percentColumns: [7],
    rows: topicRows.length
      ? topicRows.map((topic) => [topic.category, topic.subCategory, topic.total, topic.answered, topic.score, topic.max, topic.pct / 100, topic.verdict])
      : [["-", "Belum ada data per materi", null, null, null, null, null, "-"]],
  });

  addReportSheet(workbook, {
    name: "Data Grafik",
    title: "Data Grafik Per Sesi",
    subtitle: "Data numerik disediakan agar mudah dipakai membuat grafik di Excel atau Google Sheets.",
    headers: [
      "Sesi ke", "Tanggal", "Jumlah soal", "Skor total", "Skor maksimal", "Persentase total", "Rata-rata 3 sesi",
      "TWK soal", "TWK skor", "TWK persen", "TIU soal", "TIU skor", "TIU persen", "TKP soal", "TKP skor", "TKP persen",
      "Lewat ambang semua subtes",
    ],
    widths: [10, 22, 14, 14, 16, 18, 19, 12, 12, 14, 12, 12, 14, 12, 12, 14, 28],
    percentColumns: [6, 7, 10, 13, 16],
    dateColumns: [2],
    rows: sessions.map((session) => {
      const values = [session.index, session.date, session.questions, session.score, session.max, session.pct / 100, session.ma3 === null ? null : session.ma3 / 100];
      for (const category of CATS) {
        const result = session.per[category];
        values.push(result ? result.n : null, result ? result.score : null, result ? result.pct / 100 : null);
      }
      values.push(session.passedAll === null ? "Belum tersedia" : session.passedAll ? "Ya" : "Tidak");
      return values;
    }),
  });

  const notes = [
    "Persentase = skor dibagi skor maksimal (5 poin per soal), supaya sesi dengan jumlah soal berbeda bisa dibandingkan.",
    `Ambang batas SKD 2026 kebutuhan umum (Kepmen PANRB 674/2026) dalam persen: TWK ${r0(passingPct("TWK"))}, TIU ${r0(passingPct("TIU"))}, TKP ${r0(passingPct("TKP"))}. Pada sesi pendek ini hanya estimasi kasar.`,
    `Penilaian per materi (minimal ${MIN_TOPIC} soal): Kuat bila 80% atau lebih (TKP 90% atau lebih), Perlu ditingkatkan bila di bawah 55% (TKP di bawah 78%).`,
    "Status subtes memakai rata-rata semua sesi. Aman bila 15 poin persentase di atas ambang, tipis bila di antara ambang dan batas aman.",
    "Data per materi dan per subtes hanya tercatat sejak fitur laporan ini aktif. Sesi lama hanya punya skor total.",
    "Soal latihan dibuat sendiri dan bukan soal resmi BKN, jadi laporan ini bersifat indikatif.",
    "Laporan mencakup maksimal 50 sesi terakhir. Semua pesan dibuat otomatis dari aturan sederhana berdasarkan datamu.",
  ];
  addReportSheet(workbook, {
    name: "Catatan",
    title: "Catatan & Metodologi",
    subtitle,
    headers: ["No.", "Catatan"],
    widths: [10, 120],
    rows: notes.map((note, index) => [index + 1, note]),
    messageRows: true,
  });
  return workbook;
}

export async function downloadXlsx(filename, workbook) {
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}