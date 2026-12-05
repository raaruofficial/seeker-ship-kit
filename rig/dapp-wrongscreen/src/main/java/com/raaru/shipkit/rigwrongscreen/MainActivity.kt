package com.raaru.shipkit.rigwrongscreen

import android.app.Activity
import android.os.Bundle
import android.util.Log
import android.widget.LinearLayout
import android.widget.TextView

/**
 * TEST EQUIPMENT — the wrong-screen build.
 *
 * This activity IS a forum: a thread list, a welcome banner, forum
 * chrome. Somewhere in the product the real home screen exists —
 * the build simply never routes the launcher to it. That is the
 * QC #6 shape exactly: contents correct, surface wrong.
 *
 * It still speaks the rig contract (RIGFLOW LAUNCHED) so the
 * harness proceeds to the identity check — the check that must
 * refuse it, because none of the canon's declared first-screen
 * landmarks ("Rig Dapp — Conforming", "Run full flow") are on this
 * screen, and they never will be.
 */
class MainActivity : Activity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val layout = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        fun line(text: String, size: Float = 18f) {
            layout.addView(TextView(this).apply {
                this.text = text
                textSize = size
                setPadding(32, 20, 32, 20)
            })
        }
        line("Community Forum", 26f)
        line("Welcome to the forum — say hello!")
        line("General Discussion")
        line("Introductions")
        line("Announcements")
        line("Market Talk")
        line("RIGFLOW IDLE")
        setContentView(layout)
        if (intent?.getStringExtra("rigflow") == "full") {
            Log.i(TAG, "RIGFLOW LAUNCHED first screen rendered")
        }
    }

    companion object {
        private const val TAG = "RigFlow"
    }
}
