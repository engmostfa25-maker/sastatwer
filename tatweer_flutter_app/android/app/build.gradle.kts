import java.util.Base64

plugins {
    id("com.android.application")
    // The Flutter Gradle Plugin must be applied after the Android and Kotlin Gradle plugins.
    id("dev.flutter.flutter-gradle-plugin")
}

android {
    namespace = "com.tatweersas.tatweer_flutter_app"
    compileSdk = 36
    ndkVersion = flutter.ndkVersion

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    defaultConfig {
        // TODO: Specify your own unique Application ID (https://developer.android.com/studio/build/application-id.html).
        applicationId = "com.tatweersas.tatweer_flutter_app"
        // You can update the following values to match your application needs.
        // For more information, see: https://flutter.dev/to/review-gradle-config.
        minSdk = flutter.minSdkVersion
        targetSdk = 34
        // One APK for the phones people actually carry. The fat build shipped
        // arm64, armeabi-v7a and x86_64, which put three copies of the Flutter
        // engine and the OCR library in one 94 MB download.
        ndk {
            abiFilters.clear()
            abiFilters.add("arm64-v8a")
        }
        // Uses the version code from pubspec.yaml. When using split APKs, 1000 * ABI_VERSION
        // is added automatically by Flutter. (https://developer.android.com/studio/build/configure-apk-splits#configure-APK-versions)
        // You can force using the value of versionCode by specifying the `-P force-version-code-ignoring-abi=true`
        // flag during build.
        versionCode = flutter.versionCode
        versionName = flutter.versionName
    }

    signingConfigs {
        getByName("debug") {
            enableV1Signing = true
            enableV2Signing = true
        }
        create("release") {
            // The release key is never committed. CI decodes it from the
            // ANDROID_KEYSTORE_BASE64 secret; a local build points at the file
            // with ANDROID_KEYSTORE_PATH. Passwords come from the environment
            // too, so nothing secret lives in this file.
            val fromSecret: File? = System.getenv("ANDROID_KEYSTORE_BASE64")
                ?.takeIf { it.isNotBlank() }
                ?.let { encoded ->
                    File(project.layout.buildDirectory.get().asFile, "release-keystore.jks").apply {
                        parentFile.mkdirs()
                        writeBytes(Base64.getDecoder().decode(encoded))
                    }
                }
            val fromPath: File? = System.getenv("ANDROID_KEYSTORE_PATH")
                ?.takeIf { it.isNotBlank() }
                ?.let { file(it) }
            val releaseKeystore = fromSecret ?: fromPath
            if (releaseKeystore != null && releaseKeystore.exists()) {
                storeFile = releaseKeystore
                storePassword = System.getenv("ANDROID_KEYSTORE_PASSWORD")
                keyAlias = System.getenv("ANDROID_KEY_ALIAS") ?: "tatweer-release"
                keyPassword = System.getenv("ANDROID_KEY_PASSWORD") ?: System.getenv("ANDROID_KEYSTORE_PASSWORD")
            }
            enableV1Signing = true
            enableV2Signing = true
        }
    }

    buildTypes {
        release {
            signingConfig = signingConfigs.getByName("release")
            // R8 was stripping code the app needs at startup: 1.0.9 (the first
            // build that ever reached minify) died right after the splash
            // screen. Off until the keep rules are proven, so the shipped APK
            // runs the same code that was tested.
            isMinifyEnabled = false
            isShrinkResources = false
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }

    lint {
        abortOnError = false
        checkReleaseBuilds = false
    }
}

kotlin {
    compilerOptions {
        jvmTarget = org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17
    }
}

flutter {
    source = "../.."
}
