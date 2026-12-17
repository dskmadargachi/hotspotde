plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "in.hotspotde.waotp"
    compileSdk = 35
    // NDK/CMake only for the tiny JNI bridge; libnode.so is prebuilt
    // (fetched by scripts/prepare-assets.sh into src/main/jniLibs).
    ndkVersion = "27.0.12077973"

    defaultConfig {
        applicationId = "in.hotspotde.waotp"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "0.1.0"
        // Spare phone is assumed 64-bit; confirm before first install.
        // Adding armeabi-v7a doubles the ~62MB libnode.so in the APK.
        ndk { abiFilters += listOf("arm64-v8a") }
        externalNativeBuild {
            cmake { arguments += listOf("-DANDROID_STL=c++_shared") }
        }
    }

    buildTypes {
        release {
            // TODO(release): create a real keystore before relying on
            // updates; debug signing breaks install-over-old-app if the
            // CI debug key changes. Keep minify off: Node assets + JNI.
            isMinifyEnabled = false
        }
    }

    packaging {
        jniLibs {
            // The ~62MB libnode.so fails to load when mapped straight
            // from the APK on some devices; extract at install instead.
            useLegacyPackaging = true
        }
        resources { excludes += listOf("/META-INF/{AL2.0,LGPL2.1}") }
    }

    externalNativeBuild {
        cmake {
            path = file("src/main/cpp/CMakeLists.txt")
            version = "3.22.1"
        }
    }
    buildFeatures { buildConfig = true }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}

dependencies {
    implementation("androidx.core:core-ktx:1.15.0")
    // EncryptedSharedPreferences (Keystore-backed) for the shared secret.
    implementation("androidx.security:security-crypto:1.1.0-alpha06")
}
