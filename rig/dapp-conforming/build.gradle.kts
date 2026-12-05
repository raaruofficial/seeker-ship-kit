// Rig dApp — CONFORMING. Uses the current adapter shapes throughout.
// clientlib-ktx pinned at 2.1.0 to match the rig wallet's walletlib.
plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}

android {
    namespace = "com.raaru.shipkit.rigdapp"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.raaru.shipkit.rigdapp"
        minSdk = 26
        targetSdk = 36
        versionCode = 1
        versionName = "0.1.0"
    }

    buildFeatures {
        compose = true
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
    val composeBom = platform("androidx.compose:compose-bom:2024.12.01")
    implementation(composeBom)
    implementation("androidx.activity:activity-compose:1.9.3")
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.8.7")
    implementation("com.solanamobile:mobile-wallet-adapter-clientlib-ktx:2.1.0")
    implementation("org.bouncycastle:bcprov-jdk18on:1.82")
}

    // androidx.core 1.17 demands AGP 8.9.1+; the estate stack pins
    // AGP 8.7.3, so core is held at the last compatible line.
    constraints {
        implementation("androidx.core:core") { version { strictly("1.15.0") } }
        implementation("androidx.core:core-ktx") { version { strictly("1.15.0") } }
    }
