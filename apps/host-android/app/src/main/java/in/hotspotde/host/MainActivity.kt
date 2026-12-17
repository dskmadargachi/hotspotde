package `in`.hotspotde.host

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.view.Gravity
import android.widget.Button
import android.widget.EditText
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat

/**
 * MVP host screen (scaffold, programmatic UI to avoid Compose setup).
 * TODO before release: host login (existing /api/host/password-login,
 * token in EncryptedSharedPreferences/Keystore), earnings/guests from
 * /api/host/summary, EN/বাংলা/हिन्दी strings, proper design pass.
 * Password is kept in memory only in this scaffold.
 */
class MainActivity : Activity() {

    private lateinit var ssidInput: EditText
    private lateinit var passwordInput: EditText
    private lateinit var qrView: ImageView
    private lateinit var status: TextView

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val prefs = getSharedPreferences("host", MODE_PRIVATE)

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(48, 48, 48, 48)
        }
        fun label(text: String, size: Float = 16f) = TextView(this).apply {
            this.text = text; textSize = size
        }
        root.addView(label("Hotspot De Host", 26f))
        status = label("Sharing is OFF. Keep the phone plugged in while sharing.")
        root.addView(status)

        ssidInput = EditText(this).apply {
            hint = "Hotspot name (SSID), e.g. HotspotDe-Shop"
            setText(prefs.getString("ssid", ""))
        }
        passwordInput = EditText(this).apply { hint = "Hotspot password" }
        root.addView(ssidInput); root.addView(passwordInput)

        root.addView(Button(this).apply {
            text = "1. Open hotspot settings (turn ON)"
            setOnClickListener { HotspotController.openTetheringSettings(this@MainActivity) }
        })
        root.addView(Button(this).apply {
            text = "2. Show guest QR code"
            setOnClickListener {
                val ssid = ssidInput.text.toString().trim()
                val password = passwordInput.text.toString()
                if (ssid.isEmpty() || password.length < 8) {
                    toast("Enter hotspot name and password (8+ characters)")
                    return@setOnClickListener
                }
                prefs.edit().putString("ssid", ssid).apply()
                qrView.setImageBitmap(Qr.wifiQr(ssid, password))
                startSharingService()
                status.text = "Sharing ON: guests scan the QR, then buy a pack on the portal."
            }
        })
        root.addView(Button(this).apply {
            text = "Experimental: auto local hotspot (no internet)"
            setOnClickListener { startLocalOnly() }
        })
        root.addView(Button(this).apply {
            text = "Stop sharing"
            setOnClickListener {
                HotspotController.stopLocalOnly()
                stopService(Intent(this@MainActivity, SharingService::class.java))
                status.text = "Sharing stopped in app. Also turn OFF hotspot in Settings."
                HotspotController.openTetheringSettings(this@MainActivity)
            }
        })

        qrView = ImageView(this).apply {
            layoutParams = LinearLayout.LayoutParams(720, 720).apply {
                gravity = Gravity.CENTER_HORIZONTAL
            }
        }
        root.addView(qrView)
        root.addView(label(
            "Note: Android does not let a normal app turn on the internet " +
            "hotspot by itself, so step 1 opens Settings for one tap. " +
            "Pack time/data limits cannot be enforced from the phone in " +
            "this mode; the app will alert you when a pack expires."
        ))
        setContentView(ScrollView(this).apply { addView(root) })
        requestPermissions()
    }

    private fun startSharingService() {
        val intent = Intent(this, SharingService::class.java)
        if (Build.VERSION.SDK_INT >= 26) startForegroundService(intent)
        else startService(intent)
    }

    private fun startLocalOnly() {
        HotspotController.startLocalOnly(this,
            onStarted = { ssid, password ->
                ssidInput.setText(ssid); passwordInput.setText(password)
                if (ssid.isNotEmpty()) qrView.setImageBitmap(Qr.wifiQr(ssid, password))
                startSharingService()
                status.text = "Local hotspot ON ($ssid). Guests get NO internet in this mode."
            },
            onFailed = { reason -> toast("Local hotspot failed (reason $reason)") },
        )
    }

    private fun requestPermissions() {
        val needed = mutableListOf<String>()
        if (Build.VERSION.SDK_INT >= 33) {
            needed += Manifest.permission.NEARBY_WIFI_DEVICES
            needed += Manifest.permission.POST_NOTIFICATIONS
        } else {
            needed += Manifest.permission.ACCESS_FINE_LOCATION
        }
        val missing = needed.filter {
            ContextCompat.checkSelfPermission(this, it) != PackageManager.PERMISSION_GRANTED
        }
        if (missing.isNotEmpty()) ActivityCompat.requestPermissions(this, missing.toTypedArray(), 1)
    }

    private fun toast(message: String) =
        Toast.makeText(this, message, Toast.LENGTH_LONG).show()
}
