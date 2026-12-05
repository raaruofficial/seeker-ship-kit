package com.raaru.shipkit.scaffold

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import com.raaru.shipkit.scaffold.ui.WalletScreen
import com.solana.mobilewalletadapter.clientlib.ActivityResultSender

/**
 * THE OCTOBER DEFECT — CORRECTED HERE, GUARDED IN CI.
 *
 * The upstream scaffold lineage this template descends from passed a
 * plain `android.app.Activity` where clientlib-ktx's
 * [ActivityResultSender] constructor requires a
 * [ComponentActivity] — 6 call sites, 9 Kotlin errors, and the first
 * builds of VOIDRUNNER, Paper Moon and ORE HAUNT all failed
 * identically on 2026-10-12 (root cause verified against the
 * clientlib-ktx 2.0.8 sources jar from Maven Central).
 *
 * The corrected shape, which the scaffold CI enforces mechanically:
 *  1. The activity IS a ComponentActivity (this class).
 *  2. Exactly ONE ActivityResultSender exists, constructed here in
 *     onCreate — never inside a click handler. Its constructor
 *     registers an ActivityResultLauncher; constructing one after
 *     the activity is STARTED throws at runtime, so the scaffold's
 *     per-tap construction was also a latent crash, not just a
 *     compile error.
 *  3. The sender is passed down; screens and bridges receive it,
 *     they never build their own.
 */
class MainActivity : ComponentActivity() {

    // The ONE sender for the whole activity (see class header).
    private lateinit var sender: ActivityResultSender

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        sender = ActivityResultSender(this)
        setContent {
            WalletScreen(sender = sender)
        }
    }
}
