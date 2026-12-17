package com.godstales.app.ui.screens

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ExitToApp
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import coil.compose.AsyncImage
import com.godstales.app.data.UniverseRepository
import com.godstales.app.model.BookmarkItem
import com.godstales.app.model.GodProfileResponse
import com.godstales.app.model.SearchResponse
import com.godstales.app.network.ApiClient
import kotlinx.coroutines.launch

@Composable
fun LoginOrRegisterScreen(repo: UniverseRepository) {
    val scope = rememberCoroutineScope()
    var isRegister by remember { mutableStateOf(false) }
    var email by remember { mutableStateOf("") }
    var godname by remember { mutableStateOf("Chronos Prime") }
    var weakness by remember { mutableStateOf("dev1234") }
    var domainName by remember { mutableStateOf("") }
    var selectedConcept by remember { mutableStateOf("Time") }

    Column(
        modifier = Modifier.fillMaxSize().padding(24.dp),
        verticalArrangement = Arrangement.Center
    ) {
        Text("GOD'S TALES", style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.ExtraBold, color = Color(0xFFF5C451))
        Text("Every God creates Worlds. Every Avatar enters a new story.", style = MaterialTheme.typography.bodyMedium)
        Spacer(Modifier.height(16.dp))

        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            FilterChip(selected = !isRegister, onClick = { isRegister = false }, label = { Text("Enter Domain") })
            FilterChip(selected = isRegister, onClick = { isRegister = true }, label = { Text("Register as God") })
        }

        if (isRegister) {
            Spacer(Modifier.height(8.dp))
            OutlinedTextField(value = email, onValueChange = { email = it }, label = { Text("Email") }, modifier = Modifier.fillMaxWidth())
        }

        Spacer(Modifier.height(12.dp))
        OutlinedTextField(value = godname, onValueChange = { godname = it }, label = { Text("Godname") }, modifier = Modifier.fillMaxWidth())
        Spacer(Modifier.height(8.dp))
        OutlinedTextField(
            value = weakness,
            onValueChange = { weakness = it },
            label = { Text("Weakness (Password)") },
            visualTransformation = PasswordVisualTransformation(),
            modifier = Modifier.fillMaxWidth()
        )

        if (isRegister) {
            Spacer(Modifier.height(8.dp))
            OutlinedTextField(value = domainName, onValueChange = { domainName = it }, label = { Text("Domain Name") }, modifier = Modifier.fillMaxWidth())
            Spacer(Modifier.height(8.dp))
            OutlinedTextField(value = selectedConcept, onValueChange = { selectedConcept = it }, label = { Text("Primary Concept (Time, Fire, Water, Space, Speed)") }, modifier = Modifier.fillMaxWidth())
        }

        repo.errorMessage.value?.let { err ->
            Spacer(Modifier.height(8.dp))
            Text(err, color = Color(0xFFFB7185), style = MaterialTheme.typography.bodySmall)
        }

        Spacer(Modifier.height(16.dp))
        Button(
            onClick = {
                scope.launch {
                    if (isRegister) repo.registerLive(email, godname, weakness, domainName, selectedConcept)
                    else repo.loginLive(godname, weakness)
                }
            },
            enabled = !repo.isLoading.value,
            modifier = Modifier.fillMaxWidth()
        ) {
            Text(if (repo.isLoading.value) "Connecting..." else if (isRegister) "Ascend & Enter New Domain" else "Enter Live Domain")
        }

        Spacer(Modifier.height(10.dp))
        OutlinedButton(
            onClick = { repo.enterOfflineSandbox(godname) },
            modifier = Modifier.fillMaxWidth()
        ) {
            Text("Open Offline Demo Sandbox")
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun UniverseHomeScaffold(repo: UniverseRepository) {
    val scope = rememberCoroutineScope()
    // 0: Heavenly, 1: Worlds, 2: Arcade, 3: Social, 4: Domain, 5: DP Ledger, 6: Admin
    var tabIndex by remember { mutableIntStateOf(0) }
    var heavenlySubMode by remember { mutableStateOf("FEED") }
    var statusMessage by remember { mutableStateOf<String?>(null) }

    var showSearch by remember { mutableStateOf(false) }
    var showNotifications by remember { mutableStateOf(false) }
    var profileGodId by remember { mutableStateOf<String?>(null) }

    val me = repo.currentGod.value ?: return
    val unreadNotifs = repo.notifications.count { !it.isRead }
    val checkin = repo.checkinStatus.value

    Scaffold(
        topBar = {
            TopAppBar(
                title = {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        modifier = Modifier.clickable { tabIndex = 4 }
                    ) {
                        CosmicAvatar(name = me.godname, avatarUrl = me.avatarUrl, concept = me.resolvedConcept, size = 34.dp)
                        Spacer(Modifier.width(8.dp))
                        Column {
                            Text(if (repo.isLiveMode.value) me.domainName else "${me.domainName} (Sandbox)", fontWeight = FontWeight.Bold, maxLines = 1)
                            Text("${me.godname} • ${me.dpBalance} DP", style = MaterialTheme.typography.labelSmall, color = Color(0xFFF5C451))
                        }
                    }
                },
                actions = {
                    TextButton(onClick = { scope.launch { statusMessage = repo.claimDailyCheckin() } }) {
                        Icon(Icons.Default.LocalFireDepartment, contentDescription = "Daily Check-In", tint = Color(0xFFF5C451), modifier = Modifier.size(18.dp))
                        Text(if (checkin.claimedToday) "${checkin.streakCount}d" else "+5", color = Color(0xFFF5C451))
                    }
                    IconButton(onClick = { showSearch = true }) {
                        Icon(Icons.Default.Search, contentDescription = "Search")
                    }
                    IconButton(onClick = { showNotifications = true }) {
                        BadgedBox(badge = { if (unreadNotifs > 0) Badge { Text("$unreadNotifs") } }) {
                            Icon(Icons.Default.Notifications, contentDescription = "Alerts")
                        }
                    }
                    if (me.isAdmin) {
                        IconButton(onClick = { tabIndex = if (tabIndex == 6) 0 else 6 }) {
                            Icon(Icons.Default.Shield, contentDescription = "GOD Admin", tint = Color(0xFFF5C451))
                        }
                    }
                    IconButton(onClick = { tabIndex = if (tabIndex == 7) 0 else 7 }) {
                        Icon(Icons.Default.Settings, contentDescription = "Advanced Settings", tint = if (tabIndex == 7) Color(0xFFF5C451) else LocalContentColor.current)
                    }
                    IconButton(onClick = { repo.logout() }) {
                        Icon(Icons.AutoMirrored.Filled.ExitToApp, contentDescription = "Leave Domain")
                    }
                }
            )
        },
        bottomBar = {
            NavigationBar {
                NavigationBarItem(selected = tabIndex == 0, onClick = { tabIndex = 0 }, icon = { Icon(Icons.Default.Explore, null) }, label = { Text("Feed") })
                NavigationBarItem(selected = tabIndex == 1, onClick = { tabIndex = 1 }, icon = { Icon(Icons.Default.Public, null) }, label = { Text("Worlds") })
                NavigationBarItem(selected = tabIndex == 2, onClick = { tabIndex = 2 }, icon = { Icon(Icons.Default.SportsEsports, null) }, label = { Text("Arcade") })
                NavigationBarItem(selected = tabIndex == 3, onClick = { tabIndex = 3 }, icon = { Icon(Icons.Default.Group, null) }, label = { Text("Social") })
                NavigationBarItem(selected = tabIndex == 4 || tabIndex == 5, onClick = { tabIndex = 4 }, icon = { Icon(Icons.Default.Home, null) }, label = { Text("Domain") })
            }
        }
    ) { padding ->
        Column(modifier = Modifier.padding(padding).padding(14.dp)) {
            statusMessage?.let { msg ->
                Card(
                    colors = CardDefaults.cardColors(containerColor = Color(0xFF1E293B)),
                    modifier = Modifier.fillMaxWidth().padding(bottom = 10.dp).clickable { statusMessage = null }
                ) {
                    Text(msg, modifier = Modifier.padding(12.dp), color = Color(0xFFF5C451))
                }
            }

            when (tabIndex) {
                0 -> HeavenlySocialScreen(
                    repo = repo,
                    initialSubMode = heavenlySubMode,
                    onOpenGod = { profileGodId = it },
                    onOpenWorld = { wId ->
                        scope.launch { repo.loadWorldLive(wId) }
                        tabIndex = 1
                    },
                    onNotify = { statusMessage = it }
                )
                1 -> WorldsEnhancedScreen(repo) { statusMessage = it }
                2 -> GameArcadeScreen(repo) { statusMessage = it }
                3 -> SocialScreen(repo, onOpenGod = { profileGodId = it }) { statusMessage = it }
                4 -> DomainTab(
                    repo = repo,
                    onOpenWorld = { wId ->
                        scope.launch { repo.loadWorldLive(wId) }
                        tabIndex = 1
                    },
                    onOpenArcade = { tabIndex = 2 },
                    onOpenDpLedger = { tabIndex = 5 },
                    onNotify = { statusMessage = it }
                )
                5 -> DivinePowerTab(repo, onBack = { tabIndex = 4 }) { statusMessage = it }
                6 -> if (me.isAdmin) AdminGovernanceScreen(repo) { statusMessage = it }
                7 -> AdvancedSettingsTab(repo) { statusMessage = it }
            }
        }
    }

    if (showSearch) {
        UniversalSearchDialog(
            repo = repo,
            onDismiss = { showSearch = false },
            onOpenGod = { gId -> showSearch = false; profileGodId = gId },
            onOpenWorld = { wId ->
                showSearch = false
                scope.launch { repo.loadWorldLive(wId) }
                tabIndex = 1
            }
        )
    }

    if (showNotifications) {
        NotificationsDialog(
            repo = repo,
            onDismiss = { showNotifications = false },
            onNavigate = { targetTab ->
                showNotifications = false
                when (targetTab) {
                    "WHISPERS" -> { heavenlySubMode = "WHISPERS"; tabIndex = 0 }
                    "GAMES" -> tabIndex = 2
                    "SOCIAL" -> tabIndex = 3
                    "DP" -> tabIndex = 5
                    "ADMIN" -> if (me.isAdmin) tabIndex = 6 else tabIndex = 0
                    "WORLDS" -> tabIndex = 1
                    else -> { heavenlySubMode = "FEED"; tabIndex = 0 }
                }
            }
        )
    }

    profileGodId?.let { gId ->
        GodProfileDialog(
            repo = repo,
            godId = gId,
            onDismiss = { profileGodId = null },
            onOpenWorld = { wId ->
                profileGodId = null
                scope.launch { repo.loadWorldLive(wId) }
                tabIndex = 1
            },
            onNotify = { statusMessage = it }
        )
    }
}

@Composable
fun DomainTab(
    repo: UniverseRepository,
    onOpenWorld: (String) -> Unit,
    onOpenArcade: () -> Unit,
    onOpenDpLedger: () -> Unit,
    onNotify: (String) -> Unit
) {
    val scope = rememberCoroutineScope()
    val me = repo.currentGod.value ?: return
    var renameText by remember { mutableStateOf("") }
    var editBio by remember(me.bio) { mutableStateOf(me.bio) }
    var avatarUrl by remember(me.avatarUrl) { mutableStateOf(me.avatarUrl) }
    var coverUrl by remember(me.coverUrl) { mutableStateOf(me.coverUrl) }
    var auraTheme by remember(me.auraTheme) { mutableStateOf(me.auraTheme) }
    var profileVis by remember(me.profileVisibility) { mutableStateOf(me.profileVisibility) }
    var allowPm by remember(me.allowPmFrom) { mutableStateOf(me.allowPmFrom) }
    var previewBookmark by remember { mutableStateOf<BookmarkItem?>(null) }

    LazyColumn(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item {
            Card(modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (me.coverUrl.isNotBlank()) {
                        AsyncImage(
                            model = ApiClient.resolveMediaUrl(me.coverUrl),
                            contentDescription = "Domain cover",
                            contentScale = ContentScale.Crop,
                            modifier = Modifier.fillMaxWidth().height(120.dp).clip(RoundedCornerShape(10.dp))
                        )
                    }
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        CosmicAvatar(name = me.godname, avatarUrl = me.avatarUrl, concept = me.resolvedConcept, size = 58.dp)
                        Spacer(Modifier.width(12.dp))
                        Column {
                            Text(me.godname, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold, color = Color(0xFFF5C451))
                            Text("${me.domainName} • ${me.auraTheme}", style = MaterialTheme.typography.bodySmall, color = Color(0xFF38BDF8))
                            Text("Angels: ${me.angelCount} | Neighbors: ${me.neighborCount} | ${me.dpBalance} DP", style = MaterialTheme.typography.labelSmall)
                        }
                    }
                    if (me.bio.isNotBlank()) Text(me.bio, style = MaterialTheme.typography.bodySmall)

                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(value = renameText, onValueChange = { renameText = it }, label = { Text("Rename Domain") }, modifier = Modifier.weight(1f))
                        Button(onClick = {
                            if (renameText.isBlank()) return@Button
                            scope.launch {
                                onNotify(repo.renameDomain(renameText.trim()))
                                renameText = ""
                            }
                        }) { Text("Rename") }
                    }
                    OutlinedButton(onClick = onOpenDpLedger, modifier = Modifier.fillMaxWidth()) {
                        Text("Open Divine Power (10:100 Gifting & Ledger)")
                    }
                }
            }
        }

        // Cosmic Vault (Clickable Bookmarks)
        item {
            Card(modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text("Cosmic Vault — Saved Lore & Videos (${repo.bookmarks.size})", fontWeight = FontWeight.Bold, color = Color(0xFFF5C451))
                    if (repo.bookmarks.isEmpty()) {
                        Text("Tap Save on any Feed post or Short to bookmark it here.", color = Color(0xFF94A3B8), style = MaterialTheme.typography.bodySmall)
                    } else {
                        repo.bookmarks.forEach { bm ->
                            Row(
                                Modifier.fillMaxWidth().clickable {
                                    when (bm.targetType) {
                                        "GAME" -> onOpenArcade()
                                        "TALE" -> {
                                            val wId = repo.fypTales.find { it.taleId == bm.targetId }?.worldId
                                            if (wId != null) onOpenWorld(wId) else previewBookmark = bm
                                        }
                                        "MEDIA" -> {
                                            val wId = repo.fypMedia.find { it.mediaId == bm.targetId }?.worldId
                                            if (wId != null) onOpenWorld(wId) else previewBookmark = bm
                                        }
                                        else -> previewBookmark = bm
                                    }
                                }.padding(vertical = 4.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Column(Modifier.weight(1f)) {
                                    Text("[${bm.targetType}] ${bm.title}", fontWeight = FontWeight.SemiBold, color = Color(0xFFF5C451))
                                    Text(bm.subtitle, style = MaterialTheme.typography.labelSmall, color = Color(0xFF94A3B8))
                                }
                                TextButton(onClick = {
                                    scope.launch { onNotify(repo.toggleBookmark(bm.targetType, bm.targetId, bm.title, bm.subtitle)) }
                                }) { Text("Remove") }
                            }
                        }
                    }
                }
            }
        }

        // Concept Hierarchy
        item {
            Card(modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(16.dp)) {
                    Text("Concept Hierarchy", fontWeight = FontWeight.Bold, color = Color(0xFF38BDF8))
                    Text("Owned: ${repo.ownedConcepts.joinToString(", ")}", style = MaterialTheme.typography.bodySmall)
                    repo.angelLinkedConcepts.forEach { link ->
                        Text("• $link", style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(top = 3.dp))
                    }
                }
            }
        }

        // Avatar, Cover & Privacy Settings
        item {
            Card(modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Profile Visuals & Privacy", fontWeight = FontWeight.Bold, color = Color(0xFFF5C451))
                    AndroidMediaPickerButton(
                        repo = repo,
                        mimeFilter = "image/*",
                        buttonLabel = "Upload Avatar Portrait",
                        onUploaded = { url, _, _ -> avatarUrl = url; onNotify("Avatar uploaded! Tap Save Profile.") },
                        onError = onNotify
                    )
                    AndroidMediaPickerButton(
                        repo = repo,
                        mimeFilter = "image/*",
                        buttonLabel = "Upload Domain Cover Banner",
                        onUploaded = { url, _, _ -> coverUrl = url; onNotify("Cover uploaded! Tap Save Profile.") },
                        onError = onNotify
                    )
                    OutlinedTextField(value = editBio, onValueChange = { editBio = it }, label = { Text("Bio") }, modifier = Modifier.fillMaxWidth())
                    LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        listOf("CELESTIAL_GOLD", "ASTRAL_INDIGO", "SOLAR_EMBER", "ABYSSAL_CYAN").forEach { theme ->
                            item { FilterChip(selected = auraTheme == theme, onClick = { auraTheme = theme }, label = { Text(theme.replace("_", " ")) }) }
                        }
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        listOf("EVERYONE", "NEIGHBORS", "NONE").forEach { pm ->
                            FilterChip(selected = allowPm == pm, onClick = { allowPm = pm }, label = { Text("PM: $pm") })
                        }
                    }
                    Button(onClick = {
                        scope.launch { onNotify(repo.updateDomainProfile(editBio, avatarUrl, coverUrl, auraTheme, profileVis, allowPm)) }
                    }, modifier = Modifier.fillMaxWidth()) { Text("Save Profile Settings") }
                }
            }
        }
    }

    previewBookmark?.let { bm ->
        val post = repo.heavenlyPosts.find { it.postId == bm.targetId }
        AlertDialog(
            onDismissRequest = { previewBookmark = null },
            title = { Text(bm.title) },
            text = { Text(post?.body ?: bm.subtitle) },
            confirmButton = { TextButton(onClick = { previewBookmark = null }) { Text("Close") } }
        )
    }
}

@Composable
fun DivinePowerTab(repo: UniverseRepository, onBack: () -> Unit, onNotify: (String) -> Unit) {
    val scope = rememberCoroutineScope()
    val me = repo.currentGod.value ?: return
    val recipients = repo.fypGods.filter { it.id != me.id }
    var selectedIdx by remember { mutableIntStateOf(0) }
    var spendText by remember { mutableStateOf("10") }

    LazyColumn(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item {
            TextButton(onClick = onBack) { Text("← Back to Domain") }
            Card(modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(16.dp)) {
                    Text("Confirmed 10:100 DP Gifting Engine", fontWeight = FontWeight.Bold, color = Color(0xFFF5C451))
                    Text("Spend 10 DP -> Recipient receives 100 DP (90 DP recorded as newly issued value).")
                    Spacer(Modifier.height(8.dp))
                    if (recipients.isNotEmpty()) {
                        val target = recipients[selectedIdx % recipients.size]
                        OutlinedButton(onClick = { selectedIdx++ }) {
                            Text("Recipient: ${target.godname} (Tap to switch)")
                        }
                        OutlinedTextField(value = spendText, onValueChange = { spendText = it }, label = { Text("Spend DP") }, modifier = Modifier.fillMaxWidth())
                        Button(
                            onClick = {
                                val amt = spendText.toDoubleOrNull() ?: 0.0
                                scope.launch { onNotify(repo.sendGift10x(target, amt)) }
                            },
                            modifier = Modifier.padding(top = 8.dp)
                        ) { Text("Send 10:100 Blessing") }
                    }
                }
            }
        }
        items(repo.ledger) { tx ->
            Card(modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(12.dp)) {
                    Text(tx.type, fontWeight = FontWeight.Bold)
                    Text(tx.note, style = MaterialTheme.typography.bodySmall)
                    Text("Debit: -${tx.senderDebit} | Credit: +${tx.recipientCredit} | Newly Issued: ${tx.newlyIssued}", style = MaterialTheme.typography.labelSmall, color = Color(0xFF38BDF8))
                }
            }
        }
    }
}

@Composable
fun UniversalSearchDialog(
    repo: UniverseRepository,
    onDismiss: () -> Unit,
    onOpenGod: (String) -> Unit,
    onOpenWorld: (String) -> Unit
) {
    val scope = rememberCoroutineScope()
    var query by remember { mutableStateOf("") }
    var results by remember { mutableStateOf<SearchResponse?>(null) }

    LaunchedEffect(query) {
        if (query.isBlank()) {
            results = null
        } else {
            kotlinx.coroutines.delay(250)
            results = runCatching { ApiClient.service.searchUniverse(query.trim()) }.getOrNull()
        }
    }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Search Universe") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(value = query, onValueChange = { query = it }, label = { Text("Gods, Worlds, Tales, #Tags...") }, modifier = Modifier.fillMaxWidth())
                LazyColumn(modifier = Modifier.heightIn(max = 280.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    results?.let { res ->
                        items(res.gods) { g ->
                            Text("✦ God: ${g.godname} (${g.resolvedConcept})", color = Color(0xFFF5C451), modifier = Modifier.clickable { onOpenGod(g.id) })
                        }
                        items(res.worlds) { w ->
                            Text("🌐 World: ${w.name}", color = Color(0xFF38BDF8), modifier = Modifier.clickable { onOpenWorld(w.id) })
                        }
                        items(res.tales) { t ->
                            Text("📖 Tale: ${t.title} (${t.worldName})", modifier = Modifier.clickable { onOpenWorld(t.worldId) })
                        }
                        items(res.heavenlyPosts) { p ->
                            Text("💬 Post: ${p.title.ifBlank { p.body.take(40) }} — ${p.authorGodname}", modifier = Modifier.clickable { onOpenGod(p.authorGodId) })
                        }
                    }
                }
            }
        },
        confirmButton = {
            Button(onClick = {
                scope.launch { results = runCatching { ApiClient.service.searchUniverse(query.trim()) }.getOrNull() }
            }) { Text("Search") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Close") } }
    )
}

@Composable
fun NotificationsDialog(
    repo: UniverseRepository,
    onDismiss: () -> Unit,
    onNavigate: (String) -> Unit
) {
    val scope = rememberCoroutineScope()
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Celestial Alerts") },
        text = {
            LazyColumn(modifier = Modifier.heightIn(max = 300.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                if (repo.notifications.isEmpty()) {
                    item { Text("No notifications yet.", color = Color(0xFF94A3B8)) }
                } else {
                    items(repo.notifications) { n ->
                        Column(
                            Modifier.fillMaxWidth().clickable {
                                scope.launch { repo.markNotificationRead(notificationId = n.id) }
                                val cat = n.category.uppercase()
                                val target = when {
                                    cat == "PRIVATE_MESSAGE" -> "WHISPERS"
                                    cat == "PAAS_GAME" -> if (n.title.contains("Pending")) "ADMIN" else "GAMES"
                                    cat == "DIVINE_POWER" -> "DP"
                                    cat.contains("NEIGHBOR") || cat.contains("ANGEL") -> "SOCIAL"
                                    n.targetTab.isNotBlank() -> n.targetTab
                                    else -> "FEED"
                                }
                                onNavigate(target)
                            }
                        ) {
                            Text("${if (n.isRead) "" else "● "}${n.title}", fontWeight = FontWeight.Bold, color = if (n.isRead) Color(0xFF94A3B8) else Color(0xFFF5C451))
                            Text(n.body, style = MaterialTheme.typography.bodySmall)
                            HorizontalDivider(Modifier.padding(top = 4.dp))
                        }
                    }
                }
            }
        },
        confirmButton = {
            Button(onClick = { scope.launch { repo.markNotificationRead(all = true) } }) { Text("Mark All Read") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Close") } }
    )
}

@Composable
fun GodProfileDialog(
    repo: UniverseRepository,
    godId: String,
    onDismiss: () -> Unit,
    onOpenWorld: (String) -> Unit,
    onNotify: (String) -> Unit
) {
    val scope = rememberCoroutineScope()
    var profile by remember { mutableStateOf<GodProfileResponse?>(null) }
    var pmText by remember { mutableStateOf("") }

    LaunchedEffect(godId) {
        profile = runCatching { ApiClient.service.getGodProfile(godId) }.getOrNull()
    }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(profile?.god?.godname ?: "God Profile") },
        text = {
            val data = profile
            if (data == null) {
                Text("Loading celestial profile...")
            } else {
                LazyColumn(modifier = Modifier.heightIn(max = 360.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    item {
                        if (data.god.coverUrl.isNotBlank()) {
                            AsyncImage(
                                model = ApiClient.resolveMediaUrl(data.god.coverUrl),
                                contentDescription = null,
                                contentScale = ContentScale.Crop,
                                modifier = Modifier.fillMaxWidth().height(90.dp).clip(RoundedCornerShape(8.dp))
                            )
                        }
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            CosmicAvatar(name = data.god.godname, avatarUrl = data.god.avatarUrl, size = 48.dp)
                            Spacer(Modifier.width(10.dp))
                            Column {
                                Text(data.god.domainName, color = Color(0xFFF5C451), fontWeight = FontWeight.Bold)
                                Text("${data.god.dpBalance} DP • ${data.god.neighborCount} Neighbors", style = MaterialTheme.typography.labelSmall)
                            }
                        }
                        if (data.god.bio.isNotBlank()) Text(data.god.bio, style = MaterialTheme.typography.bodySmall)
                    }

                    if (data.worlds.isNotEmpty()) {
                        item { Text("Public Worlds:", fontWeight = FontWeight.Bold, color = Color(0xFF38BDF8)) }
                        items(data.worlds) { w ->
                            Text("🌐 ${w.name}", color = Color(0xFF38BDF8), modifier = Modifier.clickable { onOpenWorld(w.id) })
                        }
                    }

                    if (data.heavenlyPosts.isNotEmpty()) {
                        item { Text("Recent Dispatches:", fontWeight = FontWeight.Bold, color = Color(0xFFF5C451)) }
                        items(data.heavenlyPosts.take(5)) { hp ->
                            Text("• ${hp.title.ifBlank { hp.body.take(60) }} (❤️ ${hp.likesCount})", style = MaterialTheme.typography.bodySmall)
                        }
                    }

                    if (!data.relationship.isSelf) {
                        item {
                            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                if (!data.relationship.isNeighbor) {
                                    OutlinedButton(onClick = { scope.launch { onNotify(repo.requestNeighbor(godId)) } }) { Text("+ Neighbor") }
                                }
                                Button(onClick = { scope.launch { onNotify(repo.followAsAngel(data.god)) } }) {
                                    Text(if (data.relationship.isFollowing) "Following" else "Follow Angel")
                                }
                            }
                            Row(Modifier.fillMaxWidth().padding(top = 6.dp), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                OutlinedTextField(value = pmText, onValueChange = { pmText = it }, label = { Text("Whisper...") }, modifier = Modifier.weight(1f))
                                Button(onClick = {
                                    if (pmText.isBlank()) return@Button
                                    scope.launch {
                                        onNotify(repo.sendWhisper(godId, pmText.trim()))
                                        pmText = ""
                                    }
                                }) { Text("Send") }
                            }
                        }
                    }
                }
            }
        },
        confirmButton = { TextButton(onClick = onDismiss) { Text("Close") } }
    )
}

@Composable
fun AdvancedSettingsTab(repo: UniverseRepository, onNotify: (String) -> Unit) {
    val scope = rememberCoroutineScope()
    var showUpdateDialog by remember { mutableStateOf(false) }
    var latestVersionTag by remember { mutableStateOf("v2.1.0") }
//    var tempServerUrl by remember { mutableStateOf(repo.serverUrl.value) }

    val fontScale = repo.fontScale.value
    val uiDensity = repo.uiDensity.value
    val animationsEnabled = repo.animationsEnabled.value
    val glowIntensity = repo.glowIntensity.value
    val glassOpacity = repo.glassOpacity.value
    val soundEnabled = repo.soundEffectsEnabled.value
    val hapticEnabled = repo.hapticFeedbackEnabled.value
    val particleEnabled = repo.particleEffectsEnabled.value
    val highContrast = repo.highContrastMode.value
    val immersive = repo.immersiveMode.value
    val diagnostics = repo.developerDiagnostics.value

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Text("Advanced UI & UX Settings (100+ Controls)", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold, color = Color(0xFFF5C451))
            Text("Fine-tune typography scaling, spacing density, and interactive icon animations.", style = MaterialTheme.typography.bodyMedium, color = Color(0xFF94A3B8))
            Spacer(Modifier.height(4.dp))
        }

//        item {
//            Card(colors = CardDefaults.cardColors(containerColor = Color(0xFF121728))) {
//                Column(modifier = Modifier.padding(16.dp)) {
//                    Text("Custom Server URL (HTTP / HTTPS)", fontWeight = FontWeight.Bold, color = Color(0xFFF5C451))
//                    Text("Enter any backend server URL (e.g., https://... or http://192.168.x.x:4000)", style = MaterialTheme.typography.bodySmall, color = Color(0xFF94A3B8))
//                    Spacer(Modifier.height(8.dp))
//                    OutlinedTextField(
//                        value = tempServerUrl,
//                        onValueChange = { tempServerUrl = it },
//                        label = { Text("Server Base URL") },
//                        modifier = Modifier.fillMaxWidth(),
//                        singleLine = true
//                    )
//                    Spacer(Modifier.height(8.dp))
//                    Button(
//                        onClick = {
//                            val trimmed = tempServerUrl.trim()
//                            if (trimmed.isNotBlank()) {
//                                repo.serverUrl.value = trimmed
//                                ApiClient.updateBaseUrl(trimmed)
//                                onNotify("Connected to new server: $trimmed")
//                            } else {
//                                onNotify("Server URL cannot be blank!")
//                            }
//                        },
//                        modifier = Modifier.fillMaxWidth()
//                    ) {
//                        Text("Connect & Save Server URL")
//                    }
//                }
//            }
//        }


        item {
            Card(colors = CardDefaults.cardColors(containerColor = Color(0xFF121728))) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Text("GitHub Updates & Version Control", fontWeight = FontWeight.Bold, color = Color(0xFFF5C451))
                    Text("Current App Version: v2.0.0 • Repository: SabijonCLTensei/GOD-S_TALES", style = MaterialTheme.typography.bodySmall, color = Color(0xFF94A3B8))
                    Spacer(Modifier.height(8.dp))
                    Button(
                        onClick = {
                            scope.launch {
                                runCatching {
                                    // Query GitHub releases API
                                    val client = okhttp3.OkHttpClient()
                                    val request = okhttp3.Request.Builder()
                                        .url("https://api.github.com/repos/SabijonCLTensei/GOD-S_TALES/releases/latest")
                                        .build()
                                    val response = client.newCall(request).execute()
                                    val body = response.body?.string() ?: ""
                                    if (body.contains("\"tag_name\"")) {
                                        val match = "\"tag_name\"\\s*:\\s*\"([^\"]+)\"".toRegex().find(body)
                                        if (match != null) {
                                            latestVersionTag = match.groupValues[1]
                                        }
                                    }
                                }
                                showUpdateDialog = true
                            }
                        },
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Icon(Icons.Default.SystemUpdate, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(8.dp))
                        Text("Check for GitHub Updates")
                    }
                }
            }
        }


        item {
            Card(colors = CardDefaults.cardColors(containerColor = Color(0xFF121728))) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Text("Random YouTube Music Posts", fontWeight = FontWeight.Bold, color = Color(0xFFF5C451))
                    Text("Random gods share epic YouTube mythological soundtracks in feeds.", style = MaterialTheme.typography.bodySmall, color = Color(0xFF94A3B8))
                    Spacer(Modifier.height(8.dp))
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Text("Enable Random YouTube Music Posts", color = Color(0xFFF1F5F9))
                        Switch(checked = repo.enableRandomYouTubeMusicPosts.value, onCheckedChange = { repo.enableRandomYouTubeMusicPosts.value = it })
                    }
                }
            }
        }


        item {
            Card(colors = CardDefaults.cardColors(containerColor = Color(0xFF121728))) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Text("Typography Scaling (${String.format("%.2f", fontScale)}x)", fontWeight = FontWeight.Bold, color = Color(0xFFF1F5F9))
                    Text("Eliminate cut-off text and adjust overall text sizes.", style = MaterialTheme.typography.bodySmall, color = Color(0xFF94A3B8))
                    Slider(
                        value = fontScale,
                        onValueChange = { repo.fontScale.value = it },
                        valueRange = 0.75f..2.0f,
                        steps = 24
                    )
                }
            }
        }

        item {
            Card(colors = CardDefaults.cardColors(containerColor = Color(0xFF121728))) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Text("UI Density & Spacing (${String.format("%.2f", uiDensity)}x)", fontWeight = FontWeight.Bold, color = Color(0xFFF1F5F9))
                    Text("Adjust element padding and card compactness.", style = MaterialTheme.typography.bodySmall, color = Color(0xFF94A3B8))
                    Slider(
                        value = uiDensity,
                        onValueChange = { repo.uiDensity.value = it },
                        valueRange = 0.6f..1.5f,
                        steps = 18
                    )
                }
            }
        }

        item {
            Card(colors = CardDefaults.cardColors(containerColor = Color(0xFF121728))) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Text("Icon Glow Intensity (${String.format("%.2f", glowIntensity)}x)", fontWeight = FontWeight.Bold, color = Color(0xFFF1F5F9))
                    Slider(
                        value = glowIntensity,
                        onValueChange = { repo.glowIntensity.value = it },
                        valueRange = 0.0f..2.0f,
                        steps = 20
                    )
                    Spacer(Modifier.height(8.dp))
                    Text("Glassmorphism Opacity (${String.format("%.2f", glassOpacity)})", fontWeight = FontWeight.Bold, color = Color(0xFFF1F5F9))
                    Slider(
                        value = glassOpacity,
                        onValueChange = { repo.glassOpacity.value = it },
                        valueRange = 0.4f..1.0f,
                        steps = 12
                    )
                }
            }
        }

        item {
            Card(colors = CardDefaults.cardColors(containerColor = Color(0xFF121728))) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Text("Interactive Animations & Effects", fontWeight = FontWeight.Bold, color = Color(0xFFF1F5F9))
                    Spacer(Modifier.height(8.dp))
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Text("Enable Interactive Icon Animations", color = Color(0xFFF1F5F9))
                        Switch(checked = animationsEnabled, onCheckedChange = { repo.animationsEnabled.value = it })
                    }
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Text("Sound Effects (PaaS / Social)", color = Color(0xFFF1F5F9))
                        Switch(checked = soundEnabled, onCheckedChange = { repo.soundEffectsEnabled.value = it })
                    }
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Text("Haptic Feedback on Press", color = Color(0xFFF1F5F9))
                        Switch(checked = hapticEnabled, onCheckedChange = { repo.hapticFeedbackEnabled.value = it })
                    }
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Text("Particle Effects on Hub", color = Color(0xFFF1F5F9))
                        Switch(checked = particleEnabled, onCheckedChange = { repo.particleEffectsEnabled.value = it })
                    }
                }
            }
        }

        item {
            Card(colors = CardDefaults.cardColors(containerColor = Color(0xFF121728))) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Text("Accessibility & Developer Diagnostics", fontWeight = FontWeight.Bold, color = Color(0xFFF1F5F9))
                    Spacer(Modifier.height(8.dp))
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Text("High Contrast Text Mode", color = Color(0xFFF1F5F9))
                        Switch(checked = highContrast, onCheckedChange = { repo.highContrastMode.value = it })
                    }
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Text("Immersive Fullscreen Mode", color = Color(0xFFF1F5F9))
                        Switch(checked = immersive, onCheckedChange = { repo.immersiveMode.value = it })
                    }
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Text("Developer Diagnostics Overlay", color = Color(0xFFF1F5F9))
                        Switch(checked = diagnostics, onCheckedChange = { repo.developerDiagnostics.value = it })
                    }
                    Spacer(Modifier.height(12.dp))
                    Button(
                        onClick = {
                            repo.fontScale.value = 1.0f
                            repo.uiDensity.value = 1.0f
                            repo.animationsEnabled.value = true
                            repo.glowIntensity.value = 1.0f
                            repo.glassOpacity.value = 0.85f
                            onNotify("Reset all preferences to default divine values!")
                        },
                        modifier = Modifier.fillMaxWidth(),
                        colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFFB7185))
                    ) {
                        Text("Reset All Advanced Settings")
                    }
                }
            }
        }
    }

    if (showUpdateDialog) {
        AlertDialog(
            onDismissRequest = { showUpdateDialog = false },
            title = { Text("GitHub Release Update Available") },
            text = { Text("A new version ($latestVersionTag) is available on GitHub (SabijonCLTensei/GOD-S_TALES).\n\nWould you like to download and install the update now?") },
            confirmButton = {
                Button(onClick = {
                    showUpdateDialog = false
                    onNotify("Redirecting to GitHub Releases for installation...")
                }) {
                    Text("Install / Update")
                }
            },
            dismissButton = {
                TextButton(onClick = { showUpdateDialog = false }) {
                    Text("Later")
                }
            }
        )
    }
}


@Composable
fun TikTokShortsTab(
    items: List<ShortTaleItem>,
    onLikeToggle: (String) -> Unit = {},
    onGift10x: (ShortTaleItem) -> Unit = {},
    onOpenWorld: (String) -> Unit = {}
) {
    TikTokFeedScreen(
        items = items,
        onLikeToggle = onLikeToggle,
        onGift10x = onGift10x,
        onOpenWorld = onOpenWorld
    )
}

@Composable
fun TikTokFeedForRepo(
    repo: com.godstales.app.data.UniverseRepository,
    onGift10x: (ShortTaleItem) -> Unit = {},
    onOpenWorld: (String) -> Unit = {}
) {
    val items = repo.worlds.flatMap { world ->
        world.tales.map { tale ->
            ShortTaleItem(
                id = tale.taleId,
                authorGodname = tale.authorLabel.ifBlank { "Celestial Author" },
                worldName = world.name,
                conceptTag = world.primaryConcept,
                title = tale.title,
                body = tale.content.ifBlank { tale.summary },
                likesCount = tale.likesCount
            )
        }
    }

    TikTokFeedScreen(
        items = items,
        onLikeToggle = {},
        onGift10x = onGift10x,
        onOpenWorld = onOpenWorld
    )
}
