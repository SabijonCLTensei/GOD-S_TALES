package com.godstales.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.material3.Surface
import androidx.compose.runtime.remember
import com.godstales.app.data.UniverseRepository
import com.godstales.app.ui.screens.LoginOrRegisterScreen
import com.godstales.app.ui.screens.UniverseHomeScaffold
import com.godstales.app.ui.theme.GodsTalesTheme

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            val repo = remember { UniverseRepository() }
            GodsTalesTheme {
                Surface {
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
