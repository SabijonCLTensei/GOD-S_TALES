package com.godstales.app.ui.screens

import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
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
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import com.godstales.app.data.UniverseRepository
import com.godstales.app.model.PostCommentItem
import com.godstales.app.model.TaleChapterItem
import com.godstales.app.model.TaleItem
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
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

private val WORLD_CATEGORIES = listOf(
    "ALL", "GENERAL", "FANTASY", "SCIFI", "MYTHOLOGY", "ACADEMY", "KINGDOM", "GAMING", "ART"
)
private val WORLD_TEMPLATES = listOf(
    "CUSTOM", "KINGDOM", "ACADEMY", "ADVENTURE", "GUILD", "MYSTERY"
)
private val MEDIA_CATEGORIES = listOf(
    "ALL", "MAP", "ILLUSTRATION", "CHARACTER_ART", "LORE_DOCUMENT", "VIDEO"
)
private val MEDIA_UPLOAD_CATEGORIES = listOf(
    "MAP", "CHARACTER_ART", "ILLUSTRATION", "LORE_DOCUMENT"
)

private fun estimateReadTimeMinutes(text: String): Int {
    val words = text.trim().split(Regex("\\s+")).count { it.isNotBlank() }
    return maxOf(1, (words + 199) / 200)
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun WorldsEnhancedScreen(repo: UniverseRepository, onNotify: (String) -> Unit) {
    val scope = rememberCoroutineScope()
    val context = LocalContext.current
    val detail = repo.activeWorldDetail.value
    val world = detail?.world ?: repo.worlds.firstOrNull()
    val isCreator = detail?.isCreator == true
    val canReviewEntry = isCreator || detail?.myPermissions?.get("can_review_entry") == true
    val canRatifyCanon = isCreator || detail?.myPermissions?.get("can_publish_canon") == true
    val canEditRules = isCreator || detail?.myPermissions?.get("can_edit_rules") == true
    val canPromoteRoles = isCreator || detail?.myPermissions?.get("can_promote_roles") == true
    val isWorldMod = isCreator || detail?.myPermissions?.get("is_moderator") == true

    var worldSearch by remember { mutableStateOf("") }
    var worldCategoryFilter by remember { mutableStateOf("ALL") }
    var mediaCategoryFilter by remember { mutableStateOf("ALL") }
    var selectedChannelId by remember(world?.id) { mutableStateOf("") }

    var subTabIndex by remember { mutableIntStateOf(0) }
    var showCreateWorld by remember { mutableStateOf(false) }
    var showManageWorld by remember { mutableStateOf(false) }
    var showLeaveConfirm by remember { mutableStateOf(false) }
    var showReportWorld by remember { mutableStateOf(false) }
    var reportWorldReason by remember { mutableStateOf("") }

    var showCreateTale by remember { mutableStateOf(false) }
    var showAddChapterForTale by remember { mutableStateOf<TaleItem?>(null) }
    var showEditChapter by remember { mutableStateOf<Pair<TaleItem, TaleChapterItem>?>(null) }
    var showVersionsForTale by remember { mutableStateOf<TaleItem?>(null) }
    var versionsLoading by remember { mutableStateOf(false) }
    var versionsList by remember { mutableStateOf<List<Map<String, Any>>>(emptyList()) }

    // Comments sheet shared by Tales & Media
    var commentTarget by remember { mutableStateOf<Triple<String, String, String>?>(null) } // type, id, title
    var commentsList by remember { mutableStateOf<List<PostCommentItem>>(emptyList()) }
    var commentDraft by remember { mutableStateOf("") }

    var showUploadMedia by remember { mutableStateOf(false) }
    var showNewAvatar by remember { mutableStateOf(false) }
    var avatarHistoryTarget by remember { mutableStateOf<Pair<String, String>?>(null) }
    var avatarHistoryItems by remember { mutableStateOf<List<Map<String, Any>>>(emptyList()) }

    // Create World form
    var nwName by remember { mutableStateOf("") }
    var nwTagline by remember { mutableStateOf("") }
    var nwScenario by remember { mutableStateOf("") }
    var nwTemplate by remember { mutableStateOf("CUSTOM") }
    var nwCategory by remember { mutableStateOf("GENERAL") }
    var nwVisibility by remember { mutableStateOf("PUBLIC") }
    var nwConceptId by remember { mutableStateOf("") }
    var nwConceptExpanded by remember { mutableStateOf(false) }

    // Manage World form
    var mwTagline by remember(world?.id, showManageWorld) { mutableStateOf(world?.tagline.orEmpty()) }
    var mwScenario by remember(world?.id, showManageWorld) { mutableStateOf(world?.mainScenario.orEmpty()) }
    var mwCover by remember(world?.id, showManageWorld) { mutableStateOf(world?.coverImageUrl.orEmpty()) }
    var mwCategory by remember(world?.id, showManageWorld) { mutableStateOf(world?.category.orEmpty().ifBlank { "GENERAL" }) }
    var mwVisibility by remember(world?.id, showManageWorld) { mutableStateOf(world?.visibility.orEmpty().ifBlank { "PUBLIC" }) }
    var newChannelName by remember { mutableStateOf("") }

    // Tales / Chapter inputs
    var taleTitle by remember { mutableStateOf("") }
    var taleChapterTitle by remember { mutableStateOf("Chapter 1") }
    var taleContent by remember { mutableStateOf("") }
    var chTitleDraft by remember { mutableStateOf("") }
    var chContentDraft by remember { mutableStateOf("") }

    // Media inputs
    var mediaTitle by remember { mutableStateOf("") }
    var mediaType by remember { mutableStateOf("VIDEO") }
    var mediaCategory by remember { mutableStateOf("ILLUSTRATION") }
    var mediaUrl by remember { mutableStateOf("") }
    var mediaPreviewError by remember(mediaUrl) { mutableStateOf(false) }
    var mediaDesc by remember { mutableStateOf("") }

    // Convo / Avatar inputs
    var convoMsg by remember { mutableStateOf("") }
    var convoIsIdea by remember { mutableStateOf(false) }
    var avatarName by remember { mutableStateOf("") }
    var avatarBio by remember { mutableStateOf("") }
    var avatarEntryMsg by remember { mutableStateOf("") }
    var confirmRevealAvatarId by remember { mutableStateOf<String?>(null) }

    // Rules / Roles inputs
    var ruleTitle by remember { mutableStateOf("") }
    var ruleDesc by remember { mutableStateOf("") }
    var roleNameDraft by remember { mutableStateOf("") }
    var roleCanReview by remember { mutableStateOf(false) }
    var roleCanCanon by remember { mutableStateOf(false) }

    LaunchedEffect(worldSearch, worldCategoryFilter) {
        delay(250)
        if (repo.isLiveMode.value) {
            repo.refreshWorldsFiltered(worldSearch.trim(), worldCategoryFilter)
        }
    }

    LaunchedEffect(repo.allConcepts.size) {
        if (nwConceptId.isBlank() && repo.allConcepts.isNotEmpty()) {
            nwConceptId = repo.allConcepts.first().id
        }
    }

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

        // Search bar
        OutlinedTextField(
            value = worldSearch,
            onValueChange = { worldSearch = it },
            placeholder = { Text("Search Worlds…") },
            leadingIcon = { Icon(Icons.Default.Search, null, tint = TuxColors.TextTertiary) },
            trailingIcon = {
                if (worldSearch.isNotBlank()) {
                    IconButton(onClick = { worldSearch = "" }) {
                        Icon(Icons.Default.Close, "Clear", tint = TuxColors.TextTertiary)
                    }
                }
            },
            shape = RoundedCornerShape(TuxRadius.pill),
            colors = tuxTextFieldColors(),
            singleLine = true,
            modifier = Modifier.fillMaxWidth().padding(horizontal = TuxSpacing.lg)
        )

        // Category filter pills
        LazyRow(
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            contentPadding = PaddingValues(horizontal = TuxSpacing.lg, vertical = 6.dp)
        ) {
            items(WORLD_CATEGORIES) { cat ->
                FilterChip(
                    selected = worldCategoryFilter == cat,
                    onClick = { worldCategoryFilter = cat },
                    label = { Text(cat, fontSize = 10.sp) }
                )
            }
        }

        // World Switcher Pills with Member Counts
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
                        border = BorderStroke(1.dp, if (selected) TuxColors.AccentGold else TuxColors.BorderSubtle),
                        modifier = Modifier.clickable { scope.launch { repo.loadWorldLive(w.id) } }
                    ) {
                        Text(
                            text = "${w.name} (${w.memberCount})",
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
                    Text("No Worlds match your filter.", color = TuxColors.TextTertiary)
                }
            }
        } else {
            val accent = conceptAccentColor(world.primaryConcept)
            // World Banner with cover image, badges, and governance actions
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = TuxSpacing.lg, vertical = TuxSpacing.sm)
                    .clip(RoundedCornerShape(TuxRadius.md))
                    .background(Brush.horizontalGradient(listOf(accent.copy(alpha = 0.24f), TuxColors.ElevatedCard)))
            ) {
                if (world.coverImageUrl.isNotBlank()) {
                    AsyncImage(
                        model = ApiClient.resolveMediaUrl(world.coverImageUrl),
                        contentDescription = world.name,
                        contentScale = ContentScale.Crop,
                        alpha = 0.28f,
                        modifier = Modifier.matchParentSize()
                    )
                }
                Column(Modifier.padding(TuxSpacing.md), verticalArrangement = Arrangement.spacedBy(6.dp)) {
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
                        Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                            TuxBadge(text = world.category.ifBlank { "GENERAL" }, textColor = TuxColors.AccentGold, containerColor = TuxColors.AccentGoldDim)
                            TuxBadge(text = world.primaryConcept, textColor = TuxColors.AccentCyan, containerColor = TuxColors.AccentCyanDim)
                        }
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                        Text(
                            text = "${world.visibility} • ${world.status} • Creator: ${world.creatorGodname} • ${world.memberCount} members",
                            style = MaterialTheme.typography.labelSmall,
                            color = TuxColors.TextSecondary,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                    if (world.mainScenario.isNotBlank()) {
                        Text(
                            text = world.mainScenario,
                            style = MaterialTheme.typography.bodySmall,
                            color = TuxColors.TextHigh,
                            maxLines = 3,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        if (isCreator) {
                            OutlinedButton(
                                onClick = { showManageWorld = true },
                                contentPadding = PaddingValues(horizontal = 10.dp, vertical = 2.dp),
                                modifier = Modifier.height(30.dp)
                            ) { Text("Manage World", fontSize = 11.sp, color = TuxColors.AccentGold) }
                        } else if (detail?.members?.any { it.isMine } == true) {
                            OutlinedButton(
                                onClick = { showLeaveConfirm = true },
                                contentPadding = PaddingValues(horizontal = 10.dp, vertical = 2.dp),
                                modifier = Modifier.height(30.dp)
                            ) { Text("Leave Group", fontSize = 11.sp, color = TuxColors.WarningCoral) }
                        }
                        TextButton(
                            onClick = { showReportWorld = true },
                            contentPadding = PaddingValues(horizontal = 8.dp, vertical = 2.dp),
                            modifier = Modifier.height(30.dp)
                        ) { Text("Report", fontSize = 11.sp, color = TuxColors.TextTertiary) }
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
                    // 0. TALES (multi-chapter, version history, canon ratify, comments)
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
                                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                        Text(tale.title, style = MaterialTheme.typography.titleMedium, color = TuxColors.TextPrimary, modifier = Modifier.weight(1f))
                                        TuxBadge(
                                            text = tale.canonStatus,
                                            textColor = if (tale.canonStatus == "CANON") TuxColors.AccentGold else TuxColors.TextSecondary,
                                            containerColor = if (tale.canonStatus == "CANON") TuxColors.AccentGoldDim else TuxColors.FillSubtle
                                        )
                                    }
                                    Text(tale.authorLabel, style = MaterialTheme.typography.labelSmall, color = TuxColors.TextTertiary)

                                    if (tale.chapters.isEmpty() && tale.content.isNotBlank()) {
                                        Text(tale.content, style = MaterialTheme.typography.bodySmall, color = TuxColors.TextHigh)
                                    } else {
                                        tale.chapters.forEach { ch ->
                                            Surface(
                                                color = TuxColors.SurfaceInput.copy(alpha = 0.55f),
                                                shape = RoundedCornerShape(8.dp),
                                                modifier = Modifier.fillMaxWidth()
                                            ) {
                                                Column(Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                                        Text(
                                                            "${ch.title.ifBlank { "Chapter ${ch.chapterNumber}" }} (v${ch.version}) • ${estimateReadTimeMinutes(ch.content)} min read",
                                                            style = MaterialTheme.typography.labelMedium,
                                                            color = TuxColors.AccentGold,
                                                            modifier = Modifier.weight(1f)
                                                        )
                                                        if (isCreator || canRatifyCanon || tale.isMine) {
                                                            IconButton(
                                                                onClick = {
                                                                    chTitleDraft = ch.title
                                                                    chContentDraft = ch.content
                                                                    showEditChapter = tale to ch
                                                                },
                                                                modifier = Modifier.size(28.dp)
                                                            ) {
                                                                Icon(Icons.Default.Edit, "Edit chapter", tint = TuxColors.TextSecondary, modifier = Modifier.size(16.dp))
                                                            }
                                                        }
                                                    }
                                                    Text(ch.content, style = MaterialTheme.typography.bodySmall, color = TuxColors.TextHigh)
                                                }
                                            }
                                        }
                                    }

                                    Row(horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.CenterVertically) {
                                        TextButton(
                                            onClick = { scope.launch { onNotify(repo.likeTale(world.id, tale.taleId)) } },
                                            contentPadding = PaddingValues(horizontal = 8.dp, vertical = 4.dp)
                                        ) {
                                            Icon(Icons.Default.Favorite, contentDescription = "Like", tint = TuxColors.AccentCrimson, modifier = Modifier.size(15.dp))
                                            Spacer(Modifier.width(4.dp))
                                            Text("${tale.likesCount}", color = TuxColors.TextHigh, fontSize = 12.sp)
                                        }
                                        TextButton(
                                            onClick = {
                                                commentTarget = Triple("TALE", tale.taleId, tale.title)
                                                scope.launch {
                                                    commentsList = runCatching { ApiClient.service.getTaleComments(world.id, tale.taleId).comments }.getOrDefault(emptyList())
                                                }
                                            },
                                            contentPadding = PaddingValues(horizontal = 8.dp, vertical = 4.dp)
                                        ) {
                                            Icon(Icons.Default.ChatBubbleOutline, contentDescription = "Comments", tint = TuxColors.AccentCyan, modifier = Modifier.size(15.dp))
                                            Spacer(Modifier.width(4.dp))
                                            Text("${tale.commentsCount}", color = TuxColors.TextHigh, fontSize = 12.sp)
                                        }
                                        TextButton(
                                            onClick = {
                                                chTitleDraft = "Chapter ${tale.chapters.size + 1}"
                                                chContentDraft = ""
                                                showAddChapterForTale = tale
                                            },
                                            contentPadding = PaddingValues(horizontal = 6.dp, vertical = 4.dp)
                                        ) { Text("+ Ch", fontSize = 11.sp, color = TuxColors.AccentGold) }
                                        TextButton(
                                            onClick = {
                                                showVersionsForTale = tale
                                                versionsLoading = true
                                                scope.launch {
                                                    val res = runCatching { ApiClient.service.getTaleVersions(world.id, tale.taleId) }.getOrNull()
                                                    @Suppress("UNCHECKED_CAST")
                                                    versionsList = (res?.get("versions") as? List<Map<String, Any>>) ?: emptyList()
                                                    versionsLoading = false
                                                }
                                            },
                                            contentPadding = PaddingValues(horizontal = 6.dp, vertical = 4.dp)
                                        ) { Text("Versions", fontSize = 11.sp, color = TuxColors.TextSecondary) }
                                        if (canRatifyCanon) {
                                            val nextStatus = if (tale.canonStatus == "CANON") "CONTRIBUTION" else "CANON"
                                            TextButton(
                                                onClick = { scope.launch { onNotify(repo.ratifyTaleCanon(world.id, tale.taleId, nextStatus)) } },
                                                contentPadding = PaddingValues(horizontal = 6.dp, vertical = 4.dp)
                                            ) {
                                                Text(
                                                    if (tale.canonStatus == "CANON") "Un-canon" else "Ratify",
                                                    fontSize = 11.sp,
                                                    color = TuxColors.AccentGold
                                                )
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }

                    // 1. MEDIA LIBRARY (filters, doc preview, download, comments)
                    1 -> {
                        val filteredMedia = repo.activeWorldMedia.filter {
                            mediaCategoryFilter == "ALL" ||
                                it.category.equals(mediaCategoryFilter, ignoreCase = true) ||
                                it.mediaType.equals(mediaCategoryFilter, ignoreCase = true)
                        }
                        LazyColumn(
                            contentPadding = PaddingValues(TuxSpacing.lg),
                            verticalArrangement = Arrangement.spacedBy(TuxSpacing.md)
                        ) {
                            item {
                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                    Text("Media Library (${filteredMedia.size})", style = MaterialTheme.typography.titleSmall, color = TuxColors.TextSecondary)
                                    TextButton(onClick = { showUploadMedia = true }) {
                                        Icon(Icons.Default.Upload, contentDescription = null, modifier = Modifier.size(16.dp), tint = TuxColors.AccentCyan)
                                        Spacer(Modifier.width(4.dp))
                                        Text("Share Media", color = TuxColors.AccentCyan)
                                    }
                                }
                                LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                    items(MEDIA_CATEGORIES) { cat ->
                                        FilterChip(
                                            selected = mediaCategoryFilter == cat,
                                            onClick = { mediaCategoryFilter = cat },
                                            label = { Text(cat, fontSize = 10.sp) }
                                        )
                                    }
                                }
                            }
                            if (filteredMedia.isEmpty()) {
                                item { Text("No media matches this filter yet.", color = TuxColors.TextTertiary) }
                            }
                            items(filteredMedia) { m ->
                                TuxCard(modifier = Modifier.fillMaxWidth()) {
                                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                            Text(m.title, fontWeight = FontWeight.Bold, color = TuxColors.TextPrimary, modifier = Modifier.weight(1f))
                                            TuxBadge(text = m.category.ifBlank { m.mediaType }, textColor = TuxColors.AccentCyan, containerColor = TuxColors.AccentCyanDim)
                                        }
                                        if (m.mediaType == "VIDEO" && m.fileUrl.isNotBlank()) {
                                            ExoVideoPlayer(
                                                url = m.fileUrl,
                                                title = m.title,
                                                modifier = Modifier.fillMaxWidth().height(200.dp)
                                            )
                                        } else if (m.mediaType == "IMAGE" && m.fileUrl.isNotBlank()) {
                                            AsyncImage(
                                                model = ApiClient.resolveMediaUrl(m.fileUrl),
                                                contentDescription = m.title,
                                                contentScale = ContentScale.Crop,
                                                modifier = Modifier.fillMaxWidth().height(190.dp).clip(RoundedCornerShape(TuxRadius.sm))
                                            )
                                        } else if (m.fileUrl.isNotBlank()) {
                                            Surface(
                                                color = TuxColors.SurfaceInput,
                                                shape = RoundedCornerShape(8.dp),
                                                modifier = Modifier.fillMaxWidth()
                                            ) {
                                                Row(Modifier.padding(12.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                                    Icon(Icons.Default.Description, null, tint = TuxColors.AccentGold)
                                                    Text("Lore Document • ${m.title}", color = TuxColors.TextPrimary, modifier = Modifier.weight(1f))
                                                }
                                            }
                                        }
                                        if (m.description.isNotBlank()) {
                                            Text(m.description, style = MaterialTheme.typography.bodySmall, color = TuxColors.TextSecondary)
                                        }
                                        Row(horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.CenterVertically) {
                                            TextButton(
                                                onClick = { scope.launch { onNotify(repo.likeMedia(world.id, m.mediaId)) } },
                                                contentPadding = PaddingValues(horizontal = 8.dp, vertical = 4.dp)
                                            ) {
                                                Icon(Icons.Default.Favorite, null, tint = TuxColors.AccentCrimson, modifier = Modifier.size(15.dp))
                                                Spacer(Modifier.width(4.dp))
                                                Text("${m.likesCount}", color = TuxColors.TextHigh, fontSize = 12.sp)
                                            }
                                            TextButton(
                                                onClick = {
                                                    commentTarget = Triple("MEDIA", m.mediaId, m.title)
                                                    scope.launch {
                                                        commentsList = runCatching { ApiClient.service.getMediaComments(world.id, m.mediaId).comments }.getOrDefault(emptyList())
                                                    }
                                                },
                                                contentPadding = PaddingValues(horizontal = 8.dp, vertical = 4.dp)
                                            ) {
                                                Icon(Icons.Default.ChatBubbleOutline, null, tint = TuxColors.AccentCyan, modifier = Modifier.size(15.dp))
                                                Spacer(Modifier.width(4.dp))
                                                Text("${m.commentsCount}", color = TuxColors.TextHigh, fontSize = 12.sp)
                                            }
                                            if (m.allowDownload && m.fileUrl.isNotBlank()) {
                                                TextButton(
                                                    onClick = {
                                                        runCatching {
                                                            context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(ApiClient.resolveMediaUrl(m.fileUrl))))
                                                        }.onFailure { onNotify("Cannot open download link.") }
                                                    },
                                                    contentPadding = PaddingValues(horizontal = 8.dp, vertical = 4.dp)
                                                ) {
                                                    Icon(Icons.Default.Download, null, tint = TuxColors.AccentGold, modifier = Modifier.size(15.dp))
                                                    Spacer(Modifier.width(4.dp))
                                                    Text("Save", fontSize = 12.sp, color = TuxColors.AccentGold)
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }

                    // 2. CONVO (channel selector + Story Idea review)
                    2 -> {
                        val channels = repo.activeConvoChannels
                        val effectiveChannelId = selectedChannelId.ifBlank { channels.firstOrNull()?.channelId.orEmpty() }
                        val visibleMessages = if (effectiveChannelId.isBlank()) {
                            repo.activeConvo
                        } else {
                            repo.activeConvo.filter { it.channelId.isBlank() || it.channelId == effectiveChannelId }
                        }

                        Column(Modifier.fillMaxSize().imePadding()) {
                            if (channels.isNotEmpty()) {
                                LazyRow(
                                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                                    contentPadding = PaddingValues(horizontal = TuxSpacing.lg, vertical = 6.dp)
                                ) {
                                    items(channels) { ch ->
                                        FilterChip(
                                            selected = effectiveChannelId == ch.channelId,
                                            onClick = { selectedChannelId = ch.channelId },
                                            label = { Text("#${ch.name}", fontSize = 11.sp) }
                                        )
                                    }
                                }
                            }
                            LazyColumn(
                                modifier = Modifier.weight(1f).fillMaxWidth(),
                                contentPadding = PaddingValues(TuxSpacing.lg),
                                verticalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                if (visibleMessages.isEmpty()) {
                                    item { Text("No messages in this channel yet.", color = TuxColors.TextTertiary) }
                                }
                                items(visibleMessages) { c ->
                                    TuxCard(modifier = Modifier.fillMaxWidth()) {
                                        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                                Text("${c.senderName} (${c.roleBadge})", fontWeight = FontWeight.Bold, color = TuxColors.AccentGold, fontSize = 12.sp)
                                                if (c.isIdea) {
                                                    TuxBadge(
                                                        text = c.ideaStatus ?: "PROPOSED",
                                                        textColor = TuxColors.AccentCyan,
                                                        containerColor = TuxColors.AccentCyanDim
                                                    )
                                                }
                                            }
                                            Text(c.body, style = MaterialTheme.typography.bodySmall, color = TuxColors.TextHigh)
                                            if (c.isIdea && (isCreator || canRatifyCanon || isWorldMod)) {
                                                Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                                                    TextButton(
                                                        onClick = { scope.launch { onNotify(repo.reviewConvoIdea(world.id, c.id, "CONVERTED_TO_TALE", c.body.take(40))) } },
                                                        contentPadding = PaddingValues(horizontal = 6.dp, vertical = 2.dp)
                                                    ) { Text("→ Tale", fontSize = 10.sp, color = TuxColors.AccentGold) }
                                                    TextButton(
                                                        onClick = { scope.launch { onNotify(repo.reviewConvoIdea(world.id, c.id, "APPROVED")) } },
                                                        contentPadding = PaddingValues(horizontal = 6.dp, vertical = 2.dp)
                                                    ) { Text("Approve", fontSize = 10.sp, color = TuxColors.SuccessEmerald) }
                                                    TextButton(
                                                        onClick = { scope.launch { onNotify(repo.reviewConvoIdea(world.id, c.id, "REVISION_REQUESTED")) } },
                                                        contentPadding = PaddingValues(horizontal = 6.dp, vertical = 2.dp)
                                                    ) { Text("Revise", fontSize = 10.sp, color = TuxColors.WarningOrange) }
                                                    TextButton(
                                                        onClick = { scope.launch { onNotify(repo.reviewConvoIdea(world.id, c.id, "REJECTED")) } },
                                                        contentPadding = PaddingValues(horizontal = 6.dp, vertical = 2.dp)
                                                    ) { Text("Reject", fontSize = 10.sp, color = TuxColors.WarningCoral) }
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                            Row(
                                Modifier.fillMaxWidth().padding(horizontal = TuxSpacing.lg, vertical = 6.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                FilterChip(
                                    selected = convoIsIdea,
                                    onClick = { convoIsIdea = !convoIsIdea },
                                    label = { Text("Idea", fontSize = 11.sp) }
                                )
                                OutlinedTextField(
                                    value = convoMsg,
                                    onValueChange = { convoMsg = it },
                                    placeholder = { Text("Message channel…") },
                                    shape = RoundedCornerShape(TuxRadius.pill),
                                    colors = tuxTextFieldColors(),
                                    singleLine = true,
                                    modifier = Modifier.weight(1f)
                                )
                                IconButton(
                                    onClick = {
                                        if (convoMsg.isBlank()) return@IconButton
                                        scope.launch {
                                            onNotify(repo.sendConvoMessage(world.id, convoMsg.trim(), convoIsIdea, effectiveChannelId.takeIf { it.isNotBlank() }))
                                            convoMsg = ""
                                            convoIsIdea = false
                                        }
                                    },
                                    modifier = Modifier.size(42.dp).background(TuxColors.AccentGold, RoundedCornerShape(999.dp))
                                ) {
                                    Icon(Icons.AutoMirrored.Filled.Send, "Send", tint = Color.Black)
                                }
                            }
                        }
                    }

                    // 3. AVATARS (my_entry_request status, bio, history, gated Approve/Reject)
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

                        detail?.myEntryRequest?.let { req ->
                            item {
                                TuxCard(modifier = Modifier.fillMaxWidth(), borderColor = TuxColors.AccentCyan.copy(alpha = 0.5f)) {
                                    Text(
                                        "Your entry request for \"${req.avatarName}\" is ${req.status}.",
                                        color = TuxColors.AccentCyan,
                                        style = MaterialTheme.typography.bodySmall
                                    )
                                }
                            }
                        }

                        items(detail?.members ?: emptyList()) { m ->
                            val identityLabel = if (m.isIdentityRevealed && m.revealedGod != null) "Revealed: ${m.revealedGod.godname}" else "Anonymous God"
                            TuxCard(modifier = Modifier.fillMaxWidth()) {
                                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                        Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.weight(1f)) {
                                            CosmicAvatar(name = m.avatarName, size = 38.dp)
                                            Spacer(Modifier.width(10.dp))
                                            Column {
                                                Text(m.avatarName, fontWeight = FontWeight.Bold, color = TuxColors.TextPrimary)
                                                Text("${m.roleName} • $identityLabel", style = MaterialTheme.typography.labelSmall, color = TuxColors.TextSecondary)
                                            }
                                        }
                                        Row {
                                            TextButton(onClick = {
                                                avatarHistoryTarget = m.avatarId to m.avatarName
                                                scope.launch {
                                                    val res = runCatching { ApiClient.service.getAvatarHistory(m.avatarId) }.getOrNull()
                                                    @Suppress("UNCHECKED_CAST")
                                                    avatarHistoryItems = (res?.get("history") as? List<Map<String, Any>>) ?: emptyList()
                                                }
                                            }) { Text("History", fontSize = 11.sp, color = TuxColors.TextSecondary) }
                                            if (m.isMine && !m.isIdentityRevealed) {
                                                TextButton(onClick = { confirmRevealAvatarId = m.avatarId }) {
                                                    Text("Reveal", fontSize = 11.sp, color = TuxColors.AccentCyan)
                                                }
                                            }
                                        }
                                    }
                                    if (m.bio.isNotBlank()) {
                                        Text(m.bio, style = MaterialTheme.typography.bodySmall, color = TuxColors.TextTertiary)
                                    }
                                }
                            }
                        }

                        val pending = detail?.pendingRequests ?: emptyList()
                        if (canReviewEntry && pending.isNotEmpty()) {
                            item {
                                Text("Pending Entry Requests (${pending.size})", style = MaterialTheme.typography.titleSmall, color = TuxColors.AccentGold)
                            }
                            items(pending) { req ->
                                TuxCard(modifier = Modifier.fillMaxWidth(), borderColor = TuxColors.AccentGold.copy(alpha = 0.35f)) {
                                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                        Text(req.avatarName, fontWeight = FontWeight.Bold, color = TuxColors.TextPrimary)
                                        Text("${req.conceptName} • ${req.message}", style = MaterialTheme.typography.labelSmall, color = TuxColors.AccentCyan)
                                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                            Button(
                                                onClick = { scope.launch { onNotify(repo.approveEntry(world.id, req)) } },
                                                shape = RoundedCornerShape(TuxRadius.pill),
                                                colors = ButtonDefaults.buttonColors(containerColor = TuxColors.SuccessEmerald, contentColor = TuxColors.CanvasBlack),
                                                contentPadding = PaddingValues(horizontal = 14.dp, vertical = 6.dp)
                                            ) { Text("Approve", fontSize = 12.sp) }
                                            OutlinedButton(
                                                onClick = { scope.launch { onNotify(repo.rejectEntry(world.id, req)) } },
                                                shape = RoundedCornerShape(TuxRadius.pill),
                                                contentPadding = PaddingValues(horizontal = 14.dp, vertical = 6.dp)
                                            ) { Text("Reject", color = TuxColors.WarningCoral, fontSize = 12.sp) }
                                        }
                                    }
                                }
                            }
                        }
                    }

                    // 4. RULES & ROLES (Rules CRUD, custom Roles, Change Role dropdown)
                    4 -> LazyColumn(
                        contentPadding = PaddingValues(TuxSpacing.lg),
                        verticalArrangement = Arrangement.spacedBy(TuxSpacing.md)
                    ) {
                        item {
                            Text("World Scenario & Rules", style = MaterialTheme.typography.titleMedium, color = TuxColors.AccentGold)
                        }
                        item {
                            TuxCard(modifier = Modifier.fillMaxWidth()) {
                                Text(
                                    if (world.mainScenario.isNotBlank()) world.mainScenario else "No main scenario established yet.",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = TuxColors.TextSecondary
                                )
                            }
                        }
                        items(detail?.rules ?: emptyList()) { r ->
                            TuxCard(modifier = Modifier.fillMaxWidth()) {
                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                    Column(Modifier.weight(1f)) {
                                        Text(r.title, fontWeight = FontWeight.Bold, color = TuxColors.TextPrimary)
                                        if (r.description.isNotBlank()) Text(r.description, style = MaterialTheme.typography.bodySmall, color = TuxColors.TextSecondary)
                                    }
                                    if (canEditRules) {
                                        IconButton(onClick = { scope.launch { onNotify(repo.deleteWorldRule(world.id, r.ruleId)) } }) {
                                            Icon(Icons.Default.Delete, "Delete rule", tint = TuxColors.WarningCoral, modifier = Modifier.size(18.dp))
                                        }
                                    }
                                }
                            }
                        }
                        if (canEditRules) {
                            item {
                                TuxCard(modifier = Modifier.fillMaxWidth()) {
                                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                        Text("Add Rule", style = MaterialTheme.typography.labelMedium, color = TuxColors.AccentGold)
                                        OutlinedTextField(value = ruleTitle, onValueChange = { ruleTitle = it }, label = { Text("Rule Title") }, singleLine = true, colors = tuxTextFieldColors(), modifier = Modifier.fillMaxWidth())
                                        OutlinedTextField(value = ruleDesc, onValueChange = { ruleDesc = it }, label = { Text("Description") }, colors = tuxTextFieldColors(), modifier = Modifier.fillMaxWidth())
                                        Button(
                                            onClick = {
                                                if (ruleTitle.isBlank() || ruleDesc.isBlank()) {
                                                    onNotify("Rule title and description are required.")
                                                    return@Button
                                                }
                                                scope.launch {
                                                    onNotify(repo.addWorldRule(world.id, ruleTitle.trim(), ruleDesc.trim()))
                                                    ruleTitle = ""
                                                    ruleDesc = ""
                                                }
                                            },
                                            shape = RoundedCornerShape(TuxRadius.pill),
                                            colors = ButtonDefaults.buttonColors(containerColor = TuxColors.AccentGold, contentColor = Color.Black)
                                        ) { Text("Save Rule", fontSize = 12.sp) }
                                    }
                                }
                            }
                        }

                        item {
                            Spacer(Modifier.height(4.dp))
                            Text("Roles (${detail?.roles?.size ?: 0})", style = MaterialTheme.typography.titleMedium, color = TuxColors.AccentCyan)
                        }
                        items(detail?.roles ?: emptyList()) { role ->
                            TuxCard(modifier = Modifier.fillMaxWidth()) {
                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                    Column(Modifier.weight(1f)) {
                                        Text("${role.name} (Rank ${role.rankOrder})", fontWeight = FontWeight.Bold, color = TuxColors.TextPrimary)
                                        val perms = buildList {
                                            if (role.canReviewEntry) add("Review Entry")
                                            if (role.canPublishCanon) add("Ratify Canon")
                                            if (role.canEditRules) add("Edit Rules")
                                            if (role.canPromoteRoles) add("Promote")
                                        }.joinToString(" • ").ifBlank { "Member" }
                                        Text(perms, style = MaterialTheme.typography.labelSmall, color = TuxColors.TextTertiary)
                                    }
                                }
                            }
                        }
                        if (isCreator) {
                            item {
                                TuxCard(modifier = Modifier.fillMaxWidth()) {
                                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                        Text("Create Custom Role", style = MaterialTheme.typography.labelMedium, color = TuxColors.AccentCyan)
                                        OutlinedTextField(value = roleNameDraft, onValueChange = { roleNameDraft = it }, label = { Text("Role Name") }, singleLine = true, colors = tuxTextFieldColors(), modifier = Modifier.fillMaxWidth())
                                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                            FilterChip(selected = roleCanReview, onClick = { roleCanReview = !roleCanReview }, label = { Text("Review Entry", fontSize = 11.sp) })
                                            FilterChip(selected = roleCanCanon, onClick = { roleCanCanon = !roleCanCanon }, label = { Text("Ratify Canon", fontSize = 11.sp) })
                                        }
                                        Button(
                                            onClick = {
                                                if (roleNameDraft.isBlank()) return@Button
                                                scope.launch {
                                                    val rank = (detail?.roles?.maxOfOrNull { it.rankOrder } ?: 1) + 1
                                                    onNotify(repo.createWorldRole(world.id, roleNameDraft.trim(), rank, roleCanReview, roleCanCanon))
                                                    roleNameDraft = ""
                                                    roleCanReview = false
                                                    roleCanCanon = false
                                                }
                                            },
                                            shape = RoundedCornerShape(TuxRadius.pill),
                                            colors = ButtonDefaults.buttonColors(containerColor = TuxColors.AccentCyan, contentColor = Color.Black)
                                        ) { Text("Create Role", fontSize = 12.sp) }
                                    }
                                }
                            }
                        }

                        item {
                            Spacer(Modifier.height(4.dp))
                            Text("Members & Hierarchy", style = MaterialTheme.typography.titleMedium, color = TuxColors.AccentGold)
                        }
                        items(detail?.members ?: emptyList()) { m ->
                            var roleMenuExpanded by remember { mutableStateOf(false) }
                            TuxCard(modifier = Modifier.fillMaxWidth()) {
                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                    Column(Modifier.weight(1f)) {
                                        Text(m.avatarName, fontWeight = FontWeight.Bold, color = TuxColors.TextPrimary)
                                        Text("Role: ${m.roleName} • ${if (m.isIdentityRevealed) "Revealed" else "Anonymous"}", style = MaterialTheme.typography.labelSmall, color = TuxColors.TextTertiary)
                                    }
                                    if (canPromoteRoles && (detail?.roles?.isNotEmpty() == true)) {
                                        Box {
                                            TextButton(onClick = { roleMenuExpanded = true }) {
                                                Text("Change Role", fontSize = 11.sp, color = TuxColors.AccentCyan)
                                            }
                                            DropdownMenu(
                                                expanded = roleMenuExpanded,
                                                onDismissRequest = { roleMenuExpanded = false },
                                                containerColor = TuxColors.SurfaceVariant
                                            ) {
                                                detail.roles.forEach { role ->
                                                    DropdownMenuItem(
                                                        text = { Text(role.name) },
                                                        onClick = {
                                                            roleMenuExpanded = false
                                                            scope.launch { onNotify(repo.promoteWorldMember(world.id, m.avatarId, role.roleId)) }
                                                        }
                                                    )
                                                }
                                            }
                                        }
                                    } else {
                                        TuxBadge(text = m.roleName, textColor = TuxColors.AccentCyan, containerColor = TuxColors.AccentCyanDim)
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    // Create World Sheet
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
                Modifier.verticalScroll(rememberScrollState()).navigationBarsPadding().imePadding().padding(TuxSpacing.lg),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Text("World creation checks OD-01/OD-02 DP & Angel policy gates on the server.", style = MaterialTheme.typography.labelSmall, color = TuxColors.TextTertiary)
                OutlinedTextField(value = nwName, onValueChange = { nwName = it }, label = { Text("World Name") }, colors = tuxTextFieldColors(), modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = nwTagline, onValueChange = { nwTagline = it }, label = { Text("Tagline") }, colors = tuxTextFieldColors(), modifier = Modifier.fillMaxWidth())
                Text("Template", style = MaterialTheme.typography.labelSmall, color = TuxColors.TextSecondary)
                LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    items(WORLD_TEMPLATES) { t ->
                        FilterChip(selected = nwTemplate == t, onClick = { nwTemplate = t }, label = { Text(t, fontSize = 10.sp) })
                    }
                }
                Text("Category", style = MaterialTheme.typography.labelSmall, color = TuxColors.TextSecondary)
                LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    items(WORLD_CATEGORIES.filter { it != "ALL" }) { c ->
                        FilterChip(selected = nwCategory == c, onClick = { nwCategory = c }, label = { Text(c, fontSize = 10.sp) })
                    }
                }
                if (repo.allConcepts.isNotEmpty()) {
                    val activeConcept = repo.allConcepts.firstOrNull { it.id == nwConceptId } ?: repo.allConcepts.first()
                    ExposedDropdownMenuBox(expanded = nwConceptExpanded, onExpandedChange = { nwConceptExpanded = !nwConceptExpanded }) {
                        OutlinedTextField(
                            value = activeConcept.name,
                            onValueChange = {},
                            readOnly = true,
                            label = { Text("Primary Concept") },
                            trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = nwConceptExpanded) },
                            colors = tuxTextFieldColors(),
                            modifier = Modifier.menuAnchor(MenuAnchorType.PrimaryNotEditable).fillMaxWidth()
                        )
                        ExposedDropdownMenu(expanded = nwConceptExpanded, onDismissRequest = { nwConceptExpanded = false }) {
                            repo.allConcepts.forEach { c ->
                                DropdownMenuItem(text = { Text(c.name) }, onClick = { nwConceptId = c.id; nwConceptExpanded = false })
                            }
                        }
                    }
                }
                TuxSegmentedPillRow(
                    options = listOf("PUBLIC" to "Public", "PRIVATE" to "Private"),
                    selectedKey = nwVisibility,
                    onSelect = { nwVisibility = it }
                )
                OutlinedTextField(value = nwScenario, onValueChange = { nwScenario = it }, label = { Text("Main Scenario") }, minLines = 2, colors = tuxTextFieldColors(), modifier = Modifier.fillMaxWidth())
                Button(
                    onClick = {
                        if (nwName.isBlank()) return@Button
                        val cId = nwConceptId.ifBlank { repo.allConcepts.firstOrNull()?.id.orEmpty() }
                        scope.launch {
                            onNotify(repo.createWorld(nwName.trim(), nwTagline.trim(), nwScenario.trim(), cId, nwTemplate, nwCategory, nwVisibility))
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

    // Manage World Sheet (+ Channel)
    if (showManageWorld && world != null) {
        ModalBottomSheet(
            onDismissRequest = { showManageWorld = false },
            containerColor = TuxColors.ElevatedCard,
            scrimColor = TuxColors.SheetBackdrop,
            shape = RoundedCornerShape(topStart = TuxRadius.lg, topEnd = TuxRadius.lg),
            dragHandle = null
        ) {
            TuxSheetHeader(title = "Manage ${world.name}", onClose = { showManageWorld = false })
            Column(
                Modifier.verticalScroll(rememberScrollState()).navigationBarsPadding().imePadding().padding(TuxSpacing.lg),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                OutlinedTextField(value = mwTagline, onValueChange = { mwTagline = it }, label = { Text("Tagline") }, colors = tuxTextFieldColors(), modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = mwCover, onValueChange = { mwCover = it }, label = { Text("Cover Image URL") }, colors = tuxTextFieldColors(), modifier = Modifier.fillMaxWidth())
                Text("Category", style = MaterialTheme.typography.labelSmall, color = TuxColors.TextSecondary)
                LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    items(WORLD_CATEGORIES.filter { it != "ALL" }) { c ->
                        FilterChip(selected = mwCategory == c, onClick = { mwCategory = c }, label = { Text(c, fontSize = 10.sp) })
                    }
                }
                OutlinedTextField(value = mwScenario, onValueChange = { mwScenario = it }, label = { Text("Main Scenario") }, minLines = 3, colors = tuxTextFieldColors(), modifier = Modifier.fillMaxWidth())
                TuxSegmentedPillRow(
                    options = listOf("PUBLIC" to "Public", "PRIVATE" to "Private"),
                    selectedKey = mwVisibility,
                    onSelect = { mwVisibility = it }
                )
                Button(
                    onClick = {
                        scope.launch {
                            onNotify(repo.updateWorldSettings(world.id, mwTagline.trim(), mwScenario.trim(), mwCover.trim(), mwCategory, mwVisibility))
                            showManageWorld = false
                        }
                    },
                    shape = RoundedCornerShape(TuxRadius.pill),
                    colors = ButtonDefaults.buttonColors(containerColor = TuxColors.AccentGold, contentColor = Color.Black),
                    modifier = Modifier.fillMaxWidth()
                ) { Text("Save World Settings", fontWeight = FontWeight.Bold) }
                HorizontalDivider(color = TuxColors.FillSubtle)
                Text("Add Convo Channel", style = MaterialTheme.typography.titleSmall, color = TuxColors.AccentCyan)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    OutlinedTextField(value = newChannelName, onValueChange = { newChannelName = it }, label = { Text("Channel name") }, singleLine = true, colors = tuxTextFieldColors(), modifier = Modifier.weight(1f))
                    Button(
                        onClick = {
                            if (newChannelName.isBlank()) return@Button
                            scope.launch {
                                onNotify(repo.createConvoChannel(world.id, newChannelName.trim()))
                                newChannelName = ""
                            }
                        },
                        shape = RoundedCornerShape(TuxRadius.pill)
                    ) { Text("+ Add") }
                }
                Spacer(Modifier.height(TuxSpacing.md))
            }
        }
    }

    // Publish Tale Sheet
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
                Modifier.verticalScroll(rememberScrollState()).navigationBarsPadding().imePadding().padding(TuxSpacing.lg),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                OutlinedTextField(value = taleTitle, onValueChange = { taleTitle = it }, label = { Text("Tale Title") }, colors = tuxTextFieldColors(), modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = taleChapterTitle, onValueChange = { taleChapterTitle = it }, label = { Text("Chapter Heading") }, colors = tuxTextFieldColors(), modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = taleContent, onValueChange = { taleContent = it }, label = { Text("Chapter Content") }, minLines = 4, colors = tuxTextFieldColors(), modifier = Modifier.fillMaxWidth())
                Button(
                    onClick = {
                        if (taleTitle.isNotBlank() && taleContent.isNotBlank()) {
                            scope.launch {
                                onNotify(repo.publishTale(world.id, taleTitle.trim(), taleContent.trim(), taleChapterTitle.trim()))
                                taleTitle = ""
                                taleChapterTitle = "Chapter 1"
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

    // Add / Edit Chapter Dialog
    if ((showAddChapterForTale != null || showEditChapter != null) && world != null) {
        val editing = showEditChapter
        val targetTale = editing?.first ?: showAddChapterForTale!!
        AlertDialog(
            onDismissRequest = { showAddChapterForTale = null; showEditChapter = null },
            containerColor = TuxColors.ElevatedCard,
            title = { Text(if (editing != null) "Edit Chapter" else "Add Chapter to ${targetTale.title}") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = chTitleDraft, onValueChange = { chTitleDraft = it }, label = { Text("Chapter Title") }, colors = tuxTextFieldColors(), modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(value = chContentDraft, onValueChange = { chContentDraft = it }, label = { Text("Content") }, minLines = 4, colors = tuxTextFieldColors(), modifier = Modifier.fillMaxWidth())
                }
            },
            confirmButton = {
                Button(onClick = {
                    if (chContentDraft.isBlank()) return@Button
                    scope.launch {
                        val msg = if (editing != null) {
                            repo.editTaleChapter(world.id, editing.first.taleId, editing.second.chapterId, chTitleDraft.trim(), chContentDraft.trim())
                        } else {
                            repo.addTaleChapter(world.id, targetTale.taleId, chTitleDraft.trim(), chContentDraft.trim())
                        }
                        onNotify(msg)
                        showAddChapterForTale = null
                        showEditChapter = null
                    }
                }) { Text("Save") }
            },
            dismissButton = {
                TextButton(onClick = { showAddChapterForTale = null; showEditChapter = null }) { Text("Cancel") }
            }
        )
    }

    // Version History Dialog
    showVersionsForTale?.let { t ->
        AlertDialog(
            onDismissRequest = { showVersionsForTale = null },
            containerColor = TuxColors.ElevatedCard,
            title = { Text("Versions: ${t.title}") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.verticalScroll(rememberScrollState()).heightIn(max = 260.dp)) {
                    if (versionsLoading) {
                        CircularProgressIndicator(modifier = Modifier.size(20.dp), color = TuxColors.AccentGold)
                    } else if (versionsList.isEmpty()) {
                        Text("No prior versions recorded yet.", color = TuxColors.TextTertiary)
                    } else {
                        versionsList.forEach { v ->
                            Text("v${v["version_number"] ?: "?"} • ${v["title"] ?: ""}", fontWeight = FontWeight.SemiBold, color = TuxColors.AccentGold, fontSize = 12.sp)
                            Text(v["content"]?.toString()?.take(180).orEmpty(), color = TuxColors.TextSecondary, fontSize = 11.sp)
                            HorizontalDivider(color = TuxColors.FillSubtle)
                        }
                    }
                }
            },
            confirmButton = { TextButton(onClick = { showVersionsForTale = null }) { Text("Close") } }
        )
    }

    // Share Media Sheet (with category picker)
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
                Modifier.verticalScroll(rememberScrollState()).navigationBarsPadding().imePadding().padding(TuxSpacing.lg),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                TuxSegmentedPillRow(
                    options = listOf("VIDEO" to "Video", "IMAGE" to "Image", "DOCUMENT" to "Doc"),
                    selectedKey = mediaType,
                    onSelect = { mediaType = it }
                )
                LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    items(MEDIA_UPLOAD_CATEGORIES) { cat ->
                        FilterChip(selected = mediaCategory == cat, onClick = { mediaCategory = cat }, label = { Text(cat, fontSize = 10.sp) })
                    }
                }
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
                    when (mediaType) {
                        "VIDEO" -> ExoVideoPlayer(url = mediaUrl, title = mediaTitle.ifBlank { "Uploaded video" }, preserveAspectRatio = true, modifier = Modifier.fillMaxWidth().heightIn(min = 180.dp, max = 300.dp))
                        "IMAGE" -> {
                            AsyncImage(
                                model = ApiClient.resolveMediaUrl(mediaUrl),
                                contentDescription = mediaTitle,
                                contentScale = ContentScale.Fit,
                                onError = { mediaPreviewError = true },
                                onSuccess = { mediaPreviewError = false },
                                modifier = Modifier.fillMaxWidth().heightIn(min = 160.dp, max = 300.dp).clip(RoundedCornerShape(TuxRadius.sm))
                            )
                            if (mediaPreviewError) Text("Preview failed to load.", style = MaterialTheme.typography.bodySmall, color = TuxColors.WarningCoral)
                        }
                        else -> Text("Document uploaded and ready to publish.", style = MaterialTheme.typography.bodySmall, color = TuxColors.TextSecondary)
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
                            onNotify(repo.publishWorldMedia(world.id, mediaTitle.trim(), mediaType, mediaUrl.trim(), mediaDesc.trim(), mediaCategory))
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

    // Request Entry Sheet (with Entry Request Message)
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
                Modifier.verticalScroll(rememberScrollState()).navigationBarsPadding().imePadding().padding(TuxSpacing.lg),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Text("Avatars remain anonymous until you explicitly reveal them.", style = MaterialTheme.typography.bodySmall, color = TuxColors.TextSecondary)
                OutlinedTextField(value = avatarName, onValueChange = { avatarName = it }, label = { Text("Avatar Name") }, colors = tuxTextFieldColors(), modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = avatarBio, onValueChange = { avatarBio = it }, label = { Text("Backstory") }, minLines = 2, colors = tuxTextFieldColors(), modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = avatarEntryMsg, onValueChange = { avatarEntryMsg = it }, label = { Text("Entry Request Message") }, minLines = 2, colors = tuxTextFieldColors(), modifier = Modifier.fillMaxWidth())
                Button(
                    onClick = {
                        if (avatarName.isNotBlank()) {
                            scope.launch {
                                onNotify(repo.submitAvatarEntry(world.id, avatarName.trim(), avatarBio.trim(), avatarEntryMsg.trim().ifBlank { "Requesting entry." }))
                                avatarName = ""
                                avatarBio = ""
                                avatarEntryMsg = ""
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

    // Comments Bottom Sheet (shared by Tales & Media)
    if (commentTarget != null && world != null) {
        val (type, id, title) = commentTarget!!
        ModalBottomSheet(
            onDismissRequest = { commentTarget = null; commentDraft = "" },
            containerColor = TuxColors.ElevatedCard,
            scrimColor = TuxColors.SheetBackdrop
        ) {
            Column(Modifier.fillMaxWidth().imePadding().padding(TuxSpacing.lg), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("Comments • $title", style = MaterialTheme.typography.titleMedium, color = TuxColors.AccentGold)
                LazyColumn(modifier = Modifier.heightIn(max = 260.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    if (commentsList.isEmpty()) item { Text("No comments yet.", color = TuxColors.TextTertiary) }
                    items(commentsList) { cm ->
                        Surface(color = TuxColors.SurfaceInput, shape = RoundedCornerShape(8.dp), modifier = Modifier.fillMaxWidth()) {
                            Column(Modifier.padding(10.dp)) {
                                Text(cm.authorLabel, fontWeight = FontWeight.Bold, color = TuxColors.AccentCyan, fontSize = 12.sp)
                                Text(cm.body, color = TuxColors.TextHigh, fontSize = 13.sp)
                            }
                        }
                    }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    OutlinedTextField(value = commentDraft, onValueChange = { commentDraft = it }, placeholder = { Text("Add comment…") }, singleLine = true, colors = tuxTextFieldColors(), modifier = Modifier.weight(1f))
                    Button(onClick = {
                        if (commentDraft.isBlank()) return@Button
                        scope.launch {
                            runCatching {
                                if (type == "TALE") {
                                    ApiClient.service.addTaleComment(world.id, id, mapOf("body" to commentDraft.trim()))
                                    commentsList = ApiClient.service.getTaleComments(world.id, id).comments
                                } else {
                                    ApiClient.service.addMediaComment(world.id, id, mapOf("body" to commentDraft.trim()))
                                    commentsList = ApiClient.service.getMediaComments(world.id, id).comments
                                }
                                commentDraft = ""
                                repo.loadWorldLive(world.id)
                            }.onFailure { onNotify(it.message ?: "Comment failed") }
                        }
                    }) { Text("Post") }
                }
            }
        }
    }

    // Avatar History Dialog
    avatarHistoryTarget?.let { (_, name) ->
        AlertDialog(
            onDismissRequest = { avatarHistoryTarget = null },
            containerColor = TuxColors.ElevatedCard,
            title = { Text("History • $name") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.verticalScroll(rememberScrollState()).heightIn(max = 260.dp)) {
                    if (avatarHistoryItems.isEmpty()) Text("No recorded history yet.", color = TuxColors.TextTertiary)
                    avatarHistoryItems.forEach { h ->
                        val eventLabel = (h["event_type"] ?: h["title"] ?: h["action_type"] ?: "Entry")
                            .toString()
                            .replace("_", " ")
                            .lowercase()
                            .replaceFirstChar { it.uppercase() }
                        val actorLabel = h["actor_label"]?.toString().orEmpty()
                        Text(
                            if (actorLabel.isNotBlank()) "$eventLabel • $actorLabel" else eventLabel,
                            fontWeight = FontWeight.SemiBold,
                            color = TuxColors.AccentGold,
                            fontSize = 12.sp
                        )
                        h["summary"]?.toString()?.takeIf { it.isNotBlank() }?.let { Text(it, color = TuxColors.TextSecondary, fontSize = 11.sp) }
                        HorizontalDivider(color = TuxColors.FillSubtle)
                    }
                }
            },
            confirmButton = { TextButton(onClick = { avatarHistoryTarget = null }) { Text("Close") } }
        )
    }

    // Leave Group Confirm
    if (showLeaveConfirm && world != null) {
        AlertDialog(
            onDismissRequest = { showLeaveConfirm = false },
            containerColor = TuxColors.ElevatedCard,
            title = { Text("Leave ${world.name}?") },
            text = { Text("Your Avatar membership in this World will end.", color = TuxColors.TextSecondary) },
            confirmButton = {
                Button(
                    onClick = { showLeaveConfirm = false; scope.launch { onNotify(repo.leaveWorldGroup(world.id)) } },
                    colors = ButtonDefaults.buttonColors(containerColor = TuxColors.WarningCoral, contentColor = Color.White)
                ) { Text("Leave") }
            },
            dismissButton = { TextButton(onClick = { showLeaveConfirm = false }) { Text("Cancel") } }
        )
    }

    // Report World Dialog
    if (showReportWorld && world != null) {
        AlertDialog(
            onDismissRequest = { showReportWorld = false },
            containerColor = TuxColors.ElevatedCard,
            title = { Text("Report ${world.name}") },
            text = {
                OutlinedTextField(value = reportWorldReason, onValueChange = { reportWorldReason = it }, label = { Text("Reason") }, minLines = 2, colors = tuxTextFieldColors(), modifier = Modifier.fillMaxWidth())
            },
            confirmButton = {
                Button(onClick = {
                    if (reportWorldReason.isBlank()) return@Button
                    scope.launch {
                        runCatching {
                            ApiClient.service.submitReport(mapOf("target_type" to "WORLD", "target_id" to world.id, "reason" to reportWorldReason.trim()))
                            onNotify("Report submitted.")
                        }.onFailure { onNotify(it.message ?: "Report failed") }
                        reportWorldReason = ""
                        showReportWorld = false
                    }
                }) { Text("Submit") }
            },
            dismissButton = { TextButton(onClick = { showReportWorld = false }) { Text("Cancel") } }
        )
    }

    // Reveal Avatar Confirmation Dialog
    confirmRevealAvatarId?.let { targetAvatarId ->
        if (world != null) {
            AlertDialog(
                onDismissRequest = { confirmRevealAvatarId = null },
                containerColor = TuxColors.ElevatedCard,
                title = { Text("Confirm Rite of Disclosure?") },
                text = {
                    Text(
                        "Revealing your Godname for this Avatar is permanent and cannot be undone. Other members of ${world.name} will see your true identity.",
                        style = MaterialTheme.typography.bodySmall,
                        color = TuxColors.TextSecondary
                    )
                },
                confirmButton = {
                    Button(
                        onClick = {
                            confirmRevealAvatarId = null
                            scope.launch { onNotify(repo.revealMyAvatar(world.id, targetAvatarId)) }
                        },
                        shape = RoundedCornerShape(TuxRadius.pill),
                        colors = ButtonDefaults.buttonColors(containerColor = TuxColors.AccentCyan, contentColor = TuxColors.CanvasBlack)
                    ) { Text("Reveal Permanently", fontWeight = FontWeight.Bold) }
                },
                dismissButton = {
                    TextButton(onClick = { confirmRevealAvatarId = null }) { Text("Cancel") }
                }
            )
        }
    }
}
