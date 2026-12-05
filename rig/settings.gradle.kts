// Seeker Ship Kit — reviewer harness rig.
// Three modules, one job each:
//   :wallet          — a minimal auto-approving MWA wallet (walletlib),
//                      the counterparty every flow runs against.
//   :dapp-conforming — a dApp using the CURRENT adapter shapes; the
//                      harness must PASS it.
//   :dapp-defective  — the same dApp carrying the LEGACY one-argument
//                      signMessage shape that got VOIDRUNNER v1.0.12
//                      rejected; the harness must FAIL it, with that
//                      signature. If both pass, the harness has no
//                      verdict power and its reports are worthless.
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
include(":wallet", ":dapp-conforming", ":dapp-defective")
