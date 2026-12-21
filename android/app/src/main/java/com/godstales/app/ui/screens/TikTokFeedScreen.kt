package com.godstales.app.ui.screens

import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.pager.VerticalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.Public
import androidx.compose.material.icons.filled.Star
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.godstales.app.ui.components.TuxActionRailButton
import com.godstales.app.ui.components.TuxBadge
import com.godstales.app.ui.components.TuxHeartBurstOverlay
import com.godstales.app.ui.theme.TuxColors
import com.godstales.app.ui.theme.TuxRadius
import com.godstales.app.ui.theme.TuxSpacing

data class ShortTaleItem(
    val id: String,
    val authorGodname: String,
    val worldName: String,
    val conceptTag: String,
    val title: String,
    val body: String,
    val likesCount: Int,
    val isLiked: Boolean = false,
    val videoUrl: String? = null
)

@OptIn(ExperimentalFoundationApi::class)
@Composable
fun TikTokFeedScreen(
    items: List<ShortTaleItem>,
    onLikeToggle: (String) -> Unit,
    onGift10x: (ShortTaleItem) -> Unit,
    onOpenWorld: (String) -> Unit
) {
    if (items.isEmpty()) {
        Box(
            modifier = Modifier.fillMaxSize().background(TuxColors.CanvasBlack),
            contentAlignment = Alignment.Center
        ) {
            Text("No Tales in the Heavenly Feed yet.", color = TuxColors.TextTertiary)
        }
        return
    }

    val pagerState = rememberPagerState(pageCount = { items.size })
    var burstMap by remember { mutableStateOf<Map<String, Long>>(emptyMap()) }

    VerticalPager(
        state = pagerState,
        modifier = Modifier.fillMaxSize().background(TuxColors.CanvasBlack)
    ) { page ->
        val item = items[page]
        val isCurrent = pagerState.currentPage == page
        val burstKey = burstMap[item.id] ?: 0L

        Box(
            modifier = Modifier
                .fillMaxSize()
                .pointerInput(item.id) {
                    detectTapGestures(
                        onDoubleTap = {
                            burstMap = burstMap + (item.id to System.currentTimeMillis())
                            if (!item.isLiked) onLikeToggle(item.id)
                        }
                    )
                }
        ) {
            TikTokVideoStage(
                videoUrl = item.videoUrl,
                isCurrentPage = isCurrent,
                fallbackTitle = item.title,
                fallbackBody = item.body,
                modifier = Modifier.fillMaxSize()
            )

            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(
                        Brush.verticalGradient(
                            0.0f to TuxColors.ScrimMid,
                            0.35f to Color.Transparent,
                            0.72f to TuxColors.ScrimMid,
                            1.0f to TuxColors.CanvasBlack.copy(alpha = 0.92f)
                        )
                    )
            )

            TuxHeartBurstOverlay(triggerKey = burstKey)

            Column(
                modifier = Modifier
                    .align(Alignment.BottomEnd)
                    .padding(end = TuxSpacing.md, bottom = 72.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(TuxSpacing.lg)
            ) {
                Box(
                    modifier = Modifier
                        .size(46.dp)
                        .clip(CircleShape)
                        .background(TuxColors.ElevatedCard)
                        .border(1.5.dp, TuxColors.TextPrimary, CircleShape),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        text = initialsFor(item.authorGodname),
                        color = TuxColors.TextPrimary,
                        fontWeight = FontWeight.Bold,
                        fontSize = 13.sp
                    )
                }

                TuxActionRailButton(
                    icon = Icons.Default.Favorite,
                    label = "${item.likesCount}",
                    onClick = { onLikeToggle(item.id) },
                    tint = if (item.isLiked) TuxColors.AccentCrimson else TuxColors.TextPrimary,
                    containerColor = TuxColors.ScrimMid
                )

                TuxActionRailButton(
                    icon = Icons.Default.Star,
                    label = "10:100",
                    onClick = { onGift10x(item) },
                    tint = TuxColors.CanvasBlack,
                    containerColor = TuxColors.AccentGold,
                    labelColor = TuxColors.AccentGold
                )

                TuxActionRailButton(
                    icon = Icons.Default.Public,
                    label = "World",
                    onClick = { onOpenWorld(item.worldName) },
                    tint = TuxColors.AccentCyan,
                    containerColor = TuxColors.ScrimMid,
                    borderColor = TuxColors.AccentCyan.copy(alpha = 0.45f),
                    labelColor = TuxColors.AccentCyan
                )
            }

            Column(
                modifier = Modifier
                    .align(Alignment.BottomStart)
                    .fillMaxWidth(0.76f)
                    .padding(start = TuxSpacing.lg, bottom = TuxSpacing.xxl),
                verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                TuxBadge(
                    text = "#${item.conceptTag}",
                    textColor = TuxColors.AccentCyan,
                    containerColor = TuxColors.AccentCyanDim,
                    borderColor = TuxColors.AccentCyan.copy(alpha = 0.35f)
                )
                Text(
                    text = "@${item.authorGodname}",
                    color = TuxColors.AccentGold,
                    fontWeight = FontWeight.Bold,
                    style = MaterialTheme.typography.titleMedium
                )
                Text(
                    text = item.title,
                    color = TuxColors.TextPrimary,
                    fontWeight = FontWeight.Bold,
                    style = MaterialTheme.typography.titleLarge
                )
                Text(
                    text = item.body,
                    color = TuxColors.TextHigh,
                    style = MaterialTheme.typography.bodyMedium,
                    maxLines = 3,
                    overflow = TextOverflow.Ellipsis
                )
                Surface(
                    shape = RoundedCornerShape(TuxRadius.pill),
                    color = TuxColors.FillSubtle,
                    modifier = Modifier.clickable { onOpenWorld(item.worldName) }
                ) {
                    Text(
                        text = "World: ${item.worldName}  →",
                        color = TuxColors.TextHigh,
                        style = MaterialTheme.typography.labelSmall,
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp)
                    )
                }
            }
        }
    }
}
