package com.raaru.shipkit.scaffold.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.raaru.shipkit.scaffold.wallet.WalletManager
import com.raaru.shipkit.scaffold.wallet.WalletUiState
import com.solana.mobilewalletadapter.clientlib.ActivityResultSender
import kotlinx.coroutines.launch

/**
 * The template's one screen. The [sender] arrives from MainActivity —
 * this composable never constructs an ActivityResultSender (doing so
 * inside a tap handler was the scaffold defect's runtime half: the
 * constructor registers an ActivityResultLauncher, which throws once
 * the activity is STARTED).
 */
@Composable
fun WalletScreen(sender: ActivityResultSender) {
    val walletManager = remember { WalletManager() }
    val state by walletManager.uiState.collectAsState()
    val scope = rememberCoroutineScope()

    Surface(modifier = Modifier.fillMaxSize()) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(24.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            Text("Ship Kit Scaffold", style = MaterialTheme.typography.headlineSmall)
            Text(
                when (val s = state) {
                    is WalletUiState.Disconnected -> "Status: disconnected"
                    is WalletUiState.Working -> "Status: waiting for wallet…"
                    is WalletUiState.Connected -> "Status: connected\n${s.publicKeyBase58}"
                    is WalletUiState.Signed -> "Status: signed\n${s.signatureBase58}"
                    is WalletUiState.Error -> "Status: error — ${s.message}"
                }
            )
            Button(
                onClick = { scope.launch { walletManager.connect(sender) } },
                enabled = state !is WalletUiState.Working
            ) { Text("Connect wallet") }
            Button(
                onClick = { scope.launch { walletManager.signMessage(sender, "Ship Kit Scaffold sign-in") } },
                enabled = state is WalletUiState.Connected
            ) { Text("Sign message") }
            Button(
                onClick = { scope.launch { walletManager.disconnect(sender) } },
                enabled = state is WalletUiState.Connected || state is WalletUiState.Signed
            ) { Text("Disconnect") }
        }
    }
}
