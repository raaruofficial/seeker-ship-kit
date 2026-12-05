package com.raaru.shipkit.scaffold.wallet

import android.net.Uri
import com.raaru.shipkit.scaffold.util.Base58
import com.solana.mobilewalletadapter.clientlib.ActivityResultSender
import com.solana.mobilewalletadapter.clientlib.ConnectionIdentity
import com.solana.mobilewalletadapter.clientlib.MobileWalletAdapter
import com.solana.mobilewalletadapter.clientlib.TransactionResult
// THE IMPORT WHOSE ABSENCE BROKE ALL THREE FIRST BUILDS (Oct 2026):
// successPayload is an EXTENSION property on TransactionResult, not a
// member. Without this import the sign paths below do not compile —
// the scaffold CI greps for this exact line so the defect can never
// silently return.
import com.solana.mobilewalletadapter.clientlib.successPayload
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/** UI-facing wallet state for the template. */
sealed interface WalletUiState {
    data object Disconnected : WalletUiState
    data object Working : WalletUiState
    data class Connected(val publicKeyBase58: String) : WalletUiState
    data class Signed(val signatureBase58: String) : WalletUiState
    data class Error(val message: String) : WalletUiState
}

/**
 * The template wallet layer — the compile-correct, store-survivable
 * shape every estate title starts from:
 *
 *  - the [ActivityResultSender] is RECEIVED, never constructed here
 *    (MainActivity owns the single instance — see its header);
 *  - sign-in/message signing goes through `transact` +
 *    `signMessagesDetached(messages, addresses)` — the CURRENT
 *    two-argument shape. The legacy one-argument shape is what got
 *    VOIDRUNNER v1.0.12 rejected at store review (reviewers could not
 *    complete the wallet flow); the reviewer harness in this kit
 *    carries a defective build proving the difference;
 *  - the connected public key is cached in a field BEFORE the state
 *    moves to Working, so state restores never read it back out of a
 *    transient UI state (estate fix F-04).
 *
 * Production hardening (wallet-abandonment reconciliation, bounded
 * refire, generation claims) is a documented layer on top of this
 * template — see docs/PLATFORM-FRAMEWORK.md. Do not improvise it per
 * title; apply the kit's layer.
 */
class WalletManager {

    private val walletAdapter = MobileWalletAdapter(
        connectionIdentity = ConnectionIdentity(
            identityUri = Uri.parse("https://example.com"),
            iconUri = Uri.parse("favicon.ico"),
            identityName = "Ship Kit Scaffold"
        )
    )

    private val _uiState = MutableStateFlow<WalletUiState>(WalletUiState.Disconnected)
    val uiState: StateFlow<WalletUiState> = _uiState.asStateFlow()

    private var cachedPublicKeyBase58: String? = null

    /** Persist across restarts to skip the approval sheet on later launches. */
    var persistedAuthToken: String?
        get() = walletAdapter.authToken
        set(value) {
            walletAdapter.authToken = value
        }

    suspend fun connect(sender: ActivityResultSender) {
        _uiState.value = WalletUiState.Working
        when (val result = walletAdapter.connect(sender)) {
            is TransactionResult.Success -> {
                val pubkey = result.authResult.accounts.firstOrNull()?.publicKey
                if (pubkey == null) {
                    _uiState.value = WalletUiState.Error("Wallet returned no accounts")
                } else {
                    val base58 = Base58.encode(pubkey)
                    cachedPublicKeyBase58 = base58
                    _uiState.value = WalletUiState.Connected(base58)
                }
            }
            is TransactionResult.NoWalletFound ->
                _uiState.value = WalletUiState.Error("No MWA-compatible wallet found on this device")
            is TransactionResult.Failure ->
                _uiState.value = WalletUiState.Error(result.e.message ?: "Wallet connection failed")
        }
    }

    suspend fun signMessage(sender: ActivityResultSender, message: String) {
        cachedPublicKeyBase58 = (_uiState.value as? WalletUiState.Connected)?.publicKeyBase58
            ?: cachedPublicKeyBase58
        _uiState.value = WalletUiState.Working
        val result = runCatching {
            walletAdapter.transact(sender) { authResult ->
                val account = authResult.accounts.first().publicKey
                // The current shape: messages AND the authorized
                // addresses they are signed for. Never the legacy
                // one-argument call.
                signMessagesDetached(arrayOf(message.toByteArray()), arrayOf(account))
            }
        }.getOrElse { e ->
            restoreConnectedState()
            _uiState.value = WalletUiState.Error(e.message ?: "Sign request failed")
            return
        }
        when (result) {
            is TransactionResult.Success -> {
                val sig = result.successPayload?.messages?.firstOrNull()?.signatures?.firstOrNull()
                restoreConnectedState()
                if (sig != null) {
                    _uiState.value = WalletUiState.Signed(Base58.encode(sig))
                } else {
                    _uiState.value = WalletUiState.Error("Wallet returned an empty signature")
                }
            }
            is TransactionResult.NoWalletFound -> {
                restoreConnectedState()
                _uiState.value = WalletUiState.Error("No MWA-compatible wallet found on this device")
            }
            is TransactionResult.Failure -> {
                restoreConnectedState()
                _uiState.value = WalletUiState.Error(result.e.message ?: "Sign request failed")
            }
        }
    }

    suspend fun disconnect(sender: ActivityResultSender) {
        runCatching { walletAdapter.disconnect(sender) }
        cachedPublicKeyBase58 = null
        _uiState.value = WalletUiState.Disconnected
    }

    private fun restoreConnectedState() {
        val pk = cachedPublicKeyBase58
        _uiState.value = if (pk != null) WalletUiState.Connected(pk) else WalletUiState.Disconnected
    }
}
