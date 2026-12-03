import { useState } from "react";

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

function percentFor(a, tab) {
  if (tab.key === "total") {
    return a.totalQuestions > 0 ? (a.totalScore / (a.totalQuestions * MAX_PER_QUESTION)) * 100 : null;
  }
  // Sesi lama (sebelum kolom jumlah soal per subtes ada) bernilai 0 dan dilewati
  return a[tab.count] > 0 ? (a[tab.score] / (a[tab.count] * MAX_PER_QUESTION)) * 100 : null;
}

const avg = (arr) => arr.reduce((s, v) => s + v, 0) / arr.length;
const shortDate = (iso) =>
  new Date(iso).toLocaleDateString("id-ID", { day: "numeric", month: "short" });
const longDate = (iso) => new Date(iso).toLocaleString("id-ID");

function trendLabel(d, unit) {
  if (d > 0) return `Naik ${d} poin persentase dibanding ${unit} 📈`;
  if (d < 0) return `Turun ${-d} poin persentase dibanding ${unit}. Wajar, soalnya beda-beda tiap sesi.`;
  return `Stabil dibanding ${unit}.`;
}

export default function ProgressChart({ attempts }) {
  const [key, setKey] = useState("total");
  const tab = TABS.find((t) => t.key === key);

  // attempts datang dari yang terbaru; balik jadi kronologis dan ambil maksimal 20 sesi terakhir
  const data = [...attempts].reverse().slice(-20);
  const m = data.length;
  const points = data.map((a, i) => ({ a, i, v: percentFor(a, tab) }));
  const valid = points.filter((p) => p.v !== null);
  const vals = valid.map((p) => p.v);

  if (m === 0) {
    return <p className="hint">Belum ada data. Selesaikan satu sesi dulu, nanti grafiknya muncul di sini.</p>;
  }

  // Ukuran grafik
  const W = 640;
  const H = 260;
  const L = 42;
  const R = 16;
  const T = 16;
  const B = 34;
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

  const tickIdx = [...new Set(m <= 1 ? [0] : [0, Math.floor((m - 1) / 2), m - 1])];

  // Ringkasan
  let trend = null;
  if (vals.length >= 6) {
    trend = trendLabel(Math.round(avg(vals.slice(-3)) - avg(vals.slice(-6, -3))), "3 sesi sebelumnya (rata-rata 3 sesi terakhir)");
  } else if (vals.length >= 2) {
    trend = trendLabel(Math.round(vals[vals.length - 1] - vals[vals.length - 2]), "sesi sebelumnya");
  }
  const last = vals.length ? Math.round(vals[vals.length - 1]) : null;
  const best = vals.length ? Math.round(Math.max(...vals)) : null;

  return (
    <div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
        {TABS.map((t) => (
          <button
            key={t.key}
            className={`btn ${t.key === key ? "primary" : ""}`}
            style={{ padding: "6px 14px", fontSize: "0.85rem" }}
            aria-pressed={t.key === key}
            onClick={() => setKey(t.key)}
          >
            {t.label}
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

            {segments.map((seg, si) => (
              <path
                key={si}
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
                r="5.5"
                fill={p.v >= tab.threshold ? HIJAU : MERAH}
                stroke="#ffffff"
                strokeWidth="2"
              >
                <title>{`Sesi ${p.i + 1}: ${Math.round(p.v)}% (${p.a.totalQuestions} soal, ${longDate(p.a.createdAt)})`}</title>
              </circle>
            ))}

            {tickIdx.map((i) => (
              <text
                key={i}
                x={x(i)}
                y={H - 10}
                textAnchor={m <= 1 ? "middle" : i === 0 ? "start" : i === m - 1 ? "end" : "middle"}
                fontSize="11"
                fill={GRAPHITE}
              >
                {shortDate(data[i].createdAt)}
              </text>
            ))}
          </svg>

          {key !== "total" && vals.length < m && (
            <p className="hint">
              Sesi lama sebelum fitur ini aktif nggak punya data per subtes, jadi nggak muncul di grafik ini.
            </p>
          )}
          <p className="hint" style={{ marginTop: 8 }}>
            Persentase = skor dibagi skor maksimal, jadi sesi 10 soal dan 110 soal bisa dibandingkan. Garis
            merah putus-putus adalah ambang batas SKD 2026 versi persentase
            {key === "total" ? " (acuan kasar, paling pas untuk sesi campur)" : ""}. Titik hijau berarti di
            atas ambang, merah di bawahnya. Arahkan kursor ke titik untuk melihat detailnya.
          </p>
        </>
      )}
    </div>
  );
}