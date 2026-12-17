package `in`.hotspotde.waotp

import android.content.Context
import android.content.SharedPreferences
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import java.io.File
import java.util.UUID
import org.json.JSONObject

/**
 * Setup values entered once in the app. The shared secret lives in
 * EncryptedSharedPreferences (Android Keystore-backed) and is handed to
 * the Node side only via a private config.json in filesDir. It is never
 * logged, never put in intents, and must never be sent in chat.
 */
object AppConfig {
    private const val PREFS = "waotp-secure-prefs"
    const val DEFAULT_WORKER_URL = "https://hotspotde-api.rajesh-b8a.workers.dev"

    private fun prefs(context: Context): SharedPreferences {
        val masterKey = MasterKey.Builder(context)
            .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
            .build()
        return EncryptedSharedPreferences.create(
            context,
            PREFS,
            masterKey,
            EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
            EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM,
        )
    }

    fun save(context: Context, pairPhone: String, workerUrl: String, apiSecret: String) {
        prefs(context).edit()
            .putString("pairPhone", pairPhone.filter { it.isDigit() })
            .putString("workerUrl", workerUrl.trim().trimEnd('/'))
            .putString("apiSecret", apiSecret)
            .apply()
    }

    fun pairPhone(context: Context): String = prefs(context).getString("pairPhone", "") ?: ""
    fun workerUrl(context: Context): String =
        prefs(context).getString("workerUrl", DEFAULT_WORKER_URL) ?: DEFAULT_WORKER_URL
    fun apiSecret(context: Context): String = prefs(context).getString("apiSecret", "") ?: ""
    fun isConfigured(context: Context): Boolean =
        pairPhone(context).length >= 12 && apiSecret(context).length >= 16

    fun deviceId(context: Context): String {
        val p = prefs(context)
        var id = p.getString("deviceId", null)
        if (id == null) {
            id = UUID.randomUUID().toString()
            p.edit().putString("deviceId", id).apply()
        }
        return id
    }

    fun authDir(context: Context): File = File(context.filesDir, "auth_info")
    fun statusFile(context: Context): File = File(context.filesDir, "status.json")
    fun nodeProjectDir(context: Context): File = File(context.filesDir, "nodejs-project")

    /** Write the private config the Node side reads at startup. */
    fun writeNodeConfig(context: Context): File {
        val json = JSONObject()
            .put("workerUrl", workerUrl(context))
            .put("apiSecret", apiSecret(context))
            .put("pairPhone", pairPhone(context))
            .put("authDir", authDir(context).absolutePath)
            .put("statusFile", statusFile(context).absolutePath)
            .put("deviceId", deviceId(context))
            .put("appVersion", BuildConfig.VERSION_NAME)
        val file = File(context.filesDir, "config.json")
        file.writeText(json.toString())
        return file
    }
}
