# Tatweer SAS Mobile Application (Flutter) 📱

تطبيق الجوال الرسمي لمنظومة **Tatweer SAS** مبني باستخدام إطار عمل **Flutter** ليعمل بشكل أصلي (Native) 100% على أجهزة **Android** و **Apple iOS**.

---

## 🌟 مميزات التطبيق:
1. **بدء التشغيل المباشر:** يفتح التطبيق مباشرة على شاشة تسجيل الدخول (`LoginScreen`) بنفس الهوية واللوجو الأزرق الملكي (`#0245ec`).
2. **توجيه الأدوار الذكي (Dynamic Routing):**
   - **المشترك / اللاعب (Member):** يفتح واجهة كارت العضوية الذكي مع باركود QR ديناميكي يتجدد كل 30 ثانية لدخول بوابات الجيم الذكية، مع عداد شرب الماء، السعرات، وجدول التمارين.
   - **الإدارة والمدرب (Admin / Coach):** يفتح لوحة تشغيل الصالة اللحظية (سعة إشغال الصالة، إيرادات اليوم، حركات الدخول، وأوامر فتح البوابة).
3. **الربط السحابي (Cloud Sync):** متصل ومربوط مباشرة بالسيرفر السحابي `https://sas-dusky.vercel.app/api/auth/login`.
4. **الدعم الكامل للغة العربية (Full RTL):** خط Cairo الرسمي وتجربة مستخدم مخصصة للهواتف.

---

## 🚀 كيفية تشغيل التطبيق محلياً:

```bash
# 1. الدخول لمجلد تطبيق فلاتر
cd tatweer_flutter_app

# 2. تحميل الحزم والمكتبات
flutter pub get

# 3. تشغيل التطبيق على الهاتف أو المحاكي (Simulator / Emulator)
flutter run
```

---

## 📦 كيفية استخراج ملفات الرفع للمتاجر:

### 1) لمتجر Google Play (أندرويد):
لإنشاء حزمة الرفع الرسمية الخاصة بمتجر جوجل:
```bash
flutter build appbundle --release
```
ستجد الملف الناتج في المسار:
`build/app/outputs/bundle/release/app-release.aab`
وهذا هو الملف الذي ترفعه مباشرة في **Google Play Console**.

لاستخراج ملف APK للتثبيت المباشر على الهاتف:
```bash
flutter build apk --release
```

---

### 2) لمتجر Apple App Store (آيفون iOS):
من جهاز الـ Mac:
```bash
flutter build ipa --release
```
أو فتح مجلد `ios` ببرنامج Xcode:
```bash
open ios/Runner.xcworkspace
```
ثم اختيار `Product > Archive` ورفعه إلى **App Store Connect / TestFlight**.
