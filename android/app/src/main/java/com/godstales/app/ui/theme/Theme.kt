package com.godstales.app.ui.theme

import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.PlatformTextStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp

private fun buildColorScheme(highContrast: Boolean) = darkColorScheme(
    primary = TuxColors.AccentGold,
    onPrimary = TuxColors.CanvasBlack,
    primaryContainer = TuxColors.AccentGoldDim,
    onPrimaryContainer = TuxColors.AccentGold,
    secondary = TuxColors.AccentCyan,
    onSecondary = TuxColors.CanvasBlack,
    secondaryContainer = TuxColors.AccentCyanDim,
    onSecondaryContainer = TuxColors.AccentCyan,
    tertiary = TuxColors.AccentCrimson,
    onTertiary = TuxColors.TextPrimary,
    background = TuxColors.BaseSurface,
    onBackground = TuxColors.TextPrimary,
    surface = TuxColors.ElevatedCard,
    onSurface = TuxColors.TextPrimary,
    surfaceVariant = TuxColors.SurfaceInput,
    onSurfaceVariant = if (highContrast) TuxColors.TextHigh else TuxColors.TextSecondary,
    surfaceContainerLowest = TuxColors.CanvasBlack,
    surfaceContainerLow = TuxColors.NavChrome,
    surfaceContainer = TuxColors.ElevatedCard,
    surfaceContainerHigh = TuxColors.SurfaceVariant,
    surfaceContainerHighest = TuxColors.SurfacePressed,
    outline = if (highContrast) TuxColors.BorderControl else TuxColors.BorderSubtle,
    outlineVariant = TuxColors.FillSubtle,
    error = TuxColors.WarningCoral,
    onError = Color.White
)

private fun buildTypography(scale: Float): Typography {
    val s = scale.coerceIn(0.8f, 1.5f)
    val base = TextStyle(
        fontFamily = FontFamily.SansSerif,
        platformStyle = PlatformTextStyle(includeFontPadding = false)
    )
    return Typography(
        displaySmall = base.copy(
            fontSize = (24f * s).sp,
            lineHeight = (30f * s).sp,
            fontWeight = FontWeight.Bold,
            letterSpacing = 0.sp
        ),
        headlineMedium = base.copy(
            fontSize = (22f * s).sp,
            lineHeight = (28f * s).sp,
            fontWeight = FontWeight.Bold,
            letterSpacing = 0.sp
        ),
        headlineSmall = base.copy(
            fontSize = (20f * s).sp,
            lineHeight = (26f * s).sp,
            fontWeight = FontWeight.Bold,
            letterSpacing = 0.25.sp
        ),
        titleLarge = base.copy(
            fontSize = (18f * s).sp,
            lineHeight = (24f * s).sp,
            fontWeight = FontWeight.Bold,
            letterSpacing = 0.sp
        ),
        titleMedium = base.copy(
            fontSize = (17f * s).sp,
            lineHeight = (22f * s).sp,
            fontWeight = FontWeight.SemiBold,
            letterSpacing = 0.sp
        ),
        titleSmall = base.copy(
            fontSize = (14f * s).sp,
            lineHeight = (18f * s).sp,
            fontWeight = FontWeight.SemiBold
        ),
        bodyLarge = base.copy(
            fontSize = (15f * s).sp,
            lineHeight = (21f * s).sp,
            fontWeight = FontWeight.Normal
        ),
        bodyMedium = base.copy(
            fontSize = (14f * s).sp,
            lineHeight = (20f * s).sp,
            fontWeight = FontWeight.Normal
        ),
        bodySmall = base.copy(
            fontSize = (13f * s).sp,
            lineHeight = (18f * s).sp,
            fontWeight = FontWeight.Normal
        ),
        labelLarge = base.copy(
            fontSize = (14f * s).sp,
            lineHeight = (18f * s).sp,
            fontWeight = FontWeight.SemiBold,
            letterSpacing = 0.1.sp
        ),
        labelMedium = base.copy(
            fontSize = (12f * s).sp,
            lineHeight = (16f * s).sp,
            fontWeight = FontWeight.Medium
        ),
        labelSmall = base.copy(
            fontSize = (11f * s).sp,
            lineHeight = (14f * s).sp,
            fontWeight = FontWeight.SemiBold,
            letterSpacing = 0.2.sp
        )
    )
}

private val TuxShapes = Shapes(
    extraSmall = RoundedCornerShape(TuxRadius.sm),
    small = RoundedCornerShape(TuxRadius.sm),
    medium = RoundedCornerShape(TuxRadius.md),
    large = RoundedCornerShape(TuxRadius.lg),
    extraLarge = RoundedCornerShape(TuxRadius.xl)
)

@Composable
fun GodsTalesTheme(
    fontScale: Float = 1.0f,
    highContrast: Boolean = false,
    content: @Composable () -> Unit
) {
    MaterialTheme(
        colorScheme = buildColorScheme(highContrast),
        typography = buildTypography(fontScale),
        shapes = TuxShapes,
        content = content
    )
}
