package com.godstales.app

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import com.godstales.app.data.UniverseRepository
import com.godstales.app.network.ApiClient
import com.godstales.app.notifications.NotificationHelper
import com.godstales.app.ui.screens.LoginOrRegisterScreen
import com.godstales.app.ui.screens.UniverseHomeScaffold
import com.godstales.app.ui.screens.WhisperCallScreen
import com.godstales.app.ui.theme.GodsTalesTheme
import com.godstales.app.webrtc.WhisperCallManager

class MainActivity : ComponentActivity() {
    private val pendingNavigationIntent = mutableStateOf<Intent?>(null)
    private val pendingAnswerCallId = mutableStateOf<String?>(null)

    private val notifPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { /* Respect user choice without nagging */ }

    private fun handleDeepLinkIntent(intent: Intent?) {
        intent ?: return
        val action = intent.getStringExtra("action").orEmpty()
        val callId = intent.getStringExtra("callId").orEmpty()
        if (action == "ANSWER_CALL" && callId.isNotBlank()) {
            NotificationHelper.cancelCallNotification(applicationContext, callId)
            pendingAnswerCallId.value = callId
        }
        if (intent.hasExtra("targetTab") || intent.action == Intent.ACTION_VIEW) {
            pendingNavigationIntent.value = intent
        }
    }

    private fun maybeRequestNotificationPermission() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return
        val prefs = getSharedPreferences("gt_notif_prefs", MODE_PRIVATE)
        if (prefs.getBoolean("asked_post_notifications", false)) return
        val granted = ContextCompat.checkSelfPermission(
            this,
            Manifest.permission.POST_NOTIFICATIONS
        ) == PackageManager.PERMISSION_GRANTED
        if (!granted) {
            prefs.edit().putBoolean("asked_post_notifications", true).apply()
            notifPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        setTheme(R.style.Theme_App_Starting)
        installSplashScreen()
        super.onCreate(savedInstanceState)
        ApiClient.init(applicationContext)
        WhisperCallManager.init(applicationContext)
        NotificationHelper.createNotificationChannels(applicationContext)
        handleDeepLinkIntent(intent)
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.dark(Color.BLACK),
            navigationBarStyle = SystemBarStyle.dark(Color.BLACK)
        )
        setContent {
            val repo = remember { UniverseRepository() }
            val activeGod = repo.currentGod.value
            val activeCall = WhisperCallManager.activeCall.value
            val answerCallId = pendingAnswerCallId.value

            LaunchedEffect(activeGod?.id, answerCallId) {
                if (activeGod != null) {
                    WhisperCallManager.connectSignaling()
                    if (!answerCallId.isNullOrBlank()) {
                        WhisperCallManager.answerCallFromNotification(answerCallId, activeGod.id)
                        pendingAnswerCallId.value = null
                    }
                    maybeRequestNotificationPermission()
                } else {
                    WhisperCallManager.disconnectSignaling()
                }
            }

            GodsTalesTheme(
                fontScale = repo.fontScale.value,
                highContrast = repo.highContrastMode.value
            ) {
                Surface(
                    modifier = Modifier.fillMaxSize(),
                    color = MaterialTheme.colorScheme.background
                ) {
                    if (repo.isRestoringSession.value && activeGod == null) {
                        androidx.compose.foundation.layout.Box(
                            modifier = Modifier.fillMaxSize(),
                            contentAlignment = androidx.compose.ui.Alignment.Center
                        ) {
                            androidx.compose.foundation.layout.Column(
                                horizontalAlignment = androidx.compose.ui.Alignment.CenterHorizontally,
                                verticalArrangement = androidx.compose.foundation.layout.Arrangement.spacedBy(12.dp)
                            ) {
                                androidx.compose.material3.CircularProgressIndicator()
                                androidx.compose.material3.Text("Entering Domain…")
                            }
                        }
                    } else if (activeGod == null) {
                        LoginOrRegisterScreen(repo)
                    } else {
                        UniverseHomeScaffold(
                            repo = repo,
                            externalIntent = pendingNavigationIntent.value,
                            onExternalIntentHandled = { pendingNavigationIntent.value = null }
                        )
                    }
                    if (activeCall != null) {
                        WhisperCallScreen(
                            session = activeCall,
                            onClose = { }
                        )
                    }
                }
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleDeepLinkIntent(intent)
    }

    override fun onStart() {
        super.onStart()
        WhisperCallManager.isAppInForeground = true
    }

    override fun onStop() {
        super.onStop()
        WhisperCallManager.isAppInForeground = false
    }
}
