package com.raaru.shipkit.rigwallet

import android.app.Activity
import android.content.Intent
import android.os.Bundle
import android.util.Log
import android.widget.TextView
import com.solana.mobilewalletadapter.common.ProtocolContract
import com.solana.mobilewalletadapter.walletlib.association.AssociationUri
import com.solana.mobilewalletadapter.walletlib.authorization.AuthIssuerConfig
import com.solana.mobilewalletadapter.walletlib.protocol.MobileWalletAdapterConfig
import com.solana.mobilewalletadapter.walletlib.scenario.AuthorizeRequest
import com.solana.mobilewalletadapter.walletlib.scenario.AuthorizedAccount
import com.solana.mobilewalletadapter.walletlib.scenario.LocalScenario
import com.solana.mobilewalletadapter.walletlib.scenario.ReauthorizeRequest
import com.solana.mobilewalletadapter.walletlib.scenario.Scenario
import com.solana.mobilewalletadapter.walletlib.scenario.SignAndSendTransactionsRequest
import com.solana.mobilewalletadapter.walletlib.scenario.SignMessagesRequest
import com.solana.mobilewalletadapter.walletlib.scenario.SignTransactionsRequest

/**
 * The rig wallet: a stock walletlib endpoint that AUTO-APPROVES every
 * well-formed request and lets walletlib itself reject malformed
 * ones. It exists so the reviewer harness has a real protocol
 * counterparty — the wallet-intent handling lives in this process,
 * so no in-process fake can substitute for it.
 *
 * Every request it completes or refuses is logged under RIGWALLET so
 * the harness can grade from logcat, not from screen scrapes.
 */
class RigWalletActivity : Activity() {

    private var scenario: Scenario? = null
    private lateinit var statusView: TextView

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        statusView = TextView(this).apply { text = "Ship Kit Rig Wallet — idle" }
        setContentView(statusView)
        if (intent?.data != null) {
            startScenario(intent)
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        if (intent.data != null) startScenario(intent)
    }

    override fun onDestroy() {
        scenario?.close()
        scenario = null
        super.onDestroy()
    }

    private fun startScenario(launchIntent: Intent) {
        val associationUri = AssociationUri.parse(launchIntent.data!!)
        if (associationUri == null) {
            Log.e(TAG, "RIGWALLET BAD_ASSOCIATION_URI")
            finish()
            return
        }
        statusView.text = "Ship Kit Rig Wallet — session starting"
        Log.i(TAG, "RIGWALLET ASSOCIATION uri=$associationUri type=${associationUri.javaClass.simpleName}")
        scenario = try {
            associationUri.createScenario(
            applicationContext,
            MobileWalletAdapterConfig(
                10,
                10,
                arrayOf<Any>(MobileWalletAdapterConfig.LEGACY_TRANSACTION_VERSION, 0, 1),
                LOW_POWER_NO_CONNECTION_TIMEOUT_MS,
                arrayOf(
                    ProtocolContract.FEATURE_ID_SIGN_TRANSACTIONS,
                    ProtocolContract.FEATURE_ID_SIGN_IN_WITH_SOLANA
                )
            ),
            AuthIssuerConfig("ship-kit-rig-wallet"),
            RigCallbacks()
            ).also {
                Log.i(TAG, "RIGWALLET SCENARIO_START type=${it.javaClass.simpleName}")
                it.start()
            }
        } catch (e: Exception) {
            Log.e(TAG, "RIGWALLET SCENARIO_CREATE_FAILED ${e.javaClass.simpleName}: ${e.message}")
            null
        }
    }

    private inner class RigCallbacks : LocalScenario.Callbacks {
        override fun onScenarioReady() { Log.i(TAG, "RIGWALLET SCENARIO_READY") }
        override fun onScenarioServingClients() { Log.i(TAG, "RIGWALLET SERVING_CLIENTS") }
        override fun onScenarioServingComplete() {
            Log.i(TAG, "RIGWALLET SERVING_COMPLETE")
            scenario?.close()
        }

        override fun onScenarioComplete() { Log.i(TAG, "RIGWALLET SCENARIO_COMPLETE") }
        override fun onScenarioError() { Log.e(TAG, "RIGWALLET SCENARIO_ERROR") }
        override fun onScenarioTeardownComplete() {
            Log.i(TAG, "RIGWALLET TEARDOWN_COMPLETE")
            runOnUiThread {
                setResult(RESULT_OK)
                finish()
            }
        }

        override fun onAuthorizeRequest(request: AuthorizeRequest) {
            // The 7-argument AuthorizedAccount shape the estate's own
            // CI mock wallet is compile-proven against (walletlib 2.1.0).
            val account = AuthorizedAccount(
                RigKeys.publicKey,
                RigBase58.encode(RigKeys.publicKey),
                "base58",
                "Rig Account",
                null,
                null,
                null
            )
            Log.i(TAG, "RIGWALLET AUTHORIZE accounts=1")
            request.completeWithAuthorize(
                arrayOf(account),
                null,
                AUTHORIZATION_SCOPE,
                null
            )
        }

        override fun onReauthorizeRequest(request: ReauthorizeRequest) {
            Log.i(TAG, "RIGWALLET REAUTHORIZE")
            request.completeWithReauthorize()
        }

        override fun onSignMessagesRequest(request: SignMessagesRequest) {
            // walletlib only constructs this request when the call
            // carried BOTH payloads and the authorized addresses —
            // the current two-argument shape. A legacy one-argument
            // call dies in the server before it can ever reach here;
            // that rejection is the defective build's failure signature.
            val signed = Array(request.payloads.size) { i -> RigKeys.sign(request.payloads[i]) }
            Log.i(TAG, "RIGWALLET SIGN_MESSAGES count=${signed.size}")
            request.completeWithSignedPayloads(signed)
        }

        override fun onSignTransactionsRequest(request: SignTransactionsRequest) {
            val signed = arrayOfNulls<ByteArray>(request.payloads.size)
            var allValid = true
            for (i in request.payloads.indices) {
                signed[i] = RigTxSigner.signTransaction(request.payloads[i])
                if (signed[i] == null) allValid = false
            }
            if (allValid) {
                Log.i(TAG, "RIGWALLET SIGN_TRANSACTIONS count=${signed.size}")
                @Suppress("UNCHECKED_CAST")
                request.completeWithSignedPayloads(signed as Array<ByteArray>)
            } else {
                Log.e(TAG, "RIGWALLET SIGN_TRANSACTIONS_INVALID")
                request.completeWithInvalidPayloads(BooleanArray(request.payloads.size) { signed[it] != null })
            }
        }

        override fun onSignAndSendTransactionsRequest(request: SignAndSendTransactionsRequest) {
            // The rig is offline: it signs and reports NOT SUBMITTED —
            // the truthful answer, and the dApp side of the harness
            // grades it as a signed-not-sent result, never as a send.
            val sigs = arrayOfNulls<ByteArray>(request.payloads.size)
            var allValid = true
            for (i in request.payloads.indices) {
                sigs[i] = RigTxSigner.signatureFor(request.payloads[i])
                if (sigs[i] == null) allValid = false
            }
            if (allValid) {
                Log.i(TAG, "RIGWALLET SIGN_AND_SEND_NOT_SUBMITTED count=${sigs.size}")
                @Suppress("UNCHECKED_CAST")
                request.completeWithNotSubmitted(sigs as Array<ByteArray>)
            } else {
                Log.e(TAG, "RIGWALLET SIGN_AND_SEND_INVALID")
                request.completeWithInvalidSignatures(BooleanArray(request.payloads.size) { sigs[it] != null })
            }
        }

        override fun onDeauthorizedEvent(event: com.solana.mobilewalletadapter.walletlib.scenario.DeauthorizedEvent) {
            Log.i(TAG, "RIGWALLET DEAUTHORIZED")
        }

        override fun onLowPowerAndNoConnection() {
            Log.w(TAG, "RIGWALLET LOW_POWER_NO_CONNECTION")
        }
    }

    companion object {
        private const val TAG = "RigWallet"
        private const val LOW_POWER_NO_CONNECTION_TIMEOUT_MS = 3000L
        private val AUTHORIZATION_SCOPE = "ship-kit-rig-wallet".toByteArray()
    }
}
