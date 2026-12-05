package com.raaru.shipkit.rigdapp

import android.net.Uri
import android.util.Log
import com.solana.mobilewalletadapter.clientlib.ActivityResultSender
import com.solana.mobilewalletadapter.clientlib.ConnectionIdentity
import com.solana.mobilewalletadapter.clientlib.MobileWalletAdapter
import com.solana.mobilewalletadapter.clientlib.TransactionResult
import com.solana.mobilewalletadapter.clientlib.successPayload
import org.bouncycastle.crypto.params.Ed25519PublicKeyParameters
import org.bouncycastle.crypto.signers.Ed25519Signer

/**
 * The conforming flow, in the order a store reviewer walks it:
 * connect → sign message → sign transaction → sign-and-send.
 * Every leg writes its own RIGFLOW marker with its own verdict; a leg
 * that cannot run says why instead of silently passing.
 */
class RigFlow {

    private val adapter = MobileWalletAdapter(
        connectionIdentity = ConnectionIdentity(
            identityUri = Uri.parse("https://example.com"),
            iconUri = Uri.parse("favicon.ico"),
            identityName = "Rig Dapp Conforming"
        )
    )

    private fun mark(marker: String, onStatus: (String) -> Unit) {
        Log.i(TAG, "RIGFLOW $marker")
        onStatus("RIGFLOW $marker")
    }

    suspend fun runFull(sender: ActivityResultSender, onStatus: (String) -> Unit) {
        // ---- Leg 1: connect ----------------------------------------
        val connectResult = adapter.connect(sender)
        val account = when (connectResult) {
            is TransactionResult.Success -> connectResult.authResult.accounts.firstOrNull()?.publicKey
            else -> null
        }
        if (account == null) {
            mark("CONNECT_FAIL ${connectResult.javaClass.simpleName}", onStatus)
            return
        }
        mark("CONNECTED account=${account.size}B", onStatus)

        // ---- Leg 2: sign message, current two-argument shape -------
        val message = "ship-kit rig conforming sign-in".toByteArray()
        var signOk = false
        val signResult = runCatching {
            adapter.transact(sender) {
                signMessagesDetached(arrayOf(message), arrayOf(account))
            }
        }
        when (val r = signResult.getOrNull()) {
            is TransactionResult.Success -> {
                val sig = r.successPayload?.messages?.firstOrNull()?.signatures?.firstOrNull()
                signOk = sig != null && verify(account, message, sig)
                mark(if (signOk) "SIGN_OK signature verified on-device" else "SIGN_FAIL bad or missing signature", onStatus)
            }
            else -> mark("SIGN_FAIL ${r?.javaClass?.simpleName ?: signResult.exceptionOrNull()?.javaClass?.simpleName}", onStatus)
        }
        if (!signOk) return

        // ---- Leg 3: sign a transaction ------------------------------
        val tx = buildTransferTx(account)
        val txResult = runCatching {
            adapter.transact(sender) {
                signTransactions(arrayOf(tx))
            }
        }
        when (val r = txResult.getOrNull()) {
            is TransactionResult.Success -> {
                val signedTx = r.successPayload?.signedPayloads?.firstOrNull()
                val ok = signedTx != null && verifyTxSignature(account, signedTx)
                mark(if (ok) "SIGN_TX_OK signature verified on-device" else "SIGN_TX_FAIL bad or missing signed payload", onStatus)
            }
            else -> mark("SIGN_TX_FAIL ${r?.javaClass?.simpleName ?: txResult.exceptionOrNull()?.javaClass?.simpleName}", onStatus)
        }

        // ---- Leg 4: sign and send -----------------------------------
        // The rig wallet is offline and answers NOT SUBMITTED after
        // signing — the truthful rig outcome. This leg passes when
        // the wallet's answer is a signature with an honest
        // not-submitted status, and fails on silence or garbage.
        val sendResult = runCatching {
            adapter.transact(sender) {
                signAndSendTransactions(arrayOf(buildTransferTx(account)))
            }
        }
        when (val r = sendResult.getOrNull()) {
            is TransactionResult.Success -> {
                val sigs = r.successPayload?.signatures
                mark(if (!sigs.isNullOrEmpty()) "SIGNANDSEND_OK" else "SIGNANDSEND_FAIL empty signatures", onStatus)
            }
            is TransactionResult.Failure -> {
                // A wallet that signs but does not submit answers with
                // the protocol's not-submitted error (-4, "transactions
                // not submitted") — surfaced by clientlib-ktx as a
                // JsonRpc20RemoteException, not a typed exception. That
                // error IS the honest rig outcome; anything else fails.
                val text = "${r.e.javaClass.name}: ${r.e.message}"
                if (text.contains("NotSubmitted") || text.lowercase().contains("not submitted")) {
                    mark("SIGNANDSEND_NOT_SUBMITTED signed, honestly not sent (offline rig)", onStatus)
                } else {
                    mark("SIGNANDSEND_FAIL ${r.e.message}", onStatus)
                }
            }
            else -> mark("SIGNANDSEND_FAIL ${r?.javaClass?.simpleName ?: sendResult.exceptionOrNull()?.javaClass?.simpleName}", onStatus)
        }
        mark("FLOW_COMPLETE", onStatus)
    }

    private fun verify(publicKey: ByteArray, message: ByteArray, signature: ByteArray): Boolean =
        try {
            val verifier = Ed25519Signer()
            verifier.init(false, Ed25519PublicKeyParameters(publicKey))
            verifier.update(message, 0, message.size)
            verifier.verifySignature(signature)
        } catch (e: Exception) {
            false
        }

    private fun verifyTxSignature(account: ByteArray, signedTx: ByteArray): Boolean {
        // Layout: shortvec(sigCount) | sigs(64B each) | message.
        var i = 0
        var sigCount = 0
        var shift = 0
        while (true) {
            val b = signedTx[i].toInt() and 0xff
            sigCount = sigCount or ((b and 0x7f) shl shift)
            i++
            if (b and 0x80 == 0) break
            shift += 7
        }
        if (sigCount < 1) return false
        val sig = signedTx.copyOfRange(i, i + 64)
        if (sig.all { it == 0.toByte() }) return false
        val message = signedTx.copyOfRange(i + sigCount * 64, signedTx.size)
        return verify(account, message, sig)
    }

    /** A minimal legacy SystemProgram transfer: our account pays itself 5000 lamports.
     *  Blockhash is zeroed — signing does not validate it, and the rig never submits. */
    private fun buildTransferTx(account: ByteArray): ByteArray {
        val systemProgram = ByteArray(32)
        val out = mutableListOf<Byte>()
        fun add(bytes: ByteArray) = bytes.forEach { out.add(it) }
        fun addByte(v: Int) = out.add(v.toByte())
        // signature count + placeholder
        addByte(1)
        add(ByteArray(64))
        // message header: 1 signer, 0 readonly signers, 1 readonly non-signer
        addByte(1); addByte(0); addByte(1)
        // account keys: [our account, system program]
        addByte(2)
        add(account)
        add(systemProgram)
        // recent blockhash (zeroed — rig only)
        add(ByteArray(32))
        // instructions: 1 instruction — programIdIndex 1, accounts [0], data = transfer(5000)
        addByte(1)
        addByte(1)
        addByte(1); addByte(0)
        val data = ByteArray(12)
        data[0] = 2 // SystemProgram::Transfer discriminator (u32 LE)
        var lamports = 5000L
        for (k in 0 until 8) {
            data[4 + k] = (lamports and 0xff).toByte()
            lamports = lamports shr 8
        }
        addByte(data.size)
        add(data)
        return out.toByteArray()
    }

    companion object {
        const val TAG = "RigFlow"
    }
}
