package com.godstales.app.ui.components

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.scale
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.godstales.app.ui.theme.TuxColors
import com.godstales.app.ui.theme.TuxMotion
import com.godstales.app.ui.theme.TuxRadius
import com.godstales.app.ui.theme.TuxSpacing
import kotlinx.coroutines.launch

/**
 * Flat elevated TUX card with crisp hairline border and 12dp radius.
 */
@Composable
fun TuxCard(
    modifier: Modifier = Modifier,
    containerColor: Color = TuxColors.ElevatedCard,
    borderColor: Color = TuxColors.FillSubtle,
    contentPadding: PaddingValues = PaddingValues(TuxSpacing.md),
    onClick: (() -> Unit)? = null,
    content: @Composable ColumnScope.() -> Unit
) {
    val clickableModifier = if (onClick != null) modifier.clickable(onClick = onClick) else modifier
    Surface(
        modifier = clickableModifier,
        shape = RoundedCornerShape(TuxRadius.md),
        color = containerColor,
        border = BorderStroke(1.dp, borderColor),
        contentColor = TuxColors.TextPrimary
    ) {
        Column(
            modifier = Modifier.padding(contentPadding),
            content = content
        )
    }
}

/**
 * Crisp horizontal underline tab bar replacing dense FilterChip rows.
 */
@Composable
fun TuxUnderlineTabBar(
    tabs: List<String>,
    selectedIndex: Int,
    onSelect: (Int) -> Unit,
    modifier: Modifier = Modifier,
    overDarkMedia: Boolean = false
) {
    Column(modifier = modifier.fillMaxWidth()) {
        LazyRow(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(TuxSpacing.lg),
            contentPadding = PaddingValues(horizontal = TuxSpacing.md)
        ) {
            itemsIndexed(tabs) { idx, label ->
                val isSelected = idx == selectedIndex
                val textColor = when {
                    isSelected -> TuxColors.TextPrimary
                    overDarkMedia -> TuxColors.TextSecondary
                    else -> TuxColors.TextTertiary
                }
                Column(
                    horizontalAlignment = Alignment.CenterHorizontally,
                    modifier = Modifier
                        .clickable(
                            interactionSource = remember { MutableInteractionSource() },
                            indication = null,
                            onClick = { onSelect(idx) }
                        )
                        .padding(top = TuxSpacing.sm, bottom = TuxSpacing.xs)
                ) {
                    Text(
                        text = label,
                        style = MaterialTheme.typography.labelLarge,
                        fontWeight = if (isSelected) FontWeight.Bold else FontWeight.Medium,
                        color = textColor,
                        maxLines = 1
                    )
                    Spacer(Modifier.height(6.dp))
                    Box(
                        modifier = Modifier
                            .width(if (isSelected) 28.dp else 0.dp)
                            .height(2.dp)
                            .clip(RoundedCornerShape(TuxRadius.pill))
                            .background(if (isSelected) TuxColors.AccentGold else Color.Transparent)
                    )
                }
            }
        }
        if (!overDarkMedia) {
            HorizontalDivider(thickness = 1.dp, color = TuxColors.FillSubtle)
        }
    }
}

/**
 * Segmented dark pill toggle (e.g., Login / Register, Feed Filters).
 */
@Composable
fun TuxSegmentedPillRow(
    options: List<Pair<String, String>>,
    selectedKey: String,
    onSelect: (String) -> Unit,
    modifier: Modifier = Modifier
) {
    Row(
        modifier = modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(TuxRadius.pill))
            .background(TuxColors.SurfaceInput)
            .padding(3.dp),
        horizontalArrangement = Arrangement.spacedBy(4.dp)
    ) {
        options.forEach { (key, label) ->
            val selected = key == selectedKey
            Box(
                modifier = Modifier
                    .weight(1f)
                    .height(38.dp)
                    .clip(RoundedCornerShape(TuxRadius.pill))
                    .background(if (selected) TuxColors.ElevatedCard else Color.Transparent)
                    .then(
                        if (selected) Modifier.border(1.dp, TuxColors.BorderSubtle, RoundedCornerShape(TuxRadius.pill))
                        else Modifier
                    )
                    .clickable { onSelect(key) },
                contentAlignment = Alignment.Center
            ) {
                Text(
                    text = label,
                    style = MaterialTheme.typography.labelLarge,
                    color = if (selected) TuxColors.TextPrimary else TuxColors.TextTertiary,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }
        }
    }
}

/**
 * Standard 48dp circular rail button with press-scale feedback for Shorts.
 */
@Composable
fun TuxActionRailButton(
    icon: ImageVector,
    label: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    tint: Color = TuxColors.TextPrimary,
    containerColor: Color = TuxColors.ScrimMid,
    borderColor: Color = Color.Transparent,
    labelColor: Color = TuxColors.TextHigh,
    animationsEnabled: Boolean = true
) {
    val interaction = remember { MutableInteractionSource() }
    val pressed by interaction.collectIsPressedAsState()
    val scale by animateFloatAsState(
        targetValue = if (pressed && animationsEnabled) 0.90f else 1f,
        animationSpec = tween(durationMillis = TuxMotion.PressMs, easing = TuxMotion.Snappy),
        label = "railScale"
    )

    Column(
        modifier = modifier,
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(3.dp)
    ) {
        Box(
            modifier = Modifier
                .size(TuxSpacing.RailButton)
                .scale(scale)
                .clip(CircleShape)
                .background(containerColor)
                .then(
                    if (borderColor != Color.Transparent) Modifier.border(1.dp, borderColor, CircleShape)
                    else Modifier
                )
                .clickable(interactionSource = interaction, indication = null, onClick = onClick),
            contentAlignment = Alignment.Center
        ) {
            Icon(
                imageVector = icon,
                contentDescription = label,
                tint = tint,
                modifier = Modifier.size(24.dp)
            )
        }
        if (label.isNotBlank()) {
            Text(
                text = label,
                color = labelColor,
                fontSize = 11.sp,
                fontWeight = FontWeight.SemiBold,
                maxLines = 1
            )
        }
    }
}

/**
 * Consistent bottom sheet header with centered drag handle, title, and close button.
 */
@Composable
fun TuxSheetHeader(
    title: String,
    onClose: () -> Unit,
    modifier: Modifier = Modifier
) {
    Column(
        modifier = modifier.fillMaxWidth(),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Box(
            modifier = Modifier
                .padding(top = 8.dp, bottom = 10.dp)
                .width(36.dp)
                .height(4.dp)
                .clip(RoundedCornerShape(TuxRadius.pill))
                .background(TuxColors.BorderControl)
        )
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = TuxSpacing.lg, vertical = TuxSpacing.xs),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = title,
                style = MaterialTheme.typography.titleMedium,
                color = TuxColors.TextPrimary,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.weight(1f)
            )
            IconButton(
                onClick = onClose,
                modifier = Modifier.size(34.dp)
            ) {
                Icon(
                    imageVector = Icons.Default.Close,
                    contentDescription = "Close",
                    tint = TuxColors.TextSecondary,
                    modifier = Modifier.size(20.dp)
                )
            }
        }
        HorizontalDivider(thickness = 1.dp, color = TuxColors.FillSubtle)
    }
}

/**
 * Compact Value / Label stat column for Domain & World headers.
 */
@Composable
fun TuxStatColumn(
    value: String,
    label: String,
    modifier: Modifier = Modifier,
    valueColor: Color = TuxColors.TextPrimary,
    onClick: (() -> Unit)? = null
) {
    val mod = if (onClick != null) modifier.clickable(onClick = onClick) else modifier
    Column(
        modifier = mod.padding(vertical = TuxSpacing.xs),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Text(
            text = value,
            style = MaterialTheme.typography.titleMedium,
            fontWeight = FontWeight.Bold,
            color = valueColor,
            maxLines = 1
        )
        Spacer(Modifier.height(2.dp))
        Text(
            text = label,
            style = MaterialTheme.typography.labelSmall,
            color = TuxColors.TextTertiary,
            maxLines = 1
        )
    }
}

/**
 * Subtle semantic pill badge matching TUX micro-badge sizing.
 */
@Composable
fun TuxBadge(
    text: String,
    modifier: Modifier = Modifier,
    textColor: Color = TuxColors.TextHigh,
    containerColor: Color = TuxColors.FillSubtle,
    borderColor: Color = Color.Transparent
) {
    Surface(
        modifier = modifier,
        shape = RoundedCornerShape(TuxRadius.pill),
        color = containerColor,
        border = if (borderColor != Color.Transparent) BorderStroke(1.dp, borderColor) else null
    ) {
        Text(
            text = text,
            color = textColor,
            style = MaterialTheme.typography.labelSmall,
            maxLines = 1,
            modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
        )
    }
}

/**
 * Double-tap heart burst animation calibrated to 583ms (icon_home_like_new timing).
 */
@Composable
fun TuxHeartBurstOverlay(
    triggerKey: Long,
    modifier: Modifier = Modifier,
    enabled: Boolean = true
) {
    if (triggerKey == 0L || !enabled) return
    val scale = remember(triggerKey) { Animatable(0.3f) }
    val alpha = remember(triggerKey) { Animatable(1f) }
    val translateY = remember(triggerKey) { Animatable(0f) }

    LaunchedEffect(triggerKey) {
        launch {
            scale.animateTo(1.35f, tween(180, easing = TuxMotion.Snappy))
            scale.animateTo(1.05f, tween(403, easing = TuxMotion.Decelerate))
        }
        launch {
            translateY.animateTo(-56f, tween(TuxMotion.LikeBurstMs, easing = TuxMotion.Decelerate))
        }
        launch {
            alpha.animateTo(0.95f, tween(220, easing = TuxMotion.Standard))
            alpha.animateTo(0f, tween(363, easing = TuxMotion.Accelerate))
        }
    }

    Box(
        modifier = modifier.fillMaxSize(),
        contentAlignment = Alignment.Center
    ) {
        Icon(
            imageVector = Icons.Default.Favorite,
            contentDescription = null,
            tint = TuxColors.AccentCrimson,
            modifier = Modifier
                .size(86.dp)
                .offset(y = translateY.value.dp)
                .scale(scale.value)
                .alpha(alpha.value)
        )
    }
}

/**
 * Standard dark-first input styling helper using TUX surface & border tokens.
 */
@Composable
fun tuxTextFieldColors() = OutlinedTextFieldDefaults.colors(
    focusedContainerColor = TuxColors.SurfaceInput,
    unfocusedContainerColor = TuxColors.SurfaceInput,
    focusedBorderColor = TuxColors.AccentGold,
    unfocusedBorderColor = TuxColors.BorderSubtle,
    focusedTextColor = TuxColors.TextPrimary,
    unfocusedTextColor = TuxColors.TextPrimary,
    focusedLabelColor = TuxColors.AccentGold,
    unfocusedLabelColor = TuxColors.TextTertiary,
    cursorColor = TuxColors.AccentGold
)
