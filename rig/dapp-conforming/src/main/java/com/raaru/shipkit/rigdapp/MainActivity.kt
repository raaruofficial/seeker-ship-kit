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
 * com.raaru.shipkit.rigdapp/.MainActivity --es rigflow full
 */
class MainActivity : ComponentActivity() {
    private lateinit var sender: ActivityResultSender

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        sender = ActivityResultSender(this)
        val autorun = intent?.getStringExtra("rigflow") == "full"
        setContent { RigScreen(sender = sender, autorun = autorun) }
    }
}

@Composable
fun RigScreen(sender: ActivityResultSender, autorun: Boolean) {
    val flow = remember { RigFlow() }
    var status by remember { mutableStateOf("RIGFLOW IDLE") }
    val scope = rememberCoroutineScope()

    LaunchedEffect(autorun) {
        if (autorun) {
            Log.i(RigFlow.TAG, "RIGFLOW LAUNCHED first screen rendered")
            flow.runFull(sender) { status = it }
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
