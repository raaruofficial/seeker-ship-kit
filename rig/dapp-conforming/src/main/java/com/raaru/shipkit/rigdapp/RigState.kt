package com.raaru.shipkit.rigdapp

import android.content.Context
import android.util.Log

/**
 * Persisted-state rig for the harness's UPGRADE leg.
 *
 * v1 (rigflow=persist) writes a known token to SharedPreferences —
 * the stand-in for everything a real app must not lose across an
 * upgrade (sessions, settings, local records). v2
 * (rigflow=persist-check) reads it back:
 *
 *   token present and intact → RIGFLOW STATE_SURVIVED
 *   token gone or different  → RIGFLOW STATE_LOST
 *
 * The `wipe` flavour's BuildConfig.WIPE_ON_UPGRADE makes the check
 * clear the preferences first — a bad migration, deliberately
 * shipped as the upgrade leg's negative control. The harness must
 * grade the standard flavour SURVIVED and the wipe flavour LOST.
 */
object RigState {
    private const val PREFS = "rig_upgrade_state"
    private const val KEY = "state_token"
    const val TOKEN = "SHIPKIT-UPGRADE-TOKEN-V1"

    fun write(context: Context): String {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .edit().putString(KEY, TOKEN).commit()
        val marker = "STATE_WRITTEN token=$TOKEN"
        Log.i(RigFlow.TAG, "RIGFLOW $marker")
        return marker
    }

    fun check(context: Context): String {
        val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        if (BuildConfig.WIPE_ON_UPGRADE) {
            // THE BAD MIGRATION (wipe flavour only): the upgrade
            // "migration" wipes the store it was supposed to carry.
            prefs.edit().clear().commit()
            Log.i(RigFlow.TAG, "RIGFLOW WIPE_ON_UPGRADE applied — persisted state cleared by the migration")
        }
        val found = prefs.getString(KEY, null)
        val marker = if (found == TOKEN) "STATE_SURVIVED token=$found" else "STATE_LOST found=${found ?: "none"}"
        Log.i(RigFlow.TAG, "RIGFLOW $marker")
        return marker
    }
}
