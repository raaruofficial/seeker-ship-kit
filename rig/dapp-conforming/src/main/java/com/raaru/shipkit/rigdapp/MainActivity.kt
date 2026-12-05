package com.raaru.shipkit.rigdapp

import android.os.Bundle
import android.util.Log
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Button
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.solana.mobilewalletadapter.clientlib.ActivityResultSender
import kotlinx.coroutines.launch

/**
 * The conforming rig dApp. Same corrected sender pattern as the
 * scaffold (ComponentActivity, ONE hoisted sender). Its flow —
 * connect, sign message (current two-argument shape, signature
 * verified on-device), sign transaction, sign-and-send — emits
 * RIGFLOW markers to logcat; the reviewer harness grades from those
 * markers and from the captures, never from a screen scrape alone.
 *
 * The harness drives it with:  adb shell am start -n
 * com.raaru.shipkit.rigdapp/.MainActivity --es rigflow <mode>
 *   full          — the six reviewer flows
 *   persist       — upgrade leg: write the persisted-state token (v1)
 *   persist-check — upgrade leg: read it back after upgrade (v2)
 */
class MainActivity : ComponentActivity() {
    private lateinit var sender: ActivityResultSender

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        sender = ActivityResultSender(this)
        val mode = intent?.getStringExtra("rigflow") ?: ""
        setContent { RigScreen(sender = sender, mode = mode) }
    }
}

@Composable
fun RigScreen(sender: ActivityResultSender, mode: String) {
    val flow = remember { RigFlow() }
    var status by remember { mutableStateOf("RIGFLOW IDLE") }
    val scope = rememberCoroutineScope()
    val context = androidx.compose.ui.platform.LocalContext.current

    LaunchedEffect(mode) {
        when (mode) {
            "full" -> {
                Log.i(RigFlow.TAG, "RIGFLOW LAUNCHED first screen rendered")
                flow.runFull(sender) { status = it }
            }
            "persist" -> status = "RIGFLOW " + RigState.write(context)
            "persist-check" -> status = "RIGFLOW " + RigState.check(context)
        }
    }

    Column(
        modifier = Modifier.fillMaxSize().padding(24.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Text("Rig Dapp — Conforming")
        Text(status)
        Button(onClick = { scope.launch { flow.runFull(sender) { status = it } } }) {
            Text("Run full flow")
        }
    }
}
