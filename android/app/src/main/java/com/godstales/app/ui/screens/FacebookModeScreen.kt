package com.godstales.app.ui.screens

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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import com.godstales.app.data.UniverseRepository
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
    val me = repo.currentGod.value
    var section by remember { mutableStateOf("HOME") } // HOME | FRIENDS | WORLDS | VIDEO
    var postBody by remember { mutableStateOf("") }
    var postTitle by remember { mutableStateOf("") }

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
                    if (section == "VIDEO") p.postType.equals("VIDEO", ignoreCase = true) else true
                }
                LazyColumn(
                    modifier = Modifier.weight(1f),
                    contentPadding = PaddingValues(12.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    if (section == "HOME") {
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
                                                                "post_type" to "TEXT"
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
                                if (p.mediaUrl.isNotBlank() && !p.postType.equals("VIDEO", ignoreCase = true)) {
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
                                    TextButton(onClick = { onNotify("${p.commentsCount} comments — open Classic Feed for full thread.") }) {
                                        Icon(Icons.Default.ChatBubbleOutline, null, tint = TuxColors.AccentCyan, modifier = Modifier.size(16.dp))
                                        Spacer(Modifier.width(4.dp))
                                        Text("${p.commentsCount}", color = TuxColors.TextSecondary, fontSize = 12.sp)
                                    }
                                    TextButton(onClick = {
                                        scope.launch {
                                            runCatching {
                                                ApiClient.service.sendMessage(mapOf("recipient_god_id" to p.authorGodId, "body" to "Shared: ${p.title.ifBlank { p.body.take(40) }}"))
                                                onNotify("Shared to @${p.authorGodname} via Whisper!")
                                            }
                                        }
                                    }) {
                                        Icon(Icons.Default.Share, null, tint = TuxColors.TextSecondary, modifier = Modifier.size(16.dp))
                                        Spacer(Modifier.width(4.dp))
                                        Text("Share", color = TuxColors.TextSecondary, fontSize = 12.sp)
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
                                Text(n.godname.ifBlank { "God" }, color = TuxColors.TextPrimary, fontWeight = FontWeight.SemiBold)
                                TextButton(onClick = onOpenWhispers) { Text("Whisper", color = TuxColors.AccentCyan) }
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
}
