package `in`.hotspotde.host

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.net.wifi.WifiManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.Settings

/**
 * Two hotspot paths, honestly separated:
 *  - openTetheringSettings(): REAL internet sharing. A normal app cannot
 *    start tethering itself (TETHER_PRIVILEGED is signature-only), so we
 *    open the system screen and the host flips one toggle.
 *  - startLocalOnly(): fully automatic, but NO internet for guests.
 *    Only useful with the phase-2 proxy + guest-app VPN mode.
 */
object HotspotController {

    fun openTetheringSettings(context: Context) {
        val intents = listOf(
            Intent("android.settings.TETHER_SETTINGS"),
            Intent(Settings.Panel.ACTION_INTERNET_CONNECTIVITY),
            Intent(Settings.ACTION_WIRELESS_SETTINGS),
            Intent(Settings.ACTION_SETTINGS),
        )
        for (intent in intents) {
            try {
                context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                return
            } catch (_: ActivityNotFoundException) { /* try next */ }
        }
    }

    private var reservation: WifiManager.LocalOnlyHotspotReservation? = null

    fun startLocalOnly(
        context: Context,
        onStarted: (ssid: String, password: String) -> Unit,
        onFailed: (reason: Int) -> Unit,
    ) {
        val wifi = context.applicationContext
            .getSystemService(Context.WIFI_SERVICE) as WifiManager
        wifi.startLocalOnlyHotspot(object : WifiManager.LocalOnlyHotspotCallback() {
            override fun onStarted(r: WifiManager.LocalOnlyHotspotReservation) {
                reservation = r
                val config = r.softApConfiguration
                // SSID API differs by version; passphrase may be null on open APs.
                val ssid = if (Build.VERSION.SDK_INT >= 33) config.wifiSsid?.toString()?.trim('"')
                           else @Suppress("DEPRECATION") config.ssid
                onStarted(ssid ?: "", config.passphrase ?: "")
            }
            override fun onFailed(reason: Int) = onFailed(reason)
            override fun onStopped() { reservation = null }
        }, Handler(Looper.getMainLooper()))
    }

    fun stopLocalOnly() {
        reservation?.close()
        reservation = null
    }
}
