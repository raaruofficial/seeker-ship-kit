// Rig dApp — WRONG-SCREEN (TEST EQUIPMENT, v1.1).
//
// This build's bytes contain a perfectly good product home — it
// just never opens there. It launches straight into a forum
// surface, reproducing QC audit #6 (2026-12-04): the Ore Kingdom
// main APK was "verified" by inspecting its contents (1,640 dex
// class descriptors — the client was all there) while the launcher
// was never wired to it, so the delivered app opened as a forum.
//
// Its canon (rig/canons/dapp-wrongscreen.json) declares the product
// home as its first screen. The reviewer harness's first-screen
// identity leg MUST refuse this build, naming the missing
// landmarks — and MUST pass the conforming build against its own
// canon. If both pass, the leg has no verdict power.
plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.raaru.shipkit.rigwrongscreen"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.raaru.shipkit.rigwrongscreen"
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
