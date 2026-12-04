import { useEffect, useMemo, useRef, useState } from "react";
import Swal from "sweetalert2";
import ProgressChart from "./ProgressChart.jsx";

const FULL_SIZE = 110;
const SIZES = [10, 20, 30, FULL_SIZE];
// SKD asli: 110 soal dalam 100 menit (Kepmen PANRB 674/2026).
// Waktu sesi dihitung proporsional lalu dibulatkan ke menit penuh (10 soal = 9 menit, 20 = 18, 30 = 27, 110 = 100).
const minutesFor = (n) => Math.max(1, Math.round((n * 100) / 110));
const limitFor = (n) => minutesFor(n) * 60;

const SKD_TOTALS = {
  TWK: { count: 30, max: 150, passing: 65 },
  TIU: { count: 35, max: 175, passing: 80 },
  TKP: { count: 45, max: 225, passing: 166 },
};
const LETTERS = ["A", "B", "C", "D", "E"];
const CONFETTI_COLORS = ["#d62839", "#ffd84d", "#1f9d6b", "#3a5bd9", "#1b1f3b"];

const MODES = [
  { value: "", icon: "🎲", title: "Campur", desc: "Komposisinya sama kayak SKD asli (TWK 30 : TIU 35 : TKP 45)" },
  { value: "TWK", icon: "🏛️", title: "TWK", desc: "Nasionalisme, integritas, bela negara, empat konsensus, Bahasa Indonesia" },
  { value: "TIU", icon: "🧠", title: "TIU", desc: "Verbal, numerik, dan figural" },
  { value: "TKP", icon: "🤝", title: "TKP", desc: "Pelayanan publik, jejaring kerja, sosial budaya, TIK, profesionalisme, anti radikalisme" },
];

// Popup SweetAlert2 yang senada dengan tema: tombolnya memakai kelas .btn milik kita
const swal = Swal.mixin({
  buttonsStyling: false,
  customClass: {
    popup: "swal-popup",
    confirmButton: "btn primary",
    cancelButton: "btn",
  },
});

const toast = Swal.mixin({
  toast: true,
  position: "bottom",
  showConfirmButton: false,
  timer: 5000,
  timerProgressBar: true,
  customClass: { popup: "swal-toast" },
});

async function api(path, options) {
  const res = await fetch(path, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  if (!res.ok) throw new Error("Request gagal");
  return res.json();
}

const fmt = (s) =>
  `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

function renderInlineSvg(value, alt) {
  return String(value).split(/(<svg\b[\s\S]*?<\/svg>)/gi).map((part, index) => {
    if (!/^<svg\b/i.test(part)) return part;
    const description = part.match(/\baria-label="([^"]*)"/i);
    return (
      <img
        key={`inline-svg-${index}`}
        className="inline-svg"
        src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(part)}`}
        alt={description ? description[1] : alt}
      />
    );
  });
}

// Persentase skor terhadap skor maksimal (5 poin per soal), supaya sesi berbeda ukuran bisa dibandingkan
const pctOf = (a) => (a.totalQuestions > 0 ? (a.totalScore / (a.totalQuestions * 5)) * 100 : 0);

// Selisih persentase sesi ini dengan sesi sebelumnya (riwayat diurutkan dari yang terbaru)
function compareWithPrevious(history, attemptId) {
  const idx = history.findIndex((h) => h.id === attemptId);
  if (idx < 0 || idx + 1 >= history.length) return null;
  return Math.round(pctOf(history[idx]) - pctOf(history[idx + 1]));
}

// Apakah bank soal cukup untuk ukuran sesi ini? Kalau data bank belum termuat, server yang menentukan.
function sizeAvailable(n, mode, stats) {
  if (!stats) return true;
  if (n === FULL_SIZE) {
    return (
      !mode &&
      stats.counts.TWK >= SKD_TOTALS.TWK.count &&
      stats.counts.TIU >= SKD_TOTALS.TIU.count &&
      stats.counts.TKP >= SKD_TOTALS.TKP.count
    );
  }
  return (mode ? stats.counts[mode] : stats.total) >= n;
}

function unavailableReason(n, mode) {
  if (n === FULL_SIZE && mode) return "Khusus mode Campur";
  return "Bank soal belum cukup";
}

function reducedMotion() {
  return (
    typeof window !== "undefined" &&
    window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

// Angka yang naik pelan-pelan dari 0 sampai target
function useCountUp(target, duration = 1400) {
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (reducedMotion()) {
      setValue(target);
      return;
    }
    let raf;
    const t0 = performance.now();
    const tick = (now) => {
      const p = Math.min(1, (now - t0) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setValue(Math.round(target * eased));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);
  return value;
}

function ScoreRing({ score, max, tone }) {
  const pct = max > 0 ? score / max : 0;
  const shown = useCountUp(score);
  const [filled, setFilled] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setFilled(true), 100);
    return () => clearTimeout(t);
  }, []);
  const R = 85;
  const C = 2 * Math.PI * R;
  return (
    <div className={`ring ${tone}`} role="img" aria-label={`Skor ${score} dari ${max}`}>
      {/* width dan height sengaja diisi supaya ukurannya tetap wajar walau CSS gagal dimuat */}
      <svg viewBox="0 0 200 200" width="230" height="230">
        <circle className="ring-track" cx="100" cy="100" r={R} fill="none" stroke="#d3d9e8" strokeWidth="14" />
        <circle
          className="ring-fill"
          cx="100"
          cy="100"
          r={R}
          fill="none"
          strokeWidth="14"
          strokeDasharray={C}
          strokeDashoffset={filled ? C * (1 - pct) : C}
          transform="rotate(-90 100 100)"
        />
      </svg>
      <div className="ring-text">
        <strong>{shown}</strong>
        <span>dari {max}</span>
      </div>
    </div>
  );
}

function Confetti() {
  const pieces = useMemo(
    () =>
      Array.from({ length: 40 }, (_, i) => ({
        left: Math.random() * 100,
        delay: Math.random() * 0.9,
        duration: 2.4 + Math.random() * 1.8,
        drift: (Math.random() - 0.5) * 180,
        spin: Math.random() * 720,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      })),
    []
  );
  return (
    <div className="confetti" aria-hidden="true">
      {pieces.map((p, i) => (
        <span
          key={i}
          style={{
            left: `${p.left}%`,
            background: p.color,
            animationDelay: `${p.delay}s`,
            animationDuration: `${p.duration}s`,
            "--drift": `${p.drift}px`,
            "--spin": `${p.spin}deg`,
          }}
        />
      ))}
    </div>
  );
}

function verdictFor(pct) {
  if (pct >= 0.85) {
    return { title: "Gila, ini sudah level siap tempur 🔥", note: "Pertahankan ritmenya, jangan kendor." };
  }
  if (pct >= 0.7) {
    return { title: "Mantap, tinggal dipoles dikit lagi", note: "Cek pembahasan soal yang salah, biasanya polanya itu-itu aja." };
  }
  if (pct >= 0.5) {
    return { title: "Lumayan, yuk naikin lagi", note: "Fokus ke subtes yang skornya paling rendah." };
  }
  return { title: "Awal yang oke, yuk ulang pelan-pelan", note: "Baca pembahasannya dulu, lalu coba sesi baru." };
}

// Materi yang perlu diulang: soal kosong, salah, atau TKP dengan skor 3 ke bawah
function weakTopics(review) {
  const map = new Map();
  for (const r of review) {
    const chosen = r.options.find((o) => o.id === r.chosenOptionId);
    const best = r.options.find((o) => o.id === r.bestOptionId);
    const weak = !chosen || (r.category === "TKP" ? chosen.score <= 3 : chosen.id !== best.id);
    if (!weak) continue;
    const key = `${r.category}: ${r.subCategory || "Umum"}`;
    map.set(key, (map.get(key) || 0) + 1);
  }
  return [...map.entries()].sort((a, b) => b[1] - a[1]);
}

export default function App() {
  const [view, setView] = useState("home");
  const [mode, setMode] = useState("");
  const [size, setSize] = useState(10);
  const [stats, setStats] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [answers, setAnswers] = useState({});
  const [flags, setFlags] = useState({});
  const [navOpen, setNavOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const [result, setResult] = useState(null);
  const [history, setHistory] = useState([]);
  const [limit, setLimit] = useState(0);
  const [remaining, setRemaining] = useState(0);
  const [used, setUsed] = useState(0);
  const [endedBy, setEndedBy] = useState("manual");
  const [submitted, setSubmitted] = useState(false);
  const [overlay, setOverlay] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const deadlineRef = useRef(0);
  const lockRef = useRef(false);
  const warnedRef = useRef(false);
  const warned10Ref = useRef(false);

  async function loadHistory() {
    try {
      setHistory(await api("/api/attempts"));
    } catch {
      /* riwayat opsional, abaikan kalau gagal */
    }
  }

  async function loadStats() {
    try {
      setStats(await api("/api/stats"));
    } catch {
      /* info bank opsional, abaikan kalau gagal */
    }
  }

  useEffect(() => {
    loadHistory();
    loadStats();
  }, []);

  // Kalau ukuran sesi yang dipilih tidak tersedia (misalnya pindah ke mode TWK), kembali ke 10 soal
  useEffect(() => {
    if (!sizeAvailable(size, mode, stats)) setSize(10);
  }, [size, mode, stats]);

  // Hitung mundur berdasarkan jam sebenarnya, jadi tidak meleset walau tab sempat tidur
  useEffect(() => {
    if (view !== "quiz" || submitted) return;
    const tick = () => {
      const left = Math.max(0, Math.ceil((deadlineRef.current - Date.now()) / 1000));
      setRemaining(left);
    };
    tick();
    const t = setInterval(tick, 250);
    return () => clearInterval(t);
  }, [view, submitted]);

  // Waktu habis -> kumpulkan otomatis
  useEffect(() => {
    if (view === "quiz" && remaining === 0 && !lockRef.current) finish("timeout");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remaining, view]);

  // Peringatan sisa 10 menit (sesi panjang) dan sisa 1 menit
  useEffect(() => {
    if (view !== "quiz" || submitted) return;
    if (limit > 1800 && remaining <= 600 && remaining > 60 && !warned10Ref.current) {
      warned10Ref.current = true;
      toast.fire({ icon: "info", title: "Sisa 10 menit. Cek soal yang masih kosong." });
    }
    if (limit > 90 && remaining <= 60 && remaining > 0 && !warnedRef.current) {
      warnedRef.current = true;
      toast.fire({ icon: "warning", title: "Sisa 1 menit! Cek soal yang masih kosong." });
    }
  }, [remaining, view, submitted, limit]);

  // Cegah kehilangan progres karena tidak sengaja menutup atau me-refresh halaman
  useEffect(() => {
    if (view !== "quiz" || submitted) return;
    const warn = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [view, submitted]);

  // Pintasan keyboard seperti CAT: A sampai E memilih jawaban, R menandai ragu-ragu, panah pindah soal
  useEffect(() => {
    if (view !== "quiz" || submitted) return;
    const onKey = (e) => {
      if (Swal.isVisible()) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const tag = ((e.target && e.target.tagName) || "").toLowerCase();
      if (tag === "input" || tag === "textarea") return;
      const q = questions[index];
      if (!q) return;
      const key = e.key.toLowerCase();
      const i = LETTERS.map((l) => l.toLowerCase()).indexOf(key);
      if (i >= 0 && i < q.options.length) {
        setAnswers((a) => ({ ...a, [q.id]: q.options[i].id }));
      } else if (key === "r") {
        setFlags((f) => ({ ...f, [q.id]: !f[q.id] }));
      } else if (e.key === "ArrowRight") {
        setIndex((n) => Math.min(questions.length - 1, n + 1));
      } else if (e.key === "ArrowLeft") {
        setIndex((n) => Math.max(0, n - 1));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [view, submitted, questions, index]);

  async function start() {
    if (size === FULL_SIZE) {
      const { isConfirmed } = await swal.fire({
        icon: "info",
        title: "Siap simulasi penuh?",
        text: "110 soal dalam 100 menit, sama seperti ujian asli. Cari tempat yang tenang dan jangan menutup halaman ini selama sesi.",
        showCancelButton: true,
        confirmButtonText: "Gas mulai",
        cancelButtonText: "Nanti dulu",
        reverseButtons: true,
      });
      if (!isConfirmed) return;
    }
    setLoading(true);
    try {
      const qs = await api(`/api/questions/random?count=${size}${mode ? `&category=${mode}` : ""}`);
      if (qs.length === 0) {
        swal.fire({
          icon: "info",
          title: "Bank soalnya masih kosong",
          text: "Jalankan npm run db:seed di folder server dulu ya.",
          confirmButtonText: "Oke",
        });
        return;
      }
      const lim = limitFor(qs.length);
      lockRef.current = false;
      warnedRef.current = false;
      warned10Ref.current = false;
      deadlineRef.current = Date.now() + lim * 1000;
      setQuestions(qs);
      setAnswers({});
      setFlags({});
      setNavOpen(false);
      setIndex(0);
      setResult(null);
      setError("");
      setUsed(0);
      setSubmitted(false);
      setOverlay(false);
      setLimit(lim);
      setRemaining(lim);
      setView("quiz");
    } catch {
      swal.fire({
        icon: "error",
        title: "Belum nyambung ke server",
        text: "Coba muat ulang halaman ini atau cek koneksi internetmu.",
        confirmButtonText: "Oke",
      });
    } finally {
      setLoading(false);
    }
  }

  async function finish(reason) {
    if (lockRef.current) return;
    lockRef.current = true;
    // Kalau waktu habis saat popup konfirmasi masih terbuka, tutup popup-nya
    if (reason === "timeout") Swal.close();
    setNavOpen(false);
    const left = Math.max(0, Math.ceil((deadlineRef.current - Date.now()) / 1000));
    setUsed(limit - left);
    setSubmitted(true);
    setEndedBy(reason);
    if (reason === "timeout") setOverlay(true);
    setLoading(true);
    setError("");
    try {
      const payload = questions.map((q) => ({
        questionId: q.id,
        optionId: answers[q.id] ?? null,
      }));
      const r = await api("/api/submit", {
        method: "POST",
        body: JSON.stringify({ answers: payload }),
      });
      setResult(r);
      if (reason === "manual") setView("result");
      loadHistory();
    } catch {
      lockRef.current = false;
      if (reason === "timeout") {
        // Layar waktu habis menampilkan tombol kirim ulang
        setError("Jawabanmu belum terkirim. Cek koneksi internet, lalu coba lagi.");
      } else {
        setSubmitted(false);
        swal.fire({
          icon: "error",
          title: "Jawabanmu belum terkirim",
          text: "Cek koneksi internetmu, lalu coba kumpulkan lagi. Jawabanmu masih aman di layar ini.",
          confirmButtonText: "Oke",
        });
      }
    } finally {
      setLoading(false);
    }
  }

  async function submitManually() {
    if (lockRef.current) return;
    setNavOpen(false);
    const blank = questions.length - Object.keys(answers).length;
    const flagged = questions.filter((q) => flags[q.id]).length;
    const issues = [];
    if (blank > 0) issues.push(`${blank} soal belum kamu jawab (nilainya 0)`);
    if (flagged > 0) issues.push(`${flagged} soal masih ditandai ragu-ragu`);
    const { isConfirmed } = await swal.fire({
      icon: issues.length ? "warning" : "question",
      title: blank > 0 ? "Masih ada soal kosong" : flagged > 0 ? "Masih ada soal ragu-ragu" : "Kumpulkan jawaban?",
      text: issues.length
        ? `${issues.join(" dan ")}. Tetap mau dikumpulkan?`
        : "Semua soal sudah terjawab. Setelah dikumpulkan, jawabanmu nggak bisa diubah lagi.",
      showCancelButton: true,
      confirmButtonText: "Kumpulkan",
      cancelButtonText: "Balik dulu",
      reverseButtons: true,
      focusCancel: issues.length > 0,
    });
    if (!isConfirmed || lockRef.current) return;
    finish("manual");
  }

  async function quit() {
    if (lockRef.current) return;
    setNavOpen(false);
    const { isConfirmed } = await swal.fire({
      icon: "question",
      title: "Keluar dari sesi?",
      text: "Progres sesi ini nggak akan disimpan.",
      showCancelButton: true,
      confirmButtonText: "Keluar",
      cancelButtonText: "Lanjut latihan",
      reverseButtons: true,
      focusCancel: true,
    });
    if (!isConfirmed || lockRef.current) return;
    lockRef.current = true;
    setView("home");
  }

  // ---------- QUIZ ----------
  if (view === "quiz") {
    const q = questions[index];
    const answeredCount = Object.keys(answers).length;
    const flaggedCount = questions.filter((x) => flags[x.id]).length;
    const pctLeft = limit > 0 ? (remaining / limit) * 100 : 0;
    const timerClass = remaining <= 10 ? "critical" : remaining <= 60 ? "urgent" : "";

    // Kelompokkan nomor soal per subtes supaya mudah dicari di sesi panjang
    const groups = [];
    questions.forEach((x, i) => {
      const last = groups[groups.length - 1];
      if (last && last.category === x.category) last.items.push([x, i]);
      else groups.push({ category: x.category, items: [[x, i]] });
    });

    return (
      <>
        <div className={`timerbar ${timerClass}`}>
          <div className="timerbar-inner">
            <span className="progress-text">
              Soal {index + 1} dari {questions.length}
            </span>
            <span className="timer-digits" aria-label={`Sisa waktu ${fmt(remaining)}`}>
              {fmt(remaining)}
            </span>
          </div>
          <div className="timer-track">
            <div className="timer-fill" style={{ width: `${pctLeft}%` }} />
          </div>
        </div>

        <main className="container wide">
          <div className="quiz-layout">
            {/* Kolom kiri: soal dan tombol navigasi yang menempel di bawah layar */}
            <div className="quiz-main">
              <section className="question-card">
                <div className="tags">
                  <span className="tag">{q.category}</span>
                  {q.subCategory && <span className="tag soft">{q.subCategory}</span>}
                </div>
                <p className="question">{renderInlineSvg(q.text, "Ilustrasi soal")}</p>
                <div className="options">
                  {q.options.map((o, i) => (
                    <button
                      key={o.id}
                      disabled={submitted}
                      aria-pressed={answers[q.id] === o.id}
                      className={`option ${answers[q.id] === o.id ? "selected" : ""}`}
                      onClick={() => setAnswers({ ...answers, [q.id]: o.id })}
                    >
                      <span className="bubble">{LETTERS[i]}</span>
                      <span>{renderInlineSvg(o.label, "Ilustrasi pilihan")}</span>
                    </button>
                  ))}
                </div>
              </section>

              <div className="quiz-bar">
                <button
                  className="btn"
                  disabled={index === 0 || submitted}
                  onClick={() => setIndex(index - 1)}
                >
                  Sebelumnya
                </button>
                <button
                  className="btn"
                  disabled={index === questions.length - 1 || submitted}
                  onClick={() => setIndex(index + 1)}
                >
                  Berikutnya
                </button>
                <span className="spacer" />
                <button
                  className={`btn ${flags[q.id] ? "flagged" : ""}`}
                  disabled={submitted}
                  aria-pressed={!!flags[q.id]}
                  onClick={() => setFlags({ ...flags, [q.id]: !flags[q.id] })}
                >
                  🚩 Ragu-ragu
                </button>
                <button className="btn only-mobile" disabled={submitted} onClick={() => setNavOpen(true)}>
                  Nomor ({answeredCount}/{questions.length})
                </button>
              </div>

              <p className="hint tips">
                Tips: tekan A sampai E untuk memilih jawaban, R untuk menandai ragu-ragu, panah kiri dan
                kanan untuk pindah soal.
              </p>
            </div>

            {navOpen && <div className="sheet-backdrop" onClick={() => setNavOpen(false)} />}

            {/* Kolom kanan: daftar nomor soal (di layar sempit menjadi lembar dari bawah) */}
            <aside className={`quiz-aside panel ${navOpen ? "open" : ""}`} aria-label="Daftar nomor soal">
              <div className="aside-head">
                <strong>Nomor soal</strong>
                <span className="hint">
                  {answeredCount}/{questions.length} terjawab
                  {flaggedCount > 0 ? `, ${flaggedCount} ragu` : ""}
                </span>
              </div>

              <div className="aside-list">
                {groups.map((g, gi) => (
                  <div key={gi} className="aside-group">
                    {groups.length > 1 && <small className="hint">{g.category}</small>}
                    <div className="ljk" style={{ marginBottom: 0, marginTop: 4 }}>
                      {g.items.map(([x, i]) => (
                        <button
                          key={x.id}
                          disabled={submitted}
                          className={`ljk-dot ${answers[x.id] !== undefined ? "done" : ""} ${
                            flags[x.id] ? "flag" : ""
                          } ${i === index ? "current" : ""}`}
                          aria-label={`Soal ${i + 1}${answers[x.id] !== undefined ? ", sudah dijawab" : ""}${
                            flags[x.id] ? ", ragu-ragu" : ""
                          }`}
                          onClick={() => {
                            setIndex(i);
                            setNavOpen(false);
                          }}
                        >
                          {i + 1}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              <div className="legend-row">
                <span>
                  <i className="legend-dot done" /> Terjawab
                </span>
                <span>
                  <i className="legend-dot" /> Kosong
                </span>
                <span>
                  <i className="legend-dot flag" /> Ragu-ragu
                </span>
              </div>

              <div className="aside-actions">
                <button className="btn primary" disabled={loading || submitted} onClick={submitManually}>
                  {loading && submitted ? "Lagi dikumpulkan..." : "Kumpulkan jawaban"}
                </button>
                <button className="linklike" disabled={submitted} onClick={quit}>
                  Keluar dari sesi
                </button>
                <button className="btn only-mobile" onClick={() => setNavOpen(false)}>
                  Tutup
                </button>
              </div>
            </aside>
          </div>
        </main>

        {overlay && (
          <div className="timeout" role="alertdialog" aria-modal="true" aria-labelledby="timeout-title">
            <div className="timeout-inner">
              <div className="timeout-clock">00:00</div>
              <h2 id="timeout-title">Waktu habis!</h2>
              <p>
                Tenang, jawabanmu otomatis terkumpul. {answeredCount} dari {questions.length} soal sempat
                kamu isi.
              </p>
              {result ? (
                <button
                  className="btn big"
                  onClick={() => {
                    setOverlay(false);
                    setView("result");
                  }}
                >
                  Lihat hasilnya
                </button>
              ) : error ? (
                <>
                  <p>{error}</p>
                  <button className="btn big" onClick={() => finish("timeout")}>
                    Kirim ulang
                  </button>
                </>
              ) : (
                <p className="sending">
                  <span className="spinner" /> Lagi ngumpulin jawabanmu...
                </p>
              )}
            </div>
          </div>
        )}
      </>
    );
  }

  // ---------- HASIL ----------
  if (view === "result" && result) {
    const present = Object.entries(result.totals).filter(([, t]) => t.total > 0);
    const fullMix = present.length === 3;
    const maxTotal = present.reduce((s, [, t]) => s + t.max, 0);
    const pct = maxTotal > 0 ? result.totalScore / maxTotal : 0;
    const timedOut = endedBy === "timeout";
    const delta = compareWithPrevious(history, result.attemptId);

    let verdict = verdictFor(pct);
    let tone = pct >= 0.7 ? "good" : pct >= 0.5 ? "mid" : "low";
    let celebrate = pct >= 0.7;
    if (fullMix) {
      celebrate = result.passedAll;
      tone = result.passedAll ? "good" : "low";
      verdict = result.passedAll
        ? {
            title: "Aman! Semua subtes lewat ambang batas 🎉",
            note:
              result.review.length >= FULL_SIZE
                ? "Ini hasil simulasi penuh, tapi tetap rutin latihan supaya hasilnya konsisten."
                : "Ini estimasi dari sesi pendek ya. Ujian aslinya 110 soal, jadi tetap rutin latihan.",
          }
        : {
            title: "Hampir, masih ada subtes di bawah ambang",
            note: "Cek yang bertanda merah, lalu ulangi materinya.",
          };
    }
    const weak = weakTopics(result.review);

    return (
      <main className="container">
        {celebrate && <Confetti />}

        <section className="result-top">
          <div className="ring-wrap">
            <ScoreRing score={result.totalScore} max={maxTotal} tone={tone} />
            <div className={`stamp ${timedOut ? "stamp-red" : "stamp-ink"}`}>
              {timedOut ? "Waktu habis" : "Terkumpul"}
            </div>
          </div>
          <h1>{verdict.title}</h1>
          <p className="lead centered">
            {timedOut ? "Waktunya habis duluan, jadi jawabanmu dikumpulkan otomatis. " : ""}
            {verdict.note}
          </p>
          {delta !== null && (
            <p style={{ fontWeight: 600, margin: "0 0 8px" }}>
              {delta > 0
                ? `Naik ${delta} poin persentase dibanding sesi sebelumnya 📈`
                : delta < 0
                ? `Turun ${-delta} poin persentase dibanding sesi sebelumnya. Wajar, soalnya beda-beda tiap sesi.`
                : "Sama persis dengan sesi sebelumnya."}
            </p>
          )}
          <p className="hint">
            Waktu terpakai {fmt(used)} dari {fmt(limit)}
          </p>
        </section>

        <section className="panel">
          <h2>Skor per subtes</h2>
          <div className="legend">
            <i /> Garis merah = ambang batas SKD 2026 (kebutuhan umum), sudah disesuaikan dengan jumlah soal
          </div>
          <div className="cats">
            {present.map(([cat, t]) => (
              <div className="cat" key={cat}>
                <div className="cat-head">
                  <strong>{cat}</strong>
                  <span>
                    {t.score} / {t.max}
                    <span className={`badge ${t.passed ? "ok" : "no"}`}>
                      {t.passed ? "Lewat ambang" : "Di bawah ambang"}
                    </span>
                  </span>
                </div>
                <div className="bar">
                  <div
                    className="bar-fill"
                    style={{ "--w": `${t.max > 0 ? (t.score / t.max) * 100 : 0}%` }}
                  />
                  <div className="bar-mark" style={{ "--p": `${(t.passing / t.max) * 100}%` }} />
                </div>
                <small className="hint">
                  Ambang setara untuk {t.total} soal: {t.passing} poin. Ambang resmi {t.officialPassing} dari{" "}
                  {SKD_TOTALS[cat].max} untuk {SKD_TOTALS[cat].count} soal.{" "}
                  {cat === "TKP"
                    ? `${t.correct} dari ${t.total} soal kamu pilih jawaban terbaik.`
                    : `${t.correct} dari ${t.total} soal benar.`}
                </small>
              </div>
            ))}
          </div>
          <p className="hint">
            TWK dan TIU: 5 poin per jawaban benar. TKP: 1 sampai 5 poin tergantung jawaban. Soal kosong
            bernilai 0. Sesi pendek cuma estimasi kasar dibanding 110 soal penuh.
          </p>

          {weak.length > 0 && (
            <div className="weak">
              <strong>Yang perlu diulang</strong>
              <ul>
                {weak.slice(0, 5).map(([key, n]) => (
                  <li key={key}>
                    {key} ({n} soal)
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        <h2>Pembahasan</h2>
        {result.review.map((r, i) => {
          const status =
            r.chosenOptionId === null ? "skip" : r.chosenOptionId === r.bestOptionId ? "ok" : "bad";
          return (
            <article className={`review ${status}`} key={r.questionId}>
              <div className="tags">
                <span className="tag">{r.category}</span>
                {r.subCategory && <span className="tag soft">{r.subCategory}</span>}
                <span className="tag soft">Soal {i + 1}</span>
              </div>
              <p className="question">{renderInlineSvg(r.text, "Ilustrasi soal")}</p>
              <ul className="review-options">
                {r.options.map((o) => {
                  const isBest = o.id === r.bestOptionId;
                  const isChosen = o.id === r.chosenOptionId;
                  return (
                    <li key={o.id} className={`${isBest ? "best" : ""} ${isChosen && !isBest ? "wrong" : ""}`}>
                      <span className="mark">{isBest ? "✓" : isChosen ? "✗" : "•"}</span>
                      <span>
                        {renderInlineSvg(o.label, "Ilustrasi pilihan")}
                        {r.category === "TKP" && <em> (skor {o.score})</em>}
                        {isChosen && <strong className="chip"> Pilihanmu</strong>}
                        {isBest && <strong className="chip chip-good"> Terbaik</strong>}
                      </span>
                    </li>
                  );
                })}
              </ul>
              {status === "skip" && <p className="error">Soal ini belum kamu jawab.</p>}
              <p className="explanation">{r.explanation}</p>
            </article>
          );
        })}

        <button className="btn primary big" onClick={() => setView("home")}>
          Latihan lagi, yuk
        </button>
      </main>
    );
  }

  // ---------- HOME ----------
  const bestPct = history.length ? Math.round(Math.max(...history.map(pctOf))) : null;

  return (
    <main className="container">
      <header className="hero">
        <span className="pill">Kisi-kisi SKD 2026</span>
        <h1>
          Latihan <span className="hl">SKD CPNS</span>
        </h1>
        <p className="lead">
          Latihan soal yang nggak bikin tegang. Mulai dari 10 soal santai sampai simulasi penuh 110 soal,
          lalu cek pembahasannya biar makin paham.
        </p>
      </header>

      <section className="panel">
        <div className="format-box">
          <p>
            <strong>Biar kebayang ujian aslinya (Kepmen PANRB 674/2026):</strong> 110 soal dalam 100
            menit, dengan TWK 30 soal, TIU 35 soal, dan TKP 45 soal.
          </p>
          <p>Skor TWK dan TIU: 5 poin per jawaban benar. TKP: 1 sampai 5 poin. Kosong: 0.</p>
          <p>Ambang batas kebutuhan umum: TWK 65, TIU 80, TKP 166. Ketiganya harus terpenuhi.</p>
          {stats && (
            <p>
              <strong>Bank soal saat ini:</strong> {stats.total} soal (TWK {stats.counts.TWK}, TIU{" "}
              {stats.counts.TIU}, TKP {stats.counts.TKP}).
            </p>
          )}
        </div>

        <h2>Mau latihan apa hari ini?</h2>
        <div className="modes" role="radiogroup" aria-label="Pilih subtes">
          {MODES.map((m) => (
            <label key={m.value} className={`mode ${mode === m.value ? "active" : ""}`}>
              <input
                type="radio"
                name="mode"
                checked={mode === m.value}
                onChange={() => setMode(m.value)}
              />
              <span className="bubble" aria-hidden="true" />
              <span className="mode-text">
                <strong>
                  {m.icon} {m.title}
                </strong>
                <small>{m.desc}</small>
              </span>
            </label>
          ))}
        </div>

        <h2>Mau berapa soal?</h2>
        <div className="modes" role="radiogroup" aria-label="Jumlah soal">
          {SIZES.map((n) => {
            const ok = sizeAvailable(n, mode, stats);
            return (
              <label
                key={n}
                className={`mode ${size === n ? "active" : ""}`}
                style={ok ? undefined : { opacity: 0.45, cursor: "not-allowed" }}
              >
                <input
                  type="radio"
                  name="size"
                  checked={size === n}
                  disabled={!ok}
                  style={ok ? undefined : { cursor: "not-allowed" }}
                  onChange={() => setSize(n)}
                />
                <span className="bubble" aria-hidden="true" />
                <span className="mode-text">
                  <strong>{n} soal</strong>
                  <small>
                    {ok
                      ? `${minutesFor(n)} menit${n === FULL_SIZE ? ", simulasi penuh" : ""}`
                      : unavailableReason(n, mode)}
                  </small>
                </span>
              </label>
            );
          })}
        </div>

        <button className="btn primary big" disabled={loading} onClick={start}>
          {loading ? "Nyiapin soal..." : "Gas mulai latihan"}
        </button>
      </section>

      <section className="panel">
        <h2>Perkembanganmu</h2>
        <ProgressChart attempts={history} />
      </section>

      <section className="panel">
        <h2>Riwayat latihanmu</h2>
        {history.length === 0 ? (
          <p className="hint">Belum ada riwayat. Selesaikan satu sesi dulu, yuk.</p>
        ) : (
          <>
            <p className="hint">
              Persentase skor tertinggimu sejauh ini: {bestPct}%. Menampilkan 10 sesi terakhir.
            </p>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Tanggal</th>
                    <th>Soal</th>
                    <th>TWK</th>
                    <th>TIU</th>
                    <th>TKP</th>
                    <th>Total</th>
                    <th>Persen</th>
                  </tr>
                </thead>
                <tbody>
                  {history.slice(0, 10).map((h) => (
                    <tr key={h.id}>
                      <td>{new Date(h.createdAt).toLocaleString("id-ID")}</td>
                      <td>{h.totalQuestions}</td>
                      <td>{h.twkScore}</td>
                      <td>{h.tiuScore}</td>
                      <td>{h.tkpScore}</td>
                      <td>
                        <strong>{h.totalScore}</strong>
                      </td>
                      <td>{Math.round(pctOf(h))}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </main>
  );
}