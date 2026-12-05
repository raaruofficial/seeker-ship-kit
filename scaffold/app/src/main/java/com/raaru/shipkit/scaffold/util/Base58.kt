package com.raaru.shipkit.scaffold.util

/** Minimal Base58 (Bitcoin alphabet) encoder, as used across the estate's shells. */
object Base58 {
    private const val ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz"

    fun encode(input: ByteArray): String {
        if (input.isEmpty()) return ""
        var zeros = 0
        while (zeros < input.size && input[zeros] == 0.toByte()) zeros++
        val digits = IntArray(input.size * 138 / 100 + 2)
        var digitCount = 0
        for (i in zeros until input.size) {
            var carry = input[i].toInt() and 0xff
            var j = 0
            var k = digitCount
            while (j < k || carry != 0) {
                carry += digits[j] * 256
                digits[j] = carry % 58
                carry /= 58
                j++
                if (j > k) k = j
            }
            digitCount = k
        }
        val sb = StringBuilder()
        repeat(zeros) { sb.append('1') }
        for (i in digitCount - 1 downTo 0) sb.append(ALPHABET[digits[i]])
        return sb.toString()
    }
}
