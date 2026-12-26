package com.godstales.app

import android.graphics.Color
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import com.godstales.app.data.UniverseRepository
import com.godstales.app.network.ApiClient
import com.godstales.app.ui.screens.LoginOrRegisterScreen
import com.godstales.app.ui.screens.UniverseHomeScaffold
import com.godstales.app.ui.screens.WhisperCallScreen
import com.godstales.app.ui.theme.GodsTalesTheme
import com.godstales.app.webrtc.WhisperCallManager
import androidx.compose.runtime.LaunchedEffect
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        setTheme(R.style.Theme_App_Starting)
        installSplashScreen()
        super.onCreate(savedInstanceState)
        ApiClient.init(applicationContext)
        WhisperCallManager.init(applicationContext)
        com.godstales.app.notifications.NotificationHelper.createNotificationChannels(applicationContext)
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.dark(Color.BLACK),
            navigationBarStyle = SystemBarStyle.dark(Color.BLACK)
        )
        setContent {
            val repo = remember { UniverseRepository() }
            val activeGod = repo.currentGod.value
            val activeCall = WhisperCallManager.activeCall.value

            LaunchedEffect(activeGod?.id) {
                if (activeGod != null) WhisperCallManager.connectSignaling()
                else WhisperCallManager.disconnectSignaling()
            }

            GodsTalesTheme(
                fontScale = repo.fontScale.value,
                highContrast = repo.highContrastMode.value
            ) {
                Surface(
                    modifier = Modifier.fillMaxSize(),
                    color = MaterialTheme.colorScheme.background
                ) {
                    if (activeGod == null) {
                        LoginOrRegisterScreen(repo)
                    } else {
                        UniverseHomeScaffold(repo)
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
}
