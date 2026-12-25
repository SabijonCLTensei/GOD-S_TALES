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
import com.godstales.app.ui.theme.GodsTalesTheme
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        setTheme(R.style.Theme_App_Starting)
        installSplashScreen()
        super.onCreate(savedInstanceState)
        ApiClient.init(applicationContext)
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.dark(Color.BLACK),
            navigationBarStyle = SystemBarStyle.dark(Color.BLACK)
        )
        setContent {
            val repo = remember { UniverseRepository() }
            GodsTalesTheme(
                fontScale = repo.fontScale.value,
                highContrast = repo.highContrastMode.value
            ) {
                Surface(
                    modifier = Modifier.fillMaxSize(),
                    color = MaterialTheme.colorScheme.background
                ) {
                    if (repo.currentGod.value == null) {
                        LoginOrRegisterScreen(repo)
                    } else {
                        UniverseHomeScaffold(repo)
                    }
                }
            }
        }
    }
}
