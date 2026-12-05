// Rig top-level build file. AGP matches the estate stack (8.7.3),
// but Kotlin is 2.2.10: clientlib-ktx 2.1.0 (the version matching
// the rig wallet's walletlib 2.1.0) ships Kotlin 2.2 metadata,
// which the scaffold's Kotlin 2.0.21 cannot read. The rig is test
// equipment, not a shipping template, so it tracks the newer line.
plugins {
    id("com.android.application") version "8.7.3" apply false
    id("org.jetbrains.kotlin.android") version "2.2.10" apply false
    id("org.jetbrains.kotlin.plugin.compose") version "2.2.10" apply false
}
