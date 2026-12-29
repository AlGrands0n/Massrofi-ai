# مصروفي · Masroofi

Smart Personal Finance Manager — تطبيق إدارة مالية شخصية يعمل بالكامل دون اتصال بالإنترنت، ويحفظ بياناتك محلياً في IndexedDB.

## Stack

- React + TypeScript + Vite
- Tailwind CSS, Lucide React, Recharts (planned), React Router (HashRouter), Zustand
- Dexie.js على IndexedDB للتخزين المحلي
- PWA (manifest + service worker عبر vite-plugin-pwa)
- Capacitor (اختياري) لتغليف Android APK

## Scripts

| الأمر | الوظيفة |
| --- | --- |
| `npm install` | تثبيت الاعتمادات |
| `npm run dev` | خادم التطوير |
| `npm run typecheck` | فحص TypeScript |
| `npm run lint` | فحص ESLint |
| `npm run test` | الاختبارات (Vitest) |
| `npm run build` | بناء الإنتاج |

## النشر

- GitHub Pages: يعمل عبر `HashRouter` و `base: './'` لضمان عمل الأصول والمسارات على أي مسار فرعي.
- APK: سيُضاف workflow منفصل في مرحلة لاحقة.

## الحالة

راجع قائمة التقدم أدناه.

- [x] المرحلة 1: الأساس (هيكل المشروع، PWA، Tailwind، CI)
- [ ] المرحلة 2: قاعدة البيانات (Dexie، الهجرات، المستودعات، الحسابات المالية الدقيقة)
- [ ] المرحلة 3: الوظائف المالية الأساسية
- [ ] المرحلة 4: الميزانيات، الادخار، الديون، الفواتير
- [ ] المرحلة 5: الميزات الإضافية
- [ ] المرحلة 6: التحليلات والتقارير
- [ ] المرحلة 7: النسخ الاحتياطي والعمل دون اتصال
- [ ] المرحلة 8: الاختبار وضمان الجودة
- [ ] المرحلة 9: النشر وحزمة Android
