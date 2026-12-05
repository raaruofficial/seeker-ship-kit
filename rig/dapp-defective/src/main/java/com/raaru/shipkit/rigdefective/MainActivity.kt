package com.raaru.shipkit.rigdefective

import android.net.Uri
import android.os.Bundle
import android.util.Base64
import android.util.Log
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import androidx.activity.ComponentActivity
import androidx.activity.result.contract.ActivityResultContracts
import com.solana.mobilewalletadapter.clientlib.protocol.MobileWalletAdapterClient
import com.solana.mobilewalletadapter.clientlib.scenario.LocalAssociationIntentCreator
import com.solana.mobilewalletadapter.clientlib.scenario.LocalAssociationScenario
import com.solana.mobilewalletadapter.common.ProtocolContract
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.TimeUnit
import kotlin.concurrent.thread

/**
 * THE DEFECT, DELIBERATELY PRESERVED.
 *
 * This build's sign-in flow authorizes correctly, then signs the
 * sign-in message with the LEGACY one-argument shape: a raw
 * `sign_messages` RPC carrying only `payloads` — no `addresses`.
 * That is the adapter mismatch that got VOIDRUNNER v1.0.12 rejected
 * by dApp Store reviewers on 2026-11-01 (QC audit #4): the wallet
 * connection flow could not complete because the sign step spoke a
 * shape current wallets refuse.
 *
 * A current walletlib endpoint rejects the request before it can be
 * served ("request must contain an array of addresses with which to
 * sign messages"). The reviewer harness MUST fail this build with
 * that signature, and MUST pass the conforming build — otherwise the
 * harness proves nothing.
 */
class MainActivity : ComponentActivity() {

    private lateinit var statusView: TextView
    private var scenario: LocalAssociationScenario? = null
    private var pendingClient: MobileWalletAdapterClient? = null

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
                text = "Run defective flow"
                setOnClickListener { runDefectiveFlow() }
            })
        }
        setContentView(layout)
        if (intent?.getStringExtra("rigflow") == "full") {
            Log.i(TAG, "RIGFLOW LAUNCHED first screen rendered")
            runDefectiveFlow()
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

    private fun runDefectiveFlow() {
        thread(name = "rig-defective-flow") {
            try {
                val sc = LocalAssociationScenario(CLIENT_TIMEOUT_MS)
                scenario = sc
                val intent = LocalAssociationIntentCreator.createAssociationIntent(
                    null, sc.port, sc.session
                )
                associationLauncher.launch(intent)
                val clientFuture = sc.start()
                val client = clientFuture.get(45, TimeUnit.SECONDS)
                pendingClient = client

                // The Java clientlib's 4th authorize argument is a
                // CLUSTER name ("devnet"), not a chain identifier —
                // walletlib's server converts cluster→chain and
                // throws "input is not a valid solana cluster" on
                // "solana:devnet", killing the session before the
                // sign leg. (Found in the wallet's own logcat,
                // harness run 47509584306.)
                val auth = client.authorize(
                    Uri.parse("https://example.com"),
                    Uri.parse("favicon.ico"),
                    "Rig Dapp Defective",
                    "devnet"
                ).get(45, TimeUnit.SECONDS)
                mark("CONNECTED account=${auth.accounts.firstOrNull()?.publicKey?.size ?: 0}B")

                // ---- THE LEGACY ONE-ARGUMENT SIGN -------------------
                // params carry payloads ONLY. No addresses. This is
                // the shape a 1.x-era adapter emitted and current
                // wallets reject.
                val message = "ship-kit rig defective sign-in".toByteArray()
                val params = JSONObject()
                params.put(ProtocolContract.PARAMETER_AUTH_TOKEN, auth.authToken)
                val payloads = JSONArray()
                payloads.put(
                    Base64.encodeToString(
                        message,
                        Base64.URL_SAFE or Base64.NO_PADDING or Base64.NO_WRAP
                    )
                )
                params.put(ProtocolContract.PARAMETER_PAYLOADS, payloads)
                // NOTE: PARAMETER_ADDRESSES deliberately absent.

                try {
                    val raw = client.methodCall(
                        ProtocolContract.METHOD_SIGN_MESSAGES, params, CLIENT_TIMEOUT_MS
                    ).get(45, TimeUnit.SECONDS)
                    // If a wallet ever answers this, the rig's premise
                    // is broken — record it loudly as an anomaly.
                    mark("SIGN_ANOMALY legacy shape was answered: $raw")
                } catch (e: Exception) {
                    val chain = generateSequence<Throwable>(e) { it.cause }
                        .map { "${it.javaClass.simpleName}: ${it.message}" }
                        .joinToString(" <- ")
                    mark("SIGN_FAIL legacy one-argument shape rejected ($chain)")
                }
                mark("FLOW_COMPLETE")
            } catch (e: Exception) {
                val chain = generateSequence<Throwable>(e) { it.cause }
                    .map { "${it.javaClass.simpleName}: ${it.message}" }
                    .joinToString(" <- ")
                mark("CONNECT_FAIL ($chain)")
            } finally {
                scenario?.close()
            }
        }
    }

    companion object {
        private const val TAG = "RigFlow"
        private const val CLIENT_TIMEOUT_MS = 90_000
    }
}
