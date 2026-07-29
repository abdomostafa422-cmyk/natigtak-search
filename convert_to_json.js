/**
 * convert_to_json.js
 * --------------------------------------------------------
 * يقرأ ملف الإكسيل اللي فيه نتيجة الطلاب مرة واحدة بس،
 * ويحوله لملف JSON مبني على شكل "خريطة" (object/dictionary)
 * مفتاحها رقم الجلوس، عشان أي بحث بعد كده يبقى O(1)
 * (يعني وصول مباشر للنتيجة، مش لف على كل الصفوف).
 *
 * شغّله مرة واحدة (أو كل ما تتغير بيانات النتيجة):
 *   node convert_to_json.js ./Stage_New_Search.xlsx
 * --------------------------------------------------------
 */

const XLSX = require("xlsx");
const fs = require("fs");
const path = require("path");

const inputFile = process.argv[2] || "./Stage_New_Search.xlsx";
const outputFile = path.join(__dirname, "data", "results_index.json");

console.time("convert");

const workbook = XLSX.readFile(inputFile, { cellDates: false });
const sheetName = workbook.SheetNames[0];
const sheet = workbook.Sheets[sheetName];

// sheet_to_json بيرجع array من الـ objects بأسماء الأعمدة زي ما هي
const rows = XLSX.utils.sheet_to_json(sheet, { defval: null });

const index = {};
let count = 0;

for (const row of rows) {
  const seatingNo = row.seating_no;
  if (seatingNo === null || seatingNo === undefined) continue;

  const id = String(seatingNo).trim();

  // بنسيب بس الحقول اللي محتاجينها في نتيجة البحث، عشان حجم الملف يفضل صغير
  index[id] = [
    row.arabic_name ? String(row.arabic_name).trim() : null, // الاسم
    row.total_degree, // المجموع
    row.student_case_desc, // حالة الطالب (ناجح / راسب / دور تاني ... إلخ)
  ];
  count++;
}

fs.mkdirSync(path.dirname(outputFile), { recursive: true });
fs.writeFileSync(outputFile, JSON.stringify(index), "utf-8");

console.timeEnd("convert");
console.log(`تم تحويل ${count.toLocaleString()} سجل -> ${outputFile}`);
console.log(`حجم الملف الناتج: ${(fs.statSync(outputFile).size / (1024 * 1024)).toFixed(1)} MB`);
