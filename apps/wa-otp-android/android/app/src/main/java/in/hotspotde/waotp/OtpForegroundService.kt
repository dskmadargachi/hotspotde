package `in`.hotspotde.waotp

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import android.util.Log
import java.io.File
import java.util.zip.ZipInputStream
import kotlin.concurrent.thread

/**
 * Foreground service (process :node) that extracts the bundled Node
 * project on first run / app update and starts embedded Node running
 * nodejs-project/main.js (Baileys + Worker polling).
 *
 * Restart semantics: Node starts once per process, so ACTION_RESTART
 * kills this process; Android/the caller starts a fresh one.
 */
class OtpForegroundService : Service() {
    private var wakeLock: PowerManager.WakeLock? = null
    @Volatile private var nodeStarted = false

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_RESTART) {
            Log.i(TAG, "Restart requested; killing :node process")
            android.os.Process.killProcess(android.os.Process.myPid())
            return START_NOT_STICKY
        }
        startForegroundCompat()
        acquireWakeLock()
        if (!nodeStarted) {
            nodeStarted = true
            thread(name = "node-main") { runNode() }
        }
        return START_STICKY
    }

    override fun onDestroy() {
        wakeLock?.takeIf { it.isHeld }?.release()
        super.onDestroy()
    }

    private fun runNode() {
        try {
            if (!AppConfig.isConfigured(this)) {
                Log.w(TAG, "Not configured yet (phone/secret missing); Node not started")
                nodeStarted = false
                return
            }
            extractNodeProjectIfNeeded()
            val configFile = AppConfig.writeNodeConfig(this)
            val mainJs = File(AppConfig.nodeProjectDir(this), "main.js")
            Log.i(TAG, "Starting embedded Node: ${mainJs.absolutePath}")
            val exit = NodeBridge.startNodeWithArguments(
                arrayOf("node", mainJs.absolutePath, configFile.absolutePath)
            )
            Log.w(TAG, "Node exited with code $exit; killing process for clean restart")
        } catch (t: Throwable) {
            Log.e(TAG, "Node startup failed", t)
        }
        // Clean slate: a fresh process is the only way to start Node again.
        android.os.Process.killProcess(android.os.Process.myPid())
    }

    /** Assets contain nodejs-project.zip (built by CI). Extract when the
     *  bundled version marker differs from what's on disk. Auth state
     *  lives outside this folder (filesDir/auth_info) and is untouched. */
    private fun extractNodeProjectIfNeeded() {
        val target = AppConfig.nodeProjectDir(this)
        val marker = File(target, ".bundle-version")
        val wanted = BuildConfig.VERSION_NAME
        if (marker.exists() && marker.readText().trim() == wanted &&
            File(target, "main.js").exists()
        ) return
        Log.i(TAG, "Extracting bundled Node project (version $wanted)")
        target.deleteRecursively()
        target.mkdirs()
        assets.open("nodejs-project.zip").use { raw ->
            ZipInputStream(raw).use { zip ->
                var entry = zip.nextEntry
                while (entry != null) {
                    val out = File(target, entry.name)
                    // Zip-slip guard.
                    require(out.canonicalPath.startsWith(target.canonicalPath)) {
                        "Bad zip entry: ${entry.name}"
                    }
                    if (entry.isDirectory) out.mkdirs()
                    else {
                        out.parentFile?.mkdirs()
                        out.outputStream().use { zip.copyTo(it) }
                    }
                    entry = zip.nextEntry
                }
            }
        }
        marker.writeText(wanted)
    }

    private fun startForegroundCompat() {
        val manager = getSystemService(NotificationManager::class.java)
        manager.createNotificationChannel(
            NotificationChannel(CHANNEL_ID, "OTP sender", NotificationManager.IMPORTANCE_LOW)
        )
        val openApp = PendingIntent.getActivity(
            this, 0, Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        val notification: Notification = Notification.Builder(this, CHANNEL_ID)
            .setContentTitle("Hotspot De OTP")
            .setContentText("WhatsApp OTP sender is running")
            .setSmallIcon(android.R.drawable.stat_notify_chat)
            .setContentIntent(openApp)
            .setOngoing(true)
            .build()
        if (Build.VERSION.SDK_INT >= 34) {
            startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }
    }

    private fun acquireWakeLock() {
        if (wakeLock?.isHeld == true) return
        val pm = getSystemService(PowerManager::class.java)
        wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "hotspotde:waotp").apply {
            setReferenceCounted(false)
            acquire()
        }
    }

    companion object {
        private const val TAG = "WaOtpService"
        private const val CHANNEL_ID = "waotp"
        private const val NOTIFICATION_ID = 3002
        const val ACTION_RESTART = "in.hotspotde.waotp.RESTART"

        fun start(context: Context) {
            context.startForegroundService(Intent(context, OtpForegroundService::class.java))
        }

        fun restart(context: Context) {
            // Kill the :node process, then start fresh shortly after.
            context.startService(
                Intent(context, OtpForegroundService::class.java).setAction(ACTION_RESTART)
            )
            android.os.Handler(android.os.Looper.getMainLooper()).postDelayed({ start(context) }, 1500)
        }
    }
}
