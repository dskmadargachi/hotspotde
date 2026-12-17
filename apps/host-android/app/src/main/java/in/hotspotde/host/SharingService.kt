package `in`.hotspotde.host

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat

/**
 * Foreground service while sharing: persistent notification (host can
 * stop), backend heartbeat + pack-expiry alerts (TODO: wire to
 * /api/host/device/heartbeat and /alerts, see PORTAL_INTEGRATION.md).
 * Type connectedDevice (Android 14+); prerequisite met via
 * CHANGE_WIFI_STATE / CHANGE_NETWORK_STATE in the manifest.
 */
class SharingService : Service() {
    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val channelId = "sharing"
        val manager = getSystemService(NotificationManager::class.java)
        manager.createNotificationChannel(
            NotificationChannel(channelId, "Wi-Fi sharing", NotificationManager.IMPORTANCE_LOW)
        )
        val notification: Notification = NotificationCompat.Builder(this, channelId)
            .setContentTitle("Hotspot De sharing is ON")
            .setContentText("Keep the phone plugged in. Tap to manage.")
            .setSmallIcon(android.R.drawable.stat_sys_data_bluetooth)
            .setOngoing(true)
            .build()
        val type = if (Build.VERSION.SDK_INT >= 34)
            ServiceInfo.FOREGROUND_SERVICE_TYPE_CONNECTED_DEVICE else 0
        ServiceCompat.startForeground(this, 1, notification, type)
        // TODO: start heartbeat loop (60s) + alerts polling.
        return START_STICKY
    }

    override fun onDestroy() {
        HotspotController.stopLocalOnly()
        super.onDestroy()
    }
}
