// Seeker Ship Kit — reviewer harness rig.
// Modules, one job each:
//   :wallet          — a minimal auto-approving MWA wallet (walletlib),
//                      the counterparty every flow runs against.
//   :dapp-conforming — a dApp using the CURRENT adapter shapes; the
//                      harness must PASS it. Flavours: standard /
//                      wipe (wipe = a bad upgrade migration that
//                      clears persisted state; negative control for
//                      the harness's upgrade leg).
//   :dapp-defective  — the same dApp carrying the LEGACY one-argument
//                      signMessage shape that got VOIDRUNNER v1.0.12
//                      rejected; the harness must FAIL it, with that
//                      signature. If both pass, the harness has no
//                      verdict power and its reports are worthless.
//   :dapp-wrongscreen — TEST EQUIPMENT (v1.1): opens as a forum while
//                      its canon declares the product home — the QC
//                      #6 shape (APK "verified" by contents, opened
//                      as the wrong surface). Negative control for
//                      the harness's first-screen identity leg.
//   :dapp-session    — TEST EQUIPMENT (v1.1): sign-in + persisted
//                      session for the cold-start leg. Flavours:
//                      standard (session survives process death) /
//                      loss (the cold start reads a key the sign-in
//                      never wrote — the Kingdom session hand-off
//                      break; negative control).
pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}
rootProject.name = "ship-kit-rig"
include(":wallet", ":dapp-conforming", ":dapp-defective", ":dapp-wrongscreen", ":dapp-session")
