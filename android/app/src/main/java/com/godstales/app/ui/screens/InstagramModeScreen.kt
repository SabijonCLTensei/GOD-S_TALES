package com.godstales.app.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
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
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import com.godstales.app.data.UniverseRepository
import com.godstales.app.model.GodAccount
import com.godstales.app.model.PostCommentItem
import com.godstales.app.network.ApiClient
import com.godstales.app.ui.components.TuxHeartBurstOverlay
import com.godstales.app.ui.components.TuxSegmentedPillRow
import com.godstales.app.ui.components.tuxTextFieldColors
import com.godstales.app.ui.theme.TuxColors
import com.godstales.app.ui.theme.TuxRadius
import com.godstales.app.ui.theme.TuxSpacing
import kotlinx.coroutines.launch

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun InstagramModeScreen(
    repo: UniverseRepository,
    onOpenGod: (String) -> Unit,
    onOpenWorld: (String) -> Unit,
    onGoLive: () -> Unit,
    onWatchLive: (Map<String, Any>) -> Unit,
    onOpenReels: () -> Unit,
    onExitGramMode: () -> Unit,
    onNotify: (String) -> Unit,
    onOpenWhispers: () -> Unit = {}
) {
    val scope = rememberCoroutineScope()
    val me = repo.currentGod.value
    var tab by remember { mutableStateOf("HOME") } // HOME | EXPLORE | CREATE | PROFILE
    var burstMap by remember { mutableStateOf<Map<String, Long>>(emptyMap()) }
    var activeStoryTray by remember { mutableStateOf<Map<String, Any>?>(null) }
    var storyIndex by remember { mutableIntStateOf(0) }
    var storyCaption by remember { mutableStateOf("") }
    var postCaption by remember { mutableStateOf("") }
    var postTitle by remember { mutableStateOf("") }
    var createMode by remember { mutableStateOf("POST") } // POST | STORY
    var exploreQuery by remember { mutableStateOf("") }
    var profileSubTab by remember { mutableStateOf("POSTS") } // POSTS | SAVED
    var activeCommentPostId by remember { mutableStateOf<String?>(null) }
    var activeComments by remember { mutableStateOf<List<PostCommentItem>>(emptyList()) }
    var commentDraft by remember { mutableStateOf("") }
    var commentsLoading by remember { mutableStateOf(false) }

    val posts = repo.heavenlyPosts

    Box(modifier = Modifier.fillMaxSize().background(TuxColors.CanvasBlack)) {
        Column(modifier = Modifier.fillMaxSize().padding(bottom = 58.dp)) {
            // Gram Top Bar
            Row(
                modifier = Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 10.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    "God's Tales Gram",
                    color = TuxColors.AccentGold,
                    fontWeight = FontWeight.Bold,
                    fontSize = 20.sp
                )
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                    IconButton(onClick = onOpenWhispers, modifier = Modifier.size(32.dp)) {
                        Icon(Icons.Default.ChatBubbleOutline, contentDescription = "Whispers", tint = TuxColors.AccentCyan, modifier = Modifier.size(20.dp))
                    }
                    Button(
                        onClick = onGoLive,
                        colors = ButtonDefaults.buttonColors(containerColor = TuxColors.AccentCrimson),
                        shape = RoundedCornerShape(999.dp),
                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 4.dp),
                        modifier = Modifier.height(32.dp)
                    ) {
                        Text("LIVE", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = Color.White)
                    }
                    TextButton(onClick = onExitGramMode) {
                        Text("Classic", color = TuxColors.TextSecondary, fontSize = 12.sp)
                    }
                }
            }

            when (tab) {
                "HOME" -> {
                    LazyColumn(modifier = Modifier.weight(1f)) {
                        // Stories & Live Hosts Strip
                        item {
                            LazyRow(
                                contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp),
                                horizontalArrangement = Arrangement.spacedBy(12.dp)
                            ) {
                                item {
                                    Column(
                                        horizontalAlignment = Alignment.CenterHorizontally,
                                        modifier = Modifier.width(66.dp).clickable { createMode = "STORY"; tab = "CREATE" }
                                    ) {
                                        Box(
                                            modifier = Modifier.size(58.dp).clip(CircleShape).border(1.5.dp, TuxColors.BorderControl, CircleShape).background(TuxColors.ElevatedCard),
                                            contentAlignment = Alignment.Center
                                        ) {
                                            Icon(Icons.Default.Add, contentDescription = "Story", tint = TuxColors.AccentGold)
                                        }
                                        Text("Story", color = TuxColors.TextSecondary, fontSize = 11.sp, maxLines = 1)
                                    }
                                }
                                items(repo.activeLiveStreams.toList()) { ls ->
                                    val hostName = ls["host_godname"]?.toString() ?: "Host"
                                    Column(
                                        horizontalAlignment = Alignment.CenterHorizontally,
                                        modifier = Modifier.width(66.dp).clickable { onWatchLive(ls) }
                                    ) {
                                        Box(
                                            modifier = Modifier.size(58.dp).clip(CircleShape)
                                                .border(2.5.dp, Brush.linearGradient(listOf(TuxColors.AccentCrimson, TuxColors.AccentGold)), CircleShape)
                                                .padding(3.dp).clip(CircleShape).background(TuxColors.ElevatedCard),
                                            contentAlignment = Alignment.Center
                                        ) {
                                            Text(hostName.take(2).uppercase(), color = Color.White, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                                        }
                                        Text("LIVE • $hostName", color = TuxColors.AccentCrimson, fontSize = 10.sp, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                    }
                                }
                                items(repo.storyTrays.toList()) { tray ->
                                    val name = tray["godname"]?.toString() ?: "God"
                                    val unseen = tray["has_unseen"] == true
                                    Column(
                                        horizontalAlignment = Alignment.CenterHorizontally,
                                        modifier = Modifier.width(66.dp).clickable {
                                            storyIndex = 0
                                            activeStoryTray = tray
                                        }
                                    ) {
                                        Box(
                                            modifier = Modifier.size(58.dp).clip(CircleShape)
                                                .border(
                                                    2.dp,
                                                    if (unseen) Brush.linearGradient(listOf(Color(0xFFF59E0B), Color(0xFFEC4899), Color(0xFF8B5CF6)))
                                                    else Brush.linearGradient(listOf(TuxColors.BorderControl, TuxColors.BorderControl)),
                                                    CircleShape
                                                )
                                                .padding(3.dp).clip(CircleShape).background(TuxColors.ElevatedCard),
                                            contentAlignment = Alignment.Center
                                        ) {
                                            Text(name.take(2).uppercase(), color = Color.White, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                                        }
                                        Text(name, color = TuxColors.TextHigh, fontSize = 11.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                    }
                                }
                            }
                            HorizontalDivider(color = TuxColors.BorderControl.copy(alpha = 0.35f))
                        }

                        // 4:5 Feed Cards with Carousels
                        items(posts, key = { it.postId }) { p ->
                            val slides = if (p.carouselUrls.isNotEmpty()) p.carouselUrls
                            else if (p.mediaUrl.isNotBlank()) listOf(p.mediaUrl) else emptyList()
                            val burstKey = burstMap[p.postId] ?: 0L

                            Column(modifier = Modifier.fillMaxWidth().padding(bottom = 16.dp)) {
                                Row(
                                    modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 8.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    CosmicAvatar(name = p.authorGodname, avatarUrl = p.authorAvatarUrl, concept = p.primaryConceptName, size = 34.dp, onClick = { onOpenGod(p.authorGodId) })
                                    Column(Modifier.weight(1f)) {
                                        Text(p.authorGodname, color = TuxColors.TextPrimary, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                                        Text("#${p.primaryConceptName ?: "Cosmos"}", color = TuxColors.TextSecondary, fontSize = 11.sp)
                                    }
                                }

                                Box(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .wrapContentHeight()
                                        .heightIn(min = 220.dp, max = 520.dp)
                                        .background(Brush.linearGradient(listOf(Color(0xFF1E1B4B), Color(0xFF090B14))))
                                        .pointerInput(p.postId) {
                                            detectTapGestures(onDoubleTap = {
                                                burstMap = burstMap + (p.postId to System.currentTimeMillis())
                                                scope.launch { repo.reactHeavenlyPost(p.postId, "LIKE") }
                                            })
                                        },
                                    contentAlignment = Alignment.Center
                                ) {
                                    if (slides.isNotEmpty()) {
                                        val pagerState = rememberPagerState(pageCount = { slides.size })
                                        HorizontalPager(state = pagerState, modifier = Modifier.fillMaxWidth().wrapContentHeight()) { idx ->
                                            AsyncImage(
                                                model = ApiClient.resolveMediaUrl(slides[idx]),
                                                contentDescription = p.title,
                                                contentScale = ContentScale.Fit,
                                                modifier = Modifier
                                                    .fillMaxWidth()
                                                    .wrapContentHeight()
                                                    .heightIn(max = 520.dp)
                                                    .background(Color.Black)
                                            )
                                        }
                                        if (slides.size > 1) {
                                            Surface(
                                                color = Color.Black.copy(alpha = 0.65f),
                                                shape = RoundedCornerShape(999.dp),
                                                modifier = Modifier.align(Alignment.TopEnd).padding(10.dp)
                                            ) {
                                                Text("${pagerState.currentPage + 1}/${slides.size}", color = Color.White, fontSize = 11.sp, modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp))
                                            }
                                        }
                                    } else {
                                        Column(
                                            modifier = Modifier.fillMaxSize().padding(24.dp),
                                            verticalArrangement = Arrangement.Center,
                                            horizontalAlignment = Alignment.CenterHorizontally
                                        ) {
                                            if (p.title.isNotBlank()) Text(p.title, color = TuxColors.AccentGold, fontWeight = FontWeight.Bold, fontSize = 18.sp)
                                            Spacer(Modifier.height(8.dp))
                                            Text(p.body, color = Color.White, fontSize = 15.sp, lineHeight = 22.sp)
                                        }
                                    }
                                    TuxHeartBurstOverlay(triggerKey = burstKey, enabled = repo.animationsEnabled.value)
                                }

                                Row(
                                    modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 6.dp),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
                                        IconButton(onClick = { scope.launch { onNotify(repo.reactHeavenlyPost(p.postId, "LIKE")) } }, modifier = Modifier.size(32.dp)) {
                                            Icon(Icons.Default.Favorite, contentDescription = "Like", tint = if (p.myReaction == "LIKE") TuxColors.AccentCrimson else Color.White)
                                        }
                                        IconButton(onClick = {
                                            activeCommentPostId = p.postId
                                            commentsLoading = true
                                            activeComments = emptyList()
                                            scope.launch {
                                                activeComments = runCatching {
                                                    ApiClient.service.getHeavenlyPostComments(p.postId).comments
                                                }.getOrDefault(emptyList())
                                                commentsLoading = false
                                            }
                                        }, modifier = Modifier.size(32.dp)) {
                                            Icon(Icons.Default.ChatBubbleOutline, contentDescription = "Comments", tint = TuxColors.AccentCyan)
                                        }
                                        IconButton(onClick = {
                                            if (me != null && p.authorGodId != me.id) {
                                                scope.launch { onNotify(repo.sendGift10x(GodAccount(id = p.authorGodId, godname = p.authorGodname), 10.0)) }
                                            } else onNotify("Cannot gift your own post.")
                                        }, modifier = Modifier.size(32.dp)) {
                                            Icon(Icons.Default.Star, contentDescription = "10:100 Gift", tint = TuxColors.AccentGold)
                                        }
                                    }
                                    IconButton(onClick = {
                                        scope.launch { onNotify(repo.toggleBookmark("HEAVENLY_POST", p.postId, p.title.ifBlank { "Gram Post" }, "@${p.authorGodname}")) }
                                    }, modifier = Modifier.size(32.dp)) {
                                        Icon(Icons.Default.Bookmark, contentDescription = "Save", tint = Color.White)
                                    }
                                }
                                Text("${p.likesCount} likes • ${p.commentsCount} comments", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 12.sp, modifier = Modifier.padding(horizontal = 14.dp))
                                if (p.body.isNotBlank() || p.title.isNotBlank()) {
                                    Text("${p.authorGodname}  ${p.title.ifBlank { "" }} ${p.body}", color = TuxColors.TextHigh, fontSize = 13.sp, maxLines = 3, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(horizontal = 14.dp, vertical = 2.dp))
                                }
                            }
                        }
                    }
                }

                "EXPLORE" -> {
                    val q = exploreQuery.trim()
                    val filteredExplore = if (q.isBlank()) posts else posts.filter { p ->
                        p.title.contains(q, true) || p.body.contains(q, true) ||
                            p.authorGodname.contains(q, true) || (p.primaryConceptName ?: "").contains(q, true)
                    }
                    Column(modifier = Modifier.weight(1f)) {
                        OutlinedTextField(
                            value = exploreQuery,
                            onValueChange = { exploreQuery = it },
                            placeholder = { Text("Search posts, gods, concepts…") },
                            leadingIcon = { Icon(Icons.Default.Search, contentDescription = null, tint = TuxColors.TextTertiary) },
                            colors = tuxTextFieldColors(),
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 6.dp)
                        )
                        LazyVerticalGrid(
                            columns = GridCells.Fixed(3),
                            modifier = Modifier.weight(1f),
                            verticalArrangement = Arrangement.spacedBy(2.dp),
                            horizontalArrangement = Arrangement.spacedBy(2.dp)
                        ) {
                            items(filteredExplore, key = { it.postId }) { p ->
                                Box(
                                    modifier = Modifier.aspectRatio(1f).background(TuxColors.ElevatedCard).clickable { onOpenGod(p.authorGodId) },
                                    contentAlignment = Alignment.Center
                                ) {
                                    if (p.mediaUrl.isNotBlank()) {
                                        AsyncImage(
                                            model = ApiClient.resolveMediaUrl(p.mediaUrl),
                                            contentDescription = p.title,
                                            contentScale = ContentScale.Fit,
                                            modifier = Modifier.fillMaxSize().background(Color.Black)
                                        )
                                    } else {
                                        Text(p.title.ifBlank { p.body }.take(40), color = Color.White, fontSize = 11.sp, modifier = Modifier.padding(6.dp))
                                    }
                                }
                            }
                        }
                    }
                }

                "CREATE" -> {
                    Column(
                        modifier = Modifier
                            .weight(1f)
                            .verticalScroll(rememberScrollState())
                            .imePadding()
                            .padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            FilterChip(selected = createMode == "POST", onClick = { createMode = "POST" }, label = { Text("Post") })
                            FilterChip(selected = createMode == "STORY", onClick = { createMode = "STORY" }, label = { Text("24h Story") })
                        }
                        if (createMode == "POST") {
                            OutlinedTextField(value = postTitle, onValueChange = { postTitle = it }, label = { Text("Title (optional)") }, colors = tuxTextFieldColors(), modifier = Modifier.fillMaxWidth())
                            OutlinedTextField(value = postCaption, onValueChange = { postCaption = it }, label = { Text("Caption / #hashtags") }, minLines = 3, colors = tuxTextFieldColors(), modifier = Modifier.fillMaxWidth())
                            Button(
                                onClick = {
                                    scope.launch {
                                        val msg = repo.createHeavenlyPost(postTitle.trim(), postCaption.trim(), "TEXT", "")
                                        postTitle = ""
                                        postCaption = ""
                                        tab = "HOME"
                                        onNotify(msg)
                                    }
                                },
                                colors = ButtonDefaults.buttonColors(containerColor = TuxColors.AccentGold, contentColor = Color.Black),
                                shape = RoundedCornerShape(TuxRadius.pill),
                                modifier = Modifier.fillMaxWidth()
                            ) { Text("Share to Gram Feed", fontWeight = FontWeight.Bold) }
                        } else {
                            OutlinedTextField(value = storyCaption, onValueChange = { storyCaption = it }, label = { Text("24h Story Caption") }, minLines = 3, colors = tuxTextFieldColors(), modifier = Modifier.fillMaxWidth())
                            Button(
                                onClick = {
                                    scope.launch {
                                        val msg = repo.createStory("TEXT", "", storyCaption.trim())
                                        storyCaption = ""
                                        tab = "HOME"
                                        onNotify(msg)
                                    }
                                },
                                colors = ButtonDefaults.buttonColors(containerColor = TuxColors.AccentGold, contentColor = Color.Black),
                                shape = RoundedCornerShape(TuxRadius.pill),
                                modifier = Modifier.fillMaxWidth()
                            ) { Text("Post 24h Story", fontWeight = FontWeight.Bold) }
                        }
                    }
                }

                "PROFILE" -> {
                    val myPosts = posts.filter { it.authorGodId == me?.id }
                    val savedIds = repo.bookmarks.map { it.targetId }.toSet()
                    val savedPosts = posts.filter { savedIds.contains(it.postId) }
                    val gridPosts = if (profileSubTab == "SAVED") savedPosts else myPosts
                    Column(modifier = Modifier.weight(1f)) {
                        Row(modifier = Modifier.padding(16.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                            CosmicAvatar(name = me?.godname ?: "God", avatarUrl = me?.avatarUrl, size = 64.dp)
                            Column {
                                Text(me?.godname ?: "", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 18.sp)
                                if (!me?.domainName.isNullOrBlank()) {
                                    Text(me!!.domainName, color = TuxColors.AccentGold, fontSize = 12.sp)
                                }
                                Text("${myPosts.size} posts  •  ${me?.angelCount ?: 0} angels  •  ${me?.dpBalance?.toInt() ?: 0} DP", color = TuxColors.TextSecondary, fontSize = 12.sp)
                            }
                        }
                        Box(modifier = Modifier.padding(horizontal = 16.dp, vertical = 4.dp)) {
                            TuxSegmentedPillRow(
                                options = listOf("POSTS" to "Posts (${myPosts.size})", "SAVED" to "Saved (${savedPosts.size})"),
                                selectedKey = profileSubTab,
                                onSelect = { profileSubTab = it }
                            )
                        }
                        LazyVerticalGrid(
                            columns = GridCells.Fixed(3),
                            modifier = Modifier.weight(1f),
                            verticalArrangement = Arrangement.spacedBy(2.dp),
                            horizontalArrangement = Arrangement.spacedBy(2.dp)
                        ) {
                            items(gridPosts, key = { it.postId }) { p ->
                                Box(modifier = Modifier.aspectRatio(1f).background(TuxColors.ElevatedCard), contentAlignment = Alignment.Center) {
                                    if (p.mediaUrl.isNotBlank()) AsyncImage(model = ApiClient.resolveMediaUrl(p.mediaUrl), contentDescription = p.title, contentScale = ContentScale.Fit, modifier = Modifier.fillMaxSize().background(Color.Black))
                                    else Text(p.title.ifBlank { p.body }.take(36), color = Color.White, fontSize = 11.sp, modifier = Modifier.padding(6.dp))
                                }
                            }
                        }
                    }
                }
            }
        }

        // Bottom Instagram Nav
        Row(
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .fillMaxWidth()
                .height(56.dp)
                .background(Color(0xFF090B14))
                .border(0.5.dp, TuxColors.BorderControl.copy(alpha = 0.4f)),
            horizontalArrangement = Arrangement.SpaceEvenly,
            verticalAlignment = Alignment.CenterVertically
        ) {
            IconButton(onClick = { tab = "HOME" }) { Icon(Icons.Default.Home, contentDescription = "Home", tint = if (tab == "HOME") TuxColors.AccentGold else Color.White) }
            IconButton(onClick = { tab = "EXPLORE" }) { Icon(Icons.Default.Search, contentDescription = "Explore", tint = if (tab == "EXPLORE") TuxColors.AccentGold else Color.White) }
            IconButton(onClick = { createMode = "POST"; tab = "CREATE" }) { Icon(Icons.Default.AddBox, contentDescription = "Create", tint = if (tab == "CREATE") TuxColors.AccentGold else Color.White) }
            IconButton(onClick = onOpenReels) { Icon(Icons.Default.Movie, contentDescription = "Reels", tint = Color.White) }
            IconButton(onClick = { tab = "PROFILE" }) { Icon(Icons.Default.Person, contentDescription = "Profile", tint = if (tab == "PROFILE") TuxColors.AccentGold else Color.White) }
        }

        // Fullscreen Story Viewer with multi-story stepping & viewStory tracking
        activeStoryTray?.let { tray ->
            @Suppress("UNCHECKED_CAST")
            val stories = tray["stories"] as? List<Map<String, Any>> ?: emptyList()
            val safeIdx = storyIndex.coerceIn(0, (stories.size - 1).coerceAtLeast(0))
            val currentStory = stories.getOrNull(safeIdx)
            val storyId = currentStory?.get("story_id")?.toString().orEmpty()
            LaunchedEffect(storyId) {
                if (storyId.isNotBlank()) {
                    runCatching { ApiClient.service.viewStory(storyId) }
                }
            }
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(Color.Black)
                    .padding(horizontal = 16.dp, vertical = 24.dp)
            ) {
                Column(modifier = Modifier.fillMaxSize(), verticalArrangement = Arrangement.SpaceBetween) {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        if (stories.isNotEmpty()) {
                            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                                stories.indices.forEach { i ->
                                    Box(
                                        modifier = Modifier
                                            .weight(1f)
                                            .height(3.dp)
                                            .background(if (i <= safeIdx) TuxColors.AccentGold else Color.White.copy(alpha = 0.28f), RoundedCornerShape(99.dp))
                                    )
                                }
                            }
                        }
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            Text("@${tray["godname"] ?: "God"}'s Story (${safeIdx + 1}/${stories.size.coerceAtLeast(1)})", color = TuxColors.AccentGold, fontWeight = FontWeight.Bold, fontSize = 16.sp)
                            IconButton(onClick = { activeStoryTray = null }) {
                                Icon(Icons.Default.Close, contentDescription = "Close", tint = Color.White)
                            }
                        }
                    }

                    Column(
                        modifier = Modifier.weight(1f).fillMaxWidth(),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.Center
                    ) {
                        val mUrl = currentStory?.get("media_url")?.toString().orEmpty()
                        val mType = currentStory?.get("media_type")?.toString().orEmpty().uppercase()
                        if (mUrl.isNotBlank() && mType == "VIDEO") {
                            ExoVideoPlayer(
                                url = mUrl,
                                title = "Story",
                                autoPlay = true,
                                muted = false,
                                modifier = Modifier.fillMaxWidth().height(380.dp)
                            )
                        } else if (mUrl.isNotBlank()) {
                            AsyncImage(model = ApiClient.resolveMediaUrl(mUrl), contentDescription = "Story", contentScale = ContentScale.Fit, modifier = Modifier.fillMaxWidth().height(380.dp))
                        }
                        Spacer(Modifier.height(10.dp))
                        Text(currentStory?.get("caption")?.toString().orEmpty(), color = Color.White, fontSize = 16.sp)
                    }

                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        OutlinedButton(
                            enabled = safeIdx > 0,
                            onClick = { storyIndex = safeIdx - 1 },
                            shape = RoundedCornerShape(TuxRadius.pill)
                        ) { Text("Prev", color = Color.White) }
                        Button(
                            onClick = {
                                if (safeIdx + 1 < stories.size) storyIndex = safeIdx + 1
                                else activeStoryTray = null
                            },
                            shape = RoundedCornerShape(TuxRadius.pill),
                            colors = ButtonDefaults.buttonColors(containerColor = TuxColors.AccentGold, contentColor = Color.Black)
                        ) { Text(if (safeIdx + 1 < stories.size) "Next" else "Done", fontWeight = FontWeight.Bold) }
                    }
                }
            }
        }

        activeCommentPostId?.let { postId ->
            ModalBottomSheet(
                onDismissRequest = { activeCommentPostId = null },
                containerColor = TuxColors.ElevatedCard,
                scrimColor = TuxColors.SheetBackdrop,
                shape = RoundedCornerShape(topStart = TuxRadius.lg, topEnd = TuxRadius.lg)
            ) {
                Column(
                    modifier = Modifier.fillMaxWidth().navigationBarsPadding().imePadding().padding(horizontal = TuxSpacing.lg, vertical = TuxSpacing.sm),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Text("Comments", style = MaterialTheme.typography.titleMedium, color = TuxColors.AccentGold, fontWeight = FontWeight.Bold)
                    if (commentsLoading) {
                        Box(Modifier.fillMaxWidth().padding(20.dp), contentAlignment = Alignment.Center) {
                            CircularProgressIndicator(color = TuxColors.AccentGold, modifier = Modifier.size(24.dp))
                        }
                    } else if (activeComments.isEmpty()) {
                        Text("No comments yet.", style = MaterialTheme.typography.bodySmall, color = TuxColors.TextTertiary)
                    } else {
                        LazyColumn(modifier = Modifier.fillMaxWidth().heightIn(max = 260.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            items(activeComments, key = { it.commentId }) { c ->
                                Column(Modifier.fillMaxWidth().background(TuxColors.SurfaceInput, RoundedCornerShape(TuxRadius.sm)).padding(10.dp)) {
                                    Text(c.authorLabel, color = TuxColors.AccentCyan, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                                    Text(c.body, color = TuxColors.TextPrimary, fontSize = 13.sp)
                                }
                            }
                        }
                    }
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                        OutlinedTextField(
                            value = commentDraft,
                            onValueChange = { commentDraft = it },
                            placeholder = { Text("Add a comment…") },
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
}
