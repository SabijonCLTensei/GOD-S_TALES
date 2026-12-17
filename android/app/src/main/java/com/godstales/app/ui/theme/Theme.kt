package com.godstales.app.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

private val CyberpunkCosmicScheme = darkColorScheme(
    primary = Color(0xFFFFD700),
    onPrimary = Color(0xFF05070D),
    secondary = Color(0xFF38BDF8),
    tertiary = Color(0xFFA78BFA),
    background = Color(0xFF05070D),
    surface = Color(0xFF0F1629),
    onBackground = Color(0xFFF8FAFC),
    onSurface = Color(0xFFF8FAFC),
    surfaceVariant = Color(0xFF161F38),
    primaryContainer = Color(0xFF3B2E0B)
)

@Composable
fun GodsTalesTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = CyberpunkCosmicScheme,
        content = content
    )
}
