# إزاي تعمل موقع "دور على نتيجتك" — الطريقة كاملة

جربت الفكرة فعليًا على ملفك (`Stage_New_Search.xlsx` — **919,396 سجل**، 39 ميجا) عشان أتأكد إن كل خطوة شغالة على بيانات حقيقية مش مجرد كلام نظري. كل حاجة في المجلد ده اتجربت وشغالة.

## الفكرة الأساسية في جملة واحدة

الملف الكبير (Excel) بيتحول **مرة واحدة بس** لهيكل بيانات اسمه *hash map* (أو object في JS)، مفتاحه رقم الجلوس. بعد كده أي بحث برقم الجلوس بيبقى **وصول مباشر (O(1))** بدل ما السيرفر يلف على 919 ألف صف كل مرة حد يدور (ده كان هيبقى O(n) — بطيء وبيتعب أكتر كل ما عدد الطلاب اللي بيدوروا في نفس اللحظة يزيد).

```
قبل: كل بحث = لف على الملف كله (919,396 صف)  →  بطيء، وبيبطأ أكتر مع الزحمة
بعد: كل بحث = index["2001970"]                 →  فوري، ثابت السرعة مهما كان عدد اللي بيدوروا
```

---

## الخطوة 1 — تجهيز البيانات (مرة واحدة فقط)

الملف: [`convert_to_json.js`](./convert_to_json.js)

بيقرا الإكسيل بمكتبة [`xlsx`](https://www.npmjs.com/package/xlsx) (نفس الـ Node.js اللي أنت بتستخدمه)، وبيبني object شكله كده:

```json
{
  "2001970": ["احمد محمود السيد عبدالجواد السيد", 290, "ناجح دور أول"],
  "2001971": ["بلال وحيد طلعت عبدالله عباس", 287, "ناجح دور أول"]
}
```

شغّلته فعليًا على ملفك: **37.7 ثانية** لتحويل الـ 919,396 سجل، والناتج ملف JSON حجمه **81 ميجا**. الخطوة دي بتتعمل **مرة واحدة** (أو كل ما تتحدّث النتيجة)، مش في كل request — ده الفرق الجوهري.

```bash
node convert_to_json.js path/to/Stage_New_Search.xlsx
```

## الخطوة 2 — السيرفر (Node.js / Express)

الملف: [`server.js`](./server.js)

* بيحمّل ملف الـ JSON **مرة واحدة** وقت ما يشتغل، ويسيبه في الـ memory.
* endpoint البحث بالرقم بيرجع النتيجة بوصول مباشر: `resultsIndex[id]` — جربته: استجابة فورية حتى مع الـ 919 ألف سجل محمّلين.
* endpoint البحث بالاسم مختلف: ده لازم "يمسح" (scan) لأن مفيش رقم جلوس ثابت للاسم، فحطّيت له حدين مهمين:
  - أقل حاجة تكتبها 3 حروف (يقلل عدد المرات اللي هيمسح فيها الملف كله)
  - بيوقف بعد أول 20 نتيجة (مش لازم يكمل يمسح كل الـ 919 ألف لو لقى اللي محتاجه)

```bash
npm install
node server.js
# افتح http://localhost:3000
```

المشروع فيه واجهتين جاهزين تجربهم:
- `public/index.html` — بتكلم السيرفر فعليًا وتدور في الـ 919,396 سجل كاملين
- `public/demo.html` — نسخة مستقلة (offline) فيها عيّنة عشوائية 3,500 سجل حقيقي من ملفك، تقدر تفتحها لوحدها من غير سيرفر أصلًا (ده اللي هتشوفه كـ ديمو تفاعلي هنا في المحادثة)

## الخطوة 3 — الواجهة بـ React + Tailwind + shadcn/ui

اللي عملته هنا بـ HTML/JS عادي عشان يبقى سهل تشغيله فورًا من غير build step، بس نفس الفكرة بالظبط لو حابب تحطها في مشروع React زي اللي وصفته:

```jsx
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useState } from "react";

function ResultSearch() {
  const [seatingNo, setSeatingNo] = useState("");
  const [result, setResult] = useState(null);
  const [notFound, setNotFound] = useState(false);

  async function search() {
    const res = await fetch(`/api/result/${seatingNo}`);
    const data = await res.json();
    if (data.found) { setResult(data); setNotFound(false); }
    else { setResult(null); setNotFound(true); }
  }

  return (
    <div className="max-w-md mx-auto space-y-4">
      <div className="flex gap-2">
        <Input
          value={seatingNo}
          onChange={(e) => setSeatingNo(e.target.value)}
          placeholder="رقم الجلوس"
          inputMode="numeric"
        />
        <Button onClick={search}>دور</Button>
      </div>

      {result && (
        <Card>
          <CardContent className="p-4">
            <p className="font-bold">{result.name}</p>
            <p className="text-sm text-muted-foreground">{result.total_degree}</p>
            <p className="text-sm">{result.student_case_desc}</p>
          </CardContent>
        </Card>
      )}
      {notFound && <p className="text-red-500 text-sm">رقم الجلوس غير موجود</p>}
    </div>
  );
}
```

الـ API نفسه (`/api/result/:seatingNo`) مطابق للي في `server.js` — يعني تقدر تستخدمه سواء الواجهة React أو HTML عادي، مفيش فرق من ناحية السيرفر.

## الخطوة 4 — إزاي "يستحمل" الضغط الكبير وقت إعلان النتيجة

ده أهم جزء فعليًا، لأن مواقع النتيجة في مصر بتقع كل سنة بالظبط في اللحظة دي. أهم النقاط بترتيب الأولوية:

**1. خلي البحث O(1) مش O(n) (اتعمل بالفعل في الخطوة 1)**
ده أكبر فرق في الأداء، وأرخص حل — من غير ما تحتاج سيرفرات إضافية.

**2. الكاش (Cache)**
النتيجة بعد ما تتعلن مش بتتغيّر، فمفيش داعي السيرفر يحسب نفس الحاجة تاني لنفس رقم الجلوس. في `server.js` حطّيت:
```js
res.set("Cache-Control", "public, max-age=3600");
```
ده بيخلي أي CDN (زي اللي Vercel بتستخدمه) يكاش الرد ويقدر يرد على آلاف الطلبات المتكررة من غير ما يوصل للسيرفر أصلًا.

**3. لو عدد الطلبات ضخم جدًا (مئات الآلاف في نفس الدقيقة) — فكّر في حل بدون سيرفر خالص**
بدل ما يكون فيه backend بيرد على كل request، تقدر:
- تقسّم ملف الـ JSON الكبير لملفات صغيرة (*shards*) — مثلًا حسب أول 3 أرقام من رقم الجلوس (`data/200/2001970.json` أو ملف فيه كل الأرقام اللي بتبدأ بـ 200)
- تنشرهم كـ ملفات static على CDN (Vercel بتعمل ده تلقائي لأي ملف static)
- المتصفح (أو edge function بسيطة) يحسب اسم الملف من رقم الجلوس ويجيبه مباشرة من الـ CDN
- النتيجة: **مفيش سيرفر بيتحمّل الضغط خالص** — الـ CDN بس اللي بيرد، وده بيستحمل ملايين الطلبات براحته لأنه أصلًا مبني لكده.

ده أقوى حل لو متوقع زحمة حقيقية، لأن أي backend عادي (حتى لو سريع) بيفضل عنده حد أقصى من الطلبات في نفس اللحظة، لكن الـ CDN مصمم أصلًا لملايين الطلبات المتزامنة.

**4. لو هتفضل مستخدم backend، فكّر في قاعدة بيانات أو KV بدل الاعتماد على ملف في الـ memory**
حل الـ memory (اللي عملته هنا) ممتاز لو السيرفر شغال طول الوقت (Node process ثابت)، لكن لو بتستخدم *serverless functions* (زي طريقة النشر العادية على Vercel) كل "cold start" ممكن يعيد تحميل ملف الـ 81 ميجا من الأول وده بياخد وقت. الحل: قاعدة بيانات فيها index على رقم الجلوس (Postgres/MySQL)، أو أسرع من كده KV store زي **Vercel KV** أو **Upstash Redis** — كله برضو O(1) بس مش محتاج يعيد تحميل حاجة في الميموري كل مرة.

**5. Rate limiting بسيط**
يمنع سكريبت واحد يبعت آلاف الطلبات في الثانية (ده بيحصل فعليًا وقت إعلان النتيجة — ناس بتعمل سكريبتات "تبحث عن رقمها" أو "تدور على أصحابها").

**6. اعمل load test قبل اليوم الفعلي**
أدوات زي [k6](https://k6.io) أو [Artillery](https://www.artillery.io) بتخليك تحاكي آلاف المستخدمين وتشوف الموقع هيتصرف إزاي فعليًا قبل ما يحصل ده على الحقيقة.

## الخطوة 5 — النشر الفعلي على Vercel (خطوة بخطوة)

راجعت توثيق Vercel الحالي (تحديث يوليو 2026) عشان الخطوات دي تبقى دقيقة، مش من الذاكرة.

**خبر كويس:** Vercel بقت تدعم Express بشكل "zero-configuration" — يعني تنشر `server.js` زي ما هو من غير `vercel.json` أو مجلد `api/` زي الطرق القديمة. وملف الـ 81 ميجا هيتضم تلقائيًا جوه الـ Function لأن الكود بيقراه بـ `fs.readFileSync` بمسار ثابت (Vercel بتكتشف كده تلقائيًا) — وده برضو تحت الحد المسموح (250 ميجا للـ Function الواحدة).

### 1. جهّز البيانات الكاملة

```bash
node convert_to_json.js path/to/Stage_New_Search.xlsx
```
ده هيولّد `data/results_index.json` (٨١ ميجا) — سيبه في المشروع، مش هتحطه في `.gitignore` لو عايزه ينشر مع الموقع (شيل السطر بتاعه من `.gitignore` الأول).

### 2. ارفع المشروع على GitHub

```bash
git init
git add .
git commit -m "أول نسخة من موقع البحث عن النتيجة"
git branch -M main
git remote add origin https://github.com/USERNAME/REPO.git
git push -u origin main
```

### 3. Import في Vercel

- ادخل [vercel.com/new](https://vercel.com/new)
- اختار الـ repo من GitHub
- سيب الإعدادات زي ما هي (Framework Preset: **Other**) ودوس **Deploy**

Vercel هتكتشف `server.js` تلقائيًا (من ضمن الأسماء اللي بتتعرف عليها زي `server.js`/`index.js`/`app.js`) وتشغّله كـ Vercel Function واحدة.

### 4. حاجتين مهمين يستحقوا الانتباه

- **الملفات الستاتيك** (`public/index.html`, `public/demo.html`): على Vercel، بيتخدموا مباشرة من الـ CDN بتاعها (مش من خلال `express.static`) — أسرع من أي سيرفر تقليدي، ومفيش حاجة تعملها إضافية.
- **الضغط وقت الزحمة**: النشر ده بيستخدم [Fluid Compute](https://vercel.com/docs/fluid-compute) تلقائيًا، اللي بالظبط مصمم للحالة دي — بيمنع الـ cold starts المتكررة وبيوزّع الطلبات على نفس الـ instance الشغّال بدل ما يفتح واحد جديد لكل طلب. يعني السيناريو اللي احنا بنتكلم عنه (آلاف الناس بتدور في نفس اللحظة) هو بالظبط اللي الميزة دي اتعملت عشانه.

### 5. لو الزحمة المتوقعة ضخمة جدًا (مئات الآلاف في نفس اللحظة)

جرّب الموقع بأداة زي [k6](https://k6.io) قبل يوم الإعلان الفعلي. لو حسيت إنك محتاج ضمان إضافي فوق كده، الخطوة اللي بعد كده هي أسلوب الـ **shards + CDN بدون backend خالص** اللي اتكلمنا عنه فوق — ده أقوى حل موجود لأي عدد طلبات، لأن مفيش سيرفر أصلًا بيتحمّل الضغط. لو حابب، أقدر أبنيلك النسخة دي كمان.

---

## هيكل المشروع

```
├── convert_to_json.js     # تحويل الإكسيل لـ JSON مفهرس (شغّله مرة واحدة)
├── server.js               # Express — يحمّل الـ JSON ويرد على البحث
├── package.json
├── data/
│   └── sample_index.json   # عيّنة صغيرة (3,500 سجل) عشان تجرب المشروع فورًا
│                            # شغّل convert_to_json.js عشان تولّد الملف الكامل (results_index.json)
└── public/
    ├── index.html           # الواجهة الحقيقية — بتكلم السيرفر
    └── demo.html            # نسخة مستقلة فيها عيّنة حقيقية من بياناتك، تفتحها لوحدها
```

## تجربة سريعة

```bash
npm install
node server.js
```

هيشتغل بالعيّنة (`sample_index.json`) تلقائيًا لو مش لاقي الملف الكامل. عشان تشغّله بكل الـ 919,396 سجل:

```bash
node convert_to_json.js path/to/Stage_New_Search.xlsx
node server.js
```
