package `in`.hotspotde.waotp

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.text.InputType
import android.view.ViewGroup
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import org.json.JSONObject

/**
 * One-screen status + setup UI (programmatic views, no Compose):
 * WhatsApp state, pairing code when linking, last OTP result (masked),
 * dedicated number / Worker URL / secret entry, start/restart, reset
 * link, battery-unrestricted shortcut. Status comes from status.json
 * written by the Node side; this screen polls it every 2s while open.
 */
class MainActivity : Activity() {
    private lateinit var statusText: TextView
    private lateinit var pairingText: TextView
    private lateinit var phoneInput: EditText
    private lateinit var workerInput: EditText
    private lateinit var secretInput: EditText
    private val handler = Handler(Looper.getMainLooper())
    private val refresh = object : Runnable {
        override fun run() {
            refreshStatus()
            handler.postDelayed(this, 2000)
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        if (Build.VERSION.SDK_INT >= 33 &&
            checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) {
            requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 1)
        }

        val pad = (16 * resources.displayMetrics.density).toInt()
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(pad, pad, pad, pad)
        }
        fun label(text: String, size: Float = 16f) = TextView(this).apply {
            this.text = text; textSize = size
            layoutParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
        }
        fun input(hint: String, value: String, password: Boolean = false) = EditText(this).apply {
            this.hint = hint; setText(value)
            inputType = if (password) {
                InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD
            } else InputType.TYPE_CLASS_TEXT
        }
        fun button(text: String, onClick: () -> Unit) = Button(this).apply {
            this.text = text; setOnClickListener { onClick() }
        }

        root.addView(label("Hotspot De OTP", 24f))
        statusText = label("Status: …")
        root.addView(statusText)
        pairingText = label("", 28f)
        root.addView(pairingText)

        root.addView(label("Dedicated WhatsApp number (with 91)"))
        phoneInput = input("919876543210", AppConfig.pairPhone(this))
        root.addView(phoneInput)
        root.addView(label("Worker URL"))
        workerInput = input(AppConfig.DEFAULT_WORKER_URL, AppConfig.workerUrl(this))
        root.addView(workerInput)
        root.addView(label("Shared secret (same as Worker WA_API_SECRET)"))
        secretInput = input("Paste secret here — never send it in chat", "", password = true)
        root.addView(secretInput)

        root.addView(button("Save & Start") {
            val secret = secretInput.text.toString()
            AppConfig.save(
                this,
                phoneInput.text.toString(),
                workerInput.text.toString(),
                if (secret.isNotEmpty()) secret else AppConfig.apiSecret(this),
            )
            secretInput.setText("")
            if (AppConfig.isConfigured(this)) {
                OtpForegroundService.restart(this)
                toast("Saved. Sender restarting…")
            } else {
                toast("Number (with 91) and secret (16+ chars) are required")
            }
        })
        root.addView(button("Restart sender") { OtpForegroundService.restart(this) })
        root.addView(button("Reset WhatsApp link (re-pair)") {
            // Stop Node by killing its process via restart, wipe auth, start.
            AppConfig.authDir(this).deleteRecursively()
            AppConfig.statusFile(this).delete()
            OtpForegroundService.restart(this)
            toast("Link reset. A new pairing code will appear.")
        })
        root.addView(button("Battery: set to Unrestricted") {
            startActivity(Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS,
                Uri.parse("package:$packageName")))
        })
        root.addView(label(
            "Keep this phone charged and online. Pairing: WhatsApp → Settings → " +
                "Linked devices → Link a device → Link with phone number instead, " +
                "then type the code shown above.", 14f))

        setContentView(ScrollView(this).apply { addView(root) })
        if (AppConfig.isConfigured(this)) OtpForegroundService.start(this)
    }

    override fun onResume() {
        super.onResume()
        handler.post(refresh)
    }

    override fun onPause() {
        handler.removeCallbacks(refresh)
        super.onPause()
    }

    private fun refreshStatus() {
        val file = AppConfig.statusFile(this)
        if (!file.exists()) {
            statusText.text = if (AppConfig.isConfigured(this)) {
                "Status: starting…"
            } else {
                "Status: not set up yet — fill the form and tap Save & Start"
            }
            pairingText.text = ""
            return
        }
        try {
            val json = JSONObject(file.readText())
            val state = json.optString("whatsappState", "unknown")
            val last = json.optJSONObject("lastJob")
            val lastText = if (last != null) {
                "\nLast OTP: ${last.optString("result")} to ${last.optString("phoneMasked")} at ${last.optString("at")}"
            } else ""
            val fatal = json.optString("fatal", "")
            statusText.text = "WhatsApp: $state$lastText" +
                if (fatal.isNotEmpty()) "\nError: $fatal" else ""
            val code = json.optString("pairingCode", "")
            pairingText.text = if (code.isNotEmpty() && code != "null") "Pairing code: $code" else ""
        } catch (e: Exception) {
            statusText.text = "Status: unreadable (${e.message})"
        }
    }

    private fun toast(msg: String) = Toast.makeText(this, msg, Toast.LENGTH_LONG).show()
}
