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
        // Version is a build property so CI can mint the upgrade
        // leg's pair from one commit: -PrigVersionCode=1 (install)
        // and -PrigVersionCode=2 (upgrade target).
        versionCode = (project.findProperty("rigVersionCode") as String?)?.toInt() ?: 1
        versionName = (project.findProperty("rigVersionName") as String?) ?: "0.1.0"
        buildConfigField("boolean", "WIPE_ON_UPGRADE", "false")
    }

    // Flavours are the upgrade leg's two migration behaviours, same
    // applicationId (an upgrade must be the same app):
    //   standard — v2 reads the state v1 wrote; it survives.
    //   wipe     — v2's "migration" clears persisted state on the
    //              upgrade check; the harness's upgrade leg must
    //              refuse this build (negative control).
    flavorDimensions += "rigvariant"
    productFlavors {
        create("standard") {
            dimension = "rigvariant"
        }
        create("wipe") {
            dimension = "rigvariant"
            buildConfigField("boolean", "WIPE_ON_UPGRADE", "true")
        }
    }

    buildFeatures {
        compose = true
        buildConfig = true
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
    // androidx.core 1.17 demands AGP 8.9.1+; the estate stack pins
    // AGP 8.7.3, so core is held at the last compatible line.
    constraints {
        implementation("androidx.core:core") { version { strictly("1.15.0") } }
        implementation("androidx.core:core-ktx") { version { strictly("1.15.0") } }
    }
}

