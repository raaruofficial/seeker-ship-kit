// Rig dApp — SESSION (TEST EQUIPMENT, v1.1).
//
// Built for the reviewer harness's COLD-START leg: sign in
// (authorize against the rig wallet), persist the session token,
// die, cold-start, and prove the session still works by
// reauthorizing with the persisted token — the exact sequence the
// known Kingdom remainder breaks (sign-in succeeds; the session
// hand-off only engages at the next cold start, so the first
// process after sign-in holds nothing).
//
// Flavours are the two sides of that leg, same applicationId:
//   standard — the cold start reads the key the sign-in wrote; the
//              session survives. The harness must PASS it.
//   loss     — the cold start reads a key the sign-in never wrote
//              (BuildConfig.SESSION_READ_KEY points at the
//              hand-off key nobody persisted to). The session is
//              lost across process death while sign-in itself
//              works perfectly. The harness must FAIL it, with
//              SESSION_LOST as the signature.
// Built on the raw Java clientlib (2.1.0, matching the rig wallet)
// because the session verbs (authorize / reauthorize) are used
// explicitly, with the persisted token handled by hand.
plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.raaru.shipkit.rigsession"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.raaru.shipkit.rigsession"
        minSdk = 26
        targetSdk = 36
        versionCode = 1
        versionName = "0.1.0"
        buildConfigField("String", "SESSION_READ_KEY", "\"auth_token\"")
    }

    flavorDimensions += "sessionvariant"
    productFlavors {
        create("standard") {
            dimension = "sessionvariant"
        }
        create("loss") {
            dimension = "sessionvariant"
            buildConfigField("String", "SESSION_READ_KEY", "\"auth_token_handoff\"")
        }
    }

    buildFeatures {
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
    implementation("com.solanamobile:mobile-wallet-adapter-clientlib:2.1.0")
    implementation("androidx.activity:activity-ktx:1.9.3")
}
