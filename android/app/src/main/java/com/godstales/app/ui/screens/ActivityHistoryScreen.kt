package com.godstales.app.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.History
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.godstales.app.model.ActivityItem
import com.godstales.app.model.ContentActivityResponse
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
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Locale
import java.util.TimeZone

private fun isoDateDaysAgo(days: Int): String {
    val cal = Calendar.getInstance(TimeZone.getTimeZone("UTC"))
    cal.add(Calendar.DAY_OF_YEAR, -days)
    val fmt = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", Locale.US)
    fmt.timeZone = TimeZone.getTimeZone("UTC")
    return fmt.format(cal.time)
}

@Composable
fun ActivityHistoryScreen(
    onOpenGod: (String) -> Unit,
    onOpenWorld: (String) -> Unit,
    onOpenArcade: (String?) -> Unit,
    onOpenPost: (String) -> Unit,
    onClose: () -> Unit,
    onNotify: (String) -> Unit
) {
    val scope = rememberCoroutineScope()
    var section by remember { mutableStateOf("TIMELINE") } // TIMELINE | MY_LIVE | HOST_LIVE | CONTENT
    var category by remember { mutableStateOf("ALL") }
    var dateRange by remember { mutableStateOf("ALL") } // ALL | 1D | 7D | 30D
    var toDate by remember { mutableStateOf("") } // optional YYYY-MM-DD
    var liveTypeFilter by remember { mutableStateOf("ALL") }
    var hostActorFilter by remember { mutableStateOf("") }
    var search by remember { mutableStateOf("") }
    var loading by remember { mutableStateOf(false) }
    var page by remember { mutableIntStateOf(1) }
    var hasMore by remember { mutableStateOf(false) }
    var total by remember { mutableIntStateOf(0) }
    var timelineItems by remember { mutableStateOf<List<ActivityItem>>(emptyList()) }
    var liveItems by remember { mutableStateOf<List<LiveInteractionItem>>(emptyList()) }
    var hostSummary by remember { mutableStateOf<Map<String, Any>>(emptyMap()) }
    var contentData by remember { mutableStateOf(ContentActivityResponse()) }

    suspend fun load(nextPage: Int = 1, append: Boolean = false) {
        loading = true
        runCatching {
            when (section) {
                "TIMELINE" -> {
                    val fromIso = when (dateRange) {
                        "1D" -> isoDateDaysAgo(1)
                        "7D" -> isoDateDaysAgo(7)
                        "30D" -> isoDateDaysAgo(30)
                        else -> null
                    }
                    val res = ApiClient.service.getActivity(
                        page = nextPage,
                        limit = 25,
                        category = if (category == "ALL") null else category,
                        q = search.trim().ifBlank { null },
                        from = fromIso,
                        to = toDate.trim().takeIf { it.matches(Regex("\\d{4}-\\d{2}-\\d{2}")) }?.let { "${it}T23:59:59Z" }
                    )
                    timelineItems = if (append) timelineItems + res.items else res.items
                    page = res.page
                    hasMore = res.hasMore
                    total = res.total
                }
                "MY_LIVE" -> {
                    val res = ApiClient.service.getMyLiveActivity(
                        page = nextPage,
                        limit = 25,
                        type = if (liveTypeFilter == "ALL") null else liveTypeFilter
                    )
                    liveItems = if (append) liveItems + res.items else res.items
                    page = res.page
                    hasMore = res.hasMore
                    total = res.total
                }
                "HOST_LIVE" -> {
                    val res = ApiClient.service.getHostedLiveActivity(
                        page = nextPage,
                        limit = 25,
                        type = if (liveTypeFilter == "ALL") null else liveTypeFilter,
                        actor = hostActorFilter.trim().ifBlank { null }
                    )
                    hostSummary = res.summary
                    liveItems = if (append) liveItems + res.items else res.items
                    page = res.page
                    hasMore = res.hasMore
                    total = res.total
                }
                else -> {
                    val res = ApiClient.service.getMyContentActivity()
                    contentData = res
                    total = res.posts.size + res.stories.size + res.games.size
                    hasMore = false
                }
            }
        }.onFailure {
            onNotify(it.message ?: "Failed to load activity history.")
        }
        loading = false
    }

    LaunchedEffect(section, category, dateRange, liveTypeFilter) {
        load(1, false)
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(TuxColors.BaseSurface)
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
            options = listOf("TIMELINE" to "All", "MY_LIVE" to "My Live", "HOST_LIVE" to "Host", "CONTENT" to "Content"),
            selectedKey = section,
            onSelect = { section = it }
        )

        if (section == "TIMELINE") {
            Spacer(Modifier.height(8.dp))
            LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                val cats = listOf(
                    "ALL" to "All", "POST" to "Posts", "LIKE" to "Likes", "COMMENT" to "Comments",
                    "ECHO" to "Echoes", "LIVE" to "Live", "GIFT" to "Gifts", "DP" to "DP",
                    "GAME" to "Games", "FOLLOW" to "Follows"
                )
                items(cats) { (k, lbl) ->
                    FilterChip(
                        selected = category == k,
                        onClick = { category = k },
                        label = { Text(lbl, fontSize = 11.sp) }
                    )
                }
            }
            LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                items(listOf("ALL" to "All Time", "1D" to "Today", "7D" to "7 Days", "30D" to "30 Days")) { (k, lbl) ->
                    FilterChip(selected = dateRange == k, onClick = { dateRange = k }, label = { Text(lbl, fontSize = 11.sp) })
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
                OutlinedTextField(
                    value = toDate,
                    onValueChange = { toDate = it },
                    placeholder = { Text("To YYYY-MM-DD") },
                    singleLine = true,
                    colors = tuxTextFieldColors(),
                    modifier = Modifier.width(132.dp)
                )
                Button(
                    onClick = { scope.launch { load(1, false) } },
                    shape = RoundedCornerShape(TuxRadius.pill),
                    colors = ButtonDefaults.buttonColors(containerColor = TuxColors.AccentGold, contentColor = TuxColors.CanvasBlack)
                ) {
                    Text("Go", fontWeight = FontWeight.Bold)
                }
            }
        } else if (section == "MY_LIVE" || section == "HOST_LIVE") {
            Spacer(Modifier.height(8.dp))
            LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                items(listOf("ALL" to "All Types", "COMMENT" to "Comments", "LIKE" to "Likes", "GIFT" to "Gifts", "JOIN" to "Joins")) { (k, lbl) ->
                    FilterChip(selected = liveTypeFilter == k, onClick = { liveTypeFilter = k }, label = { Text(lbl, fontSize = 11.sp) })
                }
            }
            if (section == "HOST_LIVE") {
                Spacer(Modifier.height(6.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    OutlinedTextField(
                        value = hostActorFilter,
                        onValueChange = { hostActorFilter = it },
                        placeholder = { Text("Filter by viewer godname…") },
                        singleLine = true,
                        colors = tuxTextFieldColors(),
                        modifier = Modifier.weight(1f)
                    )
                    Button(
                        onClick = { scope.launch { load(1, false) } },
                        shape = RoundedCornerShape(TuxRadius.pill),
                        colors = ButtonDefaults.buttonColors(containerColor = TuxColors.AccentGold, contentColor = TuxColors.CanvasBlack)
                    ) { Text("Filter", fontWeight = FontWeight.Bold) }
                }
                Spacer(Modifier.height(6.dp))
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
                            Text("${String.format("%.1f", (hostSummary["total_dp_spent"] as? Number)?.toDouble() ?: 0.0)} DP", fontWeight = FontWeight.Bold, color = TuxColors.AccentCyan)
                            Text("DP Spent", fontSize = 11.sp, color = TuxColors.TextTertiary)
                        }
                    }
                }
            }
        }

        if (loading) {
            LinearProgressIndicator(color = TuxColors.AccentGold, modifier = Modifier.fillMaxWidth().padding(top = 6.dp))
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
                                "GAME" -> onOpenArcade(item.targetId.ifBlank { null })
                                "HEAVENLY_POST" -> if (item.targetId.isNotBlank()) onOpenPost(item.targetId)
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
                        if (item.createdAt.isNotBlank()) {
                            Spacer(Modifier.height(2.dp))
                            Text(item.createdAt.take(16).replace("T", " "), style = MaterialTheme.typography.labelSmall, color = TuxColors.TextTertiary)
                        }
                    }
                }
            } else if (section == "CONTENT") {
                if (contentData.posts.isEmpty() && contentData.stories.isEmpty() && contentData.games.isEmpty() && !loading) {
                    item { Text("No published content yet.", color = TuxColors.TextTertiary) }
                }
                if (contentData.posts.isNotEmpty()) {
                    item { Text("Posts & Videos (${contentData.posts.size})", style = MaterialTheme.typography.titleSmall, color = TuxColors.AccentGold) }
                    items(contentData.posts, key = { "post_${it.postId}" }) { p ->
                        TuxCard(modifier = Modifier.fillMaxWidth(), onClick = { onOpenPost(p.postId) }) {
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                Column(Modifier.weight(1f)) {
                                    Text(p.title.ifBlank { p.postType }, style = MaterialTheme.typography.titleSmall, color = TuxColors.TextPrimary)
                                    Text("❤️ ${p.likesCount} • ${p.postType}", style = MaterialTheme.typography.labelSmall, color = TuxColors.TextTertiary)
                                }
                                IconButton(onClick = {
                                    scope.launch {
                                        runCatching { ApiClient.service.deleteHeavenlyPost(p.postId) }
                                            .onSuccess { onNotify("Post deleted."); load(1, false) }
                                            .onFailure { onNotify(it.message ?: "Delete failed.") }
                                    }
                                }) { Icon(Icons.Default.Delete, contentDescription = "Delete", tint = TuxColors.WarningCoral) }
                            }
                        }
                    }
                }
                if (contentData.games.isNotEmpty()) {
                    item { Text("Uploaded Games (${contentData.games.size})", style = MaterialTheme.typography.titleSmall, color = TuxColors.AccentCyan) }
                    items(contentData.games, key = { "game_${it.gameId}" }) { g ->
                        TuxCard(modifier = Modifier.fillMaxWidth(), onClick = { onOpenArcade(g.gameId) }) {
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                Column(Modifier.weight(1f)) {
                                    Text(g.title, style = MaterialTheme.typography.titleSmall, color = TuxColors.TextPrimary)
                                    Text("${g.status} • ${g.category}", style = MaterialTheme.typography.labelSmall, color = TuxColors.TextTertiary)
                                }
                                IconButton(onClick = {
                                    scope.launch {
                                        runCatching { ApiClient.service.deleteGame(g.gameId) }
                                            .onSuccess { onNotify("Game deleted."); load(1, false) }
                                            .onFailure { onNotify(it.message ?: "Delete failed.") }
                                    }
                                }) { Icon(Icons.Default.Delete, contentDescription = "Delete", tint = TuxColors.WarningCoral) }
                            }
                        }
                    }
                }
                if (contentData.stories.isNotEmpty()) {
                    item { Text("Stories (${contentData.stories.size})", style = MaterialTheme.typography.titleSmall, color = TuxColors.AccentGold) }
                    items(contentData.stories, key = { "story_${it.storyId}" }) { s ->
                        TuxCard(modifier = Modifier.fillMaxWidth()) {
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                Column(Modifier.weight(1f)) {
                                    Text(s.caption.ifBlank { s.mediaType }, style = MaterialTheme.typography.titleSmall, color = TuxColors.TextPrimary)
                                    Text("${s.viewCount} views • ${s.mediaType}", style = MaterialTheme.typography.labelSmall, color = TuxColors.TextTertiary)
                                }
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    IconButton(onClick = { onNotify("Open Instagram Mode Stories to view full story.") }) {
                                        Icon(Icons.Default.History, contentDescription = "View story", tint = TuxColors.AccentCyan)
                                    }
                                    IconButton(onClick = {
                                        scope.launch {
                                            runCatching { ApiClient.service.deleteStory(s.storyId) }
                                                .onSuccess { onNotify("Story deleted."); load(1, false) }
                                                .onFailure { onNotify(it.message ?: "Delete failed.") }
                                        }
                                    }) { Icon(Icons.Default.Delete, contentDescription = "Delete", tint = TuxColors.WarningCoral) }
                                }
                            }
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
