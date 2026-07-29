/**
 * server.js
 * --------------------------------------------------------
 * سيرفر بسيط بيقرا ملف data/results_index.json مرة واحدة
 * وقت ما يشتغل، ويسيبه في الـ memory. بعد كده كل بحث برقم
 * الجلوس بيبقى وصول مباشر O(1) - مفيش لف على 900 ألف صف.
 *
 * تشغيل:
 *   node convert_to_json.js path/to/your.xlsx   (مرة واحدة، أو كل تحديث للنتيجة)
 *   node server.js
 * --------------------------------------------------------
 */

const express = require("express");
const fs = require("fs");
const path = require("path");
const compression = require("compression");

const app = express();
const PORT = process.env.PORT || 3000;
// process.cwd() مش __dirname — كده Vercel هيقدر يكتشف الملف تلقائيًا
// ويضمّه جوه الـ Function وقت الـ build (Node File Trace)
const DATA_FILE = path.join(process.cwd(), "data", "results_index.json");
const FALLBACK_FILE = path.join(process.cwd(), "data", "sample_index.json");

const TOTAL_DEGREE_MAX = 320; // المجموع الكلي من 320 — بيتحسب عليه النسبة المئوية لكل طالب

// 1) تحميل البيانات مرة واحدة عند بدء تشغيل السيرفر (مش في كل request)
let resultsIndex = {};
let namesLower = null; // نبنيها lazily أول ما حد يدور بالاسم
let stats = { total: 0, passed: 0, passRate: 0, failRate: 0 };

function computeStats() {
  let total = 0;
  let passed = 0;
  for (const record of Object.values(resultsIndex)) {
    total++;
    if (record[2] === "ناجح دور أول") passed++;
  }
  const passRate = total ? (passed / total) * 100 : 0;
  stats = {
    total,
    passed,
    failed: total - passed,
    passRate: Number(passRate.toFixed(2)),
    failRate: Number((100 - passRate).toFixed(2)),
  };
  console.log(`الإحصائيات: ${stats.passed.toLocaleString()} ناجح من ${stats.total.toLocaleString()} (${stats.passRate}%)`);
}

function withPercentage(record) {
  const [name, total_degree, student_case_desc] = record;
  const percentage = typeof total_degree === "number"
    ? Number(((total_degree / TOTAL_DEGREE_MAX) * 100).toFixed(2))
    : null;
  return { name, total_degree, student_case_desc, percentage };
}

function loadData() {
  const file = fs.existsSync(DATA_FILE) ? DATA_FILE : FALLBACK_FILE;
  console.log(`جاري تحميل البيانات من: ${file}`);
  const raw = fs.readFileSync(file, "utf-8");
  resultsIndex = JSON.parse(raw);
  console.log(`تم تحميل ${Object.keys(resultsIndex).length.toLocaleString()} سجل في الميموري.`);
  computeStats();
}
loadData();

app.use(compression()); // ضغط الردود، بيقلل الحمل على الشبكة وقت الزحمة
// ملحوظة: السطر ده بيخدم public/ محليًا (node server.js).
// على Vercel هيتجاهله وهيخدم public/ تلقائيًا من الـ CDN بتاعه (أسرع أصلًا).
app.use(express.static(path.join(process.cwd(), "public")));
app.use(express.json());

// 2) endpoint البحث برقم الجلوس -> وصول مباشر، مش لف على المصفوفة
app.get("/api/result/:seatingNo", (req, res) => {
  const id = String(req.params.seatingNo).trim();
  const record = resultsIndex[id];

  if (!record) {
    return res.status(404).json({ found: false, message: "رقم الجلوس غير موجود" });
  }

  // البيانات دي ثابتة بعد إعلان النتيجة، فمعنى نخلي المتصفح/الـ CDN يكاشها
  res.set("Cache-Control", "public, max-age=3600");
  res.json({ found: true, seating_no: id, ...withPercentage(record) });
});

// 2.1) إحصائيات عامة — بتتحسب مرة واحدة وقت التحميل، مش في كل request
app.get("/api/stats", (req, res) => {
  res.set("Cache-Control", "public, max-age=3600");
  res.json(stats);
});

// 3) endpoint البحث بالاسم -> هنا لازم نمسح (scan)، عشان كده بنحدد نتايج قليلة
//    وبنمنع البحث لو النص قصير جدًا (تقليل الحمل وقت الضغط الكبير)
app.get("/api/search", (req, res) => {
  const q = (req.query.name || "").trim();
  if (q.length < 3) {
    return res.status(400).json({ message: "اكتب 3 أحرف على الأقل للبحث بالاسم" });
  }

  const needle = q.toLowerCase();
  const matches = [];
  for (const [id, record] of Object.entries(resultsIndex)) {
    const [name] = record;
    if (name && name.toLowerCase().includes(needle)) {
      matches.push({ seating_no: id, ...withPercentage(record) });
      if (matches.length >= 20) break; // وقفنا بدري، مش محتاجين نكمل نمسح كل الملف
    }
  }
  res.json({ count: matches.length, matches });
});

app.listen(PORT, () => {
  console.log(`السيرفر شغال على http://localhost:${PORT}`);
});
