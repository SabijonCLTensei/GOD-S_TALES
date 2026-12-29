package com.godstales.app.ui.theme

import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp

/**
 * Semantic dark-first design tokens derived from the extracted TUX design system
 * (Hybrid TUX neutrals + Divine Gold brand accent).
 */
object TuxColors {
    // Surfaces & Canvas
    val CanvasBlack = Color(0xFF000000)      // Pure black full-bleed feed & bottom chrome
    val BaseSurface = Color(0xFF121212)      // App background & sheet base
    val ElevatedCard = Color(0xFF161823)     // Feed cards, modals, dialogs
    val SurfaceVariant = Color(0xFF1E1E24)   // Secondary containers
    val SurfaceInput = Color(0xFF252525)     // Rounded inputs, search pills, tracks
    val SurfacePressed = Color(0xFF2E2E2E)   // Pressed/active elevated fill
    val NavChrome = Color(0xFF0B0B0F)        // Slim bottom/top chrome bar

    // White-Alpha Border & Fill Ladder
    val FillSubtle = Color(0x14FFFFFF)       // 8% white
    val BorderSubtle = Color(0x1AFFFFFF)     // 10% white hairline (matches Web)
    val BorderControl = Color(0x33FFFFFF)    // 20% white active/outline border
    val ScrimLight = Color(0x33000000)       // 20% black
    val ScrimMid = Color(0x80000000)         // 50% black
    val ScrimDeep = Color(0xCC000000)        // 80% black
    val SheetBackdrop = Color(0x85000000)    // 52% dim amount for modals/sheets (matches Web rgba(0,0,0,0.52))

    // Text Hierarchy
    val TextPrimary = Color(0xFFFFFFFF)      // 100% white
    val TextHigh = Color(0xE6FFFFFF)         // 90% white
    val TextSecondary = Color(0xBFFFFFFF)    // 75% white
    val TextTertiary = Color(0x80FFFFFF)     // 50% white
    val TextDisabled = Color(0x57FFFFFF)     // 34% white

    // Hybrid Brand & Semantic Accents
    val AccentGold = Color(0xFFFACE15)       // Divine Power, Crowns, primary brand CTA
    val AccentGoldDim = Color(0x26FACE15)    // 15% gold tint container
    val AccentCrimson = Color(0xFFFE2C55)    // Likes, active heart, unread badge, follow '+' pip
    val AccentCrimsonDim = Color(0x29FE2C55) // 16% crimson tint (matches Web)
    val AccentCyan = Color(0xFF20D5EC)       // Links, concepts, hashtags, world pills
    val AccentCyanBright = Color(0xFF25F4EE)
    val AccentCyanDim = Color(0x2220D5EC)
    val SuccessEmerald = Color(0xFF0BE09B)   // Approved / online / claimed
    val SuccessEmeraldDim = Color(0x220BE09B)
    val WarningCoral = Color(0xFFFF4C3A)     // Streak flame, destructive, reports
    val WarningOrange = Color(0xFFFFA654)
    val AccentViolet = Color(0xFFA78BFA)
}

object TuxSpacing {
    val xxs = 2.dp
    val xs = 4.dp
    val sm = 8.dp
    val md = 12.dp
    val lg = 16.dp
    val xl = 20.dp
    val xxl = 24.dp
    val xxxl = 32.dp

    val TouchMin = 44.dp
    val ButtonHeight = 48.dp
    val RailButton = 48.dp
    val TopBarHeight = 56.dp
    val BottomBarHeight = 56.dp
}

object TuxRadius {
    val sm = 8.dp
    val md = 12.dp
    val lg = 16.dp
    val xl = 20.dp
    val pill = 999.dp
}

object TuxMotion {
    val Standard = CubicBezierEasing(0.4f, 0.0f, 0.2f, 1.0f)
    val Decelerate = CubicBezierEasing(0.0f, 0.0f, 0.2f, 1.0f)
    val Accelerate = CubicBezierEasing(0.4f, 0.0f, 1.0f, 1.0f)
    val Snappy = CubicBezierEasing(0.333f, 0.0f, 0.0f, 1.0f)
    val Symmetric = CubicBezierEasing(0.4f, 0.0f, 0.4f, 1.0f)

    const val PressMs = 100
    const val StateMs = 150
    const val FadeMs = 180
    const val NavSlideMs = 220
    const val SheetMs = 250
    const val ModalMs = 300
    const val LikeBurstMs = 583
    const val RingLoopMs = 3000
}
