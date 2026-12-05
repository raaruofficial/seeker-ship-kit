// Rig wallet module — walletlib pinned at 2.1.0, the version the
// estate's own Kingdom CI mock wallet is compile-proven against.
plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.raaru.shipkit.rigwallet"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.raaru.shipkit.rigwallet"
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
    implementation("com.solanamobile:mobile-wallet-adapter-walletlib:2.1.0")
    implementation("org.bouncycastle:bcprov-jdk18on:1.82")
}
