package `in`.hotspotde.waotp

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** Restart the OTP sender after a reboot / power cut, if set up. */
class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent?) {
        if (intent?.action == Intent.ACTION_BOOT_COMPLETED && AppConfig.isConfigured(context)) {
            OtpForegroundService.start(context)
        }
    }
}
