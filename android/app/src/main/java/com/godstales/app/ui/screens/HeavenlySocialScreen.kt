package com.godstales.app.ui.screens

import android.content.Intent
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.pager.VerticalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.shape.RoundedCornerShape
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
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import coil.compose.AsyncImage
import com.godstales.app.data.UniverseRepository
import com.godstales.app.model.PostCommentItem
import com.godstales.app.network.ApiClient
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
    onNotify: (String) -> Unit
) {
    var subMode by remember(initialSubMode) { mutableStateOf(initialSubMode) }

    // Unified items from Heavenly Posts + Recent Tales + Recent Media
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
                recommendationReason = m.recommendationReason,
                createdAt = m.createdAt
            )
        }
        (hp + tales + media).sortedByDescending { it.createdAt }
    }

    Column(modifier = Modifier.fillMaxSize()) {
        // Sub-mode switcher (Pantheon Feed | Shorts | Discover | Whispers)
        LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(bottom = 10.dp)) {
            item {
                FilterChip(selected = subMode == "FEED", onClick = { subMode = "FEED" }, label = { Text("Pantheon Feed") })
            }
            item {
                FilterChip(selected = subMode == "SHORTS", onClick = { subMode = "SHORTS" }, label = { Text("Shorts (${unifiedItems.size})") })
            }
            item {
                FilterChip(selected = subMode == "DISCOVER", onClick = { subMode = "DISCOVER" }, label = { Text("Discover & Ranks") })
            }
            item {
                FilterChip(selected = subMode == "WHISPERS", onClick = { subMode = "WHISPERS" }, label = { Text("Whispers (${repo.messages.size})") })
            }
        }

        when (subMode) {
            "FEED" -> PantheonFeedTab(repo, unifiedItems, onOpenGod, onOpenWorld, { subMode = "SHORTS" }, onNotify)
            "SHORTS" -> ShortsVerticalPagerTab(repo, unifiedItems, onOpenGod, onOpenWorld, onNotify)
            "DISCOVER" -> DiscoverAndRanksTab(repo, onOpenGod, onOpenWorld, onNotify)
            "WHISPERS" -> WhispersMessengerTab(repo, onOpenGod, onNotify)
        }
    }
}

@Composable
private fun PantheonFeedTab(
    repo: UniverseRepository,
    allItems: List<UnifiedFeedItem>,
    onOpenGod: (String) -> Unit,
    onOpenWorld: (String) -> Unit,
    onOpenShorts: () -> Unit,
    onNotify: (String) -> Unit
) {
    val scope = rememberCoroutineScope()
    val me = repo.currentGod.value ?: return
    val savedKeys = remember(repo.bookmarks.toList()) {
        repo.bookmarks.map { "${it.targetType}:${it.targetId}" }.toSet()
    }

    var feedFilter by remember { mutableStateOf("FOR_YOU") }
    var activeTag by remember { mutableStateOf("") }

    // Quick Composer state
    var composerMode by remember { mutableStateOf("TEXT") }
    var targetWorldId by remember { mutableStateOf<String?>(null) } // null = Heavenly Realm
    var composerTitle by remember { mutableStateOf("") }
    var composerBody by remember { mutableStateOf("") }
    var composerMediaUrl by remember { mutableStateOf("") }
    var composerVisibility by remember { mutableStateOf("PUBLIC") }

    // Modals: Comments, Echo, Edit, Report, 10:100 Gift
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

    LazyColumn(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        // Story Rings Strip
        item {
            Card(modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(12.dp)) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Text("✦ Active Gods & Realms", fontWeight = FontWeight.Bold, color = Color(0xFFF5C451))
                        TextButton(onClick = onOpenShorts) { Text("Watch Shorts ▶") }
                    }
                    LazyRow(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        items(repo.fypWorlds) { w ->
                            Column(
                                horizontalAlignment = Alignment.CenterHorizontally,
                                modifier = Modifier.width(72.dp).clickable { onOpenWorld(w.id) }
                            ) {
                                CosmicAvatar(name = w.name, concept = w.primaryConcept, size = 54.dp)
                                Text(w.name, maxLines = 1, overflow = TextOverflow.Ellipsis, style = MaterialTheme.typography.labelSmall)
                            }
                        }
                        items(repo.fypGods) { g ->
                            Column(
                                horizontalAlignment = Alignment.CenterHorizontally,
                                modifier = Modifier.width(72.dp).clickable { onOpenGod(g.id) }
                            ) {
                                CosmicAvatar(name = g.godname, avatarUrl = g.avatarUrl, concept = g.resolvedConcept, size = 54.dp)
                                Text(g.godname, maxLines = 1, overflow = TextOverflow.Ellipsis, style = MaterialTheme.typography.labelSmall)
                            }
                        }
                    }
                }
            }
        }

        // Quick Composer (Text / Video / Image -> Heavenly Realm or World)
        item {
            Card(modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Compose Dispatch or Upload Video", fontWeight = FontWeight.Bold, color = Color(0xFFF5C451))
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        listOf("TEXT" to "Post", "VIDEO" to "Video", "IMAGE" to "Photo").forEach { (id, lbl) ->
                            FilterChip(selected = composerMode == id, onClick = { composerMode = id }, label = { Text(lbl) })
                        }
                    }

                    // Destination selector
                    LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        item {
                            FilterChip(
                                selected = targetWorldId == null,
                                onClick = { targetWorldId = null },
                                label = { Text("✦ Heavenly Realm") }
                            )
                        }
                        items(writableWorlds) { (wId, wName) ->
                            FilterChip(
                                selected = targetWorldId == wId,
                                onClick = { targetWorldId = wId },
                                label = { Text("🌐 $wName") }
                            )
                        }
                    }

                    OutlinedTextField(
                        value = composerTitle,
                        onValueChange = { composerTitle = it },
                        label = { Text(if (composerMode == "VIDEO") "Video Title" else "Title") },
                        modifier = Modifier.fillMaxWidth()
                    )

                    if (composerMode != "TEXT") {
                        AndroidMediaPickerButton(
                            repo = repo,
                            mimeFilter = if (composerMode == "VIDEO") "video/*" else "image/*",
                            buttonLabel = if (composerMode == "VIDEO") "Pick Video from Phone (.mp4/.webm)" else "Pick Image from Phone",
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
                            modifier = Modifier.fillMaxWidth()
                        )
                    }

                    OutlinedTextField(
                        value = composerBody,
                        onValueChange = { composerBody = it },
                        label = { Text("Story / Caption (use #Hashtags!)") },
                        minLines = 2,
                        modifier = Modifier.fillMaxWidth()
                    )

                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        if (targetWorldId == null) {
                            FilterChip(
                                selected = composerVisibility == "NEIGHBORS",
                                onClick = { composerVisibility = if (composerVisibility == "PUBLIC") "NEIGHBORS" else "PUBLIC" },
                                label = { Text(if (composerVisibility == "PUBLIC") "🌍 Public" else "🤝 Neighbors") }
                            )
                        } else Spacer(Modifier.width(1.dp))

                        Button(onClick = {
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
                            }
                        }) {
                            Text("Publish")
                        }
                    }
                }
            }
        }

        // Feed Filters & Trending #Tags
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
                            FilterChip(selected = feedFilter == id, onClick = { feedFilter = id }, label = { Text(label) })
                        }
                    }
                }
                if (repo.trendingTags.isNotEmpty()) {
                    LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        items(repo.trendingTags) { t ->
                            FilterChip(
                                selected = activeTag.equals(t.tag, ignoreCase = true),
                                onClick = { activeTag = if (activeTag.equals(t.tag, ignoreCase = true)) "" else t.tag },
                                label = { Text("${t.tag} (${t.count})") }
                            )
                        }
                    }
                }
            }
        }

        // Feed Stream
        items(displayedItems, key = { it.key }) { item ->
            val isOwner = item.feedType == "HEAVENLY_POST" && (item.revealedGodId == me.id || me.isAdmin)
            val canGift = item.revealedGodId != null && item.revealedGodId != me.id
            val isSaved = savedKeys.contains("${item.feedType}:${item.targetId}")

            Card(modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            modifier = Modifier.weight(1f).let { m ->
                                if (item.revealedGodId != null) m.clickable { onOpenGod(item.revealedGodId) } else m
                            }
                        ) {
                            CosmicAvatar(name = item.authorLabel, avatarUrl = item.authorAvatarUrl, concept = item.conceptName, size = 40.dp)
                            Spacer(Modifier.width(10.dp))
                            Column {
                                Text(
                                    if (item.revealedGodId != null) item.authorLabel else "🎭 ${item.authorLabel}",
                                    fontWeight = FontWeight.Bold
                                )
                                Text(
                                    "${item.worldName ?: "Heavenly Realm"} • ${item.conceptName ?: "Cosmos"}",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = Color(0xFFF5C451)
                                )
                            }
                        }
                        if (isOwner) {
                            Row {
                                IconButton(onClick = {
                                    editItem = item
                                    editTitle = item.title
                                    editBody = item.body
                                }) { Icon(Icons.Default.Edit, contentDescription = "Edit") }
                                IconButton(onClick = {
                                    scope.launch { onNotify(repo.deleteHeavenlyPost(item.targetId)) }
                                }) { Icon(Icons.Default.Delete, contentDescription = "Delete", tint = Color(0xFFFB7185)) }
                            }
                        } else {
                            IconButton(onClick = { reportItem = item }) {
                                Icon(Icons.Default.Flag, contentDescription = "Report", tint = Color(0xFF94A3B8))
                            }
                        }
                    }

                    if (item.recommendationReason.isNotBlank()) {
                        Text("✦ ${item.recommendationReason}", style = MaterialTheme.typography.labelSmall, color = Color(0xFF34D399))
                    }
                    if (item.title.isNotBlank()) {
                        Text(item.title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                    }
                    if (item.mediaType == "VIDEO" && item.mediaUrl.isNotBlank()) {
                        ExoVideoPlayer(
                            url = item.mediaUrl,
                            title = item.title,
                            autoPlay = false,
                            muted = false,
                            modifier = Modifier.fillMaxWidth().height(210.dp)
                        )
                    } else if (item.mediaType == "IMAGE" && item.mediaUrl.isNotBlank()) {
                        AsyncImage(
                            model = ApiClient.resolveMediaUrl(item.mediaUrl),
                            contentDescription = item.title,
                            contentScale = ContentScale.Crop,
                            modifier = Modifier.fillMaxWidth().height(210.dp).clip(RoundedCornerShape(12.dp))
                        )
                    }
                    if (item.body.isNotBlank()) {
                        Text(item.body, style = MaterialTheme.typography.bodyMedium)
                    }

                    // Echo / Quoted Preview Card
                    item.echoPreview?.let { ep ->
                        Card(colors = CardDefaults.cardColors(containerColor = Color(0xFF0B1020)), modifier = Modifier.fillMaxWidth()) {
                            Column(Modifier.padding(10.dp)) {
                                Text("↻ Echoed ${ep.targetType} from ${ep.authorLabel}", style = MaterialTheme.typography.labelSmall, color = Color(0xFF38BDF8))
                                if (ep.title.isNotBlank()) Text(ep.title, fontWeight = FontWeight.Bold)
                                if (ep.excerpt.isNotBlank()) Text(ep.excerpt, style = MaterialTheme.typography.bodySmall, maxLines = 3, overflow = TextOverflow.Ellipsis)
                            }
                        }
                    }

                    // Reactions & Actions Row
                    LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        if (item.feedType == "HEAVENLY_POST") {
                            items(COSMIC_REACTIONS) { (key, emoji) ->
                                val cnt = item.reactionCounts[key] ?: if (key == "LIKE") item.likesCount else 0
                                FilterChip(
                                    selected = item.myReaction == key,
                                    onClick = { scope.launch { onNotify(repo.reactHeavenlyPost(item.targetId, key)) } },
                                    label = { Text(if (cnt > 0) "$emoji $cnt" else emoji) }
                                )
                            }
                        } else {
                            item {
                                OutlinedButton(onClick = {
                                    scope.launch {
                                        val msg = if (item.feedType == "TALE") repo.likeTale(item.worldId!!, item.targetId)
                                        else repo.likeMedia(item.worldId!!, item.targetId)
                                        onNotify(msg)
                                    }
                                }) { Text("❤️ ${item.likesCount}") }
                            }
                        }

                        item {
                            OutlinedButton(onClick = {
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
                            }) { Text("💬 ${item.commentsCount}") }
                        }
                        item {
                            OutlinedButton(onClick = { echoItem = item; echoQuote = "" }) { Text("↻ Echo") }
                        }
                        item {
                            OutlinedButton(onClick = {
                                scope.launch {
                                    onNotify(repo.toggleBookmark(item.feedType, item.targetId, item.title.ifBlank { "Saved Dispatch" }, item.worldName ?: "Heavenly Realm"))
                                }
                            }) { Text(if (isSaved) "★ Saved" else "☆ Save") }
                        }
                        if (canGift) {
                            item {
                                OutlinedButton(onClick = { giftItem = item }) { Text("🎁 10:100") }
                            }
                        }
                        if (item.worldId != null) {
                            item {
                                OutlinedButton(onClick = { onOpenWorld(item.worldId) }) { Text("🌐 World") }
                            }
                        }
                    }
                }
            }
        }
    }

    // Comments Dialog
    commentsItem?.let { target ->
        AlertDialog(
            onDismissRequest = { commentsItem = null },
            title = { Text("Comments — ${target.title.ifBlank { target.authorLabel }}") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    LazyColumn(modifier = Modifier.heightIn(max = 220.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        if (commentsList.isEmpty()) {
                            item { Text("No comments yet.", color = Color(0xFF94A3B8)) }
                        } else {
                            items(commentsList) { cm ->
                                Text("${cm.authorLabel}: ${cm.body}", style = MaterialTheme.typography.bodySmall)
                            }
                        }
                    }
                    OutlinedTextField(value = commentDraft, onValueChange = { commentDraft = it }, label = { Text("Write comment...") }, modifier = Modifier.fillMaxWidth())
                }
            },
            confirmButton = {
                Button(onClick = {
                    val txt = commentDraft.trim()
                    if (txt.isBlank()) return@Button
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
                }) { Text("Post") }
            },
            dismissButton = { TextButton(onClick = { commentsItem = null }) { Text("Close") } }
        )
    }

    // Echo Dialog
    echoItem?.let { target ->
        AlertDialog(
            onDismissRequest = { echoItem = null },
            title = { Text("Echo to Heavenly Realm") },
            text = {
                OutlinedTextField(
                    value = echoQuote,
                    onValueChange = { echoQuote = it },
                    label = { Text("Add commentary / #hashtags (optional)") },
                    modifier = Modifier.fillMaxWidth()
                )
            },
            confirmButton = {
                Button(onClick = {
                    scope.launch {
                        onNotify(repo.createHeavenlyPost("", echoQuote.trim(), "TEXT", "", "PUBLIC", target.feedType, target.targetId))
                        echoItem = null
                    }
                }) { Text("Echo") }
            },
            dismissButton = { TextButton(onClick = { echoItem = null }) { Text("Cancel") } }
        )
    }

    // Edit Dialog
    editItem?.let { target ->
        AlertDialog(
            onDismissRequest = { editItem = null },
            title = { Text("Edit Heavenly Post") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = editTitle, onValueChange = { editTitle = it }, label = { Text("Title") })
                    OutlinedTextField(value = editBody, onValueChange = { editBody = it }, label = { Text("Body") })
                }
            },
            confirmButton = {
                Button(onClick = {
                    scope.launch {
                        onNotify(repo.updateHeavenlyPost(target.targetId, editTitle, editBody, target.visibility))
                        editItem = null
                    }
                }) { Text("Save") }
            },
            dismissButton = { TextButton(onClick = { editItem = null }) { Text("Cancel") } }
        )
    }

    // Report Dialog
    reportItem?.let { target ->
        AlertDialog(
            onDismissRequest = { reportItem = null },
            title = { Text("Report Content") },
            text = { OutlinedTextField(value = reportReason, onValueChange = { reportReason = it }, label = { Text("Reason") }) },
            confirmButton = {
                Button(onClick = {
                    if (reportReason.isBlank()) return@Button
                    scope.launch {
                        runCatching {
                            ApiClient.service.submitReport(mapOf("target_type" to target.feedType, "target_id" to target.targetId, "reason" to reportReason.trim()))
                        }.onSuccess { onNotify("Report submitted.") }
                        reportItem = null
                        reportReason = ""
                    }
                }) { Text("Submit") }
            },
            dismissButton = { TextButton(onClick = { reportItem = null }) { Text("Cancel") } }
        )
    }

    // Quick 10:100 Gift Dialog
    giftItem?.let { target ->
        AlertDialog(
            onDismissRequest = { giftItem = null },
            title = { Text("10:100 Blessing → ${target.authorLabel}") },
            text = {
                OutlinedTextField(value = giftAmountText, onValueChange = { giftAmountText = it }, label = { Text("Spend DP (Recipient gets 10x)") })
            },
            confirmButton = {
                Button(onClick = {
                    val amt = giftAmountText.toDoubleOrNull() ?: 10.0
                    scope.launch {
                        runCatching {
                            ApiClient.service.sendGift10x(
                                mapOf("recipient_god_id" to target.revealedGodId!!, "spend_amount" to amt, "idempotency_key" to "android-gift-${System.currentTimeMillis()}")
                            )
                        }.onSuccess {
                            repo.refreshAllLive()
                            onNotify("Blessed ${target.authorLabel} with ${amt * 10} DP!")
                        }.onFailure { onNotify(it.message ?: "Gift failed") }
                        giftItem = null
                    }
                }) { Text("Send Blessing") }
            },
            dismissButton = { TextButton(onClick = { giftItem = null }) { Text("Cancel") } }
        )
    }
}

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
    var videosOnly by remember { mutableStateOf(false) }
    var muted by remember { mutableStateOf(false) }

    val visible = remember(allItems, videosOnly) {
        if (!videosOnly) allItems else allItems.filter { it.mediaType == "VIDEO" }
    }

    Column(modifier = Modifier.fillMaxSize()) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(bottom = 8.dp)) {
            FilterChip(selected = !videosOnly, onClick = { videosOnly = false }, label = { Text("All Shorts (${allItems.size})") })
            FilterChip(selected = videosOnly, onClick = { videosOnly = true }, label = { Text("Videos Only") })
            FilterChip(selected = muted, onClick = { muted = !muted }, label = { Text(if (muted) "Muted" else "Sound On") })
        }

        if (visible.isEmpty()) {
            Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                Text("No Celestial Shorts yet.", color = Color(0xFF94A3B8))
            }
            return
        }

        val pagerState = rememberPagerState(pageCount = { visible.size })
        VerticalPager(
            state = pagerState,
            modifier = Modifier.fillMaxSize().clip(RoundedCornerShape(18.dp)).background(Color(0xFF050814))
        ) { page ->
            val item = visible[page]
            val isActive = pagerState.currentPage == page
            val accent = conceptAccentColor(item.conceptName)

            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(Brush.verticalGradient(listOf(accent.copy(alpha = 0.25f), Color(0xFF070913))))
            ) {
                if (item.mediaType == "VIDEO" && item.mediaUrl.isNotBlank()) {
                    ExoVideoPlayer(
                        url = item.mediaUrl,
                        title = item.title,
                        autoPlay = isActive,
                        muted = muted,
                        useController = false,
                        modifier = Modifier.fillMaxSize()
                    )
                } else if (item.mediaType == "IMAGE" && item.mediaUrl.isNotBlank()) {
                    AsyncImage(
                        model = ApiClient.resolveMediaUrl(item.mediaUrl),
                        contentDescription = item.title,
                        contentScale = ContentScale.Crop,
                        modifier = Modifier.fillMaxSize()
                    )
                }

                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .background(Brush.verticalGradient(listOf(Color.Black.copy(0.35f), Color.Transparent, Color.Black.copy(0.85f))))
                )

                // Top info pill
                Row(
                    modifier = Modifier.fillMaxWidth().padding(14.dp).align(Alignment.TopStart),
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text("${item.mediaType} • ${item.worldName ?: "Heavenly Realm"}", color = Color(0xFFF5C451), fontWeight = FontWeight.Bold)
                    Text("${page + 1}/${visible.size}", color = Color.White)
                }

                // Bottom text + Right floating Action Rail
                Row(
                    modifier = Modifier.fillMaxWidth().align(Alignment.BottomStart).padding(16.dp),
                    verticalAlignment = Alignment.Bottom
                ) {
                    Column(Modifier.weight(1f)) {
                        if (item.title.isNotBlank()) {
                            Text(item.title, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold, color = Color.White)
                        }
                        Text(
                            item.authorLabel,
                            color = Color(0xFF38BDF8),
                            fontWeight = FontWeight.Bold,
                            modifier = Modifier.let { m -> if (item.revealedGodId != null) m.clickable { onOpenGod(item.revealedGodId) } else m }
                        )
                        if (item.body.isNotBlank()) {
                            Spacer(Modifier.height(4.dp))
                            Text(item.body, color = Color(0xFFE2E8F0), maxLines = 5, overflow = TextOverflow.Ellipsis)
                        }
                    }

                    Spacer(Modifier.width(12.dp))
                    Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        IconButton(onClick = {
                            scope.launch {
                                val msg = when (item.feedType) {
                                    "HEAVENLY_POST" -> repo.reactHeavenlyPost(item.targetId, "LIKE")
                                    "TALE" -> repo.likeTale(item.worldId!!, item.targetId)
                                    else -> repo.likeMedia(item.worldId!!, item.targetId)
                                }
                                onNotify(msg)
                            }
                        }) { Icon(Icons.Default.Favorite, contentDescription = "Like", tint = Color(0xFFFB7185)) }
                        Text("${item.likesCount}", color = Color.White, style = MaterialTheme.typography.labelSmall)

                        IconButton(onClick = {
                            scope.launch { onNotify(repo.createHeavenlyPost("", "", "TEXT", "", "PUBLIC", item.feedType, item.targetId)) }
                        }) { Icon(Icons.Default.Repeat, contentDescription = "Echo", tint = Color(0xFF34D399)) }

                        IconButton(onClick = {
                            scope.launch { onNotify(repo.toggleBookmark(item.feedType, item.targetId, item.title.ifBlank { "Short" }, item.worldName ?: "Heavenly Realm")) }
                        }) { Icon(Icons.Default.Bookmark, contentDescription = "Save", tint = Color(0xFFF5C451)) }

                        if (item.worldId != null) {
                            IconButton(onClick = { onOpenWorld(item.worldId) }) {
                                Icon(Icons.Default.Public, contentDescription = "World", tint = Color(0xFF38BDF8))
                            }
                        }

                        IconButton(onClick = {
                            val sendIntent = Intent(Intent.ACTION_SEND).apply {
                                putExtra(Intent.EXTRA_TEXT, "${item.title.ifBlank { "Cosmic Dispatch" }} — ${item.authorLabel} on GOD'S TALES")
                                type = "text/plain"
                            }
                            context.startActivity(Intent.createChooser(sendIntent, "Share Lore"))
                        }) { Icon(Icons.Default.Share, contentDescription = "Share", tint = Color.White) }
                    }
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

    LazyColumn(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        item { Text("Concept-Aware Gods", fontWeight = FontWeight.Bold, color = Color(0xFFF5C451)) }
        items(repo.fypGods.filter { it.id != me.id }) { god ->
            val following = repo.followingGodIds.contains(god.id)
            Card(modifier = Modifier.fillMaxWidth().clickable { onOpenGod(god.id) }) {
                Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        CosmicAvatar(name = god.godname, avatarUrl = god.avatarUrl, concept = god.resolvedConcept, size = 42.dp)
                        Spacer(Modifier.width(10.dp))
                        Column(Modifier.weight(1f)) {
                            Text("${god.godname} (${god.resolvedConcept})", fontWeight = FontWeight.Bold)
                            Text("${god.domainName} • ${god.angelCount} Angels • ${god.dpBalance} DP", style = MaterialTheme.typography.bodySmall)
                        }
                    }
                    if (god.recommendationReason.isNotBlank()) {
                        Text(god.recommendationReason, style = MaterialTheme.typography.labelSmall, color = Color(0xFF34D399))
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedButton(onClick = { scope.launch { onNotify(repo.requestNeighbor(god.id)) } }) { Text("+ Neighbor") }
                        Button(onClick = { scope.launch { onNotify(repo.followAsAngel(god)) } }, enabled = !following) {
                            Text(if (following) "Angel Linked" else "Follow (50 DP)")
                        }
                    }
                }
            }
        }

        item { Text("Featured Worlds", fontWeight = FontWeight.Bold, color = Color(0xFF38BDF8)) }
        items(repo.fypWorlds) { w ->
            Card(modifier = Modifier.fillMaxWidth()) {
                Row(Modifier.padding(14.dp).fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text(w.name, fontWeight = FontWeight.Bold)
                        Text("${w.primaryConcept} • ${w.memberCount} Avatars", style = MaterialTheme.typography.bodySmall, color = Color(0xFF94A3B8))
                    }
                    Button(onClick = { onOpenWorld(w.id) }) { Text("Explore") }
                }
            }
        }

        item {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Text("Pantheon Leaderboard", fontWeight = FontWeight.Bold, color = Color(0xFFF5C451))
                Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                    listOf("angels" to "Angels", "earned_dp" to "DP", "worlds" to "Worlds").forEach { (s, lbl) ->
                        FilterChip(
                            selected = sortBy == s,
                            onClick = {
                                sortBy = s
                                scope.launch { repo.refreshFypLive(s) }
                            },
                            label = { Text(lbl) }
                        )
                    }
                }
            }
        }
        items(repo.leaderboard) { row ->
            Card(modifier = Modifier.fillMaxWidth().clickable { onOpenGod(row.godId) }) {
                Row(Modifier.padding(12.dp).fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text("${row.godname} (${row.primaryConcept ?: "—"})", fontWeight = FontWeight.Bold)
                    Text("${row.angelCount} Angels • ${row.earnedDp.toInt()} DP", color = Color(0xFFF5C451), style = MaterialTheme.typography.bodySmall)
                }
            }
        }
    }
}

@Composable
private fun WhispersMessengerTab(
    repo: UniverseRepository,
    onOpenGod: (String) -> Unit,
    onNotify: (String) -> Unit
) {
    val scope = rememberCoroutineScope()
    val me = repo.currentGod.value ?: return
    var peerFilter by remember { mutableStateOf("") }
    var activePeerId by remember { mutableStateOf(repo.fypGods.firstOrNull { it.id != me.id }?.id ?: "") }
    var pmBody by remember { mutableStateOf("") }

    // Live polling every 8 seconds while viewing Whispers
    LaunchedEffect(Unit) {
        while (true) {
            delay(8000)
            runCatching { repo.refreshFypLive() }
        }
    }

    val peers = remember(repo.fypGods.toList(), repo.messages.toList(), peerFilter) {
        val map = linkedMapOf<String, Pair<String, String>>()
        repo.fypGods.filter { it.id != me.id }.forEach { map[it.id] = it.godname to it.avatarUrl }
        repo.messages.forEach { pm ->
            val pId = if (pm.senderGodId == me.id) pm.recipientGodId else pm.senderGodId
            val pName = if (pm.senderGodId == me.id) pm.recipientGodname else pm.senderGodname
            if (!map.containsKey(pId)) map[pId] = pName to ""
        }
        map.entries
            .filter { peerFilter.isBlank() || it.value.first.contains(peerFilter, ignoreCase = true) }
            .map { Triple(it.key, it.value.first, it.value.second) }
    }

    val thread = remember(repo.messages.toList(), activePeerId) {
        repo.messages
            .filter { (it.senderGodId == me.id && it.recipientGodId == activePeerId) || (it.recipientGodId == me.id && it.senderGodId == activePeerId) }
            .sortedBy { it.createdAt }
    }

    Column(modifier = Modifier.fillMaxSize(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        OutlinedTextField(value = peerFilter, onValueChange = { peerFilter = it }, label = { Text("Filter Gods for Whispers...") }, modifier = Modifier.fillMaxWidth())

        LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            items(peers) { (id, name, avatar) ->
                FilterChip(
                    selected = activePeerId == id,
                    onClick = { activePeerId = id },
                    leadingIcon = { CosmicAvatar(name = name, avatarUrl = avatar, size = 24.dp) },
                    label = { Text(name) }
                )
            }
        }

        val activePeerName = peers.firstOrNull { it.first == activePeerId }?.second
        if (activePeerName != null) {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Text("Whispering with $activePeerName", fontWeight = FontWeight.Bold, color = Color(0xFFF5C451))
                TextButton(onClick = { onOpenGod(activePeerId) }) { Text("View Domain") }
            }
        }

        LazyColumn(modifier = Modifier.weight(1f).fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            if (thread.isEmpty()) {
                item { Text("No whispers yet. Send the first message below.", color = Color(0xFF94A3B8)) }
            } else {
                items(thread, key = { it.pmId }) { pm ->
                    val isMe = pm.senderGodId == me.id
                    Box(Modifier.fillMaxWidth(), contentAlignment = if (isMe) Alignment.CenterEnd else Alignment.CenterStart) {
                        Card(
                            colors = CardDefaults.cardColors(
                                containerColor = if (isMe) Color(0xFF3A2D12) else Color(0xFF1B233D)
                            ),
                            modifier = Modifier.widthIn(max = 280.dp)
                        ) {
                            Text(pm.body, modifier = Modifier.padding(10.dp), color = Color.White)
                        }
                    }
                }
            }
        }

        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            OutlinedTextField(
                value = pmBody,
                onValueChange = { pmBody = it },
                label = { Text("Send whisper...") },
                modifier = Modifier.weight(1f)
            )
            IconButton(
                onClick = {
                    if (activePeerId.isBlank() || pmBody.isBlank()) return@IconButton
                    scope.launch {
                        onNotify(repo.sendWhisper(activePeerId, pmBody.trim()))
                        pmBody = ""
                    }
                }
            ) {
                Icon(Icons.AutoMirrored.Filled.Send, contentDescription = "Send", tint = Color(0xFFF5C451))
            }
        }
    }
}
