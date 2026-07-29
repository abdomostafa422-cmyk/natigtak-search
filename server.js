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

// 1) تحميل البيانات مرة واحدة عند بدء تشغيل السيرفر (مش في كل request)
let resultsIndex = {};
let namesLower = null; // نبنيها lazily أول ما حد يدور بالاسم

function loadData() {
  const file = fs.existsSync(DATA_FILE) ? DATA_FILE : FALLBACK_FILE;
  console.log(`جاري تحميل البيانات من: ${file}`);
  const raw = fs.readFileSync(file, "utf-8");
  resultsIndex = JSON.parse(raw);
  console.log(`تم تحميل ${Object.keys(resultsIndex).length.toLocaleString()} سجل في الميموري.`);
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

  const [name, total_degree, student_case_desc] = record;
  // البيانات دي ثابتة بعد إعلان النتيجة، فمعنى نخلي المتصفح/الـ CDN يكاشها
  res.set("Cache-Control", "public, max-age=3600");
  res.json({ found: true, seating_no: id, name, total_degree, student_case_desc });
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
      matches.push({ seating_no: id, name, total_degree: record[1], student_case_desc: record[2] });
      if (matches.length >= 20) break; // وقفنا بدري، مش محتاجين نكمل نمسح كل الملف
    }
  }
  res.json({ count: matches.length, matches });
});

app.listen(PORT, () => {
  console.log(`السيرفر شغال على http://localhost:${PORT}`);
});
