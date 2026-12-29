package com.godstales.app.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.Public
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import coil.compose.AsyncImage
import com.godstales.app.data.UniverseRepository
import com.godstales.app.network.ApiClient
import com.godstales.app.ui.components.TuxBadge
import com.godstales.app.ui.components.TuxCard
import com.godstales.app.ui.components.TuxSegmentedPillRow
import com.godstales.app.ui.components.TuxSheetHeader
import com.godstales.app.ui.components.TuxUnderlineTabBar
import com.godstales.app.ui.components.tuxTextFieldColors
import com.godstales.app.ui.theme.TuxColors
import com.godstales.app.ui.theme.TuxRadius
import com.godstales.app.ui.theme.TuxSpacing
import kotlinx.coroutines.launch

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun WorldsEnhancedScreen(repo: UniverseRepository, onNotify: (String) -> Unit) {
    val scope = rememberCoroutineScope()
    val detail = repo.activeWorldDetail.value
    val world = detail?.world ?: repo.worlds.firstOrNull()

    var subTabIndex by remember { mutableIntStateOf(0) }
    var showCreateWorld by remember { mutableStateOf(false) }
    var showCreateTale by remember { mutableStateOf(false) }
    var showUploadMedia by remember { mutableStateOf(false) }
    var showNewAvatar by remember { mutableStateOf(false) }

    // Create World sheet state
    var nwName by remember { mutableStateOf("") }
    var nwTagline by remember { mutableStateOf("") }
    var nwScenario by remember { mutableStateOf("") }

    // Tales / Media / Convo / Avatar inputs
    var taleTitle by remember { mutableStateOf("") }
    var taleContent by remember { mutableStateOf("") }

    var mediaTitle by remember { mutableStateOf("") }
    var mediaType by remember { mutableStateOf("VIDEO") }
    var mediaUrl by remember { mutableStateOf("") }
    var mediaPreviewError by remember(mediaUrl) { mutableStateOf(false) }
    var mediaDesc by remember { mutableStateOf("") }

    var convoMsg by remember { mutableStateOf("") }
    var convoIsIdea by remember { mutableStateOf(false) }

    var avatarName by remember { mutableStateOf("") }
    var avatarBio by remember { mutableStateOf("") }

    val subTabs = listOf("Tales", "Media", "Convo", "Avatars", "Rules & Roles")

    Column(modifier = Modifier.fillMaxSize().background(TuxColors.BaseSurface)) {
        // Slim Header + New World CTA
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = TuxSpacing.lg, vertical = TuxSpacing.sm),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = "Worlds",
                style = MaterialTheme.typography.displaySmall,
                color = TuxColors.TextPrimary
            )
            Button(
                onClick = { showCreateWorld = true },
                shape = RoundedCornerShape(TuxRadius.pill),
                colors = ButtonDefaults.buttonColors(containerColor = TuxColors.AccentGold, contentColor = TuxColors.CanvasBlack),
                contentPadding = PaddingValues(horizontal = 14.dp, vertical = 8.dp),
                modifier = Modifier.height(36.dp)
            ) {
                Icon(Icons.Default.Add, contentDescription = null, modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(4.dp))
                Text("New World", style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.Bold)
            }
        }

        // World Switcher Pills
        if (repo.worlds.isNotEmpty()) {
            LazyRow(
                horizontalArrangement = Arrangement.spacedBy(TuxSpacing.sm),
                contentPadding = PaddingValues(horizontal = TuxSpacing.lg, vertical = TuxSpacing.xs)
            ) {
                items(repo.worlds) { w ->
                    val selected = world?.id == w.id
                    Surface(
                        shape = RoundedCornerShape(TuxRadius.pill),
                        color = if (selected) TuxColors.AccentGoldDim else TuxColors.FillSubtle,
                        border = androidx.compose.foundation.BorderStroke(
                            1.dp,
                            if (selected) TuxColors.AccentGold else TuxColors.BorderSubtle
                        ),
                        modifier = Modifier.clickable { scope.launch { repo.loadWorldLive(w.id) } }
                    ) {
                        Text(
                            text = w.name,
                            style = MaterialTheme.typography.labelMedium,
                            color = if (selected) TuxColors.AccentGold else TuxColors.TextSecondary,
                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp),
                            maxLines = 1
                        )
                    }
                }
            }
        }

        if (world == null) {
            Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Icon(Icons.Default.Public, contentDescription = null, tint = TuxColors.TextDisabled, modifier = Modifier.size(40.dp))
                    Text("No Worlds available yet.", color = TuxColors.TextTertiary)
                }
            }
        } else {
            val accent = conceptAccentColor(world.primaryConcept)
            // Compact World Banner
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = TuxSpacing.lg, vertical = TuxSpacing.sm)
                    .clip(RoundedCornerShape(TuxRadius.md))
                    .background(Brush.horizontalGradient(listOf(accent.copy(alpha = 0.22f), TuxColors.ElevatedCard)))
                    .padding(TuxSpacing.md)
            ) {
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = world.name,
                            style = MaterialTheme.typography.titleLarge,
                            color = TuxColors.TextPrimary,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier.weight(1f)
                        )
                        TuxBadge(
                            text = world.primaryConcept,
                            textColor = TuxColors.AccentCyan,
                            containerColor = TuxColors.AccentCyanDim
                        )
                    }
                    Text(
                        text = "Creator: ${world.creatorGodname}",
                        style = MaterialTheme.typography.labelMedium,
                        color = TuxColors.TextSecondary
                    )
                    if (world.mainScenario.isNotBlank()) {
                        Text(
                            text = world.mainScenario,
                            style = MaterialTheme.typography.bodySmall,
                            color = TuxColors.TextTertiary,
                            maxLines = 2,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }
            }

            TuxUnderlineTabBar(
                tabs = subTabs,
                selectedIndex = subTabIndex,
                onSelect = { subTabIndex = it }
            )

            Box(modifier = Modifier.weight(1f).fillMaxWidth()) {
                when (subTabIndex) {
                    // TALES
                    0 -> LazyColumn(
                        contentPadding = PaddingValues(TuxSpacing.lg),
                        verticalArrangement = Arrangement.spacedBy(TuxSpacing.md)
                    ) {
                        item {
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                Text("Tales (${repo.activeTales.size})", style = MaterialTheme.typography.titleSmall, color = TuxColors.TextSecondary)
                                TextButton(onClick = { showCreateTale = true }) {
                                    Icon(Icons.Default.Add, contentDescription = null, modifier = Modifier.size(16.dp), tint = TuxColors.AccentGold)
                                    Spacer(Modifier.width(4.dp))
                                    Text("Write Tale", color = TuxColors.AccentGold)
                                }
                            }
                        }
                        if (repo.activeTales.isEmpty()) {
                            item { Text("No Tales published in this World yet.", color = TuxColors.TextTertiary) }
                        }
                        items(repo.activeTales) { tale ->
                            TuxCard(modifier = Modifier.fillMaxWidth()) {
                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                    Text(
                                        text = tale.title,
                                        style = MaterialTheme.typography.titleMedium,
                                        color = TuxColors.TextPrimary,
                                        modifier = Modifier.weight(1f)
                                    )
                                    TuxBadge(
                                        text = tale.canonStatus,
                                        textColor = TuxColors.AccentGold,
                                        containerColor = TuxColors.AccentGoldDim
                                    )
                                }
                                Spacer(Modifier.height(2.dp))
                                Text(tale.authorLabel, style = MaterialTheme.typography.labelSmall, color = TuxColors.AccentCyan)
                                tale.chapters.firstOrNull()?.let { ch ->
                                    Spacer(Modifier.height(8.dp))
                                    Text(
                                        text = ch.content,
                                        style = MaterialTheme.typography.bodyMedium,
                                        color = TuxColors.TextHigh,
                                        maxLines = 5,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                }
                                Spacer(Modifier.height(8.dp))
                                HorizontalDivider(color = TuxColors.FillSubtle)
                                Row(
                                    modifier = Modifier.fillMaxWidth().padding(top = 4.dp),
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    TextButton(
                                        onClick = { scope.launch { onNotify(repo.likeTale(world.id, tale.taleId)) } },
                                        contentPadding = PaddingValues(horizontal = 8.dp, vertical = 2.dp)
                                    ) {
                                        Icon(Icons.Default.Favorite, contentDescription = "Like", tint = TuxColors.AccentCrimson, modifier = Modifier.size(16.dp))
                                        Spacer(Modifier.width(4.dp))
                                        Text("${tale.likesCount}  (+0.1 DP)", color = TuxColors.TextHigh, style = MaterialTheme.typography.labelMedium)
                                    }
                                }
                            }
                        }
                    }

                    // MEDIA
                    1 -> LazyColumn(
                        contentPadding = PaddingValues(TuxSpacing.lg),
                        verticalArrangement = Arrangement.spacedBy(TuxSpacing.md)
                    ) {
                        item {
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                Text("Media Theater (${repo.activeWorldMedia.size})", style = MaterialTheme.typography.titleSmall, color = TuxColors.TextSecondary)
                                TextButton(onClick = { showUploadMedia = true }) {
                                    Icon(Icons.Default.Add, contentDescription = null, modifier = Modifier.size(16.dp), tint = TuxColors.AccentCyan)
                                    Spacer(Modifier.width(4.dp))
                                    Text("Share Media", color = TuxColors.AccentCyan)
                                }
                            }
                        }
                        if (repo.activeWorldMedia.isEmpty()) {
                            item { Text("No media shared yet.", color = TuxColors.TextTertiary) }
                        }
                        items(repo.activeWorldMedia) { m ->
                            TuxCard(modifier = Modifier.fillMaxWidth()) {
                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                    Text(m.title, style = MaterialTheme.typography.titleMedium, modifier = Modifier.weight(1f))
                                    TuxBadge(text = m.mediaType, textColor = TuxColors.AccentCyan, containerColor = TuxColors.AccentCyanDim)
                                }
                                Text("By ${m.uploaderLabel}", style = MaterialTheme.typography.labelSmall, color = TuxColors.TextTertiary)
                                Spacer(Modifier.height(8.dp))
                                if (m.mediaType == "VIDEO" && m.fileUrl.isNotBlank()) {
                                    ExoVideoPlayer(
                                        url = m.fileUrl,
                                        title = m.title,
                                        preserveAspectRatio = true,
                                        modifier = Modifier.fillMaxWidth().heightIn(min = 180.dp, max = 520.dp)
                                    )
                                } else if (m.mediaType == "IMAGE" && m.fileUrl.isNotBlank()) {
                                    AsyncImage(
                                        model = ApiClient.resolveMediaUrl(m.fileUrl),
                                        contentDescription = m.title,
                                        contentScale = ContentScale.Fit,
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .wrapContentHeight()
                                            .heightIn(max = 520.dp)
                                            .clip(RoundedCornerShape(TuxRadius.sm))
                                            .background(TuxColors.CanvasBlack)
                                    )
                                }
                                if (m.description.isNotBlank()) {
                                    Spacer(Modifier.height(6.dp))
                                    Text(m.description, style = MaterialTheme.typography.bodySmall, color = TuxColors.TextSecondary)
                                }
                                TextButton(
                                    onClick = { scope.launch { onNotify(repo.likeMedia(world.id, m.mediaId)) } },
                                    contentPadding = PaddingValues(horizontal = 6.dp, vertical = 2.dp)
                                ) {
                                    Icon(Icons.Default.Favorite, contentDescription = null, tint = TuxColors.AccentCrimson, modifier = Modifier.size(16.dp))
                                    Spacer(Modifier.width(4.dp))
                                    Text("${m.likesCount}", color = TuxColors.TextHigh)
                                }
                            }
                        }
                    }

                    // CONVO
                    2 -> Column(
                        modifier = Modifier
                            .fillMaxSize()
                            .imePadding()
                            .padding(horizontal = TuxSpacing.lg, vertical = TuxSpacing.sm)
                    ) {
                        LazyColumn(
                            modifier = Modifier.weight(1f).fillMaxWidth(),
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            if (repo.activeConvo.isEmpty()) {
                                item { Text("Start the conversation as your Avatar.", color = TuxColors.TextTertiary) }
                            }
                            items(repo.activeConvo.takeLast(25)) { c ->
                                TuxCard(
                                    containerColor = if (c.isIdea) TuxColors.AccentGoldDim else TuxColors.ElevatedCard,
                                    borderColor = if (c.isIdea) TuxColors.AccentGold.copy(alpha = 0.4f) else TuxColors.FillSubtle,
                                    contentPadding = PaddingValues(10.dp),
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                                        Text(c.senderName, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.labelMedium, color = TuxColors.TextPrimary)
                                        TuxBadge(text = c.roleBadge, textColor = TuxColors.AccentCyan, containerColor = TuxColors.AccentCyanDim)
                                        if (c.isIdea) {
                                            TuxBadge(text = c.ideaStatus ?: "IDEA", textColor = TuxColors.AccentGold, containerColor = TuxColors.AccentGoldDim)
                                        }
                                    }
                                    Spacer(Modifier.height(4.dp))
                                    Text(c.body, style = MaterialTheme.typography.bodyMedium, color = TuxColors.TextHigh)
                                }
                            }
                        }

                        Spacer(Modifier.height(6.dp))
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            FilterChip(
                                selected = convoIsIdea,
                                onClick = { convoIsIdea = !convoIsIdea },
                                label = { Text("Story Idea", style = MaterialTheme.typography.labelSmall) }
                            )
                        }
                        Row(
                            modifier = Modifier.fillMaxWidth().padding(bottom = TuxSpacing.sm),
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            OutlinedTextField(
                                value = convoMsg,
                                onValueChange = { convoMsg = it },
                                placeholder = { Text("Speak as Avatar…") },
                                shape = RoundedCornerShape(TuxRadius.pill),
                                colors = tuxTextFieldColors(),
                                singleLine = true,
                                modifier = Modifier.weight(1f)
                            )
                            IconButton(
                                onClick = {
                                    if (convoMsg.isNotBlank()) {
                                        scope.launch {
                                            onNotify(repo.sendConvoMessage(world.id, convoMsg, convoIsIdea))
                                            convoMsg = ""
                                            convoIsIdea = false
                                        }
                                    }
                                },
                                modifier = Modifier.size(44.dp).clip(RoundedCornerShape(TuxRadius.pill)).background(TuxColors.AccentGold)
                            ) {
                                Icon(Icons.AutoMirrored.Filled.Send, contentDescription = "Send", tint = TuxColors.CanvasBlack)
                            }
                        }
                    }

                    // AVATARS
                    3 -> LazyColumn(
                        contentPadding = PaddingValues(TuxSpacing.lg),
                        verticalArrangement = Arrangement.spacedBy(TuxSpacing.md)
                    ) {
                        item {
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                Text("Anonymous Avatars (${detail?.members?.size ?: 0})", style = MaterialTheme.typography.titleSmall, color = TuxColors.TextSecondary)
                                TextButton(onClick = { showNewAvatar = true }) {
                                    Icon(Icons.Default.Add, contentDescription = null, modifier = Modifier.size(16.dp), tint = TuxColors.AccentGold)
                                    Spacer(Modifier.width(4.dp))
                                    Text("Request Entry", color = TuxColors.AccentGold)
                                }
                            }
                        }
                        items(detail?.members ?: emptyList()) { m ->
                            val identityLabel = if (m.isIdentityRevealed && m.revealedGod != null) "Revealed: ${m.revealedGod.godname}" else "Anonymous God"
                            TuxCard(modifier = Modifier.fillMaxWidth()) {
                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.weight(1f)) {
                                        CosmicAvatar(name = m.avatarName, size = 38.dp)
                                        Spacer(Modifier.width(10.dp))
                                        Column {
                                            Text(m.avatarName, fontWeight = FontWeight.Bold, color = TuxColors.TextPrimary)
                                            Text("${m.roleName} • $identityLabel", style = MaterialTheme.typography.labelSmall, color = TuxColors.TextSecondary)
                                        }
                                    }
                                    if (m.isMine && !m.isIdentityRevealed) {
                                        TextButton(onClick = { scope.launch { onNotify(repo.revealMyAvatar(world.id, m.avatarId)) } }) {
                                            Text("Reveal", color = TuxColors.AccentCyan)
                                        }
                                    }
                                }
                            }
                        }

                        val pending = detail?.pendingRequests ?: emptyList()
                        if (pending.isNotEmpty()) {
                            item {
                                Text("Pending Entry Requests (${pending.size})", style = MaterialTheme.typography.titleSmall, color = TuxColors.AccentGold)
                            }
                            items(pending) { req ->
                                TuxCard(modifier = Modifier.fillMaxWidth(), borderColor = TuxColors.AccentGold.copy(alpha = 0.35f)) {
                                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                        Column(Modifier.weight(1f)) {
                                            Text(req.avatarName, fontWeight = FontWeight.Bold)
                                            Text(req.conceptName, style = MaterialTheme.typography.labelSmall, color = TuxColors.AccentCyan)
                                        }
                                        Button(
                                            onClick = { scope.launch { onNotify(repo.approveEntry(world.id, req)) } },
                                            shape = RoundedCornerShape(TuxRadius.pill),
                                            colors = ButtonDefaults.buttonColors(containerColor = TuxColors.SuccessEmerald, contentColor = TuxColors.CanvasBlack)
                                        ) { Text("Approve") }
                                    }
                                }
                            }
                        }
                    }

                    // RULES & ROLES
                    4 -> LazyColumn(
                        contentPadding = PaddingValues(TuxSpacing.lg),
                        verticalArrangement = Arrangement.spacedBy(TuxSpacing.md)
                    ) {
                        item {
                            Text("World Scenario & Rules", style = MaterialTheme.typography.titleMedium, color = TuxColors.AccentGold)
                        }
                        item {
                            TuxCard(modifier = Modifier.fillMaxWidth()) {
                                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                    Text("Main Scenario", fontWeight = FontWeight.Bold, color = TuxColors.TextPrimary)
                                    Text(
                                        if (world.mainScenario.isNotBlank()) world.mainScenario else "No main scenario established yet.",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = TuxColors.TextSecondary
                                    )
                                }
                            }
                        }
                        item {
                            Spacer(Modifier.height(4.dp))
                            Text("World Members & Hierarchy", style = MaterialTheme.typography.titleMedium, color = TuxColors.AccentCyan)
                        }
                        items(detail?.members ?: emptyList()) { m ->
                            TuxCard(modifier = Modifier.fillMaxWidth()) {
                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                    Column(Modifier.weight(1f)) {
                                        Text(m.avatarName, fontWeight = FontWeight.Bold, color = TuxColors.TextPrimary)
                                        Text("Role: ${m.roleName} • ${if (m.isIdentityRevealed) "Revealed" else "Anonymous"}", style = MaterialTheme.typography.labelSmall, color = TuxColors.TextTertiary)
                                    }
                                    TuxBadge(text = m.roleName, textColor = TuxColors.AccentCyan, containerColor = TuxColors.AccentCyanDim)
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    // Bottom Sheet: Create World
    if (showCreateWorld) {
        ModalBottomSheet(
            onDismissRequest = { showCreateWorld = false },
            containerColor = TuxColors.ElevatedCard,
            scrimColor = TuxColors.SheetBackdrop,
            shape = RoundedCornerShape(topStart = TuxRadius.lg, topEnd = TuxRadius.lg),
            dragHandle = null
        ) {
            TuxSheetHeader(title = "Create New World", onClose = { showCreateWorld = false })
            Column(
                Modifier
                    .verticalScroll(rememberScrollState())
                    .navigationBarsPadding()
                    .imePadding()
                    .padding(TuxSpacing.lg),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                OutlinedTextField(value = nwName, onValueChange = { nwName = it }, label = { Text("World Name") }, colors = tuxTextFieldColors(), modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = nwTagline, onValueChange = { nwTagline = it }, label = { Text("Tagline") }, colors = tuxTextFieldColors(), modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = nwScenario, onValueChange = { nwScenario = it }, label = { Text("Main Scenario") }, minLines = 2, colors = tuxTextFieldColors(), modifier = Modifier.fillMaxWidth())
                Button(
                    onClick = {
                        val conceptId = repo.allConcepts.firstOrNull()?.id ?: ""
                        if (nwName.isBlank()) return@Button
                        scope.launch {
                            onNotify(repo.createWorld(nwName.trim(), nwTagline.trim(), nwScenario.trim(), conceptId))
                            nwName = ""
                            nwTagline = ""
                            nwScenario = ""
                            showCreateWorld = false
                        }
                    },
                    shape = RoundedCornerShape(TuxRadius.pill),
                    colors = ButtonDefaults.buttonColors(containerColor = TuxColors.AccentGold, contentColor = TuxColors.CanvasBlack),
                    modifier = Modifier.fillMaxWidth().height(TuxSpacing.ButtonHeight)
                ) { Text("Create World", fontWeight = FontWeight.Bold) }
                Spacer(Modifier.height(TuxSpacing.md))
            }
        }
    }

    // Bottom Sheet: Publish Tale
    if (showCreateTale && world != null) {
        ModalBottomSheet(
            onDismissRequest = { showCreateTale = false },
            containerColor = TuxColors.ElevatedCard,
            scrimColor = TuxColors.SheetBackdrop,
            shape = RoundedCornerShape(topStart = TuxRadius.lg, topEnd = TuxRadius.lg),
            dragHandle = null
        ) {
            TuxSheetHeader(title = "Publish Tale to ${world.name}", onClose = { showCreateTale = false })
            Column(
                Modifier
                    .verticalScroll(rememberScrollState())
                    .navigationBarsPadding()
                    .imePadding()
                    .padding(TuxSpacing.lg),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                OutlinedTextField(value = taleTitle, onValueChange = { taleTitle = it }, label = { Text("Tale Title") }, colors = tuxTextFieldColors(), modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = taleContent, onValueChange = { taleContent = it }, label = { Text("Chapter Content") }, minLines = 4, colors = tuxTextFieldColors(), modifier = Modifier.fillMaxWidth())
                Button(
                    onClick = {
                        if (taleTitle.isNotBlank() && taleContent.isNotBlank()) {
                            scope.launch {
                                onNotify(repo.publishTale(world.id, taleTitle, taleContent))
                                taleTitle = ""
                                taleContent = ""
                                showCreateTale = false
                            }
                        }
                    },
                    shape = RoundedCornerShape(TuxRadius.pill),
                    colors = ButtonDefaults.buttonColors(containerColor = TuxColors.AccentGold, contentColor = TuxColors.CanvasBlack),
                    modifier = Modifier.fillMaxWidth().height(TuxSpacing.ButtonHeight)
                ) { Text("Publish Tale", fontWeight = FontWeight.Bold) }
                Spacer(Modifier.height(TuxSpacing.md))
            }
        }
    }

    // Bottom Sheet: Share Media
    if (showUploadMedia && world != null) {
        ModalBottomSheet(
            onDismissRequest = { showUploadMedia = false },
            containerColor = TuxColors.ElevatedCard,
            scrimColor = TuxColors.SheetBackdrop,
            shape = RoundedCornerShape(topStart = TuxRadius.lg, topEnd = TuxRadius.lg),
            dragHandle = null
        ) {
            TuxSheetHeader(title = "Share Media to ${world.name}", onClose = { showUploadMedia = false })
            Column(
                Modifier
                    .verticalScroll(rememberScrollState())
                    .navigationBarsPadding()
                    .imePadding()
                    .padding(TuxSpacing.lg),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                TuxSegmentedPillRow(
                    options = listOf("VIDEO" to "Video", "IMAGE" to "Image", "DOCUMENT" to "Doc"),
                    selectedKey = mediaType,
                    onSelect = { mediaType = it }
                )
                OutlinedTextField(value = mediaTitle, onValueChange = { mediaTitle = it }, label = { Text("Media Title") }, colors = tuxTextFieldColors(), modifier = Modifier.fillMaxWidth())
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
                if (mediaUrl.isNotBlank()) {
                    Text(
                        "Upload complete. Preview below; tap Share Media to Media Library to publish it.",
                        style = MaterialTheme.typography.bodySmall,
                        color = TuxColors.TextSecondary
                    )
                    when (mediaType) {
                        "VIDEO" -> ExoVideoPlayer(
                            url = mediaUrl,
                            title = mediaTitle.ifBlank { "Uploaded video" },
                            preserveAspectRatio = true,
                            modifier = Modifier.fillMaxWidth().heightIn(min = 180.dp, max = 320.dp)
                        )
                        "IMAGE" -> {
                            AsyncImage(
                                model = ApiClient.resolveMediaUrl(mediaUrl),
                                contentDescription = mediaTitle.ifBlank { "Uploaded image preview" },
                                contentScale = ContentScale.Fit,
                                onError = { mediaPreviewError = true },
                                onSuccess = { mediaPreviewError = false },
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .heightIn(min = 160.dp, max = 320.dp)
                                    .clip(RoundedCornerShape(TuxRadius.sm))
                            )
                            if (mediaPreviewError) {
                                Text(
                                    "Upload succeeded, but the image preview could not load from the API.",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = TuxColors.WarningCoral
                                )
                            }
                        }
                        else -> Text(
                            "Document uploaded. Tap Share Media to Media Library to publish it.",
                            style = MaterialTheme.typography.bodySmall,
                            color = TuxColors.TextSecondary
                        )
                    }
                }
                OutlinedTextField(value = mediaUrl, onValueChange = { mediaUrl = it }, label = { Text("Or paste Media URL") }, colors = tuxTextFieldColors(), modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = mediaDesc, onValueChange = { mediaDesc = it }, label = { Text("Description") }, colors = tuxTextFieldColors(), modifier = Modifier.fillMaxWidth())
                Button(
                    onClick = {
                        if (mediaTitle.isBlank() || mediaUrl.isBlank()) {
                            onNotify("Title and media URL are required.")
                            return@Button
                        }
                        scope.launch {
                            onNotify(repo.publishWorldMedia(world.id, mediaTitle.trim(), mediaType, mediaUrl.trim(), mediaDesc.trim()))
                            mediaTitle = ""
                            mediaUrl = ""
                            mediaDesc = ""
                            showUploadMedia = false
                        }
                    },
                    shape = RoundedCornerShape(TuxRadius.pill),
                    colors = ButtonDefaults.buttonColors(containerColor = TuxColors.AccentGold, contentColor = TuxColors.CanvasBlack),
                    modifier = Modifier.fillMaxWidth().height(TuxSpacing.ButtonHeight)
                ) { Text("Share to Media Library", fontWeight = FontWeight.Bold) }
                Spacer(Modifier.height(TuxSpacing.md))
            }
        }
    }

    // Bottom Sheet: Request Entry with New Avatar
    if (showNewAvatar && world != null) {
        ModalBottomSheet(
            onDismissRequest = { showNewAvatar = false },
            containerColor = TuxColors.ElevatedCard,
            scrimColor = TuxColors.SheetBackdrop,
            shape = RoundedCornerShape(topStart = TuxRadius.lg, topEnd = TuxRadius.lg),
            dragHandle = null
        ) {
            TuxSheetHeader(title = "New Avatar for ${world.name}", onClose = { showNewAvatar = false })
            Column(
                Modifier
                    .verticalScroll(rememberScrollState())
                    .navigationBarsPadding()
                    .imePadding()
                    .padding(TuxSpacing.lg),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Text("Avatars remain anonymous until you explicitly reveal them.", style = MaterialTheme.typography.bodySmall, color = TuxColors.TextSecondary)
                OutlinedTextField(value = avatarName, onValueChange = { avatarName = it }, label = { Text("Avatar Name") }, colors = tuxTextFieldColors(), modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = avatarBio, onValueChange = { avatarBio = it }, label = { Text("Backstory") }, minLines = 3, colors = tuxTextFieldColors(), modifier = Modifier.fillMaxWidth())
                Button(
                    onClick = {
                        if (avatarName.isNotBlank()) {
                            scope.launch {
                                onNotify(repo.submitAvatarEntry(world.id, avatarName, avatarBio, "Requesting entry."))
                                avatarName = ""
                                avatarBio = ""
                                showNewAvatar = false
                            }
                        }
                    },
                    shape = RoundedCornerShape(TuxRadius.pill),
                    colors = ButtonDefaults.buttonColors(containerColor = TuxColors.AccentGold, contentColor = TuxColors.CanvasBlack),
                    modifier = Modifier.fillMaxWidth().height(TuxSpacing.ButtonHeight)
                ) { Text("Submit Entry Request", fontWeight = FontWeight.Bold) }
                Spacer(Modifier.height(TuxSpacing.md))
            }
        }
    }
}
