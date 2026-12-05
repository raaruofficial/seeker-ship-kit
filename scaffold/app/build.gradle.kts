// The template app module.
//
// The MWA clientlib dependency is PINNED (2.0.8 — the version the
// estate's fix was verified against, Maven Central sources read
// firsthand 2026-10-12). An unpinned wallet dependency must never
// ship: the adapter's API shape is a store-review surface.
plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}

android {
    namespace = "com.raaru.shipkit.scaffold"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.raaru.shipkit.scaffold"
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

    buildTypes {
        release {
            isMinifyEnabled = false
            isDebuggable = false
        }
        debug {
            isDebuggable = true
        }
    }
}

dependencies {
    val composeBom = platform("androidx.compose:compose-bom:2024.12.01")
    implementation(composeBom)
    implementation("androidx.activity:activity-compose:1.9.3")
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.ui:ui-graphics")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.8.7")
    // PINNED — see header. Never a "+" version here.
    implementation("com.solanamobile:mobile-wallet-adapter-clientlib-ktx:2.0.8")
}

    // androidx.core 1.17 demands AGP 8.9.1+; the estate stack pins
    // AGP 8.7.3, so core is held at the last compatible line.
    constraints {
        implementation("androidx.core:core") { version { strictly("1.15.0") } }
        implementation("androidx.core:core-ktx") { version { strictly("1.15.0") } }
    }
