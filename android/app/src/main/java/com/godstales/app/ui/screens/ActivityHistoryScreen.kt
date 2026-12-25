package com.godstales.app.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.History
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.godstales.app.model.ActivityItem
import com.godstales.app.model.LiveInteractionItem
import com.godstales.app.network.ApiClient
import com.godstales.app.ui.components.TuxBadge
import com.godstales.app.ui.components.TuxCard
import com.godstales.app.ui.components.TuxSegmentedPillRow
import com.godstales.app.ui.components.tuxTextFieldColors
import com.godstales.app.ui.theme.TuxColors
import com.godstales.app.ui.theme.TuxRadius
import com.godstales.app.ui.theme.TuxSpacing
import kotlinx.coroutines.launch

@Composable
fun ActivityHistoryScreen(
    onOpenGod: (String) -> Unit,
    onOpenWorld: (String) -> Unit,
    onOpenArcade: () -> Unit,
    onClose: () -> Unit,
    onNotify: (String) -> Unit
) {
    val scope = rememberCoroutineScope()
    var section by remember { mutableStateOf("TIMELINE") } // TIMELINE | MY_LIVE | HOST_LIVE
    var category by remember { mutableStateOf("ALL") }
    var search by remember { mutableStateOf("") }
    var loading by remember { mutableStateOf(false) }
    var page by remember { mutableIntStateOf(1) }
    var hasMore by remember { mutableStateOf(false) }
    var total by remember { mutableIntStateOf(0) }
    var timelineItems by remember { mutableStateOf<List<ActivityItem>>(emptyList()) }
    var liveItems by remember { mutableStateOf<List<LiveInteractionItem>>(emptyList()) }
    var hostSummary by remember { mutableStateOf<Map<String, Any>>(emptyMap()) }

    suspend fun load(nextPage: Int = 1, append: Boolean = false) {
        loading = true
        runCatching {
            when (section) {
                "TIMELINE" -> {
                    val res = ApiClient.service.getActivity(
                        page = nextPage,
                        limit = 25,
                        category = if (category == "ALL") null else category,
                        q = search.trim().ifBlank { null }
                    )
                    timelineItems = if (append) timelineItems + res.items else res.items
                    page = res.page
                    hasMore = res.hasMore
                    total = res.total
                }
                "MY_LIVE" -> {
                    val res = ApiClient.service.getMyLiveActivity(page = nextPage, limit = 25)
                    liveItems = if (append) liveItems + res.items else res.items
                    page = res.page
                    hasMore = res.hasMore
                    total = res.total
                }
                else -> {
                    val res = ApiClient.service.getHostedLiveActivity(page = nextPage, limit = 25)
                    hostSummary = res.summary
                    liveItems = if (append) liveItems + res.items else res.items
                    page = res.page
                    hasMore = res.hasMore
                    total = res.total
                }
            }
        }.onFailure {
            onNotify(it.message ?: "Failed to load activity history.")
        }
        loading = false
    }

    LaunchedEffect(section, category) {
        load(1, false)
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(TuxColors.BaseSurface)
            .statusBarsPadding()
            .navigationBarsPadding()
            .padding(horizontal = TuxSpacing.lg, vertical = TuxSpacing.sm)
    ) {
        Row(
            Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Icon(Icons.Default.History, contentDescription = null, tint = TuxColors.AccentGold)
                Text("Activity History", style = MaterialTheme.typography.titleLarge, color = TuxColors.TextPrimary)
            }
            IconButton(onClick = onClose) {
                Icon(Icons.Default.Close, contentDescription = "Close", tint = TuxColors.TextPrimary)
            }
        }

        Spacer(Modifier.height(8.dp))
        TuxSegmentedPillRow(
            options = listOf("TIMELINE" to "All", "MY_LIVE" to "My Live", "HOST_LIVE" to "Host Analytics"),
            selectedKey = section,
            onSelect = { section = it }
        )

        if (section == "TIMELINE") {
            Spacer(Modifier.height(8.dp))
            LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                val cats = listOf("ALL", "POST", "LIKE", "COMMENT", "ECHO", "LIVE", "GIFT", "DP", "GAME", "FOLLOW")
                items(cats) { cat ->
                    FilterChip(
                        selected = category == cat,
                        onClick = { category = cat },
                        label = { Text(cat, fontSize = 11.sp) }
                    )
                }
            }
            Spacer(Modifier.height(6.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                OutlinedTextField(
                    value = search,
                    onValueChange = { search = it },
                    placeholder = { Text("Search activity…") },
                    singleLine = true,
                    colors = tuxTextFieldColors(),
                    modifier = Modifier.weight(1f)
                )
                Button(
                    onClick = { scope.launch { load(1, false) } },
                    shape = RoundedCornerShape(TuxRadius.pill),
                    colors = ButtonDefaults.buttonColors(containerColor = TuxColors.AccentGold, contentColor = TuxColors.CanvasBlack)
                ) {
                    Text("Go", fontWeight = FontWeight.Bold)
                }
            }
        } else if (section == "HOST_LIVE" && hostSummary.isNotEmpty()) {
            Spacer(Modifier.height(8.dp))
            TuxCard(modifier = Modifier.fillMaxWidth()) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        Text("${(hostSummary["total_comments"] as? Number)?.toInt() ?: 0}", fontWeight = FontWeight.Bold, color = TuxColors.TextPrimary)
                        Text("Comments", fontSize = 11.sp, color = TuxColors.TextTertiary)
                    }
                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        Text("${(hostSummary["total_likes"] as? Number)?.toInt() ?: 0}", fontWeight = FontWeight.Bold, color = TuxColors.AccentCrimson)
                        Text("Likes", fontSize = 11.sp, color = TuxColors.TextTertiary)
                    }
                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        Text("${(hostSummary["total_gifts"] as? Number)?.toInt() ?: 0}", fontWeight = FontWeight.Bold, color = TuxColors.AccentGold)
                        Text("Gifts", fontSize = 11.sp, color = TuxColors.TextTertiary)
                    }
                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        Text("${(hostSummary["total_dp_spent"] as? Number)?.toDouble()?.toInt() ?: 0} DP", fontWeight = FontWeight.Bold, color = TuxColors.AccentCyan)
                        Text("DP Spent", fontSize = 11.sp, color = TuxColors.TextTertiary)
                    }
                }
            }
        }

        Spacer(Modifier.height(8.dp))
        Text("$total event(s)", style = MaterialTheme.typography.labelSmall, color = TuxColors.TextTertiary)
        Spacer(Modifier.height(6.dp))

        LazyColumn(
            modifier = Modifier.weight(1f),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            if (section == "TIMELINE") {
                if (timelineItems.isEmpty() && !loading) {
                    item { Text("No activity records yet.", color = TuxColors.TextTertiary) }
                }
                items(timelineItems, key = { it.activityId }) { item ->
                    TuxCard(
                        modifier = Modifier.fillMaxWidth(),
                        onClick = {
                            when (item.targetType.uppercase()) {
                                "GOD" -> if (item.targetId.isNotBlank()) onOpenGod(item.targetId)
                                "WORLD" -> if (item.targetId.isNotBlank()) onOpenWorld(item.targetId)
                                "GAME" -> onOpenArcade()
                                "LIVE_STREAM" -> item.targetOwnerGodId?.let(onOpenGod)
                                else -> onClose()
                            }
                        }
                    ) {
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                            TuxBadge(text = item.category, textColor = TuxColors.AccentCyan, containerColor = TuxColors.AccentCyanDim)
                            Text(item.title.ifBlank { item.actionType }, style = MaterialTheme.typography.titleSmall, color = TuxColors.TextPrimary)
                        }
                        if (item.summary.isNotBlank()) {
                            Spacer(Modifier.height(4.dp))
                            Text(item.summary, style = MaterialTheme.typography.bodySmall, color = TuxColors.TextSecondary)
                        }
                    }
                }
            } else {
                if (liveItems.isEmpty() && !loading) {
                    item { Text("No live interactions recorded yet.", color = TuxColors.TextTertiary) }
                }
                items(liveItems, key = { it.interactionId }) { item ->
                    TuxCard(
                        modifier = Modifier.fillMaxWidth(),
                        onClick = {
                            val targetGod = if (section == "HOST_LIVE") item.actorGodId else item.hostGodId
                            if (targetGod.isNotBlank()) onOpenGod(targetGod)
                        }
                    ) {
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                            TuxBadge(text = item.interactionType, textColor = TuxColors.AccentGold, containerColor = TuxColors.AccentGoldDim)
                            Text(
                                if (section == "HOST_LIVE") "@${item.actorGodname ?: "Viewer"}" else "Host: @${item.hostGodname ?: "God"}",
                                style = MaterialTheme.typography.titleSmall,
                                color = TuxColors.TextPrimary
                            )
                        }
                        if (!item.streamTitle.isNullOrBlank()) {
                            Text(item.streamTitle, style = MaterialTheme.typography.labelSmall, color = TuxColors.TextTertiary)
                        }
                        if (item.body.isNotBlank()) {
                            Spacer(Modifier.height(4.dp))
                            Text(item.body, style = MaterialTheme.typography.bodySmall, color = TuxColors.TextSecondary)
                        }
                        if (item.dpSpent > 0.0) {
                            Text("${item.dpSpent.toInt()} DP spent", style = MaterialTheme.typography.labelSmall, color = TuxColors.AccentCyan)
                        }
                    }
                }
            }

            if (hasMore) {
                item {
                    Button(
                        onClick = { scope.launch { load(page + 1, true) } },
                        enabled = !loading,
                        shape = RoundedCornerShape(TuxRadius.pill),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text(if (loading) "Loading…" else "Load More")
                    }
                }
            }
        }
    }
}
