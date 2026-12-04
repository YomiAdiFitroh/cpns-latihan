import { useState } from "react";
import { buildReportWorkbook, downloadXlsx } from "./report.js";

const MAX_PER_QUESTION = 5;

// Warna ditulis langsung (bukan variabel CSS) supaya grafik tetap tampil benar walau CSS gagal dimuat
const INK = "#1b1f3b";
const LINE = "#d3d9e8";
const GRAPHITE = "#565c7a";
const MERAH = "#d62839";
const HIJAU = "#1f9d6b";

// Ambang batas SKD 2026 (kebutuhan umum) dalam persen dari skor maksimal
const TABS = [
  { key: "total", label: "Total", threshold: (311 / 550) * 100 },
  { key: "TWK", label: "TWK", score: "twkScore", count: "twkTotal", threshold: (65 / 150) * 100 },
  { key: "TIU", label: "TIU", score: "tiuScore", count: "tiuTotal", threshold: (80 / 175) * 100 },
  { key: "TKP", label: "TKP", score: "tkpScore", count: "tkpTotal", threshold: (166 / 225) * 100 },
];

const RANGES = [
  { label: "10 sesi", n: 10 },
  { label: "20 sesi", n: 20 },
  { label: "Semua", n: 50 },
];

// Skor dan skor maksimal untuk satu sesi. Sesi lama tanpa data per subtes mengembalikan null.
function rawFor(a, tab) {
  if (tab.key === "total") {
    return a.totalQuestions > 0
      ? { score: a.totalScore, max: a.totalQuestions * MAX_PER_QUESTION }
      : null;
  }
  return a[tab.count] > 0
    ? { score: a[tab.score], max: a[tab.count] * MAX_PER_QUESTION }
    : null;
}

const avg = (arr) => arr.reduce((s, v) => s + v, 0) / arr.length;
const shortDate = (iso) =>
  new Date(iso).toLocaleDateString("id-ID", { day: "numeric", month: "short" });

function trendLabel(d, unit) {
  if (d > 0) return `Naik ${d} poin persentase dibanding ${unit} 📈`;
  if (d < 0) return `Turun ${-d} poin persentase dibanding ${unit}. Wajar, soalnya beda-beda tiap sesi.`;
  return `Stabil dibanding ${unit}.`;
}

export default function ProgressChart({ attempts }) {
  const [key, setKey] = useState("total");
  const [range, setRange] = useState(20);
  const [hoverId, setHoverId] = useState(null);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState("");
  const tab = TABS.find((t) => t.key === key);

  // attempts datang dari yang terbaru; balik jadi kronologis lalu ambil sesuai rentang
  const data = [...attempts].reverse().slice(-range);
  const m = data.length;
  const points = data.map((a, i) => {
    const raw = rawFor(a, tab);
    return { a, i, raw, v: raw ? (raw.score / raw.max) * 100 : null };
  });
  const valid = points.filter((p) => p.v !== null);
  const vals = valid.map((p) => p.v);

  // Unduh laporan terstruktur dengan sheet terpisah untuk tiap bagian.
  async function exportReport() {
    setExporting(true);
    setExportError("");
    try {
      let topics = [];
      let topicsOk = true;
      try {
        const res = await fetch("/api/report");
        if (!res.ok) throw new Error("gagal");
        topics = (await res.json()).topics || [];
      } catch {
        topicsOk = false;
      }
      const now = new Date();
      const workbook = buildReportWorkbook(attempts, topics, { now, topicsOk });
      const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(
        now.getDate()
      ).padStart(2, "0")}`;
      await downloadXlsx(`laporan-latihan-skd-${stamp}.xlsx`, workbook);
    } catch (error) {
      console.error("Gagal menyiapkan laporan latihan.", error);
      setExportError("Laporan gagal dibuat. Coba lagi beberapa saat.");
    } finally {
      setExporting(false);
    }
  }

  if (m === 0) {
    return <p className="hint">Belum ada data. Selesaikan satu sesi dulu, nanti grafiknya muncul di sini.</p>;
  }

  // Ukuran grafik
  const W = 640;
  const H = 280;
  const L = 42;
  const R = 18;
  const T = 24;
  const B = 36;
  const innerW = W - L - R;
  const innerH = H - T - B;
  const x = (i) => (m <= 1 ? L + innerW / 2 : L + (i / (m - 1)) * innerW);
  const y = (v) => T + innerH * (1 - v / 100);

  // Pecah garis di titik yang datanya kosong
  const segments = [];
  let cur = [];
  for (const p of points) {
    if (p.v === null) {
      if (cur.length) segments.push(cur);
      cur = [];
    } else {
      cur.push(p);
    }
  }
  if (cur.length) segments.push(cur);

  const pathD = (seg) =>
    seg.map((p, idx) => `${idx === 0 ? "M" : "L"}${x(p.i).toFixed(1)} ${y(p.v).toFixed(1)}`).join(" ");
  const areaD = (seg) =>
    `${pathD(seg)} L${x(seg[seg.length - 1].i).toFixed(1)} ${y(0).toFixed(1)} L${x(seg[0].i).toFixed(1)} ${y(0).toFixed(1)} Z`;

  // Rata-rata bergerak 3 sesi, supaya tren tidak tertipu naik-turun sesi pendek
  const maD =
    valid.length >= 3
      ? valid
          .map((p, k) => {
            const v = avg(vals.slice(Math.max(0, k - 2), k + 1));
            return `${k === 0 ? "M" : "L"}${x(p.i).toFixed(1)} ${y(v).toFixed(1)}`;
          })
          .join(" ")
      : null;

  const tickIdx = [...new Set(m <= 1 ? [0] : [0, Math.floor((m - 1) / 2), m - 1])];
  const hover = valid.find((p) => p.a.id === hoverId) || null;
  const lastP = valid.length ? valid[valid.length - 1] : null;

  // Ringkasan
  let trend = null;
  if (vals.length >= 6) {
    trend = trendLabel(
      Math.round(avg(vals.slice(-3)) - avg(vals.slice(-6, -3))),
      "3 sesi sebelumnya (rata-rata 3 sesi terakhir)"
    );
  } else if (vals.length >= 2) {
    trend = trendLabel(Math.round(vals[vals.length - 1] - vals[vals.length - 2]), "sesi sebelumnya");
  }
  const last = vals.length ? Math.round(vals[vals.length - 1]) : null;
  const best = vals.length ? Math.round(Math.max(...vals)) : null;

  const pillStyle = { padding: "6px 14px", fontSize: "0.85rem" };

  return (
    <div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12, alignItems: "center" }}>
        {TABS.map((t) => (
          <button
            key={t.key}
            className={`btn ${t.key === key ? "primary" : ""}`}
            style={pillStyle}
            aria-pressed={t.key === key}
            onClick={() => {
              setKey(t.key);
              setHoverId(null);
            }}
          >
            {t.label}
          </button>
        ))}
        <span style={{ flex: 1 }} />
        {RANGES.map((r) => (
          <button
            key={r.n}
            className={`btn ${r.n === range ? "primary" : ""}`}
            style={pillStyle}
            aria-pressed={r.n === range}
            onClick={() => {
              setRange(r.n);
              setHoverId(null);
            }}
          >
            {r.label}
          </button>
        ))}
      </div>

      {vals.length === 0 ? (
        <p className="hint">
          Belum ada data {tab.label}. Data per subtes baru tercatat mulai sesi setelah fitur ini aktif, jadi
          kerjakan satu sesi yang memuat {tab.label} dulu.
        </p>
      ) : (
        <>
          <div className="tags">
            <span className="tag soft">Terakhir {last}%</span>
            <span className="tag soft">Terbaik {best}%</span>
            <span className="tag soft">Ambang {Math.round(tab.threshold)}%</span>
          </div>
          {trend ? (
            <p style={{ margin: "0 0 10px", fontWeight: 600 }}>{trend}</p>
          ) : (
            <p className="hint">Selesaikan satu sesi lagi untuk melihat tren naik atau turunnya.</p>
          )}

          <svg
            viewBox={`0 0 ${W} ${H}`}
            width="100%"
            role="img"
            aria-label={`Grafik perkembangan ${tab.label} dalam persen`}
            style={{ display: "block", maxWidth: "100%", height: "auto" }}
          >
            <defs>
              <linearGradient id="pcArea" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={INK} stopOpacity="0.22" />
                <stop offset="100%" stopColor={INK} stopOpacity="0.02" />
              </linearGradient>
            </defs>

            {/* Zona di atas ambang (hijau) dan di bawah ambang (merah) */}
            <rect x={L} y={T} width={innerW} height={y(tab.threshold) - T} fill={HIJAU} opacity="0.08" />
            <rect
              x={L}
              y={y(tab.threshold)}
              width={innerW}
              height={y(0) - y(tab.threshold)}
              fill={MERAH}
              opacity="0.07"
            />

            {[0, 25, 50, 75, 100].map((g) => (
              <g key={g}>
                <line x1={L} x2={W - R} y1={y(g)} y2={y(g)} stroke={LINE} strokeWidth="1" />
                <text x={L - 8} y={y(g) + 4} textAnchor="end" fontSize="11" fill={GRAPHITE}>
                  {g}%
                </text>
              </g>
            ))}

            <line
              x1={L}
              x2={W - R}
              y1={y(tab.threshold)}
              y2={y(tab.threshold)}
              stroke={MERAH}
              strokeWidth="1.5"
              strokeDasharray="6 4"
            />
            <text x={W - R} y={y(tab.threshold) - 6} textAnchor="end" fontSize="11" fill={MERAH}>
              Ambang {Math.round(tab.threshold)}%
            </text>

            {segments
              .filter((seg) => seg.length >= 2)
              .map((seg, si) => (
                <path key={`a${si}`} d={areaD(seg)} fill="url(#pcArea)" />
              ))}

            {maD && (
              <path
                d={maD}
                fill="none"
                stroke={GRAPHITE}
                strokeWidth="1.5"
                strokeDasharray="2 5"
                strokeLinecap="round"
                opacity="0.9"
              />
            )}

            {segments.map((seg, si) => (
              <path
                key={`l${si}`}
                d={pathD(seg)}
                fill="none"
                stroke={INK}
                strokeWidth="2.5"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            ))}

            {valid.map((p) => (
              <circle
                key={p.a.id}
                cx={x(p.i)}
                cy={y(p.v)}
                r={hover && hover.a.id === p.a.id ? 7 : 5.5}
                fill={p.v >= tab.threshold ? HIJAU : MERAH}
                stroke="#ffffff"
                strokeWidth="2"
              />
            ))}

            {/* Penanda sesi terakhir */}
            {lastP && (
              <g pointerEvents="none">
                <circle cx={x(lastP.i)} cy={y(lastP.v)} r="10" fill="none" stroke={INK} strokeWidth="2" />
                <text
                  x={x(lastP.i)}
                  y={y(lastP.v) - 16}
                  textAnchor={lastP.i >= m - 1 && m > 1 ? "end" : "middle"}
                  fontSize="12"
                  fontWeight="700"
                  fill={INK}
                >
                  {Math.round(lastP.v)}%
                </text>
              </g>
            )}

            {tickIdx.map((i) => (
              <text
                key={i}
                x={x(i)}
                y={H - 12}
                textAnchor={m <= 1 ? "middle" : i === 0 ? "start" : i === m - 1 ? "end" : "middle"}
                fontSize="11"
                fill={GRAPHITE}
              >
                {shortDate(data[i].createdAt)}
              </text>
            ))}

            {/* Tooltip */}
            {hover &&
              (() => {
                const cx = x(hover.i);
                const cy = y(hover.v);
                const tw = 200;
                const th = 60;
                const tx = Math.min(Math.max(cx - tw / 2, L), W - R - tw);
                const ty = cy - th - 16 < T ? cy + 16 : cy - th - 16;
                return (
                  <g pointerEvents="none">
                    <line
                      x1={cx}
                      x2={cx}
                      y1={T}
                      y2={y(0)}
                      stroke={GRAPHITE}
                      strokeDasharray="3 3"
                      strokeWidth="1"
                    />
                    <rect x={tx} y={ty} width={tw} height={th} rx="10" fill={INK} />
                    <text x={tx + 12} y={ty + 20} fontSize="12" fontWeight="700" fill="#ffffff">
                      {`Sesi ${hover.i + 1} dari ${m}, ${shortDate(hover.a.createdAt)}`}
                    </text>
                    <text x={tx + 12} y={ty + 38} fontSize="12" fill="#ffffff">
                      {`${Math.round(hover.v)}% (${hover.raw.score} dari ${hover.raw.max} poin)`}
                    </text>
                    <text x={tx + 12} y={ty + 53} fontSize="11" fill="#d3d9e8">
                      {`${hover.a.totalQuestions} soal`}
                    </text>
                  </g>
                );
              })()}

            {/* Area sentuh yang lebih besar supaya mudah diarahkan atau di-tap */}
            {valid.map((p) => (
              <circle
                key={`h${p.a.id}`}
                cx={x(p.i)}
                cy={y(p.v)}
                r="14"
                fill="transparent"
                style={{ cursor: "pointer" }}
                onMouseEnter={() => setHoverId(p.a.id)}
                onMouseLeave={() => setHoverId(null)}
                onClick={() => setHoverId((h) => (h === p.a.id ? null : p.a.id))}
              />
            ))}
          </svg>

          {key !== "total" && vals.length < m && (
            <p className="hint">
              Sesi lama sebelum fitur ini aktif nggak punya data per subtes, jadi nggak muncul di grafik ini.
            </p>
          )}
          <p className="hint" style={{ marginTop: 8 }}>
            Persentase = skor dibagi skor maksimal, jadi sesi 10 soal dan 110 soal bisa dibandingkan. Zona
            hijau di atas ambang batas SKD 2026 (versi persentase), zona merah di bawahnya
            {key === "total" ? "; untuk Total ini acuan kasar yang paling pas buat sesi campur" : ""}. Garis
            putus-putus tipis adalah rata-rata 3 sesi. Arahkan kursor atau tap titik untuk melihat detailnya.
          </p>
        </>
      )}

      <div style={{ marginTop: 14, display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
        <button className="btn" disabled={exporting} onClick={exportReport}>
          {exporting ? "Menyiapkan laporan..." : "⬇ Unduh laporan (Excel)"}
        </button>
        <small className="hint" style={{ flex: 1, minWidth: 220 }}>
          Isinya ringkasan, kekuatan, hal yang perlu ditingkatkan, rekomendasi, performa per materi, dan data
          grafik per sesi dalam sheet terpisah. Bisa dibuka di Excel atau Google Sheets.
        </small>
      </div>
      {exportError && <p className="error" role="alert" style={{ marginTop: 8 }}>{exportError}</p>}
    </div>
  );
}