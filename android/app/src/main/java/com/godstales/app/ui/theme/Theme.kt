package com.godstales.app.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

private val CelestialDarkScheme = darkColorScheme(
    primary = Color(0xFFF5C451),
    onPrimary = Color(0xFF0B0E17),
    secondary = Color(0xFF38BDF8),
    background = Color(0xFF090B14),
    surface = Color(0xFF121728),
    onBackground = Color(0xFFF1F5F9),
    onSurface = Color(0xFFF1F5F9)
)

@Composable
fun GodsTalesTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = CelestialDarkScheme,
        content = content
    )
}
