package com.raaru.shipkit.rigwallet

import org.bouncycastle.crypto.generators.Ed25519KeyPairGenerator
import org.bouncycastle.crypto.params.Ed25519KeyGenerationParameters
import org.bouncycastle.crypto.params.Ed25519PrivateKeyParameters
import org.bouncycastle.crypto.params.Ed25519PublicKeyParameters
import org.bouncycastle.crypto.signers.Ed25519Signer
import java.security.SecureRandom

/**
 * The rig wallet's one account. A fresh Ed25519 keypair per wallet
 * process — the rig grades protocol shapes, not key custody, so no
 * persistence is wanted (a stale key across runs would only confuse
 * the evidence).
 */
object RigKeys {
    private val keyPair by lazy {
        val gen = Ed25519KeyPairGenerator()
        gen.init(Ed25519KeyGenerationParameters(SecureRandom()))
        gen.generateKeyPair()
    }

    val publicKey: ByteArray
        get() = (keyPair.public as Ed25519PublicKeyParameters).encoded

    fun sign(message: ByteArray): ByteArray {
        val signer = Ed25519Signer()
        signer.init(true, keyPair.private as Ed25519PrivateKeyParameters)
        signer.update(message, 0, message.size)
        return signer.generateSignature()
    }
}

/** Solana transaction signing for the rig: locate our key among the
 *  message's account keys, sign the message bytes, write the signature
 *  into the matching slot. Returns null when our key is not a signer. */
object RigTxSigner {
    private fun readShortvec(bytes: ByteArray, start: Int): Pair<Int, Int> {
        var value = 0
        var shift = 0
        var i = start
        while (true) {
            val b = bytes[i].toInt() and 0xff
            value = value or ((b and 0x7f) shl shift)
            i++
            if (b and 0x80 == 0) break
            shift += 7
        }
        return value to i
    }

    fun signTransaction(tx: ByteArray): ByteArray? {
        val (sigCount, sigsStart) = readShortvec(tx, 0)
        val messageStart = sigsStart + sigCount * 64
        if (messageStart + 3 > tx.size) return null
        val numSigners = tx[messageStart].toInt() and 0xff
        val (numKeys, keysStart) = readShortvec(tx, messageStart + 3)
        var keyIndex = -1
        for (k in 0 until numKeys) {
            val keyOff = keysStart + k * 32
            if (keyOff + 32 > tx.size) return null
            if (tx.copyOfRange(keyOff, keyOff + 32).contentEquals(RigKeys.publicKey)) {
                keyIndex = k
                break
            }
        }
        if (keyIndex < 0 || keyIndex >= numSigners || keyIndex >= sigCount) return null
        val message = tx.copyOfRange(messageStart, tx.size)
        val signature = RigKeys.sign(message)
        val signed = tx.copyOf()
        signature.copyInto(signed, sigsStart + keyIndex * 64)
        return signed
    }

    /** The signature our key produced for a transaction (for sign-and-send replies). */
    fun signatureFor(tx: ByteArray): ByteArray? {
        val signed = signTransaction(tx) ?: return null
        val (sigCount, sigsStart) = readShortvec(signed, 0)
        if (sigCount == 0) return null
        // Our signature lives in the slot matching our key index; the
        // first non-zero slot belonging to us is found by re-deriving:
        // sign the message again (Ed25519 is deterministic).
        val messageStart = sigsStart + sigCount * 64
        return RigKeys.sign(signed.copyOfRange(messageStart, signed.size))
    }
}
