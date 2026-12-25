package com.godstales.app.data

import android.content.Context
import android.content.SharedPreferences
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import org.json.JSONArray
import org.json.JSONObject

data class SavedAccountMeta(
    val godId: String,
    val godname: String,
    val domainName: String,
    val avatarUrl: String,
    val lastUsedAt: Long
)

/**
 * Keystore-backed encrypted credential store for GOD'S TALES Android.
 * - Non-secret remembered account metadata is stored separately from auth tokens.
 * - Auth tokens are encrypted via Android Keystore MasterKey (AES256-GCM).
 * - Never logs raw tokens or passwords.
 */
object SecureAuthStore {
    private const val META_PREFS = "gods_tales_saved_accounts_meta"
    private const val KEY_ACCOUNTS_JSON = "accounts_json"
    private const val SECURE_PREFS = "gods_tales_secure_tokens"
    private const val KEY_ACTIVE_TOKEN = "active_auth_token"
    private const val KEY_TOKEN_PREFIX = "token_"

    private var metaPrefs: SharedPreferences? = null
    private var secretPrefs: SharedPreferences? = null

    fun init(context: Context, legacyPrefs: SharedPreferences? = null) {
        val appCtx = context.applicationContext
        if (metaPrefs == null) {
            metaPrefs = appCtx.getSharedPreferences(META_PREFS, Context.MODE_PRIVATE)
        }
        if (secretPrefs == null) {
            secretPrefs = runCatching {
                val masterKey = MasterKey.Builder(appCtx)
                    .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
                    .build()
                EncryptedSharedPreferences.create(
                    appCtx,
                    SECURE_PREFS,
                    masterKey,
                    EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
                    EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
                )
            }.getOrNull()
        }

        // One-time migration from legacy plaintext SharedPreferences -> Keystore encrypted prefs
        val legacyToken = legacyPrefs?.getString("auth_token", null)
        if (!legacyToken.isNullOrBlank()) {
            saveActiveToken(legacyToken)
            legacyPrefs.edit().remove("auth_token").apply()
        }
    }

    fun getActiveToken(): String? {
        return secretPrefs?.getString(KEY_ACTIVE_TOKEN, null)
    }

    fun saveActiveToken(token: String?) {
        secretPrefs?.edit()?.apply {
            if (token.isNullOrBlank()) remove(KEY_ACTIVE_TOKEN)
            else putString(KEY_ACTIVE_TOKEN, token)
            apply()
        }
    }

    fun saveAccountSession(
        godId: String,
        godname: String,
        domainName: String,
        avatarUrl: String,
        token: String
    ) {
        if (godId.isBlank() || godname.isBlank()) return
        val existing = getSavedAccounts().filterNot { it.godId == godId }.toMutableList()
        existing.add(
            0,
            SavedAccountMeta(
                godId = godId,
                godname = godname,
                domainName = domainName,
                avatarUrl = avatarUrl,
                lastUsedAt = System.currentTimeMillis()
            )
        )
        persistAccounts(existing.take(8))
        secretPrefs?.edit()
            ?.putString("$KEY_TOKEN_PREFIX$godId", token)
            ?.putString(KEY_ACTIVE_TOKEN, token)
            ?.apply()
    }

    fun getTokenForAccount(godId: String): String? {
        if (godId.isBlank()) return null
        return secretPrefs?.getString("$KEY_TOKEN_PREFIX$godId", null)
    }

    fun clearTokenForAccount(godId: String) {
        if (godId.isBlank()) return
        secretPrefs?.edit()?.remove("$KEY_TOKEN_PREFIX$godId")?.apply()
    }

    fun removeAccount(godId: String): List<SavedAccountMeta> {
        val next = getSavedAccounts().filterNot { it.godId == godId }
        persistAccounts(next)
        clearTokenForAccount(godId)
        return next
    }

    fun getSavedAccounts(): List<SavedAccountMeta> {
        val raw = metaPrefs?.getString(KEY_ACCOUNTS_JSON, null) ?: return emptyList()
        return runCatching {
            val arr = JSONArray(raw)
            buildList {
                for (i in 0 until arr.length()) {
                    val obj = arr.optJSONObject(i) ?: continue
                    val id = obj.optString("god_id")
                    val name = obj.optString("godname")
                    if (id.isBlank() || name.isBlank()) continue
                    add(
                        SavedAccountMeta(
                            godId = id,
                            godname = name,
                            domainName = obj.optString("domain_name"),
                            avatarUrl = obj.optString("avatar_url"),
                            lastUsedAt = obj.optLong("last_used_at", 0L)
                        )
                    )
                }
            }
        }.getOrDefault(emptyList())
    }

    private fun persistAccounts(list: List<SavedAccountMeta>) {
        val arr = JSONArray()
        for (item in list) {
            arr.put(
                JSONObject().apply {
                    put("god_id", item.godId)
                    put("godname", item.godname)
                    put("domain_name", item.domainName)
                    put("avatar_url", item.avatarUrl)
                    put("last_used_at", item.lastUsedAt)
                }
            )
        }
        metaPrefs?.edit()?.putString(KEY_ACCOUNTS_JSON, arr.toString())?.apply()
    }
}
