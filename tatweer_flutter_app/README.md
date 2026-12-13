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

## 🧱 نسخ البناء المثبتة (Toolchain)

البناء بيتم بنسخ ثابتة مكتوبة جوه الريبو، مش على إعدادات الماكينة:

| المكوّن | النسخة | المكان |
| --- | --- | --- |
| Flutter / Dart | 3.50.3 / 3.14.3 | `.fvmrc` و `.github/workflows/android-build.yml` |
| Android Gradle Plugin | 9.3.1 | `android/settings.gradle.kts` |
| Kotlin Gradle Plugin | 2.4.20 | `android/settings.gradle.kts` |
| Gradle | 9.5.0 | `android/gradle/wrapper/gradle-wrapper.properties` |
| JDK | 17 | `android/app/build.gradle.kts` (source/target) |
| compileSdk / minSdk / targetSdk | 36 / 24 / 36 | `android/app/build.gradle.kts` |
| NDK | 28.2.13676358 | `flutter.ndkVersion` |

دي نفس النسخ اللي قالب مشروع Flutter 3.50.3 بيطلعها، وهي المتوافقة مع بعضها.
Flutter 3.50.3 بيدعم AGP من 9.1.1 وKotlin من 2.4.10 وGradle من 9.3.1.

البناء والتوقيع بيحصلوا في GitHub Actions (`.github/workflows/android-build.yml`):
كل push على `main` بيلمس مجلد التطبيق بيطلع APK موقّع، بيتحط كـ artifact على الـrun
وكمان كـ asset على release اسمه `android-latest`.

لو عايز تبني محليًا بنفس النسخ:

```bash
cd tatweer_flutter_app
fvm install          # أو نزّل Flutter 3.50.3 يدويًا
fvm use
fvm flutter pub get
fvm flutter build apk --release
```

التوقيع محتاج `ANDROID_KEYSTORE_PATH` و`ANDROID_KEYSTORE_PASSWORD`
و`ANDROID_KEY_ALIAS` و`ANDROID_KEY_PASSWORD` في البيئة (شوف `keystore/README.md`).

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
