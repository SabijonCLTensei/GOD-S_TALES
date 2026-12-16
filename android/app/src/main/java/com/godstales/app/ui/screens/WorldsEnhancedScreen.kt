package com.godstales.app.ui.screens

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import coil.compose.AsyncImage
import com.godstales.app.data.UniverseRepository
import com.godstales.app.network.ApiClient
import kotlinx.coroutines.launch

@Composable
fun WorldsEnhancedScreen(repo: UniverseRepository, onNotify: (String) -> Unit) {
    val scope = rememberCoroutineScope()
    val detail = repo.activeWorldDetail.value
    val world = detail?.world ?: repo.worlds.firstOrNull()

    var subTab by remember { mutableStateOf("TALES") }
    var showCreateWorld by remember { mutableStateOf(false) }

    // Create World dialog state
    var nwName by remember { mutableStateOf("") }
    var nwTagline by remember { mutableStateOf("") }
    var nwScenario by remember { mutableStateOf("") }

    // Tales / Media / Convo / Avatar inputs
    var taleTitle by remember { mutableStateOf("") }
    var taleContent by remember { mutableStateOf("") }

    var mediaTitle by remember { mutableStateOf("") }
    var mediaType by remember { mutableStateOf("VIDEO") }
    var mediaUrl by remember { mutableStateOf("") }
    var mediaDesc by remember { mutableStateOf("") }

    var convoMsg by remember { mutableStateOf("") }
    var convoIsIdea by remember { mutableStateOf(false) }

    var avatarName by remember { mutableStateOf("") }
    var avatarBio by remember { mutableStateOf("") }

    LazyColumn(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Text("Worlds & Avatars", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold, color = Color(0xFFF5C451))
                Button(onClick = { showCreateWorld = true }) {
                    Icon(Icons.Default.Add, contentDescription = null)
                    Text("New World")
                }
            }
        }

        // World Switcher
        item {
            LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                items(repo.worlds) { w ->
                    FilterChip(
                        selected = world?.id == w.id,
                        onClick = { scope.launch { repo.loadWorldLive(w.id) } },
                        label = { Text(w.name) }
                    )
                }
            }
        }

        if (world == null) {
            item { Text("No Worlds available yet.", color = Color(0xFF94A3B8)) }
        } else {
            item {
                Card(modifier = Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(16.dp)) {
                        Text(world.name, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                        Text("Creator: ${world.creatorGodname} • Concept: ${world.primaryConcept}", color = Color(0xFF38BDF8))
                        if (world.mainScenario.isNotBlank()) {
                            Spacer(Modifier.height(6.dp))
                            Text(world.mainScenario, style = MaterialTheme.typography.bodySmall)
                        }
                    }
                }
            }

            item {
                LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf("TALES" to "Tales", "MEDIA" to "Media Theater", "CONVO" to "Convo", "AVATARS" to "Avatars").forEach { (id, lbl) ->
                        item {
                            FilterChip(selected = subTab == id, onClick = { subTab = id }, label = { Text(lbl) })
                        }
                    }
                }
            }

            when (subTab) {
                "TALES" -> {
                    item {
                        Card(modifier = Modifier.fillMaxWidth()) {
                            Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                Text("Tales (Canon & Chapters)", fontWeight = FontWeight.Bold, color = Color(0xFFF5C451))
                                repo.activeTales.forEach { tale ->
                                    Column(Modifier.padding(vertical = 4.dp)) {
                                        Text("${tale.title} [${tale.canonStatus}] — ${tale.authorLabel}", fontWeight = FontWeight.SemiBold)
                                        tale.chapters.firstOrNull()?.let { ch ->
                                            Text(ch.content, style = MaterialTheme.typography.bodySmall, color = Color(0xFFCBD5E1))
                                        }
                                        TextButton(onClick = { scope.launch { onNotify(repo.likeTale(world.id, tale.taleId)) } }) {
                                            Text("❤️ ${tale.likesCount} Like (+0.1 DP)")
                                        }
                                    }
                                    HorizontalDivider()
                                }
                                OutlinedTextField(value = taleTitle, onValueChange = { taleTitle = it }, label = { Text("New Tale Title") }, modifier = Modifier.fillMaxWidth())
                                OutlinedTextField(value = taleContent, onValueChange = { taleContent = it }, label = { Text("Chapter Content") }, modifier = Modifier.fillMaxWidth())
                                Button(onClick = {
                                    if (taleTitle.isNotBlank() && taleContent.isNotBlank()) {
                                        scope.launch {
                                            onNotify(repo.publishTale(world.id, taleTitle, taleContent))
                                            taleTitle = ""
                                            taleContent = ""
                                        }
                                    }
                                }) { Text("Publish Tale") }
                            }
                        }
                    }
                }

                "MEDIA" -> {
                    item {
                        Card(modifier = Modifier.fillMaxWidth()) {
                            Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                Text("World Media Theater", fontWeight = FontWeight.Bold, color = Color(0xFF38BDF8))
                                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                    listOf("VIDEO", "IMAGE", "DOCUMENT").forEach { mt ->
                                        FilterChip(selected = mediaType == mt, onClick = { mediaType = mt }, label = { Text(mt) })
                                    }
                                }
                                OutlinedTextField(value = mediaTitle, onValueChange = { mediaTitle = it }, label = { Text("Media Title") }, modifier = Modifier.fillMaxWidth())
                                AndroidMediaPickerButton(
                                    repo = repo,
                                    mimeFilter = if (mediaType == "VIDEO") "video/*" else if (mediaType == "IMAGE") "image/*" else "*/*",
                                    buttonLabel = "Upload File from Phone",
                                    onUploaded = { fileUrl, detectedType, filename ->
                                        mediaUrl = fileUrl
                                        mediaType = detectedType
                                        if (mediaTitle.isBlank()) mediaTitle = filename.substringBeforeLast(".")
                                        onNotify("Uploaded $filename!")
                                    },
                                    onError = onNotify
                                )
                                OutlinedTextField(value = mediaUrl, onValueChange = { mediaUrl = it }, label = { Text("Media URL") }, modifier = Modifier.fillMaxWidth())
                                OutlinedTextField(value = mediaDesc, onValueChange = { mediaDesc = it }, label = { Text("Description") }, modifier = Modifier.fillMaxWidth())
                                Button(onClick = {
                                    if (mediaTitle.isBlank() || mediaUrl.isBlank()) {
                                        onNotify("Title and media URL are required.")
                                        return@Button
                                    }
                                    scope.launch {
                                        onNotify(repo.publishWorldMedia(world.id, mediaTitle.trim(), mediaType, mediaUrl.trim(), mediaDesc.trim()))
                                        mediaTitle = ""
                                        mediaUrl = ""
                                        mediaDesc = ""
                                    }
                                }) { Text("Share to Media Library") }
                            }
                        }
                    }

                    items(repo.activeWorldMedia) { m ->
                        Card(modifier = Modifier.fillMaxWidth()) {
                            Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                Text("${m.title} (${m.mediaType})", fontWeight = FontWeight.Bold)
                                Text("By ${m.uploaderLabel}", style = MaterialTheme.typography.labelSmall, color = Color(0xFF94A3B8))
                                if (m.mediaType == "VIDEO" && m.fileUrl.isNotBlank()) {
                                    ExoVideoPlayer(url = m.fileUrl, title = m.title, modifier = Modifier.fillMaxWidth().height(200.dp))
                                } else if (m.mediaType == "IMAGE" && m.fileUrl.isNotBlank()) {
                                    AsyncImage(
                                        model = ApiClient.resolveMediaUrl(m.fileUrl),
                                        contentDescription = m.title,
                                        contentScale = ContentScale.Crop,
                                        modifier = Modifier.fillMaxWidth().height(190.dp).clip(RoundedCornerShape(12.dp))
                                    )
                                }
                                if (m.description.isNotBlank()) Text(m.description, style = MaterialTheme.typography.bodySmall)
                                TextButton(onClick = { scope.launch { onNotify(repo.likeMedia(world.id, m.mediaId)) } }) {
                                    Text("❤️ ${m.likesCount} Like")
                                }
                            }
                        }
                    }
                }

                "CONVO" -> {
                    item {
                        Card(modifier = Modifier.fillMaxWidth()) {
                            Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                Text("World Convo", fontWeight = FontWeight.Bold, color = Color(0xFF38BDF8))
                                repo.activeConvo.takeLast(15).forEach { c ->
                                    Text("• ${c.senderName} [${c.roleBadge}]: ${c.body}${if (c.isIdea) " (Story Idea: ${c.ideaStatus ?: "PROPOSED"})" else ""}", style = MaterialTheme.typography.bodySmall)
                                }
                                FilterChip(selected = convoIsIdea, onClick = { convoIsIdea = !convoIsIdea }, label = { Text("Mark as Story Idea Proposal") })
                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                    OutlinedTextField(value = convoMsg, onValueChange = { convoMsg = it }, label = { Text("Speak as Avatar") }, modifier = Modifier.weight(1f))
                                    Button(onClick = {
                                        if (convoMsg.isNotBlank()) {
                                            scope.launch {
                                                onNotify(repo.sendConvoMessage(world.id, convoMsg, convoIsIdea))
                                                convoMsg = ""
                                                convoIsIdea = false
                                            }
                                        }
                                    }) { Text("Send") }
                                }
                            }
                        }
                    }
                }

                "AVATARS" -> {
                    item {
                        Card(modifier = Modifier.fillMaxWidth()) {
                            Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                Text("Avatars in World (Anonymous by Default)", fontWeight = FontWeight.Bold)
                                (detail?.members ?: emptyList()).forEach { m ->
                                    val identityLabel = if (m.isIdentityRevealed && m.revealedGod != null) "Revealed: ${m.revealedGod.godname}" else "Anonymous God Identity"
                                    Row(Modifier.fillMaxWidth().padding(vertical = 3.dp), horizontalArrangement = Arrangement.SpaceBetween) {
                                        Text("• ${m.avatarName} (${m.roleName}) — $identityLabel", modifier = Modifier.weight(1f))
                                        if (m.isMine && !m.isIdentityRevealed) {
                                            TextButton(onClick = { scope.launch { onNotify(repo.revealMyAvatar(world.id, m.avatarId)) } }) { Text("Reveal") }
                                        }
                                    }
                                }
                                HorizontalDivider()
                                OutlinedTextField(value = avatarName, onValueChange = { avatarName = it }, label = { Text("New Avatar Name") }, modifier = Modifier.fillMaxWidth())
                                OutlinedTextField(value = avatarBio, onValueChange = { avatarBio = it }, label = { Text("Avatar Backstory") }, modifier = Modifier.fillMaxWidth())
                                Button(onClick = {
                                    if (avatarName.isNotBlank()) {
                                        scope.launch {
                                            onNotify(repo.submitAvatarEntry(world.id, avatarName, avatarBio, "Requesting entry."))
                                            avatarName = ""
                                            avatarBio = ""
                                        }
                                    }
                                }) { Text("Request World Entry with Avatar") }
                            }
                        }
                    }

                    val pending = detail?.pendingRequests ?: emptyList()
                    if (pending.isNotEmpty()) {
                        item {
                            Card(modifier = Modifier.fillMaxWidth()) {
                                Column(Modifier.padding(14.dp)) {
                                    Text("Pending Entry Requests", fontWeight = FontWeight.Bold, color = Color(0xFFF5C451))
                                    pending.forEach { req ->
                                        Row(Modifier.fillMaxWidth().padding(top = 6.dp), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                            Text("${req.avatarName} (${req.conceptName})", modifier = Modifier.weight(1f))
                                            Button(onClick = { scope.launch { onNotify(repo.approveEntry(world.id, req)) } }) { Text("Approve") }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    if (showCreateWorld) {
        AlertDialog(
            onDismissRequest = { showCreateWorld = false },
            title = { Text("Create New World") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = nwName, onValueChange = { nwName = it }, label = { Text("World Name") })
                    OutlinedTextField(value = nwTagline, onValueChange = { nwTagline = it }, label = { Text("Tagline") })
                    OutlinedTextField(value = nwScenario, onValueChange = { nwScenario = it }, label = { Text("Main Scenario") })
                }
            },
            confirmButton = {
                Button(onClick = {
                    val conceptId = repo.allConcepts.firstOrNull()?.id ?: ""
                    if (nwName.isBlank()) return@Button
                    scope.launch {
                        onNotify(repo.createWorld(nwName.trim(), nwTagline.trim(), nwScenario.trim(), conceptId))
                        nwName = ""
                        nwTagline = ""
                        nwScenario = ""
                        showCreateWorld = false
                    }
                }) { Text("Create") }
            },
            dismissButton = { TextButton(onClick = { showCreateWorld = false }) { Text("Cancel") } }
        )
    }
}
