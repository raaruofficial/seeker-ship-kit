package com.raaru.shipkit.rigsession

import android.content.Context
import android.net.Uri
import android.os.Bundle
import android.util.Log
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import androidx.activity.ComponentActivity
import androidx.activity.result.contract.ActivityResultContracts
import com.solana.mobilewalletadapter.clientlib.protocol.MobileWalletAdapterClient
import com.solana.mobilewalletadapter.clientlib.scenario.LocalAssociationIntentCreator
import com.solana.mobilewalletadapter.clientlib.scenario.LocalAssociationScenario
import java.util.concurrent.TimeUnit
import kotlin.concurrent.thread

/**
 * TEST EQUIPMENT — the session build for the harness's cold-start
 * leg. Two rigflow modes:
 *
 *   session       — authorize against the rig wallet, persist the
 *                   auth token, mark RIGFLOW SESSION_SAVED. This is
 *                   the sign-in process; it works in BOTH flavours.
 *   session-check — after the harness force-stops the process and
 *                   cold-starts the app, read the persisted token
 *                   and reauthorize with it:
 *                     token found + wallet accepts → SESSION_ALIVE
 *                     token missing / rejected    → SESSION_LOST
 *
 * The flavours differ in exactly one place: which SharedPreferences
 * key the cold start reads (BuildConfig.SESSION_READ_KEY). The
 * `loss` flavour reads "auth_token_handoff" — a key the sign-in
 * never wrote — reproducing the Kingdom session hand-off break:
 * sign-in is flawless, and the session still does not survive
 * process death. The harness must grade standard ALIVE and loss
 * LOST, or the leg proves nothing.
 */
class MainActivity : ComponentActivity() {

    private lateinit var statusView: TextView
    private var scenario: LocalAssociationScenario? = null

    private val associationLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { /* the session itself carries the result; nothing to do here */ }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        statusView = TextView(this).apply { text = "RIGFLOW IDLE" }
        val layout = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            addView(statusView)
            addView(Button(this.context).apply {
                text = "Sign in (session)"
                setOnClickListener { runSessionSave() }
            })
            addView(Button(this.context).apply {
                text = "Check session (cold start)"
                setOnClickListener { runSessionCheck() }
            })
        }
        setContentView(layout)
        when (intent?.getStringExtra("rigflow")) {
            "session" -> {
                Log.i(TAG, "RIGFLOW LAUNCHED session sign-in starting")
                runSessionSave()
            }
            "session-check" -> {
                Log.i(TAG, "RIGFLOW LAUNCHED cold-start session check starting")
                runSessionCheck()
            }
        }
    }

    override fun onDestroy() {
        scenario?.close()
        scenario = null
        super.onDestroy()
    }

    private fun mark(marker: String) {
        Log.i(TAG, "RIGFLOW $marker")
        runOnUiThread { statusView.text = "RIGFLOW $marker" }
    }

    private fun errorChain(e: Exception): String =
        generateSequence<Throwable>(e) { it.cause }
            .map { "${it.javaClass.simpleName}: ${it.message}" }
            .joinToString(" <- ")

    /** Open an association session and hand the connected client to [block]. */
    private fun withClient(block: (MobileWalletAdapterClient) -> Unit) {
        val sc = LocalAssociationScenario(CLIENT_TIMEOUT_MS)
        scenario = sc
        val intent = LocalAssociationIntentCreator.createAssociationIntent(null, sc.port, sc.session)
        associationLauncher.launch(intent)
        val client = sc.start().get(45, TimeUnit.SECONDS)
        try {
            block(client)
        } finally {
            scenario?.close()
            scenario = null
        }
    }

    private fun runSessionSave() {
        thread(name = "rig-session-save") {
            try {
                withClient { client ->
                    // The Java clientlib's 4th authorize argument is a
                    // CLUSTER name ("devnet"), not a chain identifier
                    // (root-caused in the defective build's CI runs).
                    val auth = client.authorize(
                        Uri.parse("https://example.com"),
                        Uri.parse("favicon.ico"),
                        "Rig Dapp Session",
                        "devnet"
                    ).get(45, TimeUnit.SECONDS)
                    getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                        .edit().putString(WRITE_KEY, auth.authToken).commit()
                    mark("SESSION_SAVED account=${auth.accounts.firstOrNull()?.publicKey?.size ?: 0}B")
                }
            } catch (e: Exception) {
                mark("SESSION_SAVE_FAIL (${errorChain(e)})")
            }
        }
    }

    private fun runSessionCheck() {
        thread(name = "rig-session-check") {
            // THE HAND-OFF: the cold start looks for the session under
            // BuildConfig.SESSION_READ_KEY. In the loss flavour that
            // key was never written — the sign-in persisted under
            // WRITE_KEY and the hand-off reads somewhere else.
            val token = getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                .getString(BuildConfig.SESSION_READ_KEY, null)
            if (token.isNullOrBlank()) {
                mark("SESSION_LOST no persisted token under the key the cold start reads ('${BuildConfig.SESSION_READ_KEY}') — the sign-in's hand-off never landed")
                return@thread
            }
            try {
                withClient { client ->
                    val auth = client.reauthorize(
                        Uri.parse("https://example.com"),
                        Uri.parse("favicon.ico"),
                        "Rig Dapp Session",
                        token
                    ).get(45, TimeUnit.SECONDS)
                    mark("SESSION_ALIVE reauthorized account=${auth.accounts.firstOrNull()?.publicKey?.size ?: 0}B")
                }
            } catch (e: Exception) {
                mark("SESSION_LOST reauthorize rejected (${errorChain(e)})")
            }
        }
    }

    companion object {
        private const val TAG = "RigFlow"
        private const val CLIENT_TIMEOUT_MS = 90_000
        private const val PREFS = "rig_session"
        private const val WRITE_KEY = "auth_token"
    }
}
