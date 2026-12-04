import "dotenv/config";
import fs from "fs";
import path from "path";
import { fileURLToPath, pathToFileURL } from "url";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "batches");
const CATEGORIES = ["TWK", "TIU", "TKP"];

// Memeriksa soal sebelum masuk database supaya salah ketik langsung ketahuan
function validate(q, label) {
  if (!CATEGORIES.includes(q.category)) throw new Error(`${label}: kategori tidak valid`);
  if (!q.text || !q.explanation) throw new Error(`${label}: teks atau pembahasan kosong`);
  if (!Array.isArray(q.options) || q.options.length < 2) throw new Error(`${label}: opsi kurang dari 2`);

  const scores = q.options.map((o) => o.score);
  if (q.category === "TKP") {
    const sorted = [...scores].sort((a, b) => a - b).join(",");
    if (sorted !== "1,2,3,4,5") {
      throw new Error(`${label}: skor TKP harus 1, 2, 3, 4, 5 masing-masing sekali (sekarang ${sorted})`);
    }
  } else {
    const fives = scores.filter((s) => s === 5).length;
    const zeros = scores.filter((s) => s === 0).length;
    if (fives !== 1 || fives + zeros !== scores.length) {
      throw new Error(`${label}: harus ada tepat satu jawaban benar (skor 5), sisanya 0`);
    }
  }
}

async function main() {
  if (!fs.existsSync(dir)) throw new Error(`Folder batches tidak ditemukan: ${dir}`);
  // Semua file JavaScript dalam folder batch otomatis terdaftar saat proses seed.
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".js")).sort();
  if (files.length === 0) {
    console.log("Belum ada file batch.");
    return;
  }

  const existing = new Set(
    (await prisma.question.findMany({ select: { text: true } })).map((q) => q.text)
  );

  let added = 0;
  let skipped = 0;

  for (const file of files) {
    const mod = await import(pathToFileURL(path.join(dir, file)).href);
    const batch = mod.default;
    let fileAdded = 0;

    // Validasi seluruh file dulu, baru masukkan, supaya satu file tidak setengah masuk
    batch.forEach((q, i) => validate(q, `${file} soal #${i + 1}`));

    for (const q of batch) {
      if (existing.has(q.text)) {
        skipped++;
        continue;
      }
      await prisma.question.create({
        data: {
          category: q.category,
          subCategory: q.subCategory,
          text: q.text,
          explanation: q.explanation,
          options: { create: q.options },
        },
      });
      existing.add(q.text);
      fileAdded++;
      added++;
    }
    console.log(`${file}: ${fileAdded} soal baru dari ${batch.length}`);
  }

  const groups = await prisma.question.groupBy({ by: ["category"], _count: { _all: true } });
  const count = (c) => groups.find((g) => g.category === c)?._count._all ?? 0;
  const total = CATEGORIES.reduce((s, c) => s + count(c), 0);
  console.log(
    `Selesai: ${added} soal ditambahkan, ${skipped} dilewati karena sudah ada. ` +
      `Bank sekarang ${total} soal (TWK ${count("TWK")}, TIU ${count("TIU")}, TKP ${count("TKP")}).`
  );
}

main()
  .catch((e) => {
    console.error("GAGAL:", e.message);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());