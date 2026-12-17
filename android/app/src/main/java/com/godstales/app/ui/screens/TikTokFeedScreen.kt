package com.godstales.app.ui.screens

import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.pager.VerticalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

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
            modifier = Modifier.fillMaxSize().background(Color(0xFF090B14)),
            contentAlignment = Alignment.Center
        ) {
            Text("No Tales in the Heavenly Feed yet.", color = Color(0xFF94A3B8))
        }
        return
    }

    val pagerState = rememberPagerState(pageCount = { items.size })

    VerticalPager(
        state = pagerState,
        modifier = Modifier.fillMaxSize().background(Color(0xFF090B14))
    ) { page ->
        val item = items[page]
        val isCurrent = pagerState.currentPage == page

        Box(modifier = Modifier.fillMaxSize()) {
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
                            listOf(Color(0x44090B14), Color(0x88090B14), Color(0xE605070D))
                        )
                    )
            )

            Column(
                modifier = Modifier
                    .align(Alignment.BottomEnd)
                    .padding(end = 14.dp, bottom = 92.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(18.dp)
            ) {
                IconButton(
                    onClick = { onLikeToggle(item.id) },
                    modifier = Modifier.size(48.dp).clip(CircleShape).background(Color(0x66000000))
                ) {
                    Icon(
                        imageVector = Icons.Default.Favorite,
                        contentDescription = "Like",
                        tint = if (item.isLiked) Color(0xFFF43F5E) else Color.White
                    )
                }
                Text("${item.likesCount}", color = Color.White, fontSize = 12.sp)

                IconButton(
                    onClick = { onGift10x(item) },
                    modifier = Modifier.size(48.dp).clip(CircleShape).background(Color(0x66F5C451))
                ) {
                    Icon(
                        imageVector = Icons.Default.Star,
                        contentDescription = "Send 10:100 DP Gift",
                        tint = Color(0xFFF5C451)
                    )
                }
                Text("10:100", color = Color(0xFFF5C451), fontSize = 11.sp, fontWeight = FontWeight.Bold)

                IconButton(
                    onClick = { onOpenWorld(item.worldName) },
                    modifier = Modifier.size(48.dp).clip(CircleShape).background(Color(0x6638BDF8))
                ) {
                    Icon(
                        imageVector = Icons.Default.Public,
                        contentDescription = "Enter World",
                        tint = Color(0xFF38BDF8)
                    )
                }
                Text("World", color = Color(0xFF38BDF8), fontSize = 11.sp)
            }

            Column(
                modifier = Modifier
                    .align(Alignment.BottomStart)
                    .fillMaxWidth(0.78f)
                    .padding(start = 16.dp, bottom = 28.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Surface(
                    color = Color(0x4438BDF8),
                    shape = RoundedCornerShape(999.dp)
                ) {
                    Text(
                        text = "#${item.conceptTag}",
                        color = Color(0xFF38BDF8),
                        fontSize = 12.sp,
                        fontWeight = FontWeight.SemiBold,
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp)
                    )
                }
                Text(
                    text = "@${item.authorGodname}",
                    color = Color(0xFFF5C451),
                    fontWeight = FontWeight.Bold,
                    fontSize = 16.sp
                )
                Text(
                    text = item.title,
                    color = Color.White,
                    fontWeight = FontWeight.ExtraBold,
                    fontSize = 20.sp
                )
                Text(
                    text = item.body,
                    color = Color(0xFFE2E8F0),
                    fontSize = 14.sp,
                    maxLines = 4
                )
                Text(
                    text = "World: ${item.worldName}  •  Tap to enter ->",
                    color = Color(0xFF94A3B8),
                    fontSize = 12.sp,
                    modifier = Modifier.clickable { onOpenWorld(item.worldName) }
                )
            }
        }
    }
}
