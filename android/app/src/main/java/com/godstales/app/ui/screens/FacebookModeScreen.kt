package com.godstales.app.ui.screens

import android.content.Intent
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import com.godstales.app.data.UniverseRepository
import com.godstales.app.model.PostCommentItem
import com.godstales.app.network.ApiClient
import com.godstales.app.ui.components.TuxCard
import com.godstales.app.ui.components.TuxSegmentedPillRow
import com.godstales.app.ui.components.tuxTextFieldColors
import com.godstales.app.ui.theme.TuxColors
import com.godstales.app.ui.theme.TuxRadius
import com.godstales.app.ui.theme.TuxSpacing
import kotlinx.coroutines.launch

/**
 * GOD'S TALES Pantheon Mode — Original Facebook-inspired social hub
 * (Home feed, Friends/Neighbors, Worlds/Groups, Video, Whisper, Profile & Settings).
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun FacebookModeScreen(
    repo: UniverseRepository,
    onOpenGod: (String) -> Unit,
    onOpenWorld: (String) -> Unit,
    onOpenWhispers: () -> Unit,
    onOpenSettings: () -> Unit,
    onGoLive: () -> Unit,
    onNotify: (String) -> Unit
) {
    val scope = rememberCoroutineScope()
    val context = LocalContext.current
    val me = repo.currentGod.value
    var section by remember { mutableStateOf("HOME") } // HOME | FRIENDS | WORLDS | VIDEO
    var postBody by remember { mutableStateOf("") }
    var postTitle by remember { mutableStateOf("") }
    var postVisibility by remember { mutableStateOf("PUBLIC") } // PUBLIC | NEIGHBORS | PRIVATE
    var homeFilter by remember { mutableStateOf("ALL") } // ALL | PHOTO | VIDEO
    var reportPostId by remember { mutableStateOf<String?>(null) }
    var reportReason by remember { mutableStateOf("") }
    var activeCommentPostId by remember { mutableStateOf<String?>(null) }
    var activeComments by remember { mutableStateOf<List<PostCommentItem>>(emptyList()) }
    var commentDraft by remember { mutableStateOf("") }
    var commentsLoading by remember { mutableStateOf(false) }

    Column(modifier = Modifier.fillMaxSize().background(TuxColors.BaseSurface)) {
        // Pantheon Header
        Row(
            modifier = Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 10.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column {
                Text("Pantheon Mode", color = TuxColors.AccentGold, fontWeight = FontWeight.Bold, fontSize = 18.sp)
                Text("GOD'S TALES Social Hub", color = TuxColors.TextTertiary, fontSize = 11.sp)
            }
            Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                IconButton(onClick = onOpenWhispers) {
                    Icon(Icons.Default.ChatBubbleOutline, contentDescription = "Whisper", tint = TuxColors.AccentCyan)
                }
                IconButton(onClick = onGoLive) {
                    Icon(Icons.Default.Videocam, contentDescription = "Go Live", tint = TuxColors.AccentCrimson)
                }
                IconButton(onClick = onOpenSettings) {
                    Icon(Icons.Default.Settings, contentDescription = "Settings", tint = TuxColors.TextSecondary)
                }
            }
        }

        Box(modifier = Modifier.padding(horizontal = 12.dp, vertical = 4.dp)) {
            TuxSegmentedPillRow(
                options = listOf(
                    "HOME" to "Home",
                    "FRIENDS" to "Friends",
                    "WORLDS" to "Groups",
                    "VIDEO" to "Video"
                ),
                selectedKey = section,
                onSelect = { section = it }
            )
        }

        when (section) {
            "HOME", "VIDEO" -> {
                val filteredPosts = repo.heavenlyPosts.filter { p ->
                    when {
                        section == "VIDEO" -> p.postType.equals("VIDEO", ignoreCase = true)
                        homeFilter == "PHOTO" -> p.postType.equals("IMAGE", ignoreCase = true)
                        homeFilter == "VIDEO" -> p.postType.equals("VIDEO", ignoreCase = true)
                        else -> true
                    }
                }
                LazyColumn(
                    modifier = Modifier.weight(1f),
                    contentPadding = PaddingValues(12.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    if (section == "HOME") {
                        item {
                            TuxSegmentedPillRow(
                                options = listOf("ALL" to "All", "PHOTO" to "Photos", "VIDEO" to "Videos"),
                                selectedKey = homeFilter,
                                onSelect = { homeFilter = it }
                            )
                        }
                        item {
                            TuxCard(modifier = Modifier.fillMaxWidth(), contentPadding = PaddingValues(12.dp)) {
                                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                    OutlinedTextField(
                                        value = postBody,
                                        onValueChange = { postBody = it },
                                        placeholder = { Text("What's happening in your Domain, ${me?.godname ?: "God"}?") },
                                        colors = tuxTextFieldColors(),
                                        modifier = Modifier.fillMaxWidth()
                                    )
                                    TuxSegmentedPillRow(
                                        options = listOf("PUBLIC" to "Public", "NEIGHBORS" to "Friends", "PRIVATE" to "Private"),
                                        selectedKey = postVisibility,
                                        onSelect = { postVisibility = it }
                                    )
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        OutlinedTextField(
                                            value = postTitle,
                                            onValueChange = { postTitle = it },
                                            placeholder = { Text("Optional title") },
                                            colors = tuxTextFieldColors(),
                                            singleLine = true,
                                            modifier = Modifier.weight(1f)
                                        )
                                        Button(
                                            onClick = {
                                                if (postBody.isBlank()) return@Button
                                                scope.launch {
                                                    runCatching {
                                                        ApiClient.service.createHeavenlyPost(
                                                            mapOf(
                                                                "title" to postTitle.trim(),
                                                                "body" to postBody.trim(),
                                                                "post_type" to "TEXT",
                                                                "visibility" to postVisibility
                                                            )
                                                        )
                                                        postTitle = ""
                                                        postBody = ""
                                                        repo.refreshFypLive()
                                                        onNotify("Shared to Pantheon feed!")
                                                    }.onFailure { onNotify(it.message ?: "Post failed") }
                                                }
                                            },
                                            colors = ButtonDefaults.buttonColors(containerColor = TuxColors.AccentGold, contentColor = Color.Black),
                                            shape = RoundedCornerShape(TuxRadius.pill)
                                        ) {
                                            Text("Post", fontWeight = FontWeight.Bold)
                                        }
                                    }
                                }
                            }
                        }
                    }

                    items(filteredPosts, key = { it.postId }) { p ->
                        TuxCard(modifier = Modifier.fillMaxWidth(), contentPadding = PaddingValues(12.dp)) {
                            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    modifier = Modifier.clickable { onOpenGod(p.authorGodId) }
                                ) {
                                    CosmicAvatar(name = p.authorGodname, avatarUrl = p.authorAvatarUrl, size = 36.dp)
                                    Spacer(Modifier.width(10.dp))
                                    Column {
                                        Text(p.authorGodname, color = TuxColors.TextPrimary, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                                        Text(p.postType, color = TuxColors.TextTertiary, fontSize = 11.sp)
                                    }
                                }
                                if (p.title.isNotBlank()) {
                                    Text(p.title, color = TuxColors.AccentGold, fontWeight = FontWeight.SemiBold, fontSize = 15.sp)
                                }
                                if (p.body.isNotBlank()) {
                                    Text(p.body, color = TuxColors.TextPrimary, fontSize = 14.sp)
                                }
                                if (p.mediaUrl.isNotBlank() && p.postType.equals("VIDEO", ignoreCase = true)) {
                                    ExoVideoPlayer(
                                        url = p.mediaUrl,
                                        title = p.title,
                                        autoPlay = false,
                                        muted = false,
                                        modifier = Modifier.fillMaxWidth().height(230.dp)
                                    )
                                } else if (p.mediaUrl.isNotBlank()) {
                                    AsyncImage(
                                        model = ApiClient.resolveMediaUrl(p.mediaUrl),
                                        contentDescription = p.title,
                                        contentScale = ContentScale.Crop,
                                        modifier = Modifier.fillMaxWidth().heightIn(max = 260.dp)
                                    )
                                }
                                HorizontalDivider(color = TuxColors.FillSubtle)
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceAround
                                ) {
                                    TextButton(onClick = {
                                        scope.launch {
                                            runCatching {
                                                ApiClient.service.reactHeavenlyPost(p.postId, mapOf("reaction_type" to "LIKE"))
                                                repo.refreshFypLive()
                                            }
                                        }
                                    }) {
                                        Icon(Icons.Default.FavoriteBorder, null, tint = TuxColors.AccentCrimson, modifier = Modifier.size(16.dp))
                                        Spacer(Modifier.width(4.dp))
                                        Text("${p.likesCount}", color = TuxColors.TextSecondary, fontSize = 12.sp)
                                    }
                                    TextButton(onClick = {
                                        activeCommentPostId = p.postId
                                        commentsLoading = true
                                        activeComments = emptyList()
                                        scope.launch {
                                            activeComments = runCatching {
                                                ApiClient.service.getHeavenlyPostComments(p.postId).comments
                                            }.getOrDefault(emptyList())
                                            commentsLoading = false
                                        }
                                    }) {
                                        Icon(Icons.Default.ChatBubbleOutline, null, tint = TuxColors.AccentCyan, modifier = Modifier.size(16.dp))
                                        Spacer(Modifier.width(4.dp))
                                        Text("${p.commentsCount}", color = TuxColors.TextSecondary, fontSize = 12.sp)
                                    }
                                    TextButton(onClick = {
                                        val shareText = buildString {
                                            if (p.title.isNotBlank()) append("${p.title}\n")
                                            if (p.body.isNotBlank()) append(p.body.take(200))
                                            append("\n— ${p.authorGodname} on GOD'S TALES")
                                        }
                                        val sendIntent = Intent(Intent.ACTION_SEND).apply {
                                            type = "text/plain"
                                            putExtra(Intent.EXTRA_TEXT, shareText)
                                        }
                                        runCatching {
                                            context.startActivity(Intent.createChooser(sendIntent, "Share post"))
                                        }.onFailure { onNotify("No share target available.") }
                                    }) {
                                        Icon(Icons.Default.Share, null, tint = TuxColors.TextSecondary, modifier = Modifier.size(16.dp))
                                        Spacer(Modifier.width(4.dp))
                                        Text("Share", color = TuxColors.TextSecondary, fontSize = 12.sp)
                                    }
                                    TextButton(onClick = {
                                        scope.launch {
                                            onNotify(repo.toggleBookmark("HEAVENLY_POST", p.postId, p.title.ifBlank { "Pantheon Post" }, "@${p.authorGodname}"))
                                        }
                                    }) {
                                        Icon(Icons.Default.BookmarkBorder, null, tint = TuxColors.AccentGold, modifier = Modifier.size(16.dp))
                                        Spacer(Modifier.width(3.dp))
                                        Text("Save", color = TuxColors.TextSecondary, fontSize = 11.sp)
                                    }
                                    TextButton(onClick = {
                                        reportPostId = p.postId
                                        reportReason = ""
                                    }) {
                                        Icon(Icons.Default.Flag, null, tint = TuxColors.WarningCoral, modifier = Modifier.size(15.dp))
                                    }
                                }
                            }
                        }
                    }
                }
            }

            "FRIENDS" -> {
                val overview = repo.socialOverview.value
                val incoming = overview.neighbors.filter { it.status == "PENDING" && it.addresseeGodId == me?.id }
                val accepted = overview.neighbors.filter { it.status == "ACCEPTED" }
                LazyColumn(
                    modifier = Modifier.weight(1f),
                    contentPadding = PaddingValues(12.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    if (incoming.isNotEmpty()) {
                        item { Text("Incoming Requests", color = TuxColors.AccentGold, fontWeight = FontWeight.Bold) }
                        items(incoming, key = { it.neighborId }) { req ->
                            TuxCard(modifier = Modifier.fillMaxWidth(), contentPadding = PaddingValues(10.dp)) {
                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                    Text(req.godname.ifBlank { "God" }, color = TuxColors.TextPrimary, fontWeight = FontWeight.SemiBold)
                                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                        Button(
                                            onClick = {
                                                scope.launch {
                                                    if (req.neighborId.isBlank()) return@launch
                                                    runCatching { ApiClient.service.respondNeighbor(req.neighborId, mapOf("action" to "ACCEPT")); repo.refreshAllLive(); onNotify("Friend accepted!") }
                                                }
                                            },
                                            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 2.dp),
                                            modifier = Modifier.height(30.dp)
                                        ) { Text("Accept", fontSize = 11.sp) }
                                        OutlinedButton(
                                            onClick = {
                                                scope.launch {
                                                    if (req.neighborId.isBlank()) return@launch
                                                    runCatching { ApiClient.service.respondNeighbor(req.neighborId, mapOf("action" to "DECLINE")); repo.refreshAllLive(); onNotify("Declined") }
                                                }
                                            },
                                            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 2.dp),
                                            modifier = Modifier.height(30.dp)
                                        ) { Text("Decline", fontSize = 11.sp) }
                                    }
                                }
                            }
                        }
                    }

                    item { Text("Your Friends (${accepted.size})", color = TuxColors.AccentCyan, fontWeight = FontWeight.Bold) }
                    items(accepted, key = { it.neighborId.ifBlank { it.godId } }) { n ->
                        TuxCard(modifier = Modifier.fillMaxWidth(), contentPadding = PaddingValues(10.dp)) {
                            Row(
                                Modifier.fillMaxWidth().clickable { onOpenGod(n.godId) },
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(n.godname.ifBlank { "God" }, color = TuxColors.TextPrimary, fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f))
                                Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                                    TextButton(onClick = onOpenWhispers) { Text("Whisper", color = TuxColors.AccentCyan) }
                                    TextButton(onClick = {
                                        scope.launch {
                                            runCatching {
                                                ApiClient.service.removeNeighbor(n.godId)
                                                repo.refreshAllLive()
                                                onNotify("Removed ${n.godname.ifBlank { "friend" }}.")
                                            }.onFailure { onNotify(it.message ?: "Failed to remove friend") }
                                        }
                                    }) { Text("Remove", color = TuxColors.WarningCoral) }
                                }
                            }
                        }
                    }

                    item { Text("Discover Gods", color = TuxColors.TextSecondary, fontWeight = FontWeight.Bold, modifier = Modifier.padding(top = 8.dp)) }
                    items(repo.fypGods.filter { it.id != me?.id }) { g ->
                        TuxCard(modifier = Modifier.fillMaxWidth(), contentPadding = PaddingValues(10.dp)) {
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.clickable { onOpenGod(g.id) }) {
                                    CosmicAvatar(name = g.godname, avatarUrl = g.avatarUrl, size = 34.dp)
                                    Spacer(Modifier.width(8.dp))
                                    Text(g.godname, color = TuxColors.TextPrimary, fontWeight = FontWeight.SemiBold)
                                }
                                Button(
                                    onClick = {
                                        scope.launch {
                                            runCatching { ApiClient.service.requestNeighbor(mapOf("target_god_id" to g.id)); onNotify("Sent friend request to ${g.godname}!") }
                                        }
                                    },
                                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 2.dp),
                                    modifier = Modifier.height(30.dp)
                                ) { Text("Add", fontSize = 11.sp) }
                            }
                        }
                    }
                }
            }

            "WORLDS" -> {
                LazyColumn(
                    modifier = Modifier.weight(1f),
                    contentPadding = PaddingValues(12.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    items(repo.worlds.toList(), key = { it.id }) { w ->
                        TuxCard(modifier = Modifier.fillMaxWidth(), contentPadding = PaddingValues(12.dp)) {
                            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                Text(w.name, color = TuxColors.AccentGold, fontWeight = FontWeight.Bold, fontSize = 16.sp)
                                if (w.tagline.isNotBlank()) Text(w.tagline, color = TuxColors.TextSecondary, fontSize = 13.sp)
                                Row(
                                    Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Text("${w.memberCount} members • ${w.visibility}", color = TuxColors.TextTertiary, fontSize = 12.sp)
                                    Button(
                                        onClick = { onOpenWorld(w.id) },
                                        colors = ButtonDefaults.buttonColors(containerColor = TuxColors.AccentGold, contentColor = Color.Black),
                                        shape = RoundedCornerShape(TuxRadius.pill),
                                        modifier = Modifier.height(32.dp),
                                        contentPadding = PaddingValues(horizontal = 14.dp, vertical = 2.dp)
                                    ) { Text("Open Group", fontSize = 12.sp, fontWeight = FontWeight.Bold) }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    reportPostId?.let { targetId ->
        AlertDialog(
            onDismissRequest = { reportPostId = null },
            containerColor = TuxColors.ElevatedCard,
            title = { Text("Report Post", color = TuxColors.WarningCoral) },
            text = {
                OutlinedTextField(
                    value = reportReason,
                    onValueChange = { reportReason = it },
                    label = { Text("Reason for report") },
                    colors = tuxTextFieldColors(),
                    minLines = 2,
                    modifier = Modifier.fillMaxWidth()
                )
            },
            confirmButton = {
                Button(
                    enabled = reportReason.isNotBlank(),
                    onClick = {
                        scope.launch {
                            runCatching {
                                ApiClient.service.submitReport(
                                    mapOf("target_type" to "HEAVENLY_POST", "target_id" to targetId, "reason" to reportReason.trim())
                                )
                                onNotify("Report submitted.")
                            }.onFailure { onNotify(it.message ?: "Report failed") }
                            reportPostId = null
                        }
                    },
                    shape = RoundedCornerShape(TuxRadius.pill),
                    colors = ButtonDefaults.buttonColors(containerColor = TuxColors.WarningCoral, contentColor = Color.White)
                ) { Text("Submit") }
            },
            dismissButton = {
                TextButton(onClick = { reportPostId = null }) { Text("Cancel") }
            }
        )
    }

    activeCommentPostId?.let { postId ->
        ModalBottomSheet(
            onDismissRequest = { activeCommentPostId = null },
            containerColor = TuxColors.ElevatedCard,
            scrimColor = TuxColors.SheetBackdrop,
            shape = RoundedCornerShape(topStart = TuxRadius.lg, topEnd = TuxRadius.lg)
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .navigationBarsPadding()
                    .imePadding()
                    .padding(horizontal = TuxSpacing.lg, vertical = TuxSpacing.sm),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Text("Comments", style = MaterialTheme.typography.titleMedium, color = TuxColors.AccentGold, fontWeight = FontWeight.Bold)
                if (commentsLoading) {
                    Box(Modifier.fillMaxWidth().padding(20.dp), contentAlignment = Alignment.Center) {
                        CircularProgressIndicator(color = TuxColors.AccentGold, modifier = Modifier.size(24.dp))
                    }
                } else if (activeComments.isEmpty()) {
                    Text("No comments yet. Be the first to reply!", style = MaterialTheme.typography.bodySmall, color = TuxColors.TextTertiary)
                } else {
                    LazyColumn(
                        modifier = Modifier.fillMaxWidth().heightIn(max = 280.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        items(activeComments, key = { it.commentId }) { c ->
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .background(TuxColors.SurfaceInput, RoundedCornerShape(TuxRadius.sm))
                                    .padding(10.dp)
                            ) {
                                Text(c.authorLabel, color = TuxColors.AccentCyan, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                                Text(c.body, color = TuxColors.TextPrimary, fontSize = 13.sp)
                            }
                        }
                    }
                }
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    OutlinedTextField(
                        value = commentDraft,
                        onValueChange = { commentDraft = it },
                        placeholder = { Text("Write a comment…") },
                        colors = tuxTextFieldColors(),
                        singleLine = true,
                        modifier = Modifier.weight(1f)
                    )
                    Button(
                        enabled = commentDraft.isNotBlank(),
                        onClick = {
                            val text = commentDraft.trim()
                            scope.launch {
                                runCatching {
                                    ApiClient.service.addHeavenlyPostComment(postId, mapOf("body" to text))
                                    commentDraft = ""
                                    activeComments = ApiClient.service.getHeavenlyPostComments(postId).comments
                                    repo.refreshFypLive()
                                }.onFailure { onNotify(it.message ?: "Comment failed") }
                            }
                        },
                        colors = ButtonDefaults.buttonColors(containerColor = TuxColors.AccentGold, contentColor = Color.Black),
                        shape = RoundedCornerShape(TuxRadius.pill)
                    ) { Text("Send", fontWeight = FontWeight.Bold) }
                }
                Spacer(Modifier.height(TuxSpacing.sm))
            }
        }
    }
}
