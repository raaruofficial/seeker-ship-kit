// Seeker Ship Kit — fixed MWA scaffold template.
// This project is the template the cookie cutter stamps from. It is a
// stock Solana Mobile clientlib-ktx app with ONE deliberate difference
// from the upstream scaffold lineage that failed the estate in
// October 2026: the ActivityResultSender defect is corrected (see
// app/src/main/java/com/raaru/shipkit/scaffold/MainActivity.kt).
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
rootProject.name = "ship-kit-scaffold"
include(":app")
