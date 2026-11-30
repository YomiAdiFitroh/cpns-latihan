// Pembantu untuk menulis soal di file batch.

export const KONSENSUS = "Empat Konsensus Kebangsaan";

// TWK / TIU: pilihan ganda. Jawaban benar = skor 5, sisanya 0 (aturan SKD 2026).
export const mc = (category, subCategory, text, options, correctIndex, explanation) => ({
  category,
  subCategory,
  text,
  explanation,
  options: options.map((label, i) => ({ label, score: i === correctIndex ? 5 : 0 })),
});

// TKP: tiap opsi punya skor 1-5, jadi tidak ada satu jawaban "benar" mutlak.
export const tkp = (subCategory, text, options, explanation) => ({
  category: "TKP",
  subCategory,
  text,
  explanation,
  options: options.map(([label, score]) => ({ label, score })),
});