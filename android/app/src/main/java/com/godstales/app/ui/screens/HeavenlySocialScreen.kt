package com.godstales.app.ui.screens

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.provider.OpenableColumns
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.ui.text.AnnotatedString
import androidx.core.content.ContextCompat
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.pager.VerticalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import com.godstales.app.data.UniverseRepository
import com.godstales.app.model.PostCommentItem
import com.godstales.app.network.ApiClient
import com.godstales.app.ui.components.TuxActionRailButton
import com.godstales.app.ui.components.TuxBadge
import com.godstales.app.ui.components.TuxCard
import com.godstales.app.ui.components.TuxHeartBurstOverlay
import com.godstales.app.ui.components.TuxSegmentedPillRow
import com.godstales.app.ui.components.TuxSheetHeader
import com.godstales.app.ui.components.TuxUnderlineTabBar
import com.godstales.app.ui.components.tuxTextFieldColors
import com.godstales.app.ui.theme.TuxColors
import com.godstales.app.ui.theme.TuxRadius
import com.godstales.app.ui.theme.TuxSpacing
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

private val COSMIC_REACTIONS = listOf(
    "LIKE" to "❤️",
    "FIRE" to "🔥",
    "COSMIC" to "✨",
    "CROWN" to "👑"
)

@Composable
fun HeavenlySocialScreen(
    repo: UniverseRepository,
    initialSubMode: String = "FEED",
    onOpenGod: (String) -> Unit,
    onOpenWorld: (String) -> Unit,
    onOpenLive: (Map<String, Any>) -> Unit = {},
    onNotify: (String) -> Unit
) {
    var subMode by remember(initialSubMode) { mutableStateOf(initialSubMode) }
    val subModes = listOf("FEED", "SHORTS", "DISCOVER", "WHISPERS")
    val selectedIdx = subModes.indexOf(subMode).coerceAtLeast(0)

    val unifiedItems = remember(repo.heavenlyPosts.size, repo.fypTales.size, repo.fypMedia.size, repo.heavenlyPosts.toList()) {
        val hp = repo.heavenlyPosts.map { p ->
            UnifiedFeedItem(
                key = "hp-${p.postId}",
                feedType = "HEAVENLY_POST",
                targetId = p.postId,
                title = p.title,
                body = p.body,
                authorLabel = p.authorGodname,
                authorAvatarUrl = p.authorAvatarUrl,
                revealedGodId = p.authorGodId,
                conceptName = p.primaryConceptName,
                mediaType = p.postType,
                mediaUrl = p.mediaUrl,
                visibility = p.visibility,
                likesCount = p.likesCount,
                commentsCount = p.commentsCount,
                myReaction = p.myReaction,
                reactionCounts = p.reactionCounts,
                echoPreview = p.echoPreview,
                recommendationReason = p.recommendationReason,
                createdAt = p.createdAt
            )
        }
        val tales = repo.fypTales.map { t ->
            UnifiedFeedItem(
                key = "tale-${t.taleId}",
                feedType = "TALE",
                targetId = t.taleId,
                title = t.title,
                body = t.excerpt ?: t.summary,
                authorLabel = t.authorDisplayName,
                revealedGodId = t.revealedAuthorGodId,
                conceptName = t.primaryConceptName,
                worldId = t.worldId,
                worldName = t.worldName,
                mediaType = t.canonStatus,
                likesCount = t.likesCount,
                commentsCount = t.commentsCount,
                myReaction = if (t.isLiked) "LIKE" else null,
                recommendationReason = t.recommendationReason,
                createdAt = t.createdAt
            )
        }
        val media = repo.fypMedia.map { m ->
            UnifiedFeedItem(
                key = "media-${m.mediaId}",
                feedType = "MEDIA",
                targetId = m.mediaId,
                title = m.title,
                body = m.description,
                authorLabel = m.uploaderLabel,
                revealedGodId = m.revealedUploaderGodId,
                conceptName = m.primaryConceptName,
                worldId = m.worldId,
                worldName = m.worldName,
                mediaType = m.mediaType,
                mediaUrl = m.fileUrl,
                likesCount = m.likesCount,
                commentsCount = m.commentsCount,
                myReaction = if (m.isLiked) "LIKE" else null,
                recommendationReason = m.recommendationReason,
                createdAt = m.createdAt
            )
        }
        (hp + tales + media).sortedByDescending { it.createdAt }
    }

    val scopeOuter = rememberCoroutineScope()
    val contextOuter = LocalContext.current
    val outerGoLivePermLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { grants ->
        val audioOk = grants[Manifest.permission.RECORD_AUDIO] == true
        if (!audioOk) {
            onNotify("Microphone permission is required to go live.")
        } else {
            scopeOuter.launch {
                val created = repo.startLiveStream("${repo.currentGod.value?.godname ?: "God"}'s Live")
                if (created != null) {
                    onOpenLive(
                        created + mapOf(
                            "mode" to "HOST",
                            "host_god_id" to (repo.currentGod.value?.id ?: ""),
                            "host_godname" to (repo.currentGod.value?.godname ?: "Host")
                        )
                    )
                } else onNotify("Could not start live stream. Sign in live first.")
            }
        }
    }
    val startOuterLiveChecked: () -> Unit = {
        val camOk = ContextCompat.checkSelfPermission(contextOuter, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED
        val micOk = ContextCompat.checkSelfPermission(contextOuter, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED
        if (camOk && micOk) {
            scopeOuter.launch {
                val created = repo.startLiveStream("${repo.currentGod.value?.godname ?: "God"}'s Live")
                if (created != null) {
                    onOpenLive(
                        created + mapOf(
                            "mode" to "HOST",
                            "host_god_id" to (repo.currentGod.value?.id ?: ""),
                            "host_godname" to (repo.currentGod.value?.godname ?: "Host")
                        )
                    )
                } else onNotify("Could not start live stream. Sign in live first.")
            }
        } else {
            outerGoLivePermLauncher.launch(arrayOf(Manifest.permission.CAMERA, Manifest.permission.RECORD_AUDIO))
        }
    }

    if (repo.instagramMode.value) {
        InstagramModeScreen(
            repo = repo,
            onOpenGod = onOpenGod,
            onOpenWorld = onOpenWorld,
            onGoLive = startOuterLiveChecked,
            onWatchLive = { ls -> onOpenLive(ls + mapOf("mode" to "VIEWER")) },
            onOpenReels = {
                repo.instagramMode.value = false
                subMode = "SHORTS"
            },
            onExitGramMode = { repo.instagramMode.value = false },
            onNotify = onNotify
        )
        return
    }

    LaunchedEffect(initialSubMode) {
        subMode = initialSubMode
    }

    val isShorts = subMode == "SHORTS"
    val tabLabels = listOf("Feed", "Shorts", "Discover", "Whispers")

    Box(modifier = Modifier.fillMaxSize().background(if (isShorts) TuxColors.CanvasBlack else TuxColors.BaseSurface)) {
        if (isShorts) {
            // Edge-to-edge full-bleed Shorts
            ShortsVerticalPagerTab(repo, unifiedItems, onOpenGod, onOpenWorld, onNotify)
        } else {
            Box(modifier = Modifier.fillMaxSize()) {
                when (subMode) {
                    "FEED" -> PantheonFeedTab(repo, unifiedItems, onOpenGod, onOpenWorld, { subMode = "SHORTS" }, onOpenLive, onNotify)
                    "DISCOVER" -> DiscoverAndRanksTab(repo, onOpenGod, onOpenWorld, onNotify)
                    "WHISPERS" -> WhispersMessengerTab(repo, onOpenGod, onNotify)
                    else -> PantheonFeedTab(repo, unifiedItems, onOpenGod, onOpenWorld, { subMode = "SHORTS" }, onOpenLive, onNotify)
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun PantheonFeedTab(
    repo: UniverseRepository,
    allItems: List<UnifiedFeedItem>,
    onOpenGod: (String) -> Unit,
    onOpenWorld: (String) -> Unit,
    onOpenShorts: () -> Unit,
    onOpenLive: (Map<String, Any>) -> Unit,
    onNotify: (String) -> Unit
) {
    val scope = rememberCoroutineScope()
    val me = repo.currentGod.value ?: return
    val feedContext = LocalContext.current
    val feedGoLivePermLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { grants ->
        val audioOk = grants[Manifest.permission.RECORD_AUDIO] == true
        if (!audioOk) {
            onNotify("Microphone permission is required to go live.")
        } else {
            scope.launch {
                val created = repo.startLiveStream("${me.godname}'s Live Broadcast")
                if (created != null) {
                    onOpenLive(
                        created + mapOf(
                            "mode" to "HOST",
                            "host_god_id" to me.id,
                            "host_godname" to me.godname
                        )
                    )
                } else onNotify("Could not start live stream. Sign in live first.")
            }
        }
    }
    val startFeedLiveChecked: () -> Unit = {
        val camOk = ContextCompat.checkSelfPermission(feedContext, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED
        val micOk = ContextCompat.checkSelfPermission(feedContext, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED
        if (camOk && micOk) {
            scope.launch {
                val created = repo.startLiveStream("${me.godname}'s Live Broadcast")
                if (created != null) {
                    onOpenLive(
                        created + mapOf(
                            "mode" to "HOST",
                            "host_god_id" to me.id,
                            "host_godname" to me.godname
                        )
                    )
                } else onNotify("Could not start live stream. Sign in live first.")
            }
        } else {
            feedGoLivePermLauncher.launch(arrayOf(Manifest.permission.CAMERA, Manifest.permission.RECORD_AUDIO))
        }
    }
    val savedKeys = remember(repo.bookmarks.toList()) {
        repo.bookmarks.map { "${it.targetType}:${it.targetId}" }.toSet()
    }
    val animationsEnabled = repo.animationsEnabled.value

    var feedFilter by remember { mutableStateOf("FOR_YOU") }
    var activeTag by remember { mutableStateOf("") }
    var showComposer by remember { mutableStateOf(false) }

    // Composer state
    var composerMode by remember { mutableStateOf("TEXT") }
    var targetWorldId by remember { mutableStateOf<String?>(null) }
    var composerTitle by remember { mutableStateOf("") }
    var composerBody by remember { mutableStateOf("") }
    var composerMediaUrl by remember { mutableStateOf("") }
    var composerVisibility by remember { mutableStateOf("PUBLIC") }

    // Modals / Sheets
    var menuItemKey by remember { mutableStateOf<String?>(null) }
    var commentsItem by remember { mutableStateOf<UnifiedFeedItem?>(null) }
    var commentsList by remember { mutableStateOf<List<PostCommentItem>>(emptyList()) }
    var commentDraft by remember { mutableStateOf("") }

    var echoItem by remember { mutableStateOf<UnifiedFeedItem?>(null) }
    var echoQuote by remember { mutableStateOf("") }

    var editItem by remember { mutableStateOf<UnifiedFeedItem?>(null) }
    var editTitle by remember { mutableStateOf("") }
    var editBody by remember { mutableStateOf("") }

    var reportItem by remember { mutableStateOf<UnifiedFeedItem?>(null) }
    var reportReason by remember { mutableStateOf("") }

    var giftItem by remember { mutableStateOf<UnifiedFeedItem?>(null) }
    var giftAmountText by remember { mutableStateOf("10") }

    val writableWorlds = remember(repo.myWorlds.toList(), repo.myAvatars.toList()) {
        val list = mutableListOf<Pair<String, String>>()
        repo.myWorlds.forEach { list.add(it.id to it.name) }
        repo.myAvatars.filter { !it.roleName.isNullOrBlank() }.forEach { av ->
            if (list.none { it.first == av.worldId }) list.add(av.worldId to av.worldName)
        }
        list
    }

    val displayedItems = remember(allItems, feedFilter, activeTag, repo.followingGodIds.toList()) {
        var list = when (feedFilter) {
            "FOLLOWING" -> allItems.filter { it.revealedGodId == me.id || (it.revealedGodId != null && repo.followingGodIds.contains(it.revealedGodId)) }
            "VIDEOS" -> allItems.filter { it.mediaType == "VIDEO" }
            "HEAVENLY" -> allItems.filter { it.feedType == "HEAVENLY_POST" }
            "TALES" -> allItems.filter { it.feedType == "TALE" }
            else -> allItems
        }
        if (activeTag.isNotBlank()) {
            val needle = activeTag.lowercase()
            list = list.filter { "${it.title} ${it.body}".lowercase().contains(needle) }
        }
        list
    }

    LazyColumn(
        contentPadding = PaddingValues(horizontal = TuxSpacing.md, vertical = TuxSpacing.sm),
        verticalArrangement = Arrangement.spacedBy(TuxSpacing.md)
    ) {
        // 1. Create Post Section
        item {
            TuxCard(
                modifier = Modifier.fillMaxWidth(),
                contentPadding = PaddingValues(horizontal = TuxSpacing.md, vertical = 10.dp),
                onClick = { showComposer = true }
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    CosmicAvatar(name = me.godname, avatarUrl = me.avatarUrl, concept = me.resolvedConcept, size = 36.dp)
                    Box(
                        modifier = Modifier
                            .weight(1f)
                            .clip(RoundedCornerShape(TuxRadius.pill))
                            .background(TuxColors.SurfaceInput)
                            .padding(horizontal = 14.dp, vertical = 9.dp)
                    ) {
                        Text(
                            "Share a dispatch, tale, or video…",
                            style = MaterialTheme.typography.bodySmall,
                            color = TuxColors.TextTertiary,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                    IconButton(
                        onClick = { composerMode = "VIDEO"; showComposer = true },
                        modifier = Modifier.size(34.dp)
                    ) {
                        Icon(Icons.Default.Videocam, contentDescription = "Video", tint = TuxColors.AccentCrimson, modifier = Modifier.size(20.dp))
                    }
                    IconButton(
                        onClick = { composerMode = "IMAGE"; showComposer = true },
                        modifier = Modifier.size(34.dp)
                    ) {
                        Icon(Icons.Default.Image, contentDescription = "Photo", tint = TuxColors.AccentCyan, modifier = Modifier.size(20.dp))
                    }
                }
            }
        }

        // 2. Celestial Live Streams Section
        item {
            Column {
                Row(
                    modifier = Modifier.fillMaxWidth().padding(bottom = 6.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("🔴 Celestial Live Streams", style = MaterialTheme.typography.titleSmall, color = TuxColors.TextPrimary, fontWeight = FontWeight.Bold)
                    Text("Watch & Join", style = MaterialTheme.typography.labelSmall, color = TuxColors.AccentCrimson)
                }
                LazyRow(
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                    contentPadding = PaddingValues(vertical = 4.dp)
                ) {
                    item {
                        Column(
                            horizontalAlignment = Alignment.CenterHorizontally,
                            modifier = Modifier
                                .width(72.dp)
                                .clickable { startFeedLiveChecked() }
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(60.dp)
                                    .border(2.5.dp, TuxColors.AccentCrimson, CircleShape)
                                    .padding(3.dp)
                                    .clip(CircleShape)
                                    .background(TuxColors.ElevatedCard),
                                contentAlignment = Alignment.Center
                            ) {
                                Icon(Icons.Default.Videocam, contentDescription = "Go Live", tint = TuxColors.AccentCrimson)
                            }
                            Spacer(Modifier.height(4.dp))
                            Text(
                                text = "Go Live",
                                style = MaterialTheme.typography.labelSmall,
                                color = TuxColors.AccentCrimson,
                                fontWeight = FontWeight.Bold,
                                maxLines = 1
                            )
                        }
                    }
                    items(repo.activeLiveStreams.toList()) { ls ->
                        val liveHost = ls["host_godname"]?.toString() ?: "Host"
                        Column(
                            horizontalAlignment = Alignment.CenterHorizontally,
                            modifier = Modifier
                                .width(72.dp)
                                .clickable { onOpenLive(ls + mapOf("mode" to "VIEWER")) }
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(60.dp)
                                    .border(2.5.dp, Brush.linearGradient(listOf(TuxColors.AccentCrimson, TuxColors.AccentGold)), CircleShape)
                                    .padding(3.dp)
                                    .clip(CircleShape)
                                    .background(TuxColors.ElevatedCard),
                                contentAlignment = Alignment.Center
                            ) {
                                Text(liveHost.take(1), color = Color.White, fontWeight = FontWeight.Bold, fontSize = 18.sp)
                            }
                            Spacer(Modifier.height(4.dp))
                            Text(
                                text = liveHost,
                                style = MaterialTheme.typography.labelSmall,
                                color = TuxColors.TextSecondary,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                    }
                }
            }
        }

        // Story Rings Strip (compact horizontal strip with optional subtle breathing ring)
        if (repo.fypWorlds.isNotEmpty() || repo.fypGods.isNotEmpty()) {
            item {
                LazyRow(
                    horizontalArrangement = Arrangement.spacedBy(TuxSpacing.md),
                    contentPadding = PaddingValues(horizontal = 2.dp, vertical = 2.dp)
                ) {
                    items(repo.fypWorlds) { w ->
                        Column(
                            horizontalAlignment = Alignment.CenterHorizontally,
                            modifier = Modifier.width(64.dp).clickable { onOpenWorld(w.id) }
                        ) {
                            CosmicAvatar(
                                name = w.name,
                                concept = w.primaryConcept,
                                size = 54.dp,
                                showStoryRing = true,
                                animateRing = animationsEnabled
                            )
                            Spacer(Modifier.height(4.dp))
                            Text(
                                w.name,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                                style = MaterialTheme.typography.labelSmall,
                                color = TuxColors.TextSecondary
                            )
                        }
                    }
                    items(repo.fypGods) { g ->
                        Column(
                            horizontalAlignment = Alignment.CenterHorizontally,
                            modifier = Modifier.width(64.dp).clickable { onOpenGod(g.id) }
                        ) {
                            CosmicAvatar(
                                name = g.godname,
                                avatarUrl = g.avatarUrl,
                                concept = g.resolvedConcept,
                                size = 54.dp,
                                showStoryRing = true,
                                animateRing = animationsEnabled
                            )
                            Spacer(Modifier.height(4.dp))
                            Text(
                                g.godname,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                                style = MaterialTheme.typography.labelSmall,
                                color = TuxColors.TextSecondary
                            )
                        }
                    }
                }
            }
        }

        // Compact Pill Filter Row + Trending Tags + Shorts Jump
        item {
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    listOf(
                        "FOR_YOU" to "For You",
                        "FOLLOWING" to "Following",
                        "VIDEOS" to "Videos",
                        "HEAVENLY" to "Heavenly",
                        "TALES" to "Tales"
                    ).forEach { (id, label) ->
                        item {
                            val selected = feedFilter == id
                            Surface(
                                shape = RoundedCornerShape(TuxRadius.pill),
                                color = if (selected) TuxColors.TextPrimary else TuxColors.FillSubtle,
                                modifier = Modifier.clickable { feedFilter = id }
                            ) {
                                Text(
                                    text = label,
                                    style = MaterialTheme.typography.labelSmall,
                                    fontWeight = FontWeight.SemiBold,
                                    color = if (selected) TuxColors.CanvasBlack else TuxColors.TextSecondary,
                                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp)
                                )
                            }
                        }
                    }
                    item {
                        Surface(
                            shape = RoundedCornerShape(TuxRadius.pill),
                            color = TuxColors.AccentCrimsonDim,
                            modifier = Modifier.clickable { onOpenShorts() }
                        ) {
                            Text(
                                text = "▶ Shorts",
                                style = MaterialTheme.typography.labelSmall,
                                color = TuxColors.AccentCrimson,
                                modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp)
                            )
                        }
                    }
                }
                if (repo.trendingTags.isNotEmpty() || activeTag.isNotBlank()) {
                    LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        if (activeTag.isNotBlank()) {
                            item {
                                Surface(
                                    shape = RoundedCornerShape(TuxRadius.pill),
                                    color = TuxColors.AccentCrimsonDim,
                                    border = BorderStroke(1.dp, TuxColors.AccentCrimson),
                                    modifier = Modifier.clickable { activeTag = "" }
                                ) {
                                    Text(
                                        text = "$activeTag ×",
                                        style = MaterialTheme.typography.labelSmall,
                                        color = TuxColors.AccentCrimson,
                                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp)
                                    )
                                }
                            }
                        }
                        items(repo.trendingTags) { t ->
                            val selected = activeTag.equals(t.tag, ignoreCase = true)
                            Surface(
                                shape = RoundedCornerShape(TuxRadius.pill),
                                color = if (selected) TuxColors.AccentCyanDim else Color.Transparent,
                                border = BorderStroke(1.dp, if (selected) TuxColors.AccentCyan else TuxColors.BorderSubtle),
                                modifier = Modifier.clickable { activeTag = if (selected) "" else t.tag }
                            ) {
                                Text(
                                    text = "${t.tag} (${t.count})",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = if (selected) TuxColors.AccentCyan else TuxColors.TextTertiary,
                                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp)
                                )
                            }
                        }
                    }
                }
            }
        }

        // Empty State
        if (displayedItems.isEmpty()) {
            item {
                TuxCard(modifier = Modifier.fillMaxWidth()) {
                    Column(
                        modifier = Modifier.fillMaxWidth().padding(vertical = 20.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Text(
                            "No posts match this filter yet.",
                            color = TuxColors.TextSecondary,
                            fontWeight = FontWeight.SemiBold
                        )
                        Text(
                            "Post above or clear your active filter.",
                            style = MaterialTheme.typography.bodySmall,
                            color = TuxColors.TextTertiary
                        )
                        if (activeTag.isNotBlank()) {
                            OutlinedButton(
                                onClick = { activeTag = "" },
                                shape = RoundedCornerShape(TuxRadius.pill)
                            ) { Text("Clear Filter") }
                        }
                    }
                }
            }
        }

        // Feed Cards
        items(displayedItems, key = { it.key }) { item ->
            val isOwner = item.feedType == "HEAVENLY_POST" && (item.revealedGodId == me.id || me.isAdmin)
            val canGift = item.revealedGodId != null && item.revealedGodId != me.id
            val isSaved = savedKeys.contains("${item.feedType}:${item.targetId}")

            TuxCard(modifier = Modifier.fillMaxWidth()) {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    // Author Header + Single Overflow Menu
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            modifier = Modifier.weight(1f).let { m ->
                                if (item.revealedGodId != null) m.clickable { onOpenGod(item.revealedGodId) } else m
                            }
                        ) {
                            CosmicAvatar(name = item.authorLabel, avatarUrl = item.authorAvatarUrl, concept = item.conceptName, size = 38.dp)
                            Spacer(Modifier.width(10.dp))
                            Column {
                                Text(
                                    if (item.revealedGodId != null) item.authorLabel else "Anonymous • ${item.authorLabel}",
                                    style = MaterialTheme.typography.titleSmall,
                                    color = TuxColors.TextPrimary,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                                Text(
                                    "${item.worldName ?: "Heavenly Realm"} • ${item.conceptName ?: "Cosmos"}",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = TuxColors.TextTertiary
                                )
                            }
                        }
                        Box {
                            IconButton(
                                onClick = { menuItemKey = if (menuItemKey == item.key) null else item.key },
                                modifier = Modifier.size(32.dp)
                            ) {
                                Icon(Icons.Default.MoreHoriz, contentDescription = "More", tint = TuxColors.TextTertiary, modifier = Modifier.size(20.dp))
                            }
                            DropdownMenu(
                                expanded = menuItemKey == item.key,
                                onDismissRequest = { menuItemKey = null },
                                containerColor = TuxColors.SurfaceVariant
                            ) {
                                if (isOwner) {
                                    DropdownMenuItem(
                                        text = { Text("Edit Post") },
                                        leadingIcon = { Icon(Icons.Default.Edit, null, modifier = Modifier.size(18.dp)) },
                                        onClick = {
                                            menuItemKey = null
                                            editItem = item
                                            editTitle = item.title
                                            editBody = item.body
                                        }
                                    )
                                    DropdownMenuItem(
                                        text = { Text("Delete Post", color = TuxColors.WarningCoral) },
                                        leadingIcon = { Icon(Icons.Default.Delete, null, tint = TuxColors.WarningCoral, modifier = Modifier.size(18.dp)) },
                                        onClick = {
                                            menuItemKey = null
                                            scope.launch { onNotify(repo.deleteHeavenlyPost(item.targetId)) }
                                        }
                                    )
                                } else {
                                    DropdownMenuItem(
                                        text = { Text("Report Content") },
                                        leadingIcon = { Icon(Icons.Default.Flag, null, modifier = Modifier.size(18.dp)) },
                                        onClick = {
                                            menuItemKey = null
                                            reportItem = item
                                        }
                                    )
                                }
                            }
                        }
                    }

                    if (item.recommendationReason.isNotBlank()) {
                        TuxBadge(
                            text = "✦ ${item.recommendationReason}",
                            textColor = TuxColors.SuccessEmerald,
                            containerColor = TuxColors.SuccessEmeraldDim
                        )
                    }
                    if (item.title.isNotBlank()) {
                        Text(item.title, style = MaterialTheme.typography.titleMedium, color = TuxColors.TextPrimary)
                    }
                    if (item.mediaType == "VIDEO" && item.mediaUrl.isNotBlank()) {
                        ExoVideoPlayer(
                            url = item.mediaUrl,
                            title = item.title,
                            autoPlay = false,
                            muted = false,
                            preserveAspectRatio = true,
                            modifier = Modifier.fillMaxWidth().heightIn(min = 180.dp, max = 520.dp)
                        )
                    } else if (item.mediaType == "IMAGE" && item.mediaUrl.isNotBlank()) {
                        AsyncImage(
                            model = ApiClient.resolveMediaUrl(item.mediaUrl),
                            contentDescription = item.title,
                            contentScale = ContentScale.Fit,
                            modifier = Modifier
                                .fillMaxWidth()
                                .wrapContentHeight()
                                .heightIn(max = 520.dp)
                                .clip(RoundedCornerShape(TuxRadius.sm))
                                .background(TuxColors.CanvasBlack)
                        )
                    }
                    if (item.body.isNotBlank()) {
                        Text(item.body, style = MaterialTheme.typography.bodyLarge, color = TuxColors.TextHigh)
                    }

                    item.echoPreview?.let { ep ->
                        Surface(
                            color = TuxColors.BaseSurface,
                            shape = RoundedCornerShape(TuxRadius.sm),
                            border = BorderStroke(1.dp, TuxColors.AccentCyan.copy(alpha = 0.25f)),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                Text("↻ Echoed ${ep.targetType} from ${ep.authorLabel}", style = MaterialTheme.typography.labelSmall, color = TuxColors.AccentCyan)
                                if (ep.title.isNotBlank()) Text(ep.title, fontWeight = FontWeight.SemiBold, style = MaterialTheme.typography.bodySmall)
                                if (ep.excerpt.isNotBlank()) Text(ep.excerpt, style = MaterialTheme.typography.bodySmall, color = TuxColors.TextSecondary, maxLines = 3, overflow = TextOverflow.Ellipsis)
                            }
                        }
                    }

                    HorizontalDivider(color = TuxColors.FillSubtle)

                    // Compact Low-Friction Action Row
                    LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                        if (item.feedType == "HEAVENLY_POST") {
                            items(COSMIC_REACTIONS) { (key, emoji) ->
                                val selected = item.myReaction == key
                                val cnt = item.reactionCounts[key] ?: if (key == "LIKE") item.likesCount else 0
                                Surface(
                                    shape = RoundedCornerShape(TuxRadius.pill),
                                    color = if (selected) TuxColors.AccentCrimsonDim else TuxColors.FillSubtle,
                                    border = BorderStroke(1.dp, if (selected) TuxColors.AccentCrimson.copy(alpha = 0.5f) else Color.Transparent),
                                    modifier = Modifier.clickable { scope.launch { onNotify(repo.reactHeavenlyPost(item.targetId, key)) } }
                                ) {
                                    Text(
                                        text = if (cnt > 0) "$emoji $cnt" else emoji,
                                        style = MaterialTheme.typography.labelSmall,
                                        color = TuxColors.TextHigh,
                                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp)
                                    )
                                }
                            }
                        } else {
                            item {
                                Surface(
                                    shape = RoundedCornerShape(TuxRadius.pill),
                                    color = TuxColors.FillSubtle,
                                    modifier = Modifier.clickable {
                                        scope.launch {
                                            val msg = if (item.feedType == "TALE") repo.likeTale(item.worldId!!, item.targetId)
                                            else repo.likeMedia(item.worldId!!, item.targetId)
                                            onNotify(msg)
                                        }
                                    }
                                ) {
                                    Text("❤️ ${item.likesCount}", style = MaterialTheme.typography.labelSmall, color = TuxColors.TextHigh, modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp))
                                }
                            }
                        }

                        item {
                            Surface(
                                shape = RoundedCornerShape(TuxRadius.pill),
                                color = TuxColors.FillSubtle,
                                modifier = Modifier.clickable {
                                    commentsItem = item
                                    scope.launch {
                                        commentsList = runCatching {
                                            when (item.feedType) {
                                                "HEAVENLY_POST" -> ApiClient.service.getHeavenlyPostComments(item.targetId).comments
                                                "TALE" -> ApiClient.service.getTaleComments(item.worldId!!, item.targetId).comments
                                                else -> ApiClient.service.getMediaComments(item.worldId!!, item.targetId).comments
                                            }
                                        }.getOrDefault(emptyList())
                                    }
                                }
                            ) {
                                Text("💬 ${item.commentsCount}", style = MaterialTheme.typography.labelSmall, color = TuxColors.TextHigh, modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp))
                            }
                        }

                        item {
                            Surface(
                                shape = RoundedCornerShape(TuxRadius.pill),
                                color = TuxColors.FillSubtle,
                                modifier = Modifier.clickable { echoItem = item; echoQuote = "" }
                            ) {
                                Text("↻ Echo", style = MaterialTheme.typography.labelSmall, color = TuxColors.TextSecondary, modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp))
                            }
                        }

                        item {
                            Surface(
                                shape = RoundedCornerShape(TuxRadius.pill),
                                color = if (isSaved) TuxColors.AccentGoldDim else TuxColors.FillSubtle,
                                modifier = Modifier.clickable {
                                    scope.launch {
                                        onNotify(repo.toggleBookmark(item.feedType, item.targetId, item.title.ifBlank { "Saved Dispatch" }, item.worldName ?: "Heavenly Realm"))
                                    }
                                }
                            ) {
                                Text(
                                    if (isSaved) "★ Saved" else "☆ Save",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = if (isSaved) TuxColors.AccentGold else TuxColors.TextSecondary,
                                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp)
                                )
                            }
                        }

                        if (canGift) {
                            item {
                                Surface(
                                    shape = RoundedCornerShape(TuxRadius.pill),
                                    color = TuxColors.AccentGoldDim,
                                    modifier = Modifier.clickable { giftItem = item }
                                ) {
                                    Text("✦ 10:100", style = MaterialTheme.typography.labelSmall, color = TuxColors.AccentGold, modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp))
                                }
                            }
                        }

                        if (item.worldId != null) {
                            item {
                                Surface(
                                    shape = RoundedCornerShape(TuxRadius.pill),
                                    color = TuxColors.AccentCyanDim,
                                    modifier = Modifier.clickable { onOpenWorld(item.worldId) }
                                ) {
                                    Text("World →", style = MaterialTheme.typography.labelSmall, color = TuxColors.AccentCyan, modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp))
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    // Bottom Sheet: Quick Composer
    if (showComposer) {
        ModalBottomSheet(
            onDismissRequest = { showComposer = false },
            containerColor = TuxColors.ElevatedCard,
            scrimColor = TuxColors.SheetBackdrop,
            shape = RoundedCornerShape(topStart = TuxRadius.lg, topEnd = TuxRadius.lg),
            dragHandle = null
        ) {
            TuxSheetHeader(title = "Create Dispatch", onClose = { showComposer = false })
            Column(
                modifier = Modifier
                    .verticalScroll(rememberScrollState())
                    .padding(TuxSpacing.lg),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                TuxSegmentedPillRow(
                    options = listOf("TEXT" to "Post", "VIDEO" to "Video", "IMAGE" to "Photo"),
                    selectedKey = composerMode,
                    onSelect = { composerMode = it }
                )

                Text("Destination", style = MaterialTheme.typography.labelSmall, color = TuxColors.TextTertiary)
                LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    item {
                        val sel = targetWorldId == null
                        Surface(
                            shape = RoundedCornerShape(TuxRadius.pill),
                            color = if (sel) TuxColors.AccentGoldDim else TuxColors.FillSubtle,
                            border = BorderStroke(1.dp, if (sel) TuxColors.AccentGold else Color.Transparent),
                            modifier = Modifier.clickable { targetWorldId = null }
                        ) {
                            Text("✦ Heavenly Realm", style = MaterialTheme.typography.labelSmall, color = if (sel) TuxColors.AccentGold else TuxColors.TextSecondary, modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp))
                        }
                    }
                    items(writableWorlds) { (wId, wName) ->
                        val sel = targetWorldId == wId
                        Surface(
                            shape = RoundedCornerShape(TuxRadius.pill),
                            color = if (sel) TuxColors.AccentCyanDim else TuxColors.FillSubtle,
                            border = BorderStroke(1.dp, if (sel) TuxColors.AccentCyan else Color.Transparent),
                            modifier = Modifier.clickable { targetWorldId = wId }
                        ) {
                            Text(wName, style = MaterialTheme.typography.labelSmall, color = if (sel) TuxColors.AccentCyan else TuxColors.TextSecondary, modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp))
                        }
                    }
                }

                OutlinedTextField(
                    value = composerTitle,
                    onValueChange = { composerTitle = it },
                    label = { Text(if (composerMode == "VIDEO") "Video Title" else "Title") },
                    colors = tuxTextFieldColors(),
                    modifier = Modifier.fillMaxWidth()
                )

                if (composerMode != "TEXT") {
                    AndroidMediaPickerButton(
                        repo = repo,
                        mimeFilter = if (composerMode == "VIDEO") "video/*" else "image/*",
                        buttonLabel = if (composerMode == "VIDEO") "Pick Video (.mp4/.webm)" else "Pick Image from Phone",
                        onUploaded = { fileUrl, _, filename ->
                            composerMediaUrl = fileUrl
                            if (composerTitle.isBlank()) composerTitle = filename.substringBeforeLast(".")
                            onNotify("Uploaded $filename!")
                        },
                        onError = onNotify
                    )
                    OutlinedTextField(
                        value = composerMediaUrl,
                        onValueChange = { composerMediaUrl = it },
                        label = { Text("Or paste Media / YouTube URL") },
                        colors = tuxTextFieldColors(),
                        modifier = Modifier.fillMaxWidth()
                    )
                }

                OutlinedTextField(
                    value = composerBody,
                    onValueChange = { composerBody = it },
                    label = { Text("Story / Caption (#Hashtags)") },
                    minLines = 3,
                    colors = tuxTextFieldColors(),
                    modifier = Modifier.fillMaxWidth()
                )

                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    if (targetWorldId == null) {
                        Surface(
                            shape = RoundedCornerShape(TuxRadius.pill),
                            color = TuxColors.FillSubtle,
                            modifier = Modifier.clickable { composerVisibility = if (composerVisibility == "PUBLIC") "NEIGHBORS" else "PUBLIC" }
                        ) {
                            Text(
                                if (composerVisibility == "PUBLIC") "🌍 Public" else "🤝 Neighbors",
                                style = MaterialTheme.typography.labelMedium,
                                color = TuxColors.TextHigh,
                                modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp)
                            )
                        }
                    } else Spacer(Modifier.width(1.dp))

                    Button(
                        onClick = {
                            scope.launch {
                                val wId = targetWorldId
                                val msg = if (wId == null) {
                                    repo.createHeavenlyPost(
                                        title = composerTitle.trim(),
                                        body = composerBody.trim(),
                                        postType = composerMode,
                                        mediaUrl = if (composerMode == "TEXT") "" else composerMediaUrl.trim(),
                                        visibility = composerVisibility
                                    )
                                } else if (composerMode == "TEXT") {
                                    repo.publishTale(wId, composerTitle.trim(), composerBody.trim())
                                } else {
                                    repo.publishWorldMedia(wId, composerTitle.trim(), composerMode, composerMediaUrl.trim(), composerBody.trim())
                                }
                                onNotify(msg)
                                composerTitle = ""
                                composerBody = ""
                                composerMediaUrl = ""
                                showComposer = false
                            }
                        },
                        shape = RoundedCornerShape(TuxRadius.pill),
                        colors = ButtonDefaults.buttonColors(containerColor = TuxColors.AccentGold, contentColor = TuxColors.CanvasBlack),
                        modifier = Modifier.height(TuxSpacing.TouchMin)
                    ) {
                        Text("Publish", fontWeight = FontWeight.Bold)
                    }
                }
                Spacer(Modifier.height(TuxSpacing.md))
            }
        }
    }

    // Bottom Sheet: Comments
    commentsItem?.let { target ->
        ModalBottomSheet(
            onDismissRequest = { commentsItem = null },
            containerColor = TuxColors.ElevatedCard,
            scrimColor = TuxColors.SheetBackdrop,
            shape = RoundedCornerShape(topStart = TuxRadius.lg, topEnd = TuxRadius.lg),
            dragHandle = null
        ) {
            TuxSheetHeader(title = "${commentsList.size} Comments", onClose = { commentsItem = null })
            Column(Modifier.padding(TuxSpacing.lg), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                LazyColumn(modifier = Modifier.heightIn(max = 280.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (commentsList.isEmpty()) {
                        item { Text("No comments yet. Start the thread!", color = TuxColors.TextTertiary) }
                    } else {
                        items(commentsList) { cm ->
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.Top) {
                                CosmicAvatar(name = cm.authorLabel, size = 30.dp)
                                Column {
                                    Text(cm.authorLabel, style = MaterialTheme.typography.labelMedium, color = TuxColors.TextSecondary)
                                    Text(cm.body, style = MaterialTheme.typography.bodyMedium, color = TuxColors.TextPrimary)
                                }
                            }
                        }
                    }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    OutlinedTextField(
                        value = commentDraft,
                        onValueChange = { commentDraft = it },
                        placeholder = { Text("Add comment…") },
                        shape = RoundedCornerShape(TuxRadius.pill),
                        colors = tuxTextFieldColors(),
                        singleLine = true,
                        modifier = Modifier.weight(1f)
                    )
                    IconButton(
                        onClick = {
                            val txt = commentDraft.trim()
                            if (txt.isBlank()) return@IconButton
                            scope.launch {
                                runCatching {
                                    when (target.feedType) {
                                        "HEAVENLY_POST" -> ApiClient.service.addHeavenlyPostComment(target.targetId, mapOf("body" to txt))
                                        "TALE" -> ApiClient.service.addTaleComment(target.worldId!!, target.targetId, mapOf("body" to txt))
                                        else -> ApiClient.service.addMediaComment(target.worldId!!, target.targetId, mapOf("body" to txt))
                                    }
                                    commentsList = when (target.feedType) {
                                        "HEAVENLY_POST" -> ApiClient.service.getHeavenlyPostComments(target.targetId).comments
                                        "TALE" -> ApiClient.service.getTaleComments(target.worldId!!, target.targetId).comments
                                        else -> ApiClient.service.getMediaComments(target.worldId!!, target.targetId).comments
                                    }
                                    commentDraft = ""
                                    repo.refreshFypLive()
                                }.onFailure { onNotify(it.message ?: "Failed to post comment") }
                            }
                        },
                        modifier = Modifier.size(44.dp).clip(CircleShape).background(TuxColors.AccentGold)
                    ) {
                        Icon(Icons.AutoMirrored.Filled.Send, contentDescription = "Post", tint = TuxColors.CanvasBlack)
                    }
                }
                Spacer(Modifier.height(TuxSpacing.sm))
            }
        }
    }

    // Echo Dialog
    echoItem?.let { target ->
        AlertDialog(
            onDismissRequest = { echoItem = null },
            containerColor = TuxColors.ElevatedCard,
            title = { Text("Echo to Heavenly Realm") },
            text = {
                OutlinedTextField(
                    value = echoQuote,
                    onValueChange = { echoQuote = it },
                    label = { Text("Add commentary / #hashtags (optional)") },
                    colors = tuxTextFieldColors(),
                    modifier = Modifier.fillMaxWidth()
                )
            },
            confirmButton = {
                Button(
                    onClick = {
                        scope.launch {
                            onNotify(repo.createHeavenlyPost("", echoQuote.trim(), "TEXT", "", "PUBLIC", target.feedType, target.targetId))
                            echoItem = null
                        }
                    },
                    shape = RoundedCornerShape(TuxRadius.pill)
                ) { Text("Echo") }
            },
            dismissButton = { TextButton(onClick = { echoItem = null }) { Text("Cancel") } }
        )
    }

    // Edit Dialog
    editItem?.let { target ->
        AlertDialog(
            onDismissRequest = { editItem = null },
            containerColor = TuxColors.ElevatedCard,
            title = { Text("Edit Heavenly Post") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = editTitle, onValueChange = { editTitle = it }, label = { Text("Title") }, colors = tuxTextFieldColors())
                    OutlinedTextField(value = editBody, onValueChange = { editBody = it }, label = { Text("Body") }, colors = tuxTextFieldColors())
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        scope.launch {
                            onNotify(repo.updateHeavenlyPost(target.targetId, editTitle, editBody, target.visibility))
                            editItem = null
                        }
                    },
                    shape = RoundedCornerShape(TuxRadius.pill)
                ) { Text("Save") }
            },
            dismissButton = { TextButton(onClick = { editItem = null }) { Text("Cancel") } }
        )
    }

    // Report Dialog
    reportItem?.let { target ->
        AlertDialog(
            onDismissRequest = { reportItem = null },
            containerColor = TuxColors.ElevatedCard,
            title = { Text("Report Content") },
            text = { OutlinedTextField(value = reportReason, onValueChange = { reportReason = it }, label = { Text("Reason") }, colors = tuxTextFieldColors()) },
            confirmButton = {
                Button(
                    onClick = {
                        if (reportReason.isBlank()) return@Button
                        scope.launch {
                            runCatching {
                                ApiClient.service.submitReport(mapOf("target_type" to target.feedType, "target_id" to target.targetId, "reason" to reportReason.trim()))
                            }.onSuccess { onNotify("Report submitted.") }
                            reportItem = null
                            reportReason = ""
                        }
                    },
                    shape = RoundedCornerShape(TuxRadius.pill)
                ) { Text("Submit") }
            },
            dismissButton = { TextButton(onClick = { reportItem = null }) { Text("Cancel") } }
        )
    }

    // 10:100 Gift Dialog
    giftItem?.let { target ->
        AlertDialog(
            onDismissRequest = { giftItem = null },
            containerColor = TuxColors.ElevatedCard,
            title = { Text("10:100 Blessing → ${target.authorLabel}") },
            text = {
                OutlinedTextField(value = giftAmountText, onValueChange = { giftAmountText = it }, label = { Text("Spend DP (Recipient gets 10x)") }, colors = tuxTextFieldColors())
            },
            confirmButton = {
                Button(
                    onClick = {
                        val amt = giftAmountText.trim().toDoubleOrNull()
                        if (amt == null || amt <= 0.0) {
                            onNotify("Enter a valid positive DP amount.")
                            return@Button
                        }
                        scope.launch {
                            runCatching {
                                ApiClient.service.sendGift10x(
                                    mapOf("recipient_god_id" to target.revealedGodId!!, "spend_amount" to amt, "idempotency_key" to "android-gift-${java.util.UUID.randomUUID()}")
                                )
                            }.onSuccess {
                                repo.refreshAllLive()
                                onNotify("Blessed ${target.authorLabel} with ${amt * 10} DP!")
                            }.onFailure { onNotify(it.message ?: "Gift failed") }
                            giftItem = null
                        }
                    },
                    shape = RoundedCornerShape(TuxRadius.pill),
                    colors = ButtonDefaults.buttonColors(containerColor = TuxColors.AccentGold, contentColor = TuxColors.CanvasBlack)
                ) { Text("Send Blessing") }
            },
            dismissButton = { TextButton(onClick = { giftItem = null }) { Text("Cancel") } }
        )
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun ShortsVerticalPagerTab(
    repo: UniverseRepository,
    allItems: List<UnifiedFeedItem>,
    onOpenGod: (String) -> Unit,
    onOpenWorld: (String) -> Unit,
    onNotify: (String) -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val me = repo.currentGod.value
    val animationsEnabled = repo.animationsEnabled.value
    var shortsMode by remember { mutableStateOf("PANTHEON") } // FOLLOWING | PANTHEON | WORLDS | VIDEOS
    var muted by remember { mutableStateOf(false) }
    var burstMap by remember { mutableStateOf<Map<String, Long>>(emptyMap()) }
    var expandedKeys by remember { mutableStateOf<Set<String>>(emptySet()) }
    var bundleInFlightKeys by remember { mutableStateOf<Set<String>>(emptySet()) }
    var commentsItem by remember { mutableStateOf<UnifiedFeedItem?>(null) }
    var commentsList by remember { mutableStateOf<List<PostCommentItem>>(emptyList()) }
    var commentDraft by remember { mutableStateOf("") }

    val visible = remember(allItems, shortsMode, repo.followingGodIds.toList(), me?.id) {
        when (shortsMode) {
            "VIDEOS" -> allItems.filter { it.mediaType == "VIDEO" }
            "WORLDS" -> allItems.filter { it.worldId != null }
            "FOLLOWING" -> allItems.filter { it.revealedGodId != null && (repo.followingGodIds.contains(it.revealedGodId) || it.revealedGodId == me?.id) }
            else -> allItems
        }
    }

    val pagerState = rememberPagerState(pageCount = { visible.size.coerceAtLeast(1) })
    LaunchedEffect(shortsMode) {
        pagerState.scrollToPage(0)
    }

    if (visible.isEmpty()) {
        Box(Modifier.fillMaxSize().background(TuxColors.CanvasBlack)) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = TuxSpacing.md, vertical = 52.dp)
                    .align(Alignment.TopCenter),
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                listOf("FOLLOWING" to "Following", "PANTHEON" to "Pantheon", "WORLDS" to "Worlds", "VIDEOS" to "Videos").forEach { (key, label) ->
                    Surface(
                        shape = RoundedCornerShape(TuxRadius.pill),
                        color = if (shortsMode == key) TuxColors.TextPrimary.copy(alpha = 0.92f) else TuxColors.ScrimMid,
                        modifier = Modifier.clickable { shortsMode = key }
                    ) {
                        Text(label, style = MaterialTheme.typography.labelSmall, color = if (shortsMode == key) TuxColors.CanvasBlack else TuxColors.TextPrimary, modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp))
                    }
                }
            }
            Text("No Celestial Shorts in this view yet.", color = TuxColors.TextTertiary, modifier = Modifier.align(Alignment.Center))
        }
        return
    }

    Box(modifier = Modifier.fillMaxSize().background(TuxColors.CanvasBlack)) {
        VerticalPager(
            state = pagerState,
            modifier = Modifier.fillMaxSize()
        ) { page ->
            val item = visible[page]
            val isActive = pagerState.currentPage == page
            val accent = conceptAccentColor(item.conceptName)
            val burstKey = burstMap[item.key] ?: 0L
            val isSelf = me != null && item.revealedGodId == me.id
            val isFollowing = item.revealedGodId != null && repo.followingGodIds.contains(item.revealedGodId)
            val isExpanded = expandedKeys.contains(item.key)
            val isBundleInFlight = bundleInFlightKeys.contains(item.key)

            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(Brush.verticalGradient(listOf(accent.copy(alpha = 0.24f), TuxColors.CanvasBlack)))
                    .pointerInput(item.key) {
                        detectTapGestures(
                            onDoubleTap = {
                                burstMap = burstMap + (item.key to System.currentTimeMillis())
                                scope.launch {
                                    when (item.feedType) {
                                        "HEAVENLY_POST" -> if (item.myReaction != "LIKE") {
                                            repo.reactHeavenlyPost(item.targetId, "LIKE")
                                        }
                                        "TALE" -> if (item.myReaction != "LIKE") {
                                            repo.likeTale(item.worldId!!, item.targetId)
                                        }
                                        else -> if (item.myReaction != "LIKE") {
                                            repo.likeMedia(item.worldId!!, item.targetId)
                                        }
                                    }
                                }
                            }
                        )
                    }
            ) {
                if (item.mediaType == "VIDEO" && item.mediaUrl.isNotBlank()) {
                    ExoVideoPlayer(
                        url = item.mediaUrl,
                        title = item.title,
                        autoPlay = isActive,
                        muted = muted,
                        useController = false,
                        showMuteButton = false,
                        showPlaybackButton = true,
                        modifier = Modifier.fillMaxSize()
                    )
                } else if (item.mediaType == "IMAGE" && item.mediaUrl.isNotBlank()) {
                    AsyncImage(
                        model = ApiClient.resolveMediaUrl(item.mediaUrl),
                        contentDescription = item.title,
                        contentScale = ContentScale.Fit,
                        modifier = Modifier.fillMaxSize().background(TuxColors.CanvasBlack)
                    )
                }

                // TUX Vertical Scrim for instant text legibility
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .background(
                            Brush.verticalGradient(
                                0.0f to TuxColors.ScrimMid,
                                0.28f to Color.Transparent,
                                0.68f to TuxColors.ScrimMid,
                                1.0f to TuxColors.CanvasBlack.copy(alpha = 0.94f)
                            )
                        )
                )

                TuxHeartBurstOverlay(triggerKey = burstKey, enabled = animationsEnabled)

                // Compact floating sub-controls below the top underline tabs
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = TuxSpacing.md, vertical = 52.dp)
                        .align(Alignment.TopCenter),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        listOf("FOLLOWING" to "Following", "PANTHEON" to "Pantheon", "WORLDS" to "Worlds", "VIDEOS" to "Videos").forEach { (key, label) ->
                            Surface(
                                shape = RoundedCornerShape(TuxRadius.pill),
                                color = if (shortsMode == key) TuxColors.TextPrimary.copy(alpha = 0.92f) else TuxColors.ScrimMid,
                                modifier = Modifier.clickable { shortsMode = key }
                            ) {
                                Text(label, style = MaterialTheme.typography.labelSmall, color = if (shortsMode == key) TuxColors.CanvasBlack else TuxColors.TextPrimary, modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp))
                            }
                        }
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                        Text("${page + 1}/${visible.size}", style = MaterialTheme.typography.labelSmall, color = TuxColors.TextSecondary)
                        Box(
                            modifier = Modifier
                                .size(34.dp)
                                .clip(CircleShape)
                                .background(TuxColors.ScrimMid)
                                .border(1.dp, TuxColors.BorderControl, CircleShape)
                                .clickable { muted = !muted },
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(
                                imageVector = if (muted) Icons.Default.VolumeOff else Icons.Default.VolumeUp,
                                contentDescription = if (muted) "Unmute video" else "Mute video",
                                tint = TuxColors.TextPrimary,
                                modifier = Modifier.size(18.dp)
                            )
                        }
                    }
                }

                // Bottom-Right TUX Action Rail
                Column(
                    modifier = Modifier
                        .align(Alignment.BottomEnd)
                        .padding(end = TuxSpacing.md, bottom = 24.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(14.dp)
                ) {
                    // Creator Avatar + overlapping #FE2C55 '+' pip
                    Box(contentAlignment = Alignment.BottomCenter) {
                        CosmicAvatar(
                            name = item.authorLabel,
                            avatarUrl = item.authorAvatarUrl,
                            concept = item.conceptName,
                            size = 46.dp,
                            onClick = item.revealedGodId?.let { gid -> { onOpenGod(gid) } }
                        )
                        if (!isSelf && !isFollowing && item.revealedGodId != null) {
                            Box(
                                modifier = Modifier
                                    .offset(y = 8.dp)
                                    .size(20.dp)
                                    .clip(CircleShape)
                                    .background(TuxColors.AccentCrimson)
                                    .clickable {
                                        scope.launch {
                                            val target = com.godstales.app.model.GodAccount(id = item.revealedGodId, godname = item.authorLabel)
                                            onNotify(repo.followAsAngel(target))
                                        }
                                    },
                                contentAlignment = Alignment.Center
                            ) {
                                Icon(Icons.Default.Add, contentDescription = "Follow", tint = Color.White, modifier = Modifier.size(14.dp))
                            }
                        }
                    }
                    Spacer(Modifier.height(2.dp))

                    TuxActionRailButton(
                        icon = Icons.Default.Favorite,
                        label = "${item.likesCount}",
                        tint = if (item.myReaction == "LIKE") TuxColors.AccentCrimson else TuxColors.TextPrimary,
                        animationsEnabled = animationsEnabled,
                        onClick = {
                            scope.launch {
                                val msg = when (item.feedType) {
                                    "HEAVENLY_POST" -> repo.reactHeavenlyPost(item.targetId, "LIKE")
                                    "TALE" -> repo.likeTale(item.worldId!!, item.targetId)
                                    else -> repo.likeMedia(item.worldId!!, item.targetId)
                                }
                                onNotify(msg)
                            }
                        }
                    )

                    TuxActionRailButton(
                        icon = Icons.Default.Star,
                        label = if (isBundleInFlight) "…" else "10:100",
                        tint = TuxColors.CanvasBlack,
                        containerColor = TuxColors.AccentGold,
                        labelColor = TuxColors.AccentGold,
                        animationsEnabled = animationsEnabled,
                        onClick = {
                            if (isBundleInFlight) return@TuxActionRailButton
                            bundleInFlightKeys = bundleInFlightKeys + item.key
                            scope.launch {
                                try {
                                    val msg = repo.executeDivineBundle(
                                        feedType = item.feedType,
                                        targetId = item.targetId,
                                        worldId = item.worldId,
                                        authorGodId = item.revealedGodId,
                                        authorLabel = item.authorLabel
                                    )
                                    onNotify(msg)
                                } finally {
                                    bundleInFlightKeys = bundleInFlightKeys - item.key
                                }
                            }
                        }
                    )

                    TuxActionRailButton(
                        icon = Icons.Default.ChatBubbleOutline,
                        label = "${item.commentsCount}",
                        animationsEnabled = animationsEnabled,
                        onClick = {
                            commentsItem = item
                            commentsList = emptyList()
                            scope.launch {
                                runCatching {
                                    commentsList = when (item.feedType) {
                                        "HEAVENLY_POST" -> ApiClient.service.getHeavenlyPostComments(item.targetId).comments
                                        "TALE" -> ApiClient.service.getTaleComments(item.worldId!!, item.targetId).comments
                                        else -> ApiClient.service.getMediaComments(item.worldId!!, item.targetId).comments
                                    }
                                }.onFailure { onNotify(it.message ?: "Failed to load comments") }
                            }
                        }
                    )

                    TuxActionRailButton(
                        icon = Icons.Default.Repeat,
                        label = "Echo",
                        tint = TuxColors.SuccessEmerald,
                        animationsEnabled = animationsEnabled,
                        onClick = {
                            scope.launch { onNotify(repo.createHeavenlyPost("", "", "TEXT", "", "PUBLIC", item.feedType, item.targetId)) }
                        }
                    )

                    TuxActionRailButton(
                        icon = Icons.Default.Bookmark,
                        label = "Save",
                        tint = TuxColors.AccentGold,
                        animationsEnabled = animationsEnabled,
                        onClick = {
                            scope.launch { onNotify(repo.toggleBookmark(item.feedType, item.targetId, item.title.ifBlank { "Short" }, item.worldName ?: "Heavenly Realm")) }
                        }
                    )

                    if (item.worldId != null) {
                        TuxActionRailButton(
                            icon = Icons.Default.Public,
                            label = "World",
                            tint = TuxColors.AccentCyan,
                            borderColor = TuxColors.AccentCyan.copy(alpha = 0.45f),
                            animationsEnabled = animationsEnabled,
                            onClick = { onOpenWorld(item.worldId) }
                        )
                    }

                    TuxActionRailButton(
                        icon = Icons.Default.Share,
                        label = "Share",
                        animationsEnabled = animationsEnabled,
                        onClick = {
                            val sendIntent = Intent(Intent.ACTION_SEND).apply {
                                putExtra(Intent.EXTRA_TEXT, "${item.title.ifBlank { "Cosmic Dispatch" }} — ${item.authorLabel} on GOD'S TALES")
                                type = "text/plain"
                            }
                            context.startActivity(Intent.createChooser(sendIntent, "Share Lore"))
                        }
                    )
                }

                // Bottom-Left Metadata Stack (max 74% width so rail never overlaps)
                Column(
                    modifier = Modifier
                        .align(Alignment.BottomStart)
                        .fillMaxWidth(0.74f)
                        .padding(start = TuxSpacing.lg, bottom = TuxSpacing.xxl),
                    verticalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        item.conceptName?.let {
                            TuxBadge(text = "#$it", textColor = TuxColors.AccentCyan, containerColor = TuxColors.AccentCyanDim)
                        }
                        TuxBadge(text = item.mediaType, textColor = TuxColors.AccentGold, containerColor = TuxColors.ScrimMid)
                    }
                    Text(
                        text = "@${item.authorLabel}",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold,
                        color = TuxColors.TextPrimary,
                        modifier = Modifier.let { m -> if (item.revealedGodId != null) m.clickable { onOpenGod(item.revealedGodId) } else m }
                    )
                    if (item.title.isNotBlank()) {
                        Text(
                            text = item.title,
                            style = MaterialTheme.typography.titleLarge,
                            color = TuxColors.TextPrimary,
                            maxLines = 2,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                    if (item.body.isNotBlank()) {
                        Text(
                            text = item.body,
                            style = MaterialTheme.typography.bodyMedium,
                            color = TuxColors.TextHigh,
                            maxLines = if (isExpanded) Int.MAX_VALUE else 3,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier.clickable {
                                expandedKeys = if (isExpanded) expandedKeys - item.key else expandedKeys + item.key
                            }
                        )
                    }
                    if (item.worldName != null) {
                        Text(
                            text = "${item.worldName}  →",
                            style = MaterialTheme.typography.labelSmall,
                            color = TuxColors.AccentGold,
                            modifier = Modifier.clickable { item.worldId?.let(onOpenWorld) }
                        )
                    }
                }
            }
        }

        // Interactive Comments ModalBottomSheet (preserves VerticalPager page position)
        commentsItem?.let { target ->
            ModalBottomSheet(
                onDismissRequest = { commentsItem = null },
                containerColor = TuxColors.ElevatedCard,
                scrimColor = TuxColors.SheetBackdrop,
                shape = RoundedCornerShape(topStart = TuxRadius.lg, topEnd = TuxRadius.lg),
                dragHandle = null
            ) {
                TuxSheetHeader(title = "${commentsList.size} Comments", onClose = { commentsItem = null })
                Column(Modifier.padding(TuxSpacing.lg), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    LazyColumn(modifier = Modifier.heightIn(max = 280.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        if (commentsList.isEmpty()) {
                            item { Text("No comments yet. Start the thread!", color = TuxColors.TextTertiary) }
                        } else {
                            items(commentsList) { cm ->
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.Top) {
                                    CosmicAvatar(name = cm.authorLabel, size = 30.dp)
                                    Column {
                                        Text(cm.authorLabel, style = MaterialTheme.typography.labelMedium, color = TuxColors.TextSecondary)
                                        Text(cm.body, style = MaterialTheme.typography.bodyMedium, color = TuxColors.TextPrimary)
                                    }
                                }
                            }
                        }
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                        OutlinedTextField(
                            value = commentDraft,
                            onValueChange = { commentDraft = it },
                            placeholder = { Text("Add comment…") },
                            shape = RoundedCornerShape(TuxRadius.pill),
                            colors = tuxTextFieldColors(),
                            singleLine = true,
                            modifier = Modifier.weight(1f)
                        )
                        IconButton(
                            onClick = {
                                val txt = commentDraft.trim()
                                if (txt.isBlank()) return@IconButton
                                scope.launch {
                                    runCatching {
                                        when (target.feedType) {
                                            "HEAVENLY_POST" -> ApiClient.service.addHeavenlyPostComment(target.targetId, mapOf("body" to txt))
                                            "TALE" -> ApiClient.service.addTaleComment(target.worldId!!, target.targetId, mapOf("body" to txt))
                                            else -> ApiClient.service.addMediaComment(target.worldId!!, target.targetId, mapOf("body" to txt))
                                        }
                                        commentsList = when (target.feedType) {
                                            "HEAVENLY_POST" -> ApiClient.service.getHeavenlyPostComments(target.targetId).comments
                                            "TALE" -> ApiClient.service.getTaleComments(target.worldId!!, target.targetId).comments
                                            else -> ApiClient.service.getMediaComments(target.worldId!!, target.targetId).comments
                                        }
                                        commentDraft = ""
                                        repo.refreshFypLive()
                                    }.onFailure { onNotify(it.message ?: "Failed to post comment") }
                                }
                            },
                            modifier = Modifier.size(44.dp).clip(CircleShape).background(TuxColors.AccentGold)
                        ) {
                            Icon(Icons.AutoMirrored.Filled.Send, contentDescription = "Post", tint = TuxColors.CanvasBlack)
                        }
                    }
                    Spacer(Modifier.height(TuxSpacing.sm))
                }
            }
        }
    }
}

@Composable
private fun DiscoverAndRanksTab(
    repo: UniverseRepository,
    onOpenGod: (String) -> Unit,
    onOpenWorld: (String) -> Unit,
    onNotify: (String) -> Unit
) {
    val scope = rememberCoroutineScope()
    val me = repo.currentGod.value ?: return
    var sortBy by remember { mutableStateOf("angels") }

    LazyColumn(
        contentPadding = PaddingValues(TuxSpacing.lg),
        verticalArrangement = Arrangement.spacedBy(TuxSpacing.sm)
    ) {
        item {
            Text("Concept-Aware Gods", style = MaterialTheme.typography.titleMedium, color = TuxColors.AccentGold)
        }
        items(repo.fypGods.filter { it.id != me.id }) { god ->
            val following = repo.followingGodIds.contains(god.id)
            TuxCard(modifier = Modifier.fillMaxWidth(), onClick = { onOpenGod(god.id) }) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    CosmicAvatar(name = god.godname, avatarUrl = god.avatarUrl, concept = god.resolvedConcept, size = 44.dp)
                    Spacer(Modifier.width(12.dp))
                    Column(Modifier.weight(1f)) {
                        Text(god.godname, fontWeight = FontWeight.Bold, color = TuxColors.TextPrimary)
                        Text("${god.resolvedConcept} • ${god.angelCount} Angels • ${god.dpBalance} DP", style = MaterialTheme.typography.labelSmall, color = TuxColors.TextSecondary)
                        if (god.recommendationReason.isNotBlank()) {
                            Text(god.recommendationReason, style = MaterialTheme.typography.labelSmall, color = TuxColors.SuccessEmerald)
                        }
                    }
                }
                Spacer(Modifier.height(8.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedButton(
                        onClick = { scope.launch { onNotify(repo.requestNeighbor(god.id)) } },
                        shape = RoundedCornerShape(TuxRadius.pill),
                        border = BorderStroke(1.dp, TuxColors.BorderControl),
                        contentPadding = PaddingValues(horizontal = 14.dp, vertical = 4.dp),
                        modifier = Modifier.height(34.dp)
                    ) { Text("+ Neighbor", style = MaterialTheme.typography.labelSmall) }
                    Button(
                        onClick = { scope.launch { onNotify(repo.followAsAngel(god)) } },
                        enabled = !following,
                        shape = RoundedCornerShape(TuxRadius.pill),
                        colors = ButtonDefaults.buttonColors(
                            containerColor = if (following) TuxColors.FillSubtle else TuxColors.AccentCrimson,
                            contentColor = TuxColors.TextPrimary
                        ),
                        contentPadding = PaddingValues(horizontal = 14.dp, vertical = 4.dp),
                        modifier = Modifier.height(34.dp)
                    ) { Text(if (following) "Following" else "Follow (50 DP)", style = MaterialTheme.typography.labelSmall) }
                }
            }
        }

        item {
            Spacer(Modifier.height(6.dp))
            Text("Featured Worlds", style = MaterialTheme.typography.titleMedium, color = TuxColors.AccentCyan)
        }
        items(repo.fypWorlds) { w ->
            TuxCard(modifier = Modifier.fillMaxWidth(), onClick = { onOpenWorld(w.id) }) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text(w.name, fontWeight = FontWeight.Bold, color = TuxColors.TextPrimary)
                        Text("${w.primaryConcept} • ${w.memberCount} Avatars", style = MaterialTheme.typography.labelSmall, color = TuxColors.TextTertiary)
                    }
                    Button(
                        onClick = { onOpenWorld(w.id) },
                        shape = RoundedCornerShape(TuxRadius.pill),
                        colors = ButtonDefaults.buttonColors(containerColor = TuxColors.FillSubtle, contentColor = TuxColors.TextPrimary),
                        modifier = Modifier.height(34.dp),
                        contentPadding = PaddingValues(horizontal = 14.dp, vertical = 4.dp)
                    ) { Text("Explore", style = MaterialTheme.typography.labelSmall) }
                }
            }
        }

        item {
            Spacer(Modifier.height(6.dp))
            Text("Pantheon Leaderboard", style = MaterialTheme.typography.titleMedium, color = TuxColors.AccentGold)
            Spacer(Modifier.height(6.dp))
            TuxSegmentedPillRow(
                options = listOf("angels" to "Angels", "earned_dp" to "DP", "neighbors" to "Neighbors", "worlds" to "Worlds"),
                selectedKey = sortBy,
                onSelect = {
                    sortBy = it
                    scope.launch { repo.refreshFypLive(it) }
                }
            )
        }
        items(repo.leaderboard.size) { idx ->
            val row = repo.leaderboard[idx]
            val rankColor = when (idx) {
                0 -> TuxColors.AccentGold
                1 -> TuxColors.TextHigh
                2 -> TuxColors.WarningOrange
                else -> TuxColors.TextTertiary
            }
            TuxCard(
                modifier = Modifier.fillMaxWidth(),
                contentPadding = PaddingValues(horizontal = TuxSpacing.md, vertical = 10.dp),
                onClick = { onOpenGod(row.godId) }
            ) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.weight(1f)) {
                        Text("#${idx + 1}", fontWeight = FontWeight.Bold, color = rankColor, modifier = Modifier.width(30.dp))
                        Text("${row.godname} (${row.primaryConcept ?: "—"})", fontWeight = FontWeight.SemiBold, color = TuxColors.TextPrimary, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    }
                    Text("${row.angelCount} Angels • ${row.earnedDp.toInt()} DP", color = TuxColors.AccentGold, style = MaterialTheme.typography.labelSmall)
                }
            }
        }
    }
}

private fun parseIsoEpochMs(iso: String?): Long {
    if (iso.isNullOrBlank() || iso == "null") return 0L
    return runCatching { java.time.Instant.parse(iso).toEpochMilli() }.getOrElse {
        runCatching { java.time.OffsetDateTime.parse(iso).toInstant().toEpochMilli() }.getOrDefault(0L)
    }
}

@Composable
private fun WhispersMessengerTab(
    repo: UniverseRepository,
    onOpenGod: (String) -> Unit,
    onNotify: (String) -> Unit
) {
    val scope = rememberCoroutineScope()
    val context = LocalContext.current
    val clipboard = androidx.compose.ui.platform.LocalClipboardManager.current
    val me = repo.currentGod.value ?: return
    val listState = androidx.compose.foundation.lazy.rememberLazyListState()
    var peerFilter by remember { mutableStateOf("") }
    var messageSearch by remember { mutableStateOf("") }
    var activePeerId by remember { mutableStateOf("") }
    var pmBody by remember { mutableStateOf("") }
    var replyToPm by remember { mutableStateOf<com.godstales.app.model.PrivateMessageItem?>(null) }
    var editingPm by remember { mutableStateOf<com.godstales.app.model.PrivateMessageItem?>(null) }
    var deleteDialogPm by remember { mutableStateOf<com.godstales.app.model.PrivateMessageItem?>(null) }
    var pendingAttachment by remember { mutableStateOf<Map<String, Any>?>(null) }
    var uploadingAttachment by remember { mutableStateOf(false) }
    var showConversationsList by remember { mutableStateOf(false) }
    val onlineIds = com.godstales.app.webrtc.WhisperCallManager.onlineGodIds.value
    val whisperEventTick = com.godstales.app.webrtc.WhisperCallManager.onWhisperEvent.value
    val callHistoryEventTick = com.godstales.app.webrtc.WhisperCallManager.onCallHistoryEvent.value
    var callHistory by remember(activePeerId) { mutableStateOf<List<org.json.JSONObject>>(emptyList()) }

    val attachmentPicker = rememberLauncherForActivityResult(
        ActivityResultContracts.OpenDocument()
    ) { uri ->
        if (uri == null) return@rememberLauncherForActivityResult
        uploadingAttachment = true
        scope.launch {
            runCatching {
                val cr = context.contentResolver
                val mime = cr.getType(uri) ?: "application/octet-stream"
                var filename = "attachment"
                cr.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { c ->
                    if (c.moveToFirst()) {
                        c.getString(0)?.takeIf { it.isNotBlank() }?.let { filename = it }
                    }
                }
                val bytes = cr.openInputStream(uri)?.use { it.readBytes() }
                    ?: error("Could not read file")
                val res = ApiClient.uploadWhisperAttachment(bytes, filename, mime).getOrThrow()
                pendingAttachment = res
                onNotify("Attachment ready: ${res["attachment_name"]}")
            }.onFailure { onNotify(it.message ?: "Attachment upload failed") }
            uploadingAttachment = false
        }
    }

    // Search messages server-side when user enters a query
    LaunchedEffect(messageSearch) {
        delay(250)
        runCatching { repo.refreshWhispers(messageSearch.trim()) }
    }

    // Sort peers by most recent message timestamp (epoch ms)
    val peers = remember(repo.fypGods.toList(), repo.messages.toList(), peerFilter) {
        data class PeerInfo(val id: String, val name: String, val avatar: String, val lastTs: Long, val lastPreview: String, val unreadCount: Int)
        val map = linkedMapOf<String, PeerInfo>()
        repo.fypGods.filter { it.id != me.id }.forEach {
            map[it.id] = PeerInfo(it.id, it.godname, it.avatarUrl, 0L, "", 0)
        }
        repo.messages.forEach { pm ->
            val pId = if (pm.senderGodId == me.id) pm.recipientGodId else pm.senderGodId
            val pName = if (pm.senderGodId == me.id) pm.recipientGodname else pm.senderGodname
            val pAvatar = if (pm.senderGodId == me.id) pm.recipientAvatarUrl else pm.senderAvatarUrl
            val ts = parseIsoEpochMs(pm.createdAt)
            val prev = map[pId]
            val unreadAdd = if (pm.recipientGodId == me.id && !pm.isRead && !pm.isDeleted) 1 else 0
            val previewText = when {
                pm.isDeleted -> "[Message removed]"
                pm.body.isNotBlank() -> pm.body
                pm.attachmentName.isNotBlank() -> "📎 ${pm.attachmentName}"
                else -> ""
            }
            if (prev == null) {
                map[pId] = PeerInfo(pId, pName, pAvatar, ts, previewText, unreadAdd)
            } else {
                val newer = ts >= prev.lastTs
                map[pId] = prev.copy(
                    avatar = prev.avatar.ifBlank { pAvatar },
                    lastTs = maxOf(prev.lastTs, ts),
                    lastPreview = if (newer && previewText.isNotBlank()) previewText else prev.lastPreview,
                    unreadCount = prev.unreadCount + unreadAdd
                )
            }
        }
        map.values
            .filter { peerFilter.isBlank() || it.name.contains(peerFilter, ignoreCase = true) }
            .sortedWith(compareByDescending<PeerInfo> { it.lastTs }.thenBy { it.name.lowercase() })
    }

    LaunchedEffect(peers) {
        if (activePeerId.isBlank() && peers.isNotEmpty()) {
            activePeerId = peers.first().id
        }
    }

    val thread = remember(repo.messages.toList(), activePeerId) {
        repo.messages
            .filter { (it.senderGodId == me.id && it.recipientGodId == activePeerId) || (it.recipientGodId == me.id && it.senderGodId == activePeerId) }
            .sortedBy { parseIsoEpochMs(it.createdAt) }
    }

    // Mark incoming messages read when viewing this peer's thread
    LaunchedEffect(activePeerId, thread.size) {
        if (activePeerId.isNotBlank() && thread.any { it.senderGodId == activePeerId && !it.isRead }) {
            runCatching { ApiClient.service.markMessagesRead(mapOf("partner_god_id" to activePeerId)) }
        }
    }

    // Instant refresh on real-time WS Whisper pushes + call history updates + light fallback poll
    LaunchedEffect(activePeerId, callHistoryEventTick) {
        if (activePeerId.isNotBlank()) {
            callHistory = ApiClient.getCallHistory(activePeerId)
        } else {
            callHistory = emptyList()
        }
    }
    LaunchedEffect(whisperEventTick) {
        if (whisperEventTick > 0L) {
            runCatching { repo.refreshWhispers(messageSearch.trim()) }
            if (activePeerId.isNotBlank()) callHistory = ApiClient.getCallHistory(activePeerId)
        }
    }
    LaunchedEffect(Unit) {
        while (true) {
            delay(15000)
            runCatching { repo.refreshWhispers(messageSearch.trim()) }
            if (activePeerId.isNotBlank()) callHistory = ApiClient.getCallHistory(activePeerId)
        }
    }

    // Smart auto-scroll: only scroll to newest message when user is already near the bottom!
    val lastMsgId = thread.lastOrNull()?.pmId
    LaunchedEffect(lastMsgId, activePeerId) {
        if (thread.isNotEmpty()) {
            val lastVisible = listState.layoutInfo.visibleItemsInfo.lastOrNull()?.index ?: 0
            val nearBottom = listState.layoutInfo.totalItemsCount <= 2 || lastVisible >= (thread.size - 3)
            if (nearBottom) {
                runCatching { listState.animateScrollToItem(thread.lastIndex) }
            }
        }
    }

    val lastReadOutgoingPmId = remember(thread, me.id) {
        thread.lastOrNull { it.senderGodId == me.id && it.isRead && !it.isDeleted }?.pmId
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .imePadding()
            .padding(horizontal = TuxSpacing.lg, vertical = TuxSpacing.sm),
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            OutlinedTextField(
                value = peerFilter,
                onValueChange = { peerFilter = it },
                placeholder = { Text("Filter Gods…") },
                leadingIcon = { Icon(Icons.Default.Search, null, tint = TuxColors.TextTertiary) },
                shape = RoundedCornerShape(TuxRadius.pill),
                colors = tuxTextFieldColors(),
                singleLine = true,
                modifier = Modifier.weight(1f)
            )
            FilterChip(
                selected = showConversationsList,
                onClick = { showConversationsList = !showConversationsList },
                label = { Text("Chats", fontSize = 11.sp) }
            )
        }

        if (messageSearch.isNotBlank() || showConversationsList) {
            OutlinedTextField(
                value = messageSearch,
                onValueChange = { messageSearch = it },
                placeholder = { Text("Search message text…") },
                leadingIcon = { Icon(Icons.Default.FindInPage, null, tint = TuxColors.TextTertiary) },
                trailingIcon = {
                    if (messageSearch.isNotBlank()) {
                        IconButton(onClick = { messageSearch = "" }) {
                            Icon(Icons.Default.Close, "Clear search", tint = TuxColors.TextTertiary)
                        }
                    }
                },
                shape = RoundedCornerShape(TuxRadius.pill),
                colors = tuxTextFieldColors(),
                singleLine = true,
                modifier = Modifier.fillMaxWidth()
            )
        }

        if (showConversationsList) {
            Column(verticalArrangement = Arrangement.spacedBy(4.dp), modifier = Modifier.fillMaxWidth()) {
                peers.take(8).forEach { p ->
                    val isSelected = p.id == activePeerId
                    val isLive = repo.liveGodMap.containsKey(p.id)
                    Surface(
                        color = if (isSelected) TuxColors.SurfaceInput else TuxColors.ElevatedCard,
                        shape = RoundedCornerShape(10.dp),
                        border = BorderStroke(1.dp, if (isLive) TuxColors.AccentCrimson else if (isSelected) TuxColors.AccentGold else TuxColors.BorderSubtle),
                        modifier = Modifier.fillMaxWidth().clickable {
                            activePeerId = p.id
                            showConversationsList = false
                        }
                    ) {
                        Row(
                            Modifier.fillMaxWidth().padding(horizontal = 10.dp, vertical = 8.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            CosmicAvatar(name = p.name, avatarUrl = p.avatar, size = 38.dp, showStoryRing = isLive)
                            Column(Modifier.weight(1f)) {
                                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                    Text(p.name, fontWeight = FontWeight.SemiBold, color = TuxColors.TextPrimary, fontSize = 13.sp)
                                    if (isLive) {
                                        TuxBadge("LIVE", textColor = Color.White, containerColor = TuxColors.AccentCrimson)
                                    }
                                    if (onlineIds.contains(p.id)) {
                                        Box(Modifier.size(8.dp).clip(CircleShape).background(Color(0xFF22C55E)))
                                    }
                                }
                                if (p.lastPreview.isNotBlank()) {
                                    Text(p.lastPreview, color = TuxColors.TextTertiary, fontSize = 11.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                }
                            }
                            if (p.unreadCount > 0) {
                                TuxBadge("${p.unreadCount}", textColor = Color.Black, containerColor = TuxColors.AccentGold)
                            }
                        }
                    }
                }
            }
        } else {
            LazyRow(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                items(peers) { p ->
                    val selected = activePeerId == p.id
                    val isOnline = onlineIds.contains(p.id)
                    val isLive = repo.liveGodMap.containsKey(p.id)
                    Column(
                        horizontalAlignment = Alignment.CenterHorizontally,
                        modifier = Modifier.width(64.dp).clickable { activePeerId = p.id }
                    ) {
                        Box {
                            CosmicAvatar(
                                name = p.name,
                                avatarUrl = p.avatar,
                                size = 46.dp,
                                showStoryRing = selected || isLive
                            )
                            if (isLive) {
                                Surface(
                                    color = TuxColors.AccentCrimson,
                                    shape = RoundedCornerShape(4.dp),
                                    modifier = Modifier.align(Alignment.BottomCenter)
                                ) {
                                    Text("LIVE", color = Color.White, fontSize = 8.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(horizontal = 3.dp, vertical = 1.dp))
                                }
                            } else if (isOnline) {
                                Box(
                                    modifier = Modifier
                                        .size(12.dp)
                                        .align(Alignment.BottomEnd)
                                        .clip(CircleShape)
                                        .background(Color(0xFF22C55E))
                                )
                            }
                        }
                        Spacer(Modifier.height(3.dp))
                        Text(
                            p.name,
                            style = MaterialTheme.typography.labelSmall,
                            color = if (selected) TuxColors.AccentGold else TuxColors.TextSecondary,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }
            }
        }

        val activePeerTuple = peers.firstOrNull { it.id == activePeerId }
        if (activePeerTuple != null) {
            val isPeerOnline = onlineIds.contains(activePeerTuple.id)
            HorizontalDivider(color = TuxColors.FillSubtle)
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Column {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text(activePeerTuple.name, style = MaterialTheme.typography.titleSmall, color = TuxColors.TextPrimary)
                        if (repo.liveGodMap.containsKey(activePeerTuple.id)) {
                            TuxBadge("LIVE", textColor = Color.White, containerColor = TuxColors.AccentCrimson)
                        }
                    }
                    Text(
                        if (isPeerOnline) "Online now" else "Offline",
                        style = MaterialTheme.typography.labelSmall,
                        color = if (isPeerOnline) Color(0xFF22C55E) else TuxColors.TextTertiary
                    )
                }
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                    IconButton(
                        onClick = {
                            if (com.godstales.app.webrtc.WhisperCallManager.activeCall.value != null) {
                                onNotify("A call is already active.")
                                return@IconButton
                            }
                            scope.launch {
                                runCatching {
                                    val res = ApiClient.createCall(activePeerTuple.id, "AUDIO")
                                    val c = res.getJSONObject("call")
                                    com.godstales.app.webrtc.WhisperCallManager.startOutgoingCall(
                                        com.godstales.app.webrtc.ActiveCallSession(
                                            callId = c.getString("call_id"),
                                            callerGodId = me.id,
                                            callerGodname = me.godname,
                                            callerAvatarUrl = me.avatarUrl,
                                            recipientGodId = activePeerTuple.id,
                                            recipientGodname = activePeerTuple.name,
                                            recipientAvatarUrl = activePeerTuple.avatar,
                                            callType = "AUDIO",
                                            isOutgoing = true,
                                            initialStatus = if (res.optBoolean("busy")) "BUSY" else "OUTGOING"
                                        )
                                    )
                                }.onFailure { onNotify(it.message ?: "Failed to start voice call") }
                            }
                        }
                    ) {
                        Icon(Icons.Default.Call, contentDescription = "Voice Call", tint = Color(0xFF22C55E))
                    }
                    IconButton(
                        onClick = {
                            if (com.godstales.app.webrtc.WhisperCallManager.activeCall.value != null) {
                                onNotify("A call is already active.")
                                return@IconButton
                            }
                            scope.launch {
                                runCatching {
                                    val res = ApiClient.createCall(activePeerTuple.id, "VIDEO")
                                    val c = res.getJSONObject("call")
                                    com.godstales.app.webrtc.WhisperCallManager.startOutgoingCall(
                                        com.godstales.app.webrtc.ActiveCallSession(
                                            callId = c.getString("call_id"),
                                            callerGodId = me.id,
                                            callerGodname = me.godname,
                                            callerAvatarUrl = me.avatarUrl,
                                            recipientGodId = activePeerTuple.id,
                                            recipientGodname = activePeerTuple.name,
                                            recipientAvatarUrl = activePeerTuple.avatar,
                                            callType = "VIDEO",
                                            isOutgoing = true,
                                            initialStatus = if (res.optBoolean("busy")) "BUSY" else "OUTGOING"
                                        )
                                    )
                                }.onFailure { onNotify(it.message ?: "Failed to start video call") }
                            }
                        }
                    ) {
                        Icon(Icons.Default.Videocam, contentDescription = "Video Call", tint = TuxColors.AccentCyan)
                    }
                    TextButton(onClick = { onOpenGod(activePeerId) }) { Text("Domain", color = TuxColors.AccentGold) }
                }
            }
        }

        val timeline = remember(thread, callHistory) {
            val msgs = thread.map { pm -> Triple(parseIsoEpochMs(pm.createdAt), "MSG_${pm.pmId}", pm as Any) }
            val calls = callHistory.map { ch ->
                val ts = ch.optString("ended_at").takeIf { it.isNotBlank() && it != "null" }
                    ?: ch.optString("started_at")
                Triple(parseIsoEpochMs(ts), "CALL_${ch.optString("call_id")}", ch as Any)
            }
            (msgs + calls).sortedBy { it.first }
        }

        LazyColumn(
            state = listState,
            modifier = Modifier.weight(1f).fillMaxWidth(),
            verticalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            if (timeline.isEmpty()) {
                item { Text("No whispers yet. Start the conversation below.", color = TuxColors.TextTertiary) }
            } else {
                items(timeline, key = { it.second }) { entry ->
                    val obj = entry.third
                    if (obj is org.json.JSONObject) {
                        val callerId = obj.optString("caller_god_id")
                        val callerName = obj.optString("caller_godname", "Caller")
                        val callerAvatar = obj.optString("caller_avatar_url")
                        val recipientId = obj.optString("recipient_god_id")
                        val recipientName = obj.optString("recipient_godname", "User")
                        val recipientAvatar = obj.optString("recipient_avatar_url")
                        val callType = obj.optString("call_type", "VIDEO").uppercase()
                        val isAudio = callType == "AUDIO"
                        val status = obj.optString("status", "ENDED").uppercase()
                        val durationSec = obj.optInt("duration_sec", 0)
                        val startedAt = obj.optString("started_at").take(16).replace("T", " ")
                        val peerActive = obj.optBoolean("peer_active", true)
                        val isCallerMe = callerId == me.id
                        val targetId = if (isCallerMe) recipientId else callerId
                        val targetName = if (isCallerMe) recipientName else callerName
                        val targetAvatar = if (isCallerMe) recipientAvatar else callerAvatar
                        val outcomeLabel = when (status) {
                            "MISSED" -> "Missed ${if (isAudio) "voice" else "video"} call"
                            "DECLINED" -> "Call declined"
                            "BUSY" -> "User was busy"
                            "FAILED" -> "Call failed"
                            else -> "${if (isAudio) "Voice" else "Video"} call ended"
                        }
                        val accent = if (status == "MISSED" || status == "DECLINED") Color(0xFFFB7185) else TuxColors.AccentCyan
                        val durLabel = if (durationSec > 0) " • ${durationSec / 60}:${"%02d".format(durationSec % 60)}" else ""

                        Surface(
                            color = Color(0xFF131A2B),
                            shape = RoundedCornerShape(12.dp),
                            border = BorderStroke(
                                1.dp,
                                if (status == "MISSED") Color(0xFFFB7185).copy(alpha = 0.55f) else TuxColors.BorderSubtle
                            ),
                            modifier = Modifier.fillMaxWidth().padding(horizontal = 8.dp, vertical = 2.dp)
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 9.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                        Icon(
                                            if (isAudio) Icons.Default.Call else Icons.Default.Videocam,
                                            contentDescription = null,
                                            tint = accent,
                                            modifier = Modifier.size(16.dp)
                                        )
                                        Text(outcomeLabel, color = accent, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                                    }
                                    Spacer(Modifier.height(2.dp))
                                    Text(
                                        (if (isCallerMe) "You called $targetName" else "$targetName called you") + durLabel + " • $startedAt",
                                        color = TuxColors.TextSecondary,
                                        fontSize = 11.sp
                                    )
                                    if (!peerActive) {
                                        Text("Unavailable or blocked", color = Color(0xFFFB7185), fontSize = 10.sp)
                                    }
                                }
                                if (peerActive && targetId.isNotBlank() && status in setOf("MISSED", "DECLINED", "ENDED", "BUSY", "FAILED")) {
                                    Button(
                                        onClick = {
                                            if (com.godstales.app.webrtc.WhisperCallManager.activeCall.value != null) {
                                                onNotify("Another call is already active.")
                                                return@Button
                                            }
                                            scope.launch {
                                                runCatching {
                                                    val res = ApiClient.createCall(targetId, callType)
                                                    val c = res.getJSONObject("call")
                                                    com.godstales.app.webrtc.WhisperCallManager.startOutgoingCall(
                                                        com.godstales.app.webrtc.ActiveCallSession(
                                                            callId = c.getString("call_id"),
                                                            callerGodId = me.id,
                                                            callerGodname = me.godname,
                                                            callerAvatarUrl = me.avatarUrl,
                                                            recipientGodId = targetId,
                                                            recipientGodname = targetName,
                                                            recipientAvatarUrl = targetAvatar,
                                                            callType = callType,
                                                            isOutgoing = true,
                                                            initialStatus = if (res.optBoolean("busy")) "BUSY" else "OUTGOING"
                                                        )
                                                    )
                                                }.onFailure { onNotify(it.message ?: "Unable to call back") }
                                            }
                                        },
                                        shape = RoundedCornerShape(999.dp),
                                        colors = ButtonDefaults.buttonColors(containerColor = TuxColors.AccentGold),
                                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 4.dp),
                                        modifier = Modifier.height(32.dp)
                                    ) {
                                        Text("Call Back", color = Color.Black, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                                    }
                                }
                            }
                        }
                        return@items
                    }

                    val pm = obj as com.godstales.app.model.PrivateMessageItem
                    val isMe = pm.senderGodId == me.id
                    var showPmMenu by remember { mutableStateOf(false) }

                    Column(
                        Modifier.fillMaxWidth(),
                        horizontalAlignment = if (isMe) Alignment.End else Alignment.Start
                    ) {
                        Box {
                            Surface(
                                shape = RoundedCornerShape(
                                    topStart = 16.dp,
                                    topEnd = 16.dp,
                                    bottomStart = if (isMe) 16.dp else 4.dp,
                                    bottomEnd = if (isMe) 4.dp else 16.dp
                                ),
                                color = if (pm.isDeleted) TuxColors.ElevatedCard else if (isMe) TuxColors.AccentGold else TuxColors.SurfaceInput,
                                modifier = Modifier
                                    .widthIn(max = 280.dp)
                                    .clickable { if (!pm.isDeleted) showPmMenu = true }
                            ) {
                                Column(Modifier.padding(horizontal = 14.dp, vertical = 9.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                    if (!pm.replyToPmId.isNullOrBlank() && !pm.replyToBody.isNullOrBlank()) {
                                        Surface(
                                            color = Color.Black.copy(alpha = 0.16f),
                                            shape = RoundedCornerShape(8.dp)
                                        ) {
                                            Text(
                                                "${pm.replyToSenderGodname ?: "Whisper"}: ${pm.replyToBody.take(60)}",
                                                color = if (isMe) Color(0xFF1F2937) else TuxColors.TextSecondary,
                                                fontSize = 11.sp,
                                                maxLines = 1,
                                                overflow = TextOverflow.Ellipsis,
                                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
                                            )
                                        }
                                    }
                                    if (pm.attachmentUrl.isNotBlank() && !pm.isDeleted) {
                                        val fullUrl = ApiClient.resolveMediaUrl(pm.attachmentUrl)
                                        if (pm.attachmentType.equals("IMAGE", ignoreCase = true)) {
                                            AsyncImage(
                                                model = fullUrl,
                                                contentDescription = pm.attachmentName.ifBlank { "Image attachment" },
                                                contentScale = ContentScale.Crop,
                                                modifier = Modifier
                                                    .fillMaxWidth()
                                                    .heightIn(max = 180.dp)
                                                    .clip(RoundedCornerShape(8.dp))
                                            )
                                        } else {
                                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                                Icon(
                                                    Icons.Default.AttachFile,
                                                    null,
                                                    tint = if (isMe) TuxColors.CanvasBlack else TuxColors.AccentGold,
                                                    modifier = Modifier.size(16.dp)
                                                )
                                                Text(
                                                    pm.attachmentName.ifBlank { pm.attachmentType.ifBlank { "Attachment" } },
                                                    color = if (isMe) TuxColors.CanvasBlack else TuxColors.AccentCyan,
                                                    fontSize = 12.sp,
                                                    maxLines = 1,
                                                    overflow = TextOverflow.Ellipsis
                                                )
                                            }
                                        }
                                    }
                                    if (pm.body.isNotBlank()) {
                                        Text(
                                            pm.body,
                                            color = if (pm.isDeleted) TuxColors.TextTertiary else if (isMe) TuxColors.CanvasBlack else TuxColors.TextPrimary,
                                            style = MaterialTheme.typography.bodyMedium
                                        )
                                    }
                                    if (!pm.editedAt.isNullOrBlank() && !pm.isDeleted) {
                                        Text(
                                            "(edited)",
                                            color = if (isMe) Color(0xFF374151) else TuxColors.TextTertiary,
                                            fontSize = 10.sp
                                        )
                                    }
                                }
                            }

                            DropdownMenu(
                                expanded = showPmMenu,
                                onDismissRequest = { showPmMenu = false },
                                containerColor = TuxColors.SurfaceVariant
                            ) {
                                DropdownMenuItem(
                                    text = { Text("React ❤️") },
                                    onClick = {
                                        showPmMenu = false
                                        scope.launch {
                                            runCatching { ApiClient.service.reactMessage(pm.pmId, mapOf("emoji" to "❤️")) }
                                                .onFailure { onNotify(it.message ?: "Reaction failed") }
                                            repo.refreshWhispers(messageSearch.trim())
                                        }
                                    }
                                )
                                DropdownMenuItem(
                                    text = { Text("Reply") },
                                    leadingIcon = { Icon(Icons.AutoMirrored.Filled.Send, null, modifier = Modifier.size(16.dp)) },
                                    onClick = {
                                        showPmMenu = false
                                        editingPm = null
                                        replyToPm = pm
                                    }
                                )
                                if (pm.body.isNotBlank()) {
                                    DropdownMenuItem(
                                        text = { Text("Copy text") },
                                        leadingIcon = { Icon(Icons.Default.ContentCopy, null, modifier = Modifier.size(16.dp)) },
                                        onClick = {
                                            showPmMenu = false
                                            clipboard.setText(AnnotatedString(pm.body))
                                            onNotify("Copied to clipboard")
                                        }
                                    )
                                }
                                if (isMe) {
                                    DropdownMenuItem(
                                        text = { Text("Edit") },
                                        leadingIcon = { Icon(Icons.Default.Edit, null, modifier = Modifier.size(16.dp)) },
                                        onClick = {
                                            showPmMenu = false
                                            replyToPm = null
                                            editingPm = pm
                                            pmBody = pm.body
                                        }
                                    )
                                }
                                DropdownMenuItem(
                                    text = { Text("Delete…", color = TuxColors.WarningCoral) },
                                    leadingIcon = { Icon(Icons.Default.Delete, null, tint = TuxColors.WarningCoral, modifier = Modifier.size(16.dp)) },
                                    onClick = {
                                        showPmMenu = false
                                        deleteDialogPm = pm
                                    }
                                )
                            }
                        }

                        // Reactions & read receipt row
                        val reactionValues = pm.reactions.values.filter { it.isNotBlank() }
                        if (reactionValues.isNotEmpty() || pm.pmId == lastReadOutgoingPmId) {
                            Row(
                                horizontalArrangement = Arrangement.spacedBy(6.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                modifier = Modifier.padding(horizontal = 6.dp, vertical = 1.dp)
                            ) {
                                if (reactionValues.isNotEmpty()) {
                                    Surface(
                                        color = TuxColors.ElevatedCard,
                                        shape = RoundedCornerShape(999.dp),
                                        border = BorderStroke(1.dp, TuxColors.BorderSubtle)
                                    ) {
                                        Text(
                                            reactionValues.groupingBy { it }.eachCount().entries.joinToString(" ") { "${it.key}${if (it.value > 1) " ${it.value}" else ""}" },
                                            fontSize = 11.sp,
                                            color = TuxColors.TextPrimary,
                                            modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp)
                                        )
                                    }
                                }
                                if (pm.pmId == lastReadOutgoingPmId) {
                                    Text("· Seen", color = TuxColors.TextTertiary, fontSize = 10.sp)
                                }
                            }
                        }
                    }
                }
            }
        }

        // Reply / Edit / Attachment banners
        if (replyToPm != null) {
            val rp = replyToPm!!
            Surface(color = TuxColors.ElevatedCard, shape = RoundedCornerShape(10.dp), modifier = Modifier.fillMaxWidth()) {
                Row(
                    Modifier.fillMaxWidth().padding(horizontal = 10.dp, vertical = 6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text(
                        "Replying to ${rp.senderGodname}: ${rp.body.take(40)}",
                        color = TuxColors.AccentGold,
                        fontSize = 12.sp,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f)
                    )
                    IconButton(onClick = { replyToPm = null }, modifier = Modifier.size(24.dp)) {
                        Icon(Icons.Default.Close, "Cancel reply", tint = TuxColors.TextTertiary, modifier = Modifier.size(16.dp))
                    }
                }
            }
        }
        if (editingPm != null) {
            Surface(color = TuxColors.ElevatedCard, shape = RoundedCornerShape(10.dp), modifier = Modifier.fillMaxWidth()) {
                Row(
                    Modifier.fillMaxWidth().padding(horizontal = 10.dp, vertical = 6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text("Editing whisper", color = TuxColors.AccentCyan, fontSize = 12.sp)
                    IconButton(onClick = { editingPm = null; pmBody = "" }, modifier = Modifier.size(24.dp)) {
                        Icon(Icons.Default.Close, "Cancel edit", tint = TuxColors.TextTertiary, modifier = Modifier.size(16.dp))
                    }
                }
            }
        }
        if (pendingAttachment != null) {
            Surface(color = TuxColors.ElevatedCard, shape = RoundedCornerShape(10.dp), modifier = Modifier.fillMaxWidth()) {
                Row(
                    Modifier.fillMaxWidth().padding(horizontal = 10.dp, vertical = 6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text(
                        "📎 ${pendingAttachment?.get("attachment_name") ?: "Attachment"}",
                        color = TuxColors.AccentGold,
                        fontSize = 12.sp,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f)
                    )
                    IconButton(onClick = { pendingAttachment = null }, modifier = Modifier.size(24.dp)) {
                        Icon(Icons.Default.Close, "Remove attachment", tint = TuxColors.TextTertiary, modifier = Modifier.size(16.dp))
                    }
                }
            }
        }

        Row(
            Modifier.fillMaxWidth().padding(bottom = TuxSpacing.xs),
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            IconButton(
                onClick = { if (!uploadingAttachment) attachmentPicker.launch(arrayOf("*/*")) },
                enabled = !uploadingAttachment && editingPm == null
            ) {
                if (uploadingAttachment) {
                    CircularProgressIndicator(modifier = Modifier.size(18.dp), strokeWidth = 2.dp, color = TuxColors.AccentGold)
                } else {
                    Icon(Icons.Default.AttachFile, contentDescription = "Attach file", tint = TuxColors.TextSecondary)
                }
            }
            OutlinedTextField(
                value = pmBody,
                onValueChange = { pmBody = it },
                placeholder = { Text(if (editingPm != null) "Update whisper…" else "Send whisper…") },
                shape = RoundedCornerShape(TuxRadius.pill),
                colors = tuxTextFieldColors(),
                singleLine = true,
                modifier = Modifier.weight(1f)
            )
            IconButton(
                onClick = {
                    val text = pmBody.trim()
                    val ed = editingPm
                    if (ed != null) {
                        if (text.isBlank()) return@IconButton
                        scope.launch {
                            runCatching {
                                ApiClient.service.editMessage(ed.pmId, mapOf("body" to text))
                                repo.refreshWhispers(messageSearch.trim())
                                editingPm = null
                                pmBody = ""
                                onNotify("Whisper edited")
                            }.onFailure { onNotify(it.message ?: "Failed to edit whisper") }
                        }
                        return@IconButton
                    }
                    if (activePeerId.isBlank() || (text.isBlank() && pendingAttachment == null)) return@IconButton
                    val rpId = replyToPm?.pmId
                    val att = pendingAttachment
                    scope.launch {
                        onNotify(repo.sendWhisper(activePeerId, text, rpId, att))
                        pmBody = ""
                        replyToPm = null
                        pendingAttachment = null
                    }
                },
                modifier = Modifier.size(44.dp).clip(CircleShape).background(TuxColors.AccentGold)
            ) {
                Icon(Icons.AutoMirrored.Filled.Send, contentDescription = "Send", tint = TuxColors.CanvasBlack)
            }
        }
    }

    if (deleteDialogPm != null) {
        val target = deleteDialogPm!!
        val isMine = target.senderGodId == me.id
        AlertDialog(
            onDismissRequest = { deleteDialogPm = null },
            containerColor = TuxColors.ElevatedCard,
            title = { Text("Delete Whisper", color = TuxColors.TextPrimary) },
            text = { Text("Choose how to remove this message.", color = TuxColors.TextSecondary) },
            confirmButton = {
                if (isMine) {
                    TextButton(onClick = {
                        deleteDialogPm = null
                        scope.launch {
                            runCatching { ApiClient.service.deleteMessageScope(target.pmId, "everyone") }
                                .onFailure { onNotify(it.message ?: "Delete failed") }
                            repo.refreshWhispers(messageSearch.trim())
                        }
                    }) { Text("Delete for everyone", color = TuxColors.WarningCoral) }
                }
            },
            dismissButton = {
                Row {
                    TextButton(onClick = {
                        deleteDialogPm = null
                        scope.launch {
                            runCatching { ApiClient.service.deleteMessageScope(target.pmId, "me") }
                                .onFailure { onNotify(it.message ?: "Delete failed") }
                            repo.refreshWhispers(messageSearch.trim())
                        }
                    }) { Text("Delete for me") }
                    TextButton(onClick = { deleteDialogPm = null }) { Text("Cancel") }
                }
            }
        )
    }
}
