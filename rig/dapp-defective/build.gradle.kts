// Rig dApp — DEFECTIVE. Carries the legacy one-argument signMessage
// shape that got VOIDRUNNER v1.0.12 rejected at store review. It is
// the reviewer harness's negative control: a harness that passes
// this build has no verdict power. Built on the raw Java clientlib
// (2.1.0, matching the rig wallet) because the defect lives below
// the ktx layer: a sign_messages RPC whose params omit `addresses`.
plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.raaru.shipkit.rigdefective"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.raaru.shipkit.rigdefective"
        minSdk = 26
        targetSdk = 36
        versionCode = 1
        versionName = "0.1.0"
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    implementation("com.solanamobile:mobile-wallet-adapter-clientlib:2.1.0")
    implementation("androidx.activity:activity-ktx:1.9.3")
}
