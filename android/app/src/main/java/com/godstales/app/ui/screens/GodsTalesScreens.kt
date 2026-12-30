package com.godstales.app.ui.screens

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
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
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import com.godstales.app.data.UniverseRepository
import com.godstales.app.model.BookmarkItem
import com.godstales.app.model.GodProfileResponse
import com.godstales.app.model.SearchResponse
import com.godstales.app.network.ApiClient
import com.godstales.app.ui.components.TuxBadge
import com.godstales.app.ui.components.TuxCard
import com.godstales.app.ui.components.TuxSegmentedPillRow
import com.godstales.app.ui.components.TuxStatColumn
import com.godstales.app.ui.components.TuxUnderlineTabBar
import com.godstales.app.ui.components.tuxTextFieldColors
import com.godstales.app.ui.theme.TuxColors
import com.godstales.app.ui.theme.TuxMotion
import com.godstales.app.ui.theme.TuxRadius
import com.godstales.app.ui.theme.TuxSpacing
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.isImeVisible
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import com.godstales.app.R
import com.godstales.app.data.SecureAuthStore

@Composable
fun LoginOrRegisterScreen(repo: UniverseRepository) {
    val scope = rememberCoroutineScope()
    val context = LocalContext.current
    var isRegister by remember { mutableStateOf(false) }
    var email by remember { mutableStateOf("") }
    var godname by remember { mutableStateOf("") }
    var weakness by remember { mutableStateOf("") }
    var domainName by remember { mutableStateOf("") }
    var selectedConcept by remember { mutableStateOf("Time") }
    var selectedConceptId by remember { mutableStateOf("") }
    var baseConcepts by remember { mutableStateOf<List<com.godstales.app.model.ConceptItem>>(emptyList()) }
    var showConceptMenu by remember { mutableStateOf(false) }
    var ageConfirmed by remember { mutableStateOf(false) }
    var privacyConsent by remember { mutableStateOf(false) }
    var termsConsent by remember { mutableStateOf(false) }
    var showServerDialog by remember { mutableStateOf(false) }
    var serverNotice by remember { mutableStateOf<String?>(null) }
    var savedAccounts by remember { mutableStateOf(SecureAuthStore.getSavedAccounts()) }
    val activeOrigin = ApiClient.apiOriginState.value

    LaunchedEffect(isRegister, activeOrigin) {
        if (isRegister && baseConcepts.isEmpty()) {
            val loaded = runCatching {
                ApiClient.service.getConcepts().concepts.filter { !it.isAdminOnly && it.conceptType.equals("BASE", ignoreCase = true) }
            }.getOrDefault(emptyList())
            if (loaded.isNotEmpty()) {
                baseConcepts = loaded
                if (selectedConceptId.isBlank()) {
                    selectedConceptId = loaded.first().id
                    selectedConcept = loaded.first().name
                }
            }
        }
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(TuxColors.BaseSurface)
            .safeDrawingPadding()
            .imePadding()
            .padding(horizontal = TuxSpacing.xxl),
        contentAlignment = Alignment.Center
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .widthIn(max = 420.dp)
                .verticalScroll(rememberScrollState())
                .padding(vertical = 16.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(TuxSpacing.md)
        ) {
            AsyncImage(
                model = R.drawable.gods_tales_logo,
                contentDescription = "GOD'S TALES Logo",
                contentScale = ContentScale.Fit,
                modifier = Modifier.size(96.dp)
            )
            Text(
                text = "GOD'S TALES",
                style = MaterialTheme.typography.displaySmall,
                color = TuxColors.AccentGold
            )
            Text(
                text = "Every God creates Worlds. Every Avatar enters a new story.",
                style = MaterialTheme.typography.bodySmall,
                color = TuxColors.TextSecondary
            )

            if (!isRegister && savedAccounts.isNotEmpty()) {
                Column(modifier = Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text(
                        "Saved Accounts on This Device",
                        style = MaterialTheme.typography.labelSmall,
                        color = TuxColors.TextTertiary
                    )
                    savedAccounts.forEach { acc ->
                        TuxCard(modifier = Modifier.fillMaxWidth(), contentPadding = PaddingValues(10.dp)) {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clickable {
                                        scope.launch {
                                            val ok = repo.restoreSavedAccount(acc.godId)
                                            if (!ok) {
                                                godname = acc.godname
                                                weakness = ""
                                            }
                                        }
                                    },
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.weight(1f)) {
                                    CosmicAvatar(name = acc.godname, avatarUrl = acc.avatarUrl, size = 38.dp)
                                    Spacer(Modifier.width(10.dp))
                                    Column {
                                        Text(acc.godname, color = TuxColors.TextPrimary, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                                        Text(acc.domainName.ifBlank { "Tap to enter" }, color = TuxColors.TextTertiary, fontSize = 11.sp, maxLines = 1)
                                    }
                                }
                                IconButton(
                                    onClick = { savedAccounts = SecureAuthStore.removeAccount(acc.godId) },
                                    modifier = Modifier.size(30.dp)
                                ) {
                                    Icon(Icons.Default.Close, contentDescription = "Remove", tint = TuxColors.TextTertiary, modifier = Modifier.size(16.dp))
                                }
                            }
                        }
                    }
                }
            }

            TuxSegmentedPillRow(
                options = listOf("LOGIN" to "Enter Domain", "REGISTER" to "Register"),
                selectedKey = if (isRegister) "REGISTER" else "LOGIN",
                onSelect = { isRegister = it == "REGISTER" }
            )

            TuxCard(modifier = Modifier.fillMaxWidth(), contentPadding = PaddingValues(TuxSpacing.lg)) {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    if (isRegister) {
                        OutlinedTextField(value = email, onValueChange = { email = it }, label = { Text("Email") }, colors = tuxTextFieldColors(), modifier = Modifier.fillMaxWidth(), singleLine = true)
                    }

                    OutlinedTextField(
                        value = godname,
                        onValueChange = { godname = it },
                        label = { Text(if (isRegister) "Godname" else "Godname or Email") },
                        colors = tuxTextFieldColors(),
                        modifier = Modifier.fillMaxWidth(),
                        singleLine = true
                    )
                    OutlinedTextField(
                        value = weakness,
                        onValueChange = { weakness = it },
                        label = { Text("Weakness (Password)") },
                        visualTransformation = PasswordVisualTransformation(),
                        colors = tuxTextFieldColors(),
                        modifier = Modifier.fillMaxWidth(),
                        singleLine = true
                    )

                    if (isRegister) {
                        OutlinedTextField(value = domainName, onValueChange = { domainName = it }, label = { Text("Domain Name") }, colors = tuxTextFieldColors(), modifier = Modifier.fillMaxWidth(), singleLine = true)
                        if (baseConcepts.isNotEmpty()) {
                            Box(modifier = Modifier.fillMaxWidth()) {
                                OutlinedButton(
                                    onClick = { showConceptMenu = true },
                                    shape = RoundedCornerShape(TuxRadius.sm),
                                    border = BorderStroke(1.dp, TuxColors.BorderControl),
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    Text("Primary Concept: $selectedConcept", color = TuxColors.TextPrimary, modifier = Modifier.weight(1f))
                                    Icon(Icons.Default.ArrowDropDown, contentDescription = null, tint = TuxColors.TextSecondary)
                                }
                                DropdownMenu(
                                    expanded = showConceptMenu,
                                    onDismissRequest = { showConceptMenu = false },
                                    containerColor = TuxColors.SurfaceVariant
                                ) {
                                    baseConcepts.forEach { c ->
                                        DropdownMenuItem(
                                            text = { Text(c.name) },
                                            onClick = {
                                                selectedConceptId = c.id
                                                selectedConcept = c.name
                                                showConceptMenu = false
                                            }
                                        )
                                    }
                                }
                            }
                        } else {
                            OutlinedTextField(value = selectedConcept, onValueChange = { selectedConcept = it; selectedConceptId = "" }, label = { Text("Primary Concept (Time, Fire, Water...)") }, colors = tuxTextFieldColors(), modifier = Modifier.fillMaxWidth(), singleLine = true)
                        }
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Checkbox(checked = ageConfirmed, onCheckedChange = { ageConfirmed = it })
                            Text("I confirm that I am 18 or older. Users under 18 are not accepted.", color = TuxColors.TextSecondary, fontSize = 12.sp)
                        }
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Checkbox(checked = privacyConsent, onCheckedChange = { privacyConsent = it })
                            Text(
                                "I agree to the Privacy Policy.",
                                color = TuxColors.AccentCyan,
                                fontSize = 12.sp,
                                modifier = Modifier.clickable {
                                    runCatching {
                                        context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("${ApiClient.PROD_WEB_ORIGIN}/legal/privacy.html")))
                                    }
                                }
                            )
                        }
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Checkbox(checked = termsConsent, onCheckedChange = { termsConsent = it })
                            Text(
                                "I agree to the Terms of Service.",
                                color = TuxColors.AccentCyan,
                                fontSize = 12.sp,
                                modifier = Modifier.clickable {
                                    runCatching {
                                        context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("${ApiClient.PROD_WEB_ORIGIN}/legal/terms.html")))
                                    }
                                }
                            )
                        }
                    }

                    repo.errorMessage.value?.let { err ->
                        Text(err, color = TuxColors.WarningCoral, style = MaterialTheme.typography.bodySmall)
                    }

                    Spacer(Modifier.height(4.dp))
                    Button(
                        onClick = {
                            if (isRegister) {
                                val emailClean = email.trim()
                                when {
                                    emailClean.isBlank() || !Regex("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$").matches(emailClean) -> {
                                        repo.errorMessage.value = "Please enter a valid email address."
                                        return@Button
                                    }
                                    godname.trim().length < 3 -> {
                                        repo.errorMessage.value = "Godname must be at least 3 characters."
                                        return@Button
                                    }
                                    weakness.length < 6 -> {
                                        repo.errorMessage.value = "Weakness must be at least 6 characters."
                                        return@Button
                                    }
                                    !ageConfirmed || !privacyConsent || !termsConsent -> {
                                        repo.errorMessage.value = "Please accept the 18+, Privacy Policy, and Terms checkboxes."
                                        return@Button
                                    }
                                }
                            } else if (godname.isBlank() || weakness.isBlank()) {
                                repo.errorMessage.value = "Please enter your Godname/Email and Weakness."
                                return@Button
                            }
                            scope.launch {
                                if (isRegister) {
                                    repo.registerLive(email, godname, weakness, domainName, selectedConcept, ageConfirmed, privacyConsent, termsConsent, selectedConceptId)
                                } else {
                                    repo.loginLive(godname, weakness)
                                }
                            }
                        },
                        enabled = !repo.isLoading.value,
                        shape = RoundedCornerShape(TuxRadius.pill),
                        colors = ButtonDefaults.buttonColors(
                            containerColor = TuxColors.AccentGold,
                            contentColor = TuxColors.CanvasBlack
                        ),
                        modifier = Modifier.fillMaxWidth().height(TuxSpacing.ButtonHeight)
                    ) {
                        Text(
                            if (repo.isLoading.value) "Connecting…" else if (isRegister) "Ascend & Enter" else "Enter Live Domain",
                            fontWeight = FontWeight.Bold
                        )
                    }
                }
            }

            TextButton(onClick = { repo.enterOfflineSandbox(godname) }) {
                Text("Open Offline Demo Sandbox", color = TuxColors.TextSecondary, style = MaterialTheme.typography.labelLarge)
            }
            TextButton(onClick = { showServerDialog = true }) {
                Icon(Icons.Default.Dns, contentDescription = null, tint = TuxColors.AccentCyan, modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(6.dp))
                Text(
                    text = "Server: ${activeOrigin.removePrefix("https://").removePrefix("http://")}",
                    color = TuxColors.AccentCyan,
                    style = MaterialTheme.typography.labelMedium,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }
            serverNotice?.let { msg ->
                Text(msg, color = TuxColors.AccentGold, style = MaterialTheme.typography.labelSmall)
            }
        }
    }

    if (showServerDialog) {
        AlertDialog(
            onDismissRequest = { showServerDialog = false },
            containerColor = TuxColors.ElevatedCard,
            title = { Text("Developer • Server Link") },
            text = {
                DeveloperServerCard(
                    onNotify = { serverNotice = it },
                    onApplied = { _, _ -> repo.errorMessage.value = null }
                )
            },
            confirmButton = {
                TextButton(onClick = { showServerDialog = false }) {
                    Text("Done", color = TuxColors.AccentGold)
                }
            }
        )
    }
}

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun UniverseHomeScaffold(
    repo: UniverseRepository,
    externalIntent: Intent? = null,
    onExternalIntentHandled: () -> Unit = {}
) {
    val scope = rememberCoroutineScope()
    // 0: Heavenly, 1: Worlds, 2: Arcade, 3: Social, 4: Domain, 5: DP Ledger, 6: Admin, 7: Settings, 8: Activity History
    var tabIndex by remember { mutableIntStateOf(0) }
    var heavenlySubMode by remember { mutableStateOf("FEED") }
    var statusMessage by remember { mutableStateOf<String?>(null) }

    var showSearch by remember { mutableStateOf(false) }
    var showNotifications by remember { mutableStateOf(false) }
    var showOverflow by remember { mutableStateOf(false) }
    var profileGodId by remember { mutableStateOf<String?>(null) }
    var deepLinkGameId by remember { mutableStateOf<String?>(null) }
    var deepLinkPostId by remember { mutableStateOf<String?>(null) }
    var activeLiveSession by remember { mutableStateOf<Map<String, Any>?>(null) }

    LaunchedEffect(externalIntent) {
        val routeIntent = externalIntent ?: return@LaunchedEffect
        val data = routeIntent.data
        val targetTab = routeIntent.getStringExtra("targetTab")
            .orEmpty()
            .ifBlank {
                data?.getQueryParameter("tab")
                    .orEmpty()
                    .ifBlank { data?.host.orEmpty().ifBlank { data?.pathSegments?.firstOrNull().orEmpty() } }
            }
            .uppercase()
        val targetId = routeIntent.getStringExtra("targetId")
            .orEmpty()
            .ifBlank {
                data?.getQueryParameter("targetId")
                    .orEmpty()
                    .ifBlank { data?.getQueryParameter("id").orEmpty().ifBlank { data?.pathSegments?.lastOrNull().orEmpty() } }
            }

        showNotifications = false
        showSearch = false
        showOverflow = false
        when (targetTab) {
            "WHISPERS" -> {
                repo.appMode.value = "CLASSIC"
                heavenlySubMode = "WHISPERS"
                tabIndex = 0
            }
            "SHORTS" -> {
                repo.appMode.value = "CLASSIC"
                heavenlySubMode = "SHORTS"
                tabIndex = 0
            }
            "GAMES", "GAME", "ARCADE" -> {
                deepLinkGameId = targetId.takeIf(String::isNotBlank)
                tabIndex = 2
            }
            "SOCIAL" -> tabIndex = 3
            "DP", "DIVINE_POWER" -> tabIndex = 5
            "ADMIN" -> tabIndex = if (repo.currentGod.value?.isAdmin == true) 6 else 0
            "WORLDS", "WORLD" -> {
                tabIndex = 1
                if (targetId.isNotBlank()) scope.launch { repo.loadWorldLive(targetId) }
            }
            "GOD", "PROFILE" -> if (targetId.isNotBlank()) profileGodId = targetId
            "POST", "HEAVENLY_POST" -> {
                repo.appMode.value = "CLASSIC"
                tabIndex = 0
                deepLinkPostId = targetId.takeIf(String::isNotBlank)
            }
            "LIVE", "LIVE_STREAM" -> if (targetId.isNotBlank()) {
                activeLiveSession = mapOf("stream_id" to targetId, "mode" to "VIEWER")
            }
            else -> {
                repo.appMode.value = "CLASSIC"
                heavenlySubMode = "FEED"
                tabIndex = 0
            }
        }
        onExternalIntentHandled()
    }

    // Full-screen edge-to-edge Live Room (checked before me ?: return so it never drops/crashes)
    if (activeLiveSession != null) {
        val sess = activeLiveSession!!
        val sId = sess["stream_id"]?.toString() ?: sess["streamId"]?.toString() ?: sess["id"]?.toString() ?: ""
        val liveMode = sess["mode"]?.toString() ?: "VIEWER"
        BackHandler {
            if (liveMode == "HOST" && sId.isNotBlank()) {
                scope.launch {
                    runCatching { repo.endLiveStream(sId) }
                    activeLiveSession = null
                }
            } else {
                activeLiveSession = null
            }
        }
        LiveStreamScreen(
            repo = repo,
            streamId = sId,
            mode = liveMode,
            hostGodId = sess["host_god_id"]?.toString() ?: sess["hostGodId"]?.toString(),
            hostGodName = sess["host_godname"]?.toString() ?: sess["hostGodName"]?.toString() ?: "Host",
            onClose = { activeLiveSession = null },
            onNotify = { statusMessage = it }
        )
        return
    }

    val me = repo.currentGod.value ?: return
    val scaffoldContext = LocalContext.current
    val unreadNotifs = repo.notifications.count { !it.isRead }
    val checkin = repo.checkinStatus.value
    val liveStatusTick = com.godstales.app.webrtc.WhisperCallManager.onLiveStatusEvent.value

    val goLivePermLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { grants ->
        val audioOk = grants[Manifest.permission.RECORD_AUDIO] == true
        if (!audioOk) {
            statusMessage = "Microphone permission is required to start a live broadcast."
        } else {
            scope.launch {
                runCatching {
                    val res = ApiClient.service.startLiveStream(mapOf("title" to "${me.godname}'s Live Broadcast"))
                    val s = res["stream"] as? Map<*, *>
                    val sid = s?.get("stream_id")?.toString() ?: ""
                    if (sid.isNotBlank()) {
                        activeLiveSession = mapOf("stream_id" to sid, "mode" to "HOST", "title" to "${me.godname}'s Live Broadcast")
                    }
                }.onFailure { statusMessage = it.message ?: "Failed to start live" }
            }
        }
    }

    val startLiveWithPermCheck: () -> Unit = {
        val camOk = ContextCompat.checkSelfPermission(scaffoldContext, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED
        val micOk = ContextCompat.checkSelfPermission(scaffoldContext, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED
        if (camOk && micOk) {
            scope.launch {
                runCatching {
                    val res = ApiClient.service.startLiveStream(mapOf("title" to "${me.godname}'s Live Broadcast"))
                    val s = res["stream"] as? Map<*, *>
                    val sid = s?.get("stream_id")?.toString() ?: ""
                    if (sid.isNotBlank()) {
                        activeLiveSession = mapOf("stream_id" to sid, "mode" to "HOST", "title" to "${me.godname}'s Live Broadcast")
                    }
                }.onFailure { statusMessage = it.message ?: "Failed to start live" }
            }
        } else {
            goLivePermLauncher.launch(arrayOf(Manifest.permission.CAMERA, Manifest.permission.RECORD_AUDIO))
        }
    }

    LaunchedEffect(liveStatusTick) {
        if (liveStatusTick > 0L && repo.isLiveMode.value) {
            runCatching { repo.refreshFypLive() }
        }
    }

    LaunchedEffect(Unit) {
        if (repo.isLiveMode.value) {
            scope.launch {
                runCatching { repo.refreshAllLive() }
            }
        }
    }

    // Auto-dismiss transient toast banner
    LaunchedEffect(statusMessage) {
        if (statusMessage != null) {
            delay(3800)
            statusMessage = null
        }
    }

    var showSavedAccountsDialog by remember { mutableStateOf(false) }
    var savedAccounts by remember { mutableStateOf(SecureAuthStore.getSavedAccounts()) }

    BackHandler(enabled = tabIndex != 0 || heavenlySubMode != "FEED" || repo.appMode.value != "CLASSIC") {
        when {
            tabIndex != 0 -> tabIndex = 0
            heavenlySubMode != "FEED" -> heavenlySubMode = "FEED"
            repo.appMode.value != "CLASSIC" -> {
                repo.appMode.value = "CLASSIC"
                repo.instagramMode.value = false
            }
        }
    }

    val overflowMenuButton: @Composable () -> Unit = {
        Box {
            IconButton(onClick = { showOverflow = true }) {
                Icon(Icons.Default.MoreVert, contentDescription = "More", tint = TuxColors.TextPrimary)
            }
            DropdownMenu(
                expanded = showOverflow,
                onDismissRequest = { showOverflow = false },
                containerColor = TuxColors.SurfaceVariant
            ) {
                DropdownMenuItem(
                    text = {
                        Text(
                            if (checkin.claimedToday) "Streak: ${checkin.streakCount}d (Claimed)" else "Daily Check-In (+5 DP)",
                            color = TuxColors.AccentGold
                        )
                    },
                    leadingIcon = { Icon(Icons.Default.LocalFireDepartment, null, tint = TuxColors.WarningCoral) },
                    onClick = {
                        showOverflow = false
                        scope.launch { statusMessage = repo.claimDailyCheckin() }
                    }
                )
                DropdownMenuItem(
                    text = { Text("Divine Power Ledger") },
                    leadingIcon = { Icon(Icons.Default.AutoAwesome, null, tint = TuxColors.AccentGold) },
                    onClick = { showOverflow = false; tabIndex = 5 }
                )
                if (me.isAdmin) {
                    DropdownMenuItem(
                        text = { Text("GOD Admin Console") },
                        leadingIcon = { Icon(Icons.Default.Shield, null, tint = TuxColors.AccentCyan) },
                        onClick = { showOverflow = false; tabIndex = 6 }
                    )
                }
                DropdownMenuItem(
                    text = { Text("Activity History & Analytics") },
                    leadingIcon = { Icon(Icons.Default.History, null, tint = TuxColors.AccentCyan) },
                    onClick = { showOverflow = false; tabIndex = 8 }
                )
                DropdownMenuItem(
                    text = { Text("Mode: Classic / Gram / Pantheon (${repo.appMode.value})") },
                    leadingIcon = { Icon(Icons.Default.AutoAwesome, null, tint = TuxColors.AccentGold) },
                    onClick = {
                        showOverflow = false
                        val next = when (repo.appMode.value) {
                            "CLASSIC" -> "GRAM"
                            "GRAM" -> "PANTHEON"
                            else -> "CLASSIC"
                        }
                        repo.setAppMode(next)
                        tabIndex = 0
                        statusMessage = "Switched to $next Mode"
                    }
                )
                DropdownMenuItem(
                    text = { Text("Appearance Settings") },
                    leadingIcon = { Icon(Icons.Default.Settings, null) },
                    onClick = { showOverflow = false; tabIndex = 7 }
                )
                HorizontalDivider(color = TuxColors.FillSubtle)
                DropdownMenuItem(
                    text = { Text("Leave Domain", color = TuxColors.WarningCoral) },
                    leadingIcon = { Icon(Icons.AutoMirrored.Filled.ExitToApp, null, tint = TuxColors.WarningCoral) },
                    onClick = { showOverflow = false; repo.logout() }
                )
            }
        }
    }

    Scaffold(
        containerColor = TuxColors.BaseSurface,
        contentWindowInsets = WindowInsets(0),
        topBar = {
            Surface(
                color = TuxColors.NavChrome,
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.statusBarsPadding()) {
                    if (tabIndex == 0 && repo.appMode.value == "CLASSIC") {
                        // Classic Feed Top Bar — Centered 4 primary destinations (Feed, Short, Discover, Whisper) + floating search
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(TuxSpacing.TopBarHeight)
                                .padding(horizontal = TuxSpacing.md),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Spacer(modifier = Modifier.width(48.dp))
                            Row(
                                modifier = Modifier.weight(1f),
                                horizontalArrangement = Arrangement.Center,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                val subModes = listOf("FEED" to "Feed", "SHORTS" to "Short", "DISCOVER" to "Discover", "WHISPERS" to "Whisper")
                                subModes.forEach { (modeKey, label) ->
                                    val isSelected = heavenlySubMode == modeKey
                                    Text(
                                        text = label,
                                        fontSize = 14.sp,
                                        fontWeight = if (isSelected) FontWeight.Bold else FontWeight.Medium,
                                        color = if (isSelected) TuxColors.AccentGold else TuxColors.TextSecondary,
                                        modifier = Modifier
                                            .clickable { heavenlySubMode = modeKey }
                                            .padding(horizontal = 10.dp, vertical = 6.dp)
                                    )
                                }
                            }
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                IconButton(onClick = { showSearch = true }, modifier = Modifier.size(44.dp)) {
                                    Icon(Icons.Default.Search, contentDescription = "Search", tint = TuxColors.TextPrimary)
                                }
                                overflowMenuButton()
                            }
                        }
                    } else if (tabIndex == 4) {
                        // Part 11.1: Domain Top Bar — Domain Name heading
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(TuxSpacing.TopBarHeight)
                                .padding(horizontal = TuxSpacing.md),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Text(
                                text = me.domainName,
                                style = MaterialTheme.typography.titleMedium,
                                color = TuxColors.AccentGold,
                                fontWeight = FontWeight.Bold,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                                modifier = Modifier.weight(1f)
                            )
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                IconButton(onClick = { showSavedAccountsDialog = true }) {
                                    Icon(Icons.Default.SwitchAccount, contentDescription = "Switch Account", tint = TuxColors.AccentCyan)
                                }
                                IconButton(onClick = { showSearch = true }) {
                                    Icon(Icons.Default.Search, contentDescription = "Search", tint = TuxColors.TextPrimary)
                                }
                                overflowMenuButton()
                            }
                        }
                    } else {
                        // Default top bar for other screens
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(TuxSpacing.TopBarHeight)
                                .padding(horizontal = TuxSpacing.md),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                modifier = Modifier.weight(1f).clickable { tabIndex = 4 }
                            ) {
                                CosmicAvatar(name = me.godname, avatarUrl = me.avatarUrl, concept = me.resolvedConcept, size = 34.dp)
                                Spacer(Modifier.width(10.dp))
                                Column {
                                    Text(
                                        text = if (repo.isLiveMode.value) me.domainName else "${me.domainName} (Sandbox)",
                                        style = MaterialTheme.typography.titleSmall,
                                        color = TuxColors.TextPrimary,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                    Text(
                                        text = "${me.godname} • ${me.dpBalance} DP",
                                        style = MaterialTheme.typography.labelSmall,
                                        color = TuxColors.AccentGold,
                                        maxLines = 1
                                    )
                                }
                            }

                            Row(verticalAlignment = Alignment.CenterVertically) {
                                IconButton(onClick = { showSearch = true }) {
                                    Icon(Icons.Default.Search, contentDescription = "Search", tint = TuxColors.TextPrimary)
                                }
                                IconButton(onClick = { showNotifications = true }) {
                                    BadgedBox(
                                        badge = {
                                            if (unreadNotifs > 0) {
                                                Badge(containerColor = TuxColors.AccentCrimson, contentColor = Color.White) {
                                                    Text(if (unreadNotifs > 99) "99+" else "$unreadNotifs", fontSize = 10.sp)
                                                }
                                            }
                                        }
                                    ) {
                                        Icon(Icons.Default.Notifications, contentDescription = "Alerts", tint = TuxColors.TextPrimary)
                                    }
                                }
                                overflowMenuButton()
                            }
                        }
                    }
                    HorizontalDivider(thickness = 1.dp, color = TuxColors.FillSubtle)
                }
            }
        },
        bottomBar = {
            val imeOpen = WindowInsets.isImeVisible
            if (!imeOpen) {
            Surface(
                color = TuxColors.CanvasBlack,
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.navigationBarsPadding()) {
                    HorizontalDivider(thickness = 1.dp, color = TuxColors.FillSubtle)
                    Row(
                        modifier = Modifier.fillMaxWidth().height(TuxSpacing.BottomBarHeight),
                        horizontalArrangement = Arrangement.SpaceEvenly,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        val navItems = listOf(
                            Triple(0, "Feed", Icons.Default.Explore),
                            Triple(1, "Worlds", Icons.Default.Public),
                            Triple(2, "Arcade", Icons.Default.SportsEsports),
                            Triple(3, "Social", Icons.Default.Group),
                            Triple(4, "Domain", Icons.Default.Home)
                        )
                        navItems.forEach { (idx, label, icon) ->
                            val selected = if (idx == 4) (tabIndex == 4 || tabIndex == 5) else tabIndex == idx
                            Column(
                                horizontalAlignment = Alignment.CenterHorizontally,
                                verticalArrangement = Arrangement.Center,
                                modifier = Modifier
                                    .weight(1f)
                                    .fillMaxHeight()
                                    .clickable {
                                        if (idx == 4 && tabIndex == 4) {
                                            showSavedAccountsDialog = true
                                        } else {
                                            tabIndex = idx
                                        }
                                    }
                            ) {
                                if (idx == 4) {
                                    Box(
                                        modifier = Modifier
                                            .border(
                                                width = if (selected) 2.dp else 0.dp,
                                                color = if (selected) TuxColors.AccentGold else Color.Transparent,
                                                shape = CircleShape
                                            )
                                            .padding(if (selected) 1.dp else 0.dp)
                                    ) {
                                        CosmicAvatar(name = me.godname, avatarUrl = me.avatarUrl, concept = me.resolvedConcept, size = 22.dp)
                                    }
                                } else {
                                    Icon(
                                        imageVector = icon,
                                        contentDescription = label,
                                        tint = if (selected) TuxColors.TextPrimary else TuxColors.TextTertiary,
                                        modifier = Modifier.size(23.dp)
                                    )
                                }
                                Spacer(Modifier.height(2.dp))
                                Text(
                                    text = label,
                                    fontSize = 10.sp,
                                    fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                                    color = if (selected) TuxColors.TextPrimary else TuxColors.TextTertiary,
                                    maxLines = 1
                                )
                            }
                        }
                    }
                }
            }
            }
        }
    ) { padding ->
        // Single clean inset consumption so screens never double-pad or jump behind the keyboard
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .consumeWindowInsets(padding)
        ) {
            when (tabIndex) {
                0 -> when (repo.appMode.value) {
                    "GRAM" -> InstagramModeScreen(
                        repo = repo,
                        onOpenGod = { profileGodId = it },
                        onOpenWorld = { wId ->
                            scope.launch { repo.loadWorldLive(wId) }
                            tabIndex = 1
                        },
                        onGoLive = startLiveWithPermCheck,
                        onWatchLive = { ls -> activeLiveSession = ls },
                        onOpenReels = { repo.appMode.value = "CLASSIC"; heavenlySubMode = "SHORTS" },
                        onExitGramMode = { repo.appMode.value = "CLASSIC"; repo.instagramMode.value = false },
                        onNotify = { statusMessage = it }
                    )
                    "PANTHEON" -> FacebookModeScreen(
                        repo = repo,
                        onOpenGod = { profileGodId = it },
                        onOpenWorld = { wId ->
                            scope.launch { repo.loadWorldLive(wId) }
                            tabIndex = 1
                        },
                        onOpenWhispers = { repo.appMode.value = "CLASSIC"; heavenlySubMode = "WHISPERS" },
                        onOpenSettings = { tabIndex = 7 },
                        onGoLive = startLiveWithPermCheck,
                        onNotify = { statusMessage = it }
                    )
                    else -> HeavenlySocialScreen(
                        repo = repo,
                        initialSubMode = heavenlySubMode,
                        onOpenGod = { profileGodId = it },
                        onOpenWorld = { wId ->
                            scope.launch { repo.loadWorldLive(wId) }
                            tabIndex = 1
                        },
                        onOpenLive = { session -> activeLiveSession = session },
                        onNotify = { statusMessage = it }
                    )
                }
                1 -> WorldsEnhancedScreen(repo) { statusMessage = it }
                2 -> GameArcadeScreen(repo, initialGameId = deepLinkGameId) { statusMessage = it }
                3 -> SocialScreen(repo, onOpenGod = { profileGodId = it }) { statusMessage = it }
                4 -> DomainTab(
                    repo = repo,
                    onOpenWorld = { wId ->
                        scope.launch { repo.loadWorldLive(wId) }
                        tabIndex = 1
                    },
                    onOpenArcade = { tabIndex = 2 },
                    onOpenDpLedger = { tabIndex = 5 },
                    onOpenConcepts = { tabIndex = 9 },
                    onNotify = { statusMessage = it }
                )
                5 -> DivinePowerTab(repo, onBack = { tabIndex = 4 }) { statusMessage = it }
                6 -> if (me.isAdmin) AdminGovernanceScreen(repo) { statusMessage = it }
                7 -> AdvancedSettingsTab(repo, onOpenActivityHistory = { tabIndex = 8 }, onOpenPrivacy = { tabIndex = 4 }) { statusMessage = it }
                8 -> ActivityHistoryScreen(
                    onOpenGod = { gId -> profileGodId = gId },
                    onOpenWorld = { wId ->
                        scope.launch { repo.loadWorldLive(wId) }
                        tabIndex = 1
                    },
                    onOpenArcade = { gameId ->
                        deepLinkGameId = gameId
                        tabIndex = 2
                    },
                    onOpenPost = { postId -> deepLinkPostId = postId },
                    onClose = { tabIndex = 7 },
                    onNotify = { statusMessage = it }
                )
                9 -> ConceptsScreen(repo, onBack = { tabIndex = 4 }) { statusMessage = it }
            }

            // Floating TUX Status Pill Toast
            AnimatedVisibility(
                visible = statusMessage != null,
                enter = fadeIn(androidx.compose.animation.core.tween(TuxMotion.FadeMs)) +
                    slideInVertically(androidx.compose.animation.core.tween(TuxMotion.SheetMs)) { -it },
                exit = fadeOut(androidx.compose.animation.core.tween(TuxMotion.FadeMs)) +
                    slideOutVertically(androidx.compose.animation.core.tween(TuxMotion.FadeMs)) { -it },
                modifier = Modifier.align(Alignment.TopCenter).padding(top = 12.dp, start = 16.dp, end = 16.dp)
            ) {
                Surface(
                    shape = RoundedCornerShape(TuxRadius.pill),
                    color = TuxColors.ElevatedCard.copy(alpha = 0.96f),
                    border = BorderStroke(1.dp, TuxColors.AccentGold.copy(alpha = 0.6f)),
                    modifier = Modifier.clickable { statusMessage = null }
                ) {
                    Text(
                        text = statusMessage.orEmpty(),
                        color = TuxColors.AccentGold,
                        style = MaterialTheme.typography.labelMedium,
                        modifier = Modifier.padding(horizontal = 16.dp, vertical = 10.dp),
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis
                    )
                }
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
            onNavigate = { targetTab, targetId ->
                showNotifications = false
                when (targetTab) {
                    "WHISPERS" -> { heavenlySubMode = "WHISPERS"; tabIndex = 0 }
                    "GAMES" -> tabIndex = 2
                    "SOCIAL" -> tabIndex = 3
                    "DP" -> tabIndex = 5
                    "ADMIN" -> if (me.isAdmin) tabIndex = 6 else tabIndex = 0
                    "WORLDS" -> {
                        if (!targetId.isNullOrBlank()) {
                            scope.launch { repo.loadWorldLive(targetId) }
                        }
                        tabIndex = 1
                    }
                    else -> { heavenlySubMode = "FEED"; tabIndex = 0 }
                }
            }
        )
    }

    deepLinkPostId?.let { pId ->
        DeepLinkPostDialog(
            postId = pId,
            onDismiss = { deepLinkPostId = null },
            onOpenGod = { gId -> deepLinkPostId = null; profileGodId = gId }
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
            onWatchLive = { sess ->
                profileGodId = null
                activeLiveSession = sess
            },
            onNotify = { statusMessage = it }
        )
    }

    if (showSavedAccountsDialog) {
        val accounts = SecureAuthStore.getSavedAccounts()
        AlertDialog(
            onDismissRequest = { showSavedAccountsDialog = false },
            containerColor = TuxColors.ElevatedCard,
            title = {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Default.SwitchAccount, contentDescription = null, tint = TuxColors.AccentGold)
                    Spacer(Modifier.width(8.dp))
                    Text("Account Switcher", color = TuxColors.AccentGold)
                }
            },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Switch between accounts on this device:", style = MaterialTheme.typography.bodySmall, color = TuxColors.TextSecondary)
                    accounts.forEach { acc ->
                        val isCurrent = acc.godId == me.id
                        TuxCard(
                            modifier = Modifier.fillMaxWidth().clickable {
                                if (!isCurrent) {
                                    showSavedAccountsDialog = false
                                    scope.launch {
                                        val ok = repo.restoreSavedAccount(acc.godId)
                                        if (ok) statusMessage = "Switched to ${acc.godname}"
                                        else statusMessage = "Session expired. Please sign in again."
                                    }
                                }
                            },
                            contentPadding = PaddingValues(10.dp)
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.weight(1f)) {
                                    CosmicAvatar(name = acc.godname, avatarUrl = acc.avatarUrl, size = 32.dp)
                                    Spacer(Modifier.width(10.dp))
                                    Column {
                                        Text(acc.godname, fontWeight = FontWeight.Bold, color = TuxColors.TextPrimary, fontSize = 14.sp)
                                        Text(acc.domainName, color = TuxColors.TextSecondary, fontSize = 11.sp)
                                    }
                                }
                                if (isCurrent) {
                                    TuxBadge(text = "Active", containerColor = TuxColors.AccentGold, textColor = Color.Black)
                                }
                            }
                        }
                    }
                    Button(
                        onClick = {
                            showSavedAccountsDialog = false
                            repo.logout()
                        },
                        colors = ButtonDefaults.buttonColors(containerColor = TuxColors.SurfaceInput, contentColor = TuxColors.WarningCoral),
                        modifier = Modifier.fillMaxWidth().padding(top = 4.dp)
                    ) {
                        Icon(Icons.Default.Add, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(6.dp))
                        Text("Add or Sign In Another Account")
                    }
                }
            },
            confirmButton = {
                TextButton(onClick = { showSavedAccountsDialog = false }) {
                    Text("Close", color = TuxColors.TextSecondary)
                }
            }
        )
    }
}

@Composable
fun DomainTab(
    repo: UniverseRepository,
    onOpenWorld: (String) -> Unit,
    onOpenArcade: () -> Unit,
    onOpenDpLedger: () -> Unit,
    onOpenConcepts: () -> Unit = {},
    onNotify: (String) -> Unit
) {
    val scope = rememberCoroutineScope()
    val me = repo.currentGod.value ?: return
    val renamePolicy = repo.dashboardPolicies.value["OD-05_DOMAIN_RENAME"]
    val freeEdits = (renamePolicy?.get("free_edits") as? Number)?.toInt() ?: 1
    val renameDpCost = (renamePolicy?.get("dp_cost") as? Number)?.toInt() ?: 500
    val renameAngelThreshold = (renamePolicy?.get("alt_angel_threshold") as? Number)?.toInt() ?: 50
    val isFreeRename = me.domainRenameCount < freeEdits
    var invAvatarName by remember { mutableStateOf("") }
    var subTab by remember { mutableIntStateOf(0) }
    var renameText by remember { mutableStateOf("") }
    var editBio by remember(me.bio) { mutableStateOf(me.bio) }
    var avatarUrl by remember(me.avatarUrl) { mutableStateOf(me.avatarUrl) }
    var coverUrl by remember(me.coverUrl) { mutableStateOf(me.coverUrl) }
    var auraTheme by remember(me.auraTheme) { mutableStateOf(me.auraTheme) }
    var profileVis by remember(me.profileVisibility) { mutableStateOf(me.profileVisibility) }
    var conceptVis by remember(me.conceptVisibility) { mutableStateOf(me.conceptVisibility) }
    var worldVis by remember(me.worldVisibility) { mutableStateOf(me.worldVisibility) }
    var followerVis by remember(me.followerVisibility) { mutableStateOf(me.followerVisibility) }
    var videoVis by remember(me.videoVisibility) { mutableStateOf(me.videoVisibility) }
    var likedVis by remember(me.likedVisibility) { mutableStateOf(me.likedVisibility) }
    var echoVis by remember(me.echoVisibility) { mutableStateOf(me.echoVisibility) }
    var followingVis by remember(me.followingVisibility) { mutableStateOf(me.followingVisibility) }
    var commentVis by remember(me.commentVisibility) { mutableStateOf(me.commentVisibility) }
    var activityVis by remember(me.activityVisibility) { mutableStateOf(me.activityVisibility) }
    var allowPm by remember(me.allowPmFrom) { mutableStateOf(me.allowPmFrom) }
    var vaultFilter by remember { mutableStateOf("ALL") }
    var previewBookmark by remember { mutableStateOf<BookmarkItem?>(null) }

    Column(modifier = Modifier.fillMaxSize().background(TuxColors.BaseSurface)) {
        // Unified TUX Profile Header
        Column(
            modifier = Modifier.fillMaxWidth().padding(horizontal = TuxSpacing.lg, vertical = TuxSpacing.sm),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            if (me.coverUrl.isNotBlank()) {
                AsyncImage(
                    model = ApiClient.resolveMediaUrl(me.coverUrl),
                    contentDescription = "Domain cover",
                    contentScale = ContentScale.Crop,
                    modifier = Modifier.fillMaxWidth().height(92.dp).clip(RoundedCornerShape(TuxRadius.md))
                )
            }
            CosmicAvatar(name = me.godname, avatarUrl = me.avatarUrl, concept = me.resolvedConcept, size = 72.dp, showStoryRing = true)
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                Text(me.godname, style = MaterialTheme.typography.titleLarge, color = TuxColors.TextPrimary)
                Text("${me.domainName} • ${me.auraTheme.replace("_", " ")}", style = MaterialTheme.typography.labelSmall, color = TuxColors.AccentCyan)
                if (me.bio.isNotBlank()) {
                    Text(me.bio, style = MaterialTheme.typography.bodySmall, color = TuxColors.TextSecondary, maxLines = 2, overflow = TextOverflow.Ellipsis)
                }
            }

            // 3-Column Stats Bar
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceEvenly) {
                TuxStatColumn("${me.dpBalance}", "DP", valueColor = TuxColors.AccentGold, onClick = onOpenDpLedger)
                TuxStatColumn("${me.angelCount}", "Angels")
                TuxStatColumn("${me.neighborCount}", "Neighbors")
            }

            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Button(
                    onClick = onOpenDpLedger,
                    shape = RoundedCornerShape(TuxRadius.pill),
                    colors = ButtonDefaults.buttonColors(containerColor = TuxColors.AccentGold, contentColor = TuxColors.CanvasBlack),
                    modifier = Modifier.height(38.dp),
                    contentPadding = PaddingValues(horizontal = 16.dp)
                ) {
                    Text("10:100 DP Ledger", style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.Bold)
                }
                OutlinedButton(
                    onClick = onOpenConcepts,
                    shape = RoundedCornerShape(TuxRadius.pill),
                    border = BorderStroke(1.dp, TuxColors.AccentCyan.copy(alpha = 0.6f)),
                    modifier = Modifier.height(38.dp),
                    contentPadding = PaddingValues(horizontal = 12.dp)
                ) {
                    Text("Concepts", style = MaterialTheme.typography.labelMedium, color = TuxColors.AccentCyan)
                }
                OutlinedButton(
                    onClick = { scope.launch { onNotify(repo.claimDailyCheckin()) } },
                    shape = RoundedCornerShape(TuxRadius.pill),
                    border = BorderStroke(1.dp, TuxColors.BorderControl),
                    modifier = Modifier.height(38.dp),
                    contentPadding = PaddingValues(horizontal = 12.dp)
                ) {
                    Text("Daily +5", style = MaterialTheme.typography.labelMedium)
                }
            }
        }

        TuxUnderlineTabBar(
            tabs = listOf("Vault (${repo.bookmarks.size})", "Concepts", "Edit & Privacy"),
            selectedIndex = subTab,
            onSelect = { subTab = it }
        )

        LazyColumn(
            modifier = Modifier.weight(1f).fillMaxWidth(),
            contentPadding = PaddingValues(TuxSpacing.lg),
            verticalArrangement = Arrangement.spacedBy(TuxSpacing.sm)
        ) {
            when (subTab) {
                0 -> {
                    item {
                        LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            items(listOf("ALL" to "All", "VIDEO" to "Videos", "IMAGE" to "Photos", "HEAVENLY_POST" to "Posts", "MEDIA" to "World Media", "TALE" to "Tales", "GAME" to "Games")) { (k, lbl) ->
                                FilterChip(
                                    selected = vaultFilter == k,
                                    onClick = { vaultFilter = k },
                                    label = { Text(lbl, fontSize = 11.sp) }
                                )
                            }
                        }
                    }
                    val shownBookmarks = repo.bookmarks.filter { bm ->
                        when (vaultFilter) {
                            "ALL" -> true
                            "VIDEO", "IMAGE" -> bm.mediaType.equals(vaultFilter, ignoreCase = true)
                            else -> bm.targetType.equals(vaultFilter, ignoreCase = true)
                        }
                    }
                    if (shownBookmarks.isEmpty()) {
                        item {
                            Text(
                                if (repo.bookmarks.isEmpty()) "Tap Save on any Feed post or Short to store it in your Vault."
                                else "No saved items match this filter.",
                                color = TuxColors.TextTertiary
                            )
                        }
                    } else {
                        items(shownBookmarks, key = { it.bookmarkId.ifBlank { "${it.targetType}:${it.targetId}" } }) { bm ->
                            val isVideo = !bm.isUnavailable && bm.mediaType.equals("VIDEO", ignoreCase = true) && bm.mediaUrl.isNotBlank()
                            TuxCard(
                                modifier = Modifier.fillMaxWidth(),
                                onClick = {
                                    when {
                                        bm.isUnavailable -> previewBookmark = bm
                                        bm.targetType == "GAME" -> onOpenArcade()
                                        bm.targetType == "TALE" -> {
                                            val wId = bm.worldId ?: repo.fypTales.find { it.taleId == bm.targetId }?.worldId
                                            if (wId != null) onOpenWorld(wId) else previewBookmark = bm
                                        }
                                        else -> previewBookmark = bm
                                    }
                                }
                            ) {
                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                    Column(Modifier.weight(1f)) {
                                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                                            TuxBadge(
                                                text = bm.mediaType.ifBlank { bm.targetType },
                                                textColor = if (isVideo) TuxColors.AccentCyan else TuxColors.AccentGold,
                                                containerColor = if (isVideo) TuxColors.AccentCyanDim else TuxColors.AccentGoldDim
                                            )
                                            if (bm.isUnavailable) {
                                                TuxBadge(text = "Unavailable", textColor = TuxColors.WarningCoral, containerColor = TuxColors.FillSubtle)
                                            }
                                        }
                                        Spacer(Modifier.height(4.dp))
                                        Text(bm.title, fontWeight = FontWeight.SemiBold, color = TuxColors.TextPrimary)
                                        Text(
                                            buildString {
                                                if (bm.authorGodname.isNotBlank()) append("@${bm.authorGodname}")
                                                else append(bm.subtitle)
                                                if (bm.worldName.isNotBlank()) append(" • ${bm.worldName}")
                                            },
                                            style = MaterialTheme.typography.labelSmall,
                                            color = TuxColors.TextTertiary
                                        )
                                    }
                                    Row(verticalAlignment = Alignment.CenterVertically) {
                                        if (isVideo) {
                                            IconButton(onClick = { previewBookmark = bm }) {
                                                Icon(Icons.Default.PlayArrow, contentDescription = "Watch video", tint = TuxColors.AccentGold)
                                            }
                                        }
                                        TextButton(onClick = {
                                            scope.launch { onNotify(repo.toggleBookmark(bm.targetType, bm.targetId, bm.title, bm.subtitle)) }
                                        }) { Text("Remove", color = TuxColors.AccentCrimson) }
                                    }
                                }
                            }
                        }
                    }
                }

                1 -> item {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        TuxCard(modifier = Modifier.fillMaxWidth()) {
                            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                    Text("Owned Concepts", style = MaterialTheme.typography.titleSmall, color = TuxColors.AccentCyan)
                                    TextButton(onClick = onOpenConcepts) { Text("Synthesize / Dictionary →", color = TuxColors.AccentGold, fontSize = 11.sp) }
                                }
                                LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                    items(repo.ownedConcepts) { c ->
                                        TuxBadge(text = c, textColor = TuxColors.AccentGold, containerColor = TuxColors.AccentGoldDim)
                                    }
                                }
                                if (repo.angelLinkedConcepts.isNotEmpty()) {
                                    Spacer(Modifier.height(6.dp))
                                    Text("Angel-Linked Concepts", style = MaterialTheme.typography.titleSmall, color = TuxColors.TextSecondary)
                                    repo.angelLinkedConcepts.forEach { link ->
                                        Text("• $link", style = MaterialTheme.typography.bodySmall, color = TuxColors.TextHigh)
                                    }
                                }
                                if (repo.domainHistory.isNotEmpty()) {
                                    HorizontalDivider(Modifier.padding(vertical = 4.dp), color = TuxColors.FillSubtle)
                                    Text("Domain Name History", style = MaterialTheme.typography.titleSmall, color = TuxColors.TextSecondary)
                                    repo.domainHistory.forEach { h ->
                                        val costText = if (h.dpCost > 0) "${h.dpCost.toInt()} DP" else "Free / Threshold"
                                        Text("${h.oldDomainName} → ${h.newDomainName} ($costText)", style = MaterialTheme.typography.bodySmall, color = TuxColors.TextTertiary)
                                    }
                                }
                            }
                        }

                        if (repo.pendingInvitations.isNotEmpty()) {
                            TuxCard(modifier = Modifier.fillMaxWidth(), borderColor = TuxColors.AccentGold.copy(alpha = 0.45f)) {
                                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                    Text("Pending World Invitations (${repo.pendingInvitations.size})", style = MaterialTheme.typography.titleSmall, color = TuxColors.AccentGold)
                                    OutlinedTextField(
                                        value = invAvatarName,
                                        onValueChange = { invAvatarName = it },
                                        label = { Text("Avatar Name (optional for Accept)") },
                                        singleLine = true,
                                        colors = tuxTextFieldColors(),
                                        modifier = Modifier.fillMaxWidth()
                                    )
                                    repo.pendingInvitations.forEach { inv ->
                                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                            Column(Modifier.weight(1f)) {
                                                Text(inv.worldName, fontWeight = FontWeight.Bold, color = TuxColors.TextPrimary)
                                                Text("Invited by ${inv.inviterGodname}", style = MaterialTheme.typography.labelSmall, color = TuxColors.TextTertiary)
                                            }
                                            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                                Button(
                                                    onClick = {
                                                        scope.launch {
                                                            onNotify(repo.respondWorldInvitation(inv.worldId, inv.invitationId, "ACCEPTED", invAvatarName))
                                                            invAvatarName = ""
                                                        }
                                                    },
                                                    shape = RoundedCornerShape(TuxRadius.pill),
                                                    colors = ButtonDefaults.buttonColors(containerColor = TuxColors.SuccessEmerald, contentColor = TuxColors.CanvasBlack),
                                                    contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp),
                                                    modifier = Modifier.height(32.dp)
                                                ) { Text("Accept", fontSize = 11.sp) }
                                                OutlinedButton(
                                                    onClick = {
                                                        scope.launch { onNotify(repo.respondWorldInvitation(inv.worldId, inv.invitationId, "DECLINED")) }
                                                    },
                                                    shape = RoundedCornerShape(TuxRadius.pill),
                                                    contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp),
                                                    modifier = Modifier.height(32.dp)
                                                ) { Text("Decline", fontSize = 11.sp) }
                                            }
                                        }
                                    }
                                }
                            }
                        }

                        TuxCard(modifier = Modifier.fillMaxWidth()) {
                            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                Text("My Worlds & My Avatars", style = MaterialTheme.typography.titleSmall, color = TuxColors.AccentGold)
                                if (repo.myWorlds.isEmpty() && repo.myAvatars.isEmpty()) {
                                    Text("You haven't created a World or Avatar yet.", style = MaterialTheme.typography.bodySmall, color = TuxColors.TextTertiary)
                                }
                                repo.myWorlds.forEach { w ->
                                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                        Column(Modifier.weight(1f)) {
                                            Text(w.name, fontWeight = FontWeight.Bold, color = TuxColors.TextPrimary)
                                            Text("Creator • ${w.status} • ${w.memberCount} Avatars", style = MaterialTheme.typography.labelSmall, color = TuxColors.TextTertiary)
                                        }
                                        TextButton(onClick = { onOpenWorld(w.id) }) { Text("Open", color = TuxColors.AccentCyan) }
                                    }
                                }
                                repo.myAvatars.forEach { a ->
                                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                        Column(Modifier.weight(1f)) {
                                            Text("${a.avatarName} in ${a.worldName}", fontWeight = FontWeight.SemiBold, color = TuxColors.TextPrimary, fontSize = 13.sp)
                                            Text(
                                                "${a.roleName ?: "Pending"} • ${if (a.isIdentityRevealed) "Revealed" else "Anonymous"}",
                                                style = MaterialTheme.typography.labelSmall,
                                                color = TuxColors.TextTertiary
                                            )
                                        }
                                        TextButton(onClick = { onOpenWorld(a.worldId) }) { Text("Enter", color = TuxColors.AccentGold) }
                                    }
                                }
                            }
                        }
                    }
                }

                2 -> {
                    item {
                        TuxCard(modifier = Modifier.fillMaxWidth()) {
                            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                                Text("Rename Domain", style = MaterialTheme.typography.titleSmall, color = TuxColors.AccentGold)
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                                    OutlinedTextField(value = renameText, onValueChange = { renameText = it }, label = { Text("New Domain Name") }, colors = tuxTextFieldColors(), modifier = Modifier.weight(1f), singleLine = true)
                                    Button(
                                        onClick = {
                                            if (renameText.isBlank()) return@Button
                                            scope.launch {
                                                onNotify(repo.renameDomain(renameText.trim()))
                                                renameText = ""
                                            }
                                        },
                                        shape = RoundedCornerShape(TuxRadius.pill),
                                        colors = ButtonDefaults.buttonColors(containerColor = TuxColors.AccentGold, contentColor = TuxColors.CanvasBlack)
                                    ) { Text(if (isFreeRename) "Rename (Free)" else "Rename ($renameDpCost DP)", fontSize = 12.sp) }
                                }
                                Text(
                                    if (isFreeRename) "Your first rename is free. After that: $renameDpCost DP or $renameAngelThreshold Angels."
                                    else "Cost: $renameDpCost DP or $renameAngelThreshold Angels threshold.",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = TuxColors.TextTertiary
                                )
                            }
                        }
                    }
                    item {
                        TuxCard(modifier = Modifier.fillMaxWidth()) {
                            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                                Text("Visuals & Privacy", style = MaterialTheme.typography.titleSmall, color = TuxColors.AccentGold)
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
                                OutlinedTextField(value = editBio, onValueChange = { editBio = it }, label = { Text("Bio") }, colors = tuxTextFieldColors(), modifier = Modifier.fillMaxWidth())
                                LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                    listOf("CELESTIAL_GOLD", "ASTRAL_INDIGO", "SOLAR_EMBER", "ABYSSAL_CYAN").forEach { theme ->
                                        item { FilterChip(selected = auraTheme == theme, onClick = { auraTheme = theme }, label = { Text(theme.replace("_", " "), style = MaterialTheme.typography.labelSmall) }) }
                                    }
                                }
                                TuxSegmentedPillRow(
                                    options = listOf("EVERYONE" to "PM: All", "NEIGHBORS" to "Neighbors", "NONE" to "None"),
                                    selectedKey = allowPm,
                                    onSelect = { allowPm = it }
                                )
                                Text("Profile Visibility", style = MaterialTheme.typography.labelSmall, color = TuxColors.TextSecondary)
                                TuxSegmentedPillRow(
                                    options = listOf("PUBLIC" to "Public", "NEIGHBORS" to "Neighbors", "PRIVATE" to "Private"),
                                    selectedKey = profileVis,
                                    onSelect = { profileVis = it }
                                )
                                Text("Concepts Visibility", style = MaterialTheme.typography.labelSmall, color = TuxColors.TextSecondary)
                                TuxSegmentedPillRow(
                                    options = listOf("PUBLIC" to "Public", "NEIGHBORS" to "Neighbors", "PRIVATE" to "Private"),
                                    selectedKey = conceptVis,
                                    onSelect = { conceptVis = it }
                                )
                                Text("Worlds Visibility", style = MaterialTheme.typography.labelSmall, color = TuxColors.TextSecondary)
                                TuxSegmentedPillRow(
                                    options = listOf("PUBLIC" to "Public", "NEIGHBORS" to "Neighbors", "PRIVATE" to "Private"),
                                    selectedKey = worldVis,
                                    onSelect = { worldVis = it }
                                )
                                Text("Angel Count Visibility", style = MaterialTheme.typography.labelSmall, color = TuxColors.TextSecondary)
                                TuxSegmentedPillRow(
                                    options = listOf("PUBLIC" to "Public", "NEIGHBORS" to "Neighbors", "PRIVATE" to "Private"),
                                    selectedKey = followerVis,
                                    onSelect = { followerVis = it }
                                )
                                Text("Videos Visibility", style = MaterialTheme.typography.labelSmall, color = TuxColors.TextSecondary)
                                TuxSegmentedPillRow(
                                    options = listOf("PUBLIC" to "Public", "NEIGHBORS" to "Followers", "PRIVATE" to "Private"),
                                    selectedKey = videoVis,
                                    onSelect = { videoVis = it }
                                )
                                Text("Liked Content Visibility (Default: Private)", style = MaterialTheme.typography.labelSmall, color = TuxColors.TextSecondary)
                                TuxSegmentedPillRow(
                                    options = listOf("PRIVATE" to "Private", "NEIGHBORS" to "Followers", "PUBLIC" to "Public"),
                                    selectedKey = likedVis,
                                    onSelect = { likedVis = it }
                                )
                                Text("Echoes / Reposts Visibility", style = MaterialTheme.typography.labelSmall, color = TuxColors.TextSecondary)
                                TuxSegmentedPillRow(
                                    options = listOf("PUBLIC" to "Public", "NEIGHBORS" to "Followers", "PRIVATE" to "Private"),
                                    selectedKey = echoVis,
                                    onSelect = { echoVis = it }
                                )
                                Text("Following Visibility", style = MaterialTheme.typography.labelSmall, color = TuxColors.TextSecondary)
                                TuxSegmentedPillRow(
                                    options = listOf("PUBLIC" to "Public", "NEIGHBORS" to "Followers", "PRIVATE" to "Private"),
                                    selectedKey = followingVis,
                                    onSelect = { followingVis = it }
                                )
                                Text("Comments Visibility", style = MaterialTheme.typography.labelSmall, color = TuxColors.TextSecondary)
                                TuxSegmentedPillRow(
                                    options = listOf("PUBLIC" to "Public", "NEIGHBORS" to "Followers", "PRIVATE" to "Private"),
                                    selectedKey = commentVis,
                                    onSelect = { commentVis = it }
                                )
                                Text("Activity Visibility (Default: Private)", style = MaterialTheme.typography.labelSmall, color = TuxColors.TextSecondary)
                                TuxSegmentedPillRow(
                                    options = listOf("PRIVATE" to "Private", "NEIGHBORS" to "Followers", "PUBLIC" to "Public"),
                                    selectedKey = activityVis,
                                    onSelect = { activityVis = it }
                                )
                                Button(
                                    onClick = {
                                        scope.launch {
                                            onNotify(
                                                repo.updateDomainProfile(
                                                    editBio, avatarUrl, coverUrl, auraTheme, profileVis, allowPm,
                                                    videoVis, likedVis, echoVis, followingVis, commentVis, activityVis,
                                                    conceptVis, worldVis, followerVis
                                                )
                                            )
                                        }
                                    },
                                    shape = RoundedCornerShape(TuxRadius.pill),
                                    colors = ButtonDefaults.buttonColors(containerColor = TuxColors.AccentGold, contentColor = TuxColors.CanvasBlack),
                                    modifier = Modifier.fillMaxWidth().height(TuxSpacing.ButtonHeight)
                                ) { Text("Save Profile & Privacy", fontWeight = FontWeight.Bold) }
                            }
                        }
                    }
                }
            }
        }
    }

    previewBookmark?.let { bm ->
        SavedBookmarkPlayerDialog(
            bookmark = bm,
            repo = repo,
            onDismiss = { previewBookmark = null },
            onOpenWorld = { wId ->
                previewBookmark = null
                onOpenWorld(wId)
            },
            onRemove = {
                scope.launch {
                    onNotify(repo.toggleBookmark(bm.targetType, bm.targetId, bm.title, bm.subtitle))
                    previewBookmark = null
                }
            }
        )
    }
}

@Composable
fun DivinePowerTab(repo: UniverseRepository, onBack: () -> Unit, onNotify: (String) -> Unit) {
    val scope = rememberCoroutineScope()
    val me = repo.currentGod.value ?: return
    val recipients = repo.fypGods.filter { it.id != me.id }
    val giftPolicy = repo.giftPolicy.value
    val minSpend = (giftPolicy["min_spend"] as? Number)?.toDouble() ?: 1.0
    val maxPerTx = (giftPolicy["max_per_tx"] as? Number)?.toDouble() ?: 100.0
    val multiplier = (giftPolicy["multiplier"] as? Number)?.toDouble() ?: 10.0
    val dailyCap = (giftPolicy["daily_cap"] as? Number)?.toDouble() ?: 500.0
    var selectedIdx by remember { mutableIntStateOf(0) }
    var showRecipientPicker by remember { mutableStateOf(false) }
    var spendText by remember { mutableStateOf("10") }
    var giftNote by remember { mutableStateOf("") }
    var sendingGift by remember { mutableStateOf(false) }
    var purchasingPkg by remember { mutableStateOf<String?>(null) }
    val previewSpend = spendText.toDoubleOrNull() ?: 0.0
    val purchaseContext = LocalContext.current

    LazyColumn(
        modifier = Modifier.fillMaxSize().background(TuxColors.BaseSurface),
        contentPadding = PaddingValues(TuxSpacing.lg),
        verticalArrangement = Arrangement.spacedBy(TuxSpacing.md)
    ) {
        item {
            TextButton(onClick = onBack, contentPadding = PaddingValues(0.dp)) {
                Text("← Back to Domain", color = TuxColors.AccentCyan)
            }

            // Styled Balance & Daily Cap Card
            TuxCard(modifier = Modifier.fillMaxWidth(), borderColor = TuxColors.AccentGold.copy(alpha = 0.55f)) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Column {
                        Text("DIVINE POWER BALANCE", style = MaterialTheme.typography.labelSmall, color = TuxColors.TextTertiary)
                        Text("${String.format("%.1f", me.dpBalance)} DP", style = MaterialTheme.typography.headlineSmall, color = TuxColors.AccentGold, fontWeight = FontWeight.ExtraBold)
                    }
                    TuxBadge(
                        text = "Daily Cap: ${dailyCap.toInt()} DP",
                        textColor = TuxColors.AccentCyan,
                        containerColor = TuxColors.AccentCyanDim
                    )
                }
            }

            // Buy DP Section (Dynamic server-verified packages, test-mode only)
            TuxCard(modifier = Modifier.fillMaxWidth(), borderColor = TuxColors.AccentGold) {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(Icons.Default.AutoAwesome, contentDescription = null, tint = TuxColors.AccentGold)
                            Spacer(Modifier.width(8.dp))
                            Text("Buy Divine Power (DP)", style = MaterialTheme.typography.titleMedium, color = TuxColors.AccentGold)
                        }
                        TuxBadge(
                            text = when {
                                repo.dpLiveKeyBlocked.value -> "Live Key Blocked"
                                repo.dpProviderConfigured.value -> "Test Mode Ready"
                                else -> "PENDING Only"
                            },
                            textColor = if (repo.dpProviderConfigured.value) TuxColors.SuccessEmerald else TuxColors.WarningCoral,
                            containerColor = TuxColors.FillSubtle
                        )
                    }
                    Text(
                        "DP is credited ONLY after a signed server-side test webhook confirms payment. Orders stay PENDING until verified.",
                        style = MaterialTheme.typography.bodySmall,
                        color = TuxColors.TextSecondary
                    )
                    if (repo.dpPackages.isEmpty()) {
                        Text("No DP packages loaded from server yet.", style = MaterialTheme.typography.bodySmall, color = TuxColors.TextTertiary)
                    } else {
                        repo.dpPackages.forEach { pkg ->
                            val isBusy = purchasingPkg == pkg.packageId
                            OutlinedButton(
                                onClick = {
                                    if (purchasingPkg != null) return@OutlinedButton
                                    scope.launch {
                                        purchasingPkg = pkg.packageId
                                        runCatching {
                                            val res = ApiClient.service.initiateDpPurchase(mapOf("package_id" to pkg.packageId))
                                            val checkoutUrl = res["checkout_url"]?.toString()?.takeIf { it.isNotBlank() }
                                            if (checkoutUrl != null) {
                                                purchaseContext.startActivity(
                                                    Intent(Intent.ACTION_VIEW, Uri.parse(checkoutUrl)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                                                )
                                                onNotify("Test checkout opened. DP credits only after verified payment webhook.")
                                            } else {
                                                onNotify(res["message"]?.toString() ?: "Purchase order recorded as PENDING.")
                                            }
                                            repo.refreshAllLive()
                                        }.onFailure { onNotify(it.message ?: "Failed to initiate purchase") }
                                        purchasingPkg = null
                                    }
                                },
                                enabled = purchasingPkg == null,
                                shape = RoundedCornerShape(TuxRadius.pill),
                                border = BorderStroke(1.dp, TuxColors.AccentGold.copy(alpha = 0.6f)),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                    Column(horizontalAlignment = Alignment.Start) {
                                        Text(
                                            pkg.title.ifBlank { "${pkg.dpAmount.toInt()} DP" },
                                            fontWeight = FontWeight.Bold,
                                            color = TuxColors.TextPrimary
                                        )
                                        if (pkg.description.isNotBlank()) {
                                            Text(pkg.description, fontSize = 10.sp, color = TuxColors.TextTertiary)
                                        }
                                    }
                                    Text(
                                        if (isBusy) "Creating…" else "₱${String.format("%.2f", pkg.phpAmount)} PHP",
                                        fontWeight = FontWeight.Bold,
                                        color = TuxColors.AccentGold
                                    )
                                }
                            }
                        }
                    }
                }
            }

            // 10:100 Gift Engine with caps, blessing note & breakdown
            TuxCard(modifier = Modifier.fillMaxWidth(), borderColor = TuxColors.AccentGold.copy(alpha = 0.35f)) {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("10:100 DP Gifting Engine", style = MaterialTheme.typography.titleMedium, color = TuxColors.AccentGold)
                    Text(
                        "Spend ${String.format("%.0f", previewSpend)} DP → Recipient receives ${String.format("%.0f", previewSpend * multiplier)} DP (+${String.format("%.0f", previewSpend * (multiplier - 1.0))} newly issued).",
                        style = MaterialTheme.typography.bodySmall,
                        color = TuxColors.TextSecondary
                    )
                    if (recipients.isNotEmpty()) {
                        val target = recipients[selectedIdx % recipients.size]
                        OutlinedButton(
                            onClick = { showRecipientPicker = true },
                            shape = RoundedCornerShape(TuxRadius.pill),
                            border = BorderStroke(1.dp, TuxColors.BorderControl),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text("Recipient: ${target.godname}  (Change)")
                        }
                        OutlinedTextField(
                            value = spendText,
                            onValueChange = { spendText = it },
                            label = { Text("Spend DP (${minSpend.toInt()}–${maxPerTx.toInt()})") },
                            colors = tuxTextFieldColors(),
                            modifier = Modifier.fillMaxWidth(),
                            singleLine = true
                        )
                        OutlinedTextField(
                            value = giftNote,
                            onValueChange = { giftNote = it },
                            label = { Text("Blessing Note (optional)") },
                            colors = tuxTextFieldColors(),
                            modifier = Modifier.fillMaxWidth(),
                            singleLine = true
                        )
                        Button(
                            onClick = {
                                if (sendingGift) return@Button
                                val amt = spendText.toDoubleOrNull()
                                if (amt == null || amt < minSpend || amt > maxPerTx) {
                                    onNotify("Enter a valid DP amount between ${minSpend.toInt()} and ${maxPerTx.toInt()}.")
                                    return@Button
                                }
                                scope.launch {
                                    sendingGift = true
                                    onNotify(repo.sendGift10x(target, amt, giftNote))
                                    giftNote = ""
                                    sendingGift = false
                                }
                            },
                            enabled = !sendingGift,
                            shape = RoundedCornerShape(TuxRadius.pill),
                            colors = ButtonDefaults.buttonColors(containerColor = TuxColors.AccentGold, contentColor = TuxColors.CanvasBlack),
                            modifier = Modifier.fillMaxWidth().height(TuxSpacing.ButtonHeight)
                        ) { Text(if (sendingGift) "Sending Blessing…" else "Send 10:100 Blessing", fontWeight = FontWeight.Bold) }
                    }
                }
            }
        }
        if (repo.dpOrders.isNotEmpty()) {
            item {
                Text("Purchase History (${repo.dpOrders.size})", style = MaterialTheme.typography.titleSmall, color = TuxColors.TextSecondary)
            }
            items(repo.dpOrders, key = { it.orderId }) { ord ->
                TuxCard(modifier = Modifier.fillMaxWidth(), contentPadding = PaddingValues(12.dp)) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text("${ord.dpAmount.toInt()} DP • ₱${String.format("%.2f", ord.phpAmount)}", fontWeight = FontWeight.Bold, color = TuxColors.TextPrimary)
                            Text("${ord.paymentProvider} • ${ord.createdAt.take(16).replace("T", " ")}", style = MaterialTheme.typography.labelSmall, color = TuxColors.TextTertiary)
                        }
                        TuxBadge(
                            text = ord.status,
                            textColor = when (ord.status) {
                                "COMPLETED" -> TuxColors.SuccessEmerald
                                "REFUNDED", "FAILED" -> TuxColors.WarningCoral
                                else -> TuxColors.AccentGold
                            },
                            containerColor = TuxColors.FillSubtle
                        )
                    }
                }
            }
        }
        item {
            Text("Ledger History (${repo.ledger.size})", style = MaterialTheme.typography.titleSmall, color = TuxColors.TextSecondary)
        }
        items(repo.ledger) { tx ->
            TuxCard(modifier = Modifier.fillMaxWidth(), contentPadding = PaddingValues(12.dp)) {
                Text(tx.type, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.labelLarge, color = TuxColors.TextPrimary)
                if (tx.note.isNotBlank()) Text(tx.note, style = MaterialTheme.typography.bodySmall, color = TuxColors.TextSecondary)
                Spacer(Modifier.height(4.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    if (tx.senderDebit > 0) Text("-${tx.senderDebit} DP", style = MaterialTheme.typography.labelSmall, color = TuxColors.WarningCoral, fontWeight = FontWeight.Bold)
                    if (tx.recipientCredit > 0) Text("+${tx.recipientCredit} DP", style = MaterialTheme.typography.labelSmall, color = TuxColors.SuccessEmerald, fontWeight = FontWeight.Bold)
                    if (tx.newlyIssued > 0) Text("Issued: +${tx.newlyIssued}", style = MaterialTheme.typography.labelSmall, color = TuxColors.AccentGold)
                }
            }
        }
    }

    if (showRecipientPicker) {
        AlertDialog(
            onDismissRequest = { showRecipientPicker = false },
            containerColor = TuxColors.ElevatedCard,
            title = { Text("Select Recipient") },
            text = {
                LazyColumn(Modifier.heightIn(max = 260.dp)) {
                    items(recipients.size) { idx ->
                        val g = recipients[idx]
                        Row(
                            Modifier.fillMaxWidth().clickable {
                                selectedIdx = idx
                                showRecipientPicker = false
                            }.padding(vertical = 10.dp),
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Text(g.godname, fontWeight = FontWeight.SemiBold, color = TuxColors.TextPrimary)
                            Text(g.resolvedConcept, style = MaterialTheme.typography.labelSmall, color = TuxColors.AccentCyan)
                        }
                    }
                }
            },
            confirmButton = { TextButton(onClick = { showRecipientPicker = false }) { Text("Close") } }
        )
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
            delay(250)
            results = runCatching { ApiClient.service.searchUniverse(query.trim()) }.getOrNull()
        }
    }

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = TuxColors.ElevatedCard,
        title = { Text("Search Universe") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                OutlinedTextField(
                    value = query,
                    onValueChange = { query = it },
                    placeholder = { Text("Gods, Worlds, Tales, #Tags…") },
                    shape = RoundedCornerShape(TuxRadius.pill),
                    colors = tuxTextFieldColors(),
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                LazyColumn(modifier = Modifier.heightIn(max = 280.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    results?.let { res ->
                        val empty = res.gods.isEmpty() && res.concepts.isEmpty() && res.worlds.isEmpty() && res.tales.isEmpty() && res.heavenlyPosts.isEmpty()
                        if (empty) {
                            item { Text("No results found for \"${query.trim()}\".", color = TuxColors.TextTertiary, style = MaterialTheme.typography.bodySmall) }
                        }
                        items(res.gods) { g ->
                            Text("✦ ${g.godname} (${g.resolvedConcept})", color = TuxColors.AccentGold, modifier = Modifier.fillMaxWidth().clickable { onOpenGod(g.id) }.padding(vertical = 2.dp))
                        }
                        items(res.concepts) { c ->
                            Text("◆ Concept: ${c.name} (${c.category})", color = TuxColors.AccentCyan, modifier = Modifier.fillMaxWidth().padding(vertical = 2.dp))
                        }
                        items(res.worlds) { w ->
                            Text("World: ${w.name}", color = TuxColors.AccentCyan, modifier = Modifier.fillMaxWidth().clickable { onOpenWorld(w.id) }.padding(vertical = 2.dp))
                        }
                        items(res.tales) { t ->
                            Text("Tale: ${t.title} (${t.worldName})", color = TuxColors.TextHigh, modifier = Modifier.fillMaxWidth().clickable { onOpenWorld(t.worldId) }.padding(vertical = 2.dp))
                        }
                        items(res.heavenlyPosts) { p ->
                            Text("${p.title.ifBlank { p.body.take(40) }} — ${p.authorGodname}", color = TuxColors.TextSecondary, modifier = Modifier.fillMaxWidth().clickable { onOpenGod(p.authorGodId) }.padding(vertical = 2.dp))
                        }
                    }
                }
            }
        },
        confirmButton = {
            Button(
                onClick = { scope.launch { results = runCatching { ApiClient.service.searchUniverse(query.trim()) }.getOrNull() } },
                shape = RoundedCornerShape(TuxRadius.pill)
            ) { Text("Search") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Close") } }
    )
}

@Composable
fun NotificationsDialog(
    repo: UniverseRepository,
    onDismiss: () -> Unit,
    onNavigate: (String, String?) -> Unit
) {
    val scope = rememberCoroutineScope()
    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = TuxColors.ElevatedCard,
        title = { Text("Celestial Alerts") },
        text = {
            LazyColumn(modifier = Modifier.heightIn(max = 320.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                if (repo.notifications.isEmpty()) {
                    item { Text("No notifications yet.", color = TuxColors.TextTertiary) }
                } else {
                    items(repo.notifications) { n ->
                        Column(
                            Modifier.fillMaxWidth().clickable {
                                scope.launch { repo.markNotificationRead(notificationId = n.id) }
                                val cat = n.category.uppercase()
                                val target = when {
                                    cat == "PRIVATE_MESSAGE" || cat == "MISSED_CALL" || cat == "INCOMING_CALL" -> "WHISPERS"
                                    cat == "PAAS_GAME" -> if (n.title.contains("Pending")) "ADMIN" else "GAMES"
                                    cat == "DIVINE_POWER" -> "DP"
                                    cat.contains("NEIGHBOR") || cat.contains("ANGEL") -> "SOCIAL"
                                    n.targetTab.isNotBlank() -> n.targetTab
                                    else -> "FEED"
                                }
                                onNavigate(target, n.targetId)
                            }
                        ) {
                            Text(
                                "${if (n.isRead) "" else "● "}${n.title}",
                                fontWeight = FontWeight.Bold,
                                color = if (n.isRead) TuxColors.TextTertiary else TuxColors.AccentGold
                            )
                            Text(n.body, style = MaterialTheme.typography.bodySmall, color = TuxColors.TextSecondary)
                            HorizontalDivider(Modifier.padding(top = 6.dp), color = TuxColors.FillSubtle)
                        }
                    }
                }
            }
        },
        confirmButton = {
            Button(
                onClick = { scope.launch { repo.markNotificationRead(all = true) } },
                shape = RoundedCornerShape(TuxRadius.pill)
            ) { Text("Mark All Read") }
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
    onWatchLive: (Map<String, Any>) -> Unit = {},
    onNotify: (String) -> Unit
) {
    val scope = rememberCoroutineScope()
    var profile by remember { mutableStateOf<GodProfileResponse?>(null) }
    var profileTab by remember { mutableStateOf("OVERVIEW") }
    var pmText by remember { mutableStateOf("") }
    var showReportBox by remember { mutableStateOf(false) }
    var reportReason by remember { mutableStateOf("") }

    LaunchedEffect(godId) {
        profile = runCatching { ApiClient.service.getGodProfile(godId) }.getOrNull()
    }

    val liveStream = profile?.activeLiveStream
    val enterLive: () -> Unit = {
        val data = profile
        val ls = liveStream
        if (data != null && ls != null) {
            onWatchLive(
                mapOf(
                    "stream_id" to ls.streamId,
                    "title" to ls.title,
                    "mode" to "VIEWER",
                    "host_god_id" to (ls.hostGodId.ifBlank { data.god.id }),
                    "host_godname" to (ls.hostGodname.ifBlank { data.god.godname })
                )
            )
        }
    }

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = TuxColors.ElevatedCard,
        title = {
            val data = profile
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(data?.god?.godname ?: "God Profile", maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f, fill = false))
                if (data != null) {
                    when {
                        liveStream != null -> TuxBadge(
                            text = "● LIVE",
                            textColor = Color.White,
                            containerColor = TuxColors.AccentCrimson
                        )
                        data.god.isOnline -> TuxBadge(
                            text = "● Online",
                            textColor = Color(0xFF6EE7B7),
                            containerColor = Color(0x3310B981)
                        )
                        else -> TuxBadge(
                            text = "● Offline",
                            textColor = TuxColors.TextTertiary,
                            containerColor = TuxColors.FillSubtle
                        )
                    }
                }
            }
        },
        text = {
            val data = profile
            if (data == null) {
                Text("Loading celestial profile…", color = TuxColors.TextSecondary)
            } else {
                LazyColumn(modifier = Modifier.heightIn(max = 380.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (liveStream != null) {
                        item {
                            Surface(
                                color = TuxColors.AccentCrimson.copy(alpha = 0.16f),
                                shape = RoundedCornerShape(TuxRadius.md),
                                border = BorderStroke(1.dp, TuxColors.AccentCrimson),
                                modifier = Modifier.fillMaxWidth().clickable { enterLive() }
                            ) {
                                Row(
                                    modifier = Modifier.fillMaxWidth().padding(10.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.SpaceBetween
                                ) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text("Streaming Live Now!", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                                        Text(
                                            "${liveStream.title.ifBlank { "Live Broadcast" }} • ${liveStream.viewerCount} watching",
                                            color = TuxColors.TextSecondary,
                                            fontSize = 11.sp,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                    }
                                    Spacer(Modifier.width(8.dp))
                                    Button(
                                        onClick = { enterLive() },
                                        colors = ButtonDefaults.buttonColors(containerColor = TuxColors.AccentCrimson),
                                        shape = RoundedCornerShape(TuxRadius.pill),
                                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 4.dp),
                                        modifier = Modifier.height(32.dp)
                                    ) {
                                        Text("Watch Live", color = Color.White, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                                    }
                                }
                            }
                        }
                    }

                    item {
                        if (data.god.coverUrl.isNotBlank()) {
                            AsyncImage(
                                model = ApiClient.resolveMediaUrl(data.god.coverUrl),
                                contentDescription = null,
                                contentScale = ContentScale.Crop,
                                modifier = Modifier.fillMaxWidth().height(90.dp).clip(RoundedCornerShape(TuxRadius.sm))
                            )
                        }
                        Spacer(Modifier.height(6.dp))
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            CosmicAvatar(
                                name = data.god.godname,
                                avatarUrl = data.god.avatarUrl,
                                size = 48.dp,
                                showStoryRing = liveStream != null,
                                onClick = if (liveStream != null) enterLive else null
                            )
                            Spacer(Modifier.width(10.dp))
                            Column {
                                Text(data.god.domainName, color = TuxColors.AccentGold, fontWeight = FontWeight.Bold)
                                Text(
                                    "${data.god.dpBalance.toInt()} DP • ${data.god.angelCount} Angels • ${data.god.neighborCount} Neighbors",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = TuxColors.TextSecondary
                                )
                                Text(
                                    buildString {
                                        append(data.god.auraTheme.replace("_", " "))
                                        if (!data.god.isOnline && !data.god.lastSeenAt.isNullOrBlank()) {
                                            append(" • Last seen ${data.god.lastSeenAt.take(16).replace("T", " ")}")
                                        }
                                    },
                                    style = MaterialTheme.typography.labelSmall,
                                    color = TuxColors.TextTertiary
                                )
                            }
                        }
                        if (data.god.bio.isNotBlank()) {
                            Spacer(Modifier.height(4.dp))
                            Text(data.god.bio, style = MaterialTheme.typography.bodySmall, color = TuxColors.TextHigh)
                        }
                    }

                    item {
                        LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            items(listOf(
                                "OVERVIEW" to "Overview",
                                "VIDEOS" to "Videos (${data.videos.size})",
                                "ECHOES" to "Echoes (${data.echoes.size})",
                                "LIKED" to "Liked (${data.likedPosts.size})",
                                "COMMENTS" to "Comments (${data.publicComments.size})",
                                "GAMES" to "Games (${data.games.size})"
                            )) { (k, lbl) ->
                                FilterChip(selected = profileTab == k, onClick = { profileTab = k }, label = { Text(lbl, fontSize = 11.sp) })
                            }
                        }
                    }

                    when (profileTab) {
                        "OVERVIEW" -> {
                            if (data.concepts.isNotEmpty() || data.angelContributedConcepts.isNotEmpty()) {
                                item { Text("Concepts & Lineage", fontWeight = FontWeight.Bold, color = TuxColors.AccentGold) }
                                item {
                                    LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                        items(data.concepts) { c ->
                                            TuxBadge(text = c.name, textColor = TuxColors.AccentGold, containerColor = TuxColors.AccentGoldDim)
                                        }
                                        items(data.angelContributedConcepts) { ac ->
                                            TuxBadge(
                                                text = "${ac["concept_name"] ?: "Concept"} (Angel)",
                                                textColor = TuxColors.AccentCyan,
                                                containerColor = TuxColors.AccentCyanDim
                                            )
                                        }
                                    }
                                }
                            }
                            if (data.worlds.isNotEmpty()) {
                                item { Text("Public Worlds", fontWeight = FontWeight.Bold, color = TuxColors.AccentCyan) }
                                items(data.worlds) { w ->
                                    Text("• ${w.name}", color = TuxColors.AccentCyan, modifier = Modifier.clickable { onOpenWorld(w.id) })
                                }
                            }
                            if (data.heavenlyPosts.isNotEmpty()) {
                                item { Text("Recent Dispatches", fontWeight = FontWeight.Bold, color = TuxColors.AccentGold) }
                                items(data.heavenlyPosts.take(5)) { hp ->
                                    Text("• ${hp.title.ifBlank { hp.body.take(60) }} (❤️ ${hp.likesCount})", style = MaterialTheme.typography.bodySmall, color = TuxColors.TextHigh)
                                }
                            }
                        }
                        "VIDEOS" -> {
                            if (data.videos.isEmpty()) item { Text("No public videos yet.", color = TuxColors.TextTertiary) }
                            items(data.videos) { v ->
                                Text("🎬 ${v.title.ifBlank { "Video" }} • ❤️ ${v.likesCount}", style = MaterialTheme.typography.bodySmall, color = TuxColors.TextHigh)
                            }
                        }
                        "ECHOES" -> {
                            if (data.echoes.isEmpty()) item { Text("No echoed posts visible.", color = TuxColors.TextTertiary) }
                            items(data.echoes) { e ->
                                Text("🔁 ${e.title.ifBlank { e.body.take(60) }}", style = MaterialTheme.typography.bodySmall, color = TuxColors.TextHigh)
                            }
                        }
                        "LIKED" -> {
                            if (data.likedPosts.isEmpty()) {
                                item {
                                    Text(
                                        if (data.privacy["liked_visibility"] == "PRIVATE" && !data.relationship.isSelf) "Liked content is private."
                                        else "No liked content to display.",
                                        color = TuxColors.TextTertiary
                                    )
                                }
                            }
                            items(data.likedPosts) { lp ->
                                Text("❤️ ${lp.title.ifBlank { lp.postType }}", style = MaterialTheme.typography.bodySmall, color = TuxColors.TextHigh)
                            }
                        }
                        "COMMENTS" -> {
                            if (data.publicComments.isEmpty()) item { Text("No public comments visible.", color = TuxColors.TextTertiary) }
                            items(data.publicComments) { cm ->
                                Text("💬 ${cm.body}", style = MaterialTheme.typography.bodySmall, color = TuxColors.TextHigh)
                            }
                        }
                        "GAMES" -> {
                            if (data.games.isEmpty()) item { Text("No published Arcade games yet.", color = TuxColors.TextTertiary) }
                            items(data.games) { gm ->
                                Text("🎮 ${gm.title} (+${gm.dpRewardPerWin.toInt()} DP)", style = MaterialTheme.typography.bodySmall, color = TuxColors.AccentGold)
                            }
                        }
                    }

                    if (!data.relationship.isSelf) {
                        item {
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                if (!data.relationship.isNeighbor) {
                                    OutlinedButton(
                                        onClick = { scope.launch { onNotify(repo.requestNeighbor(godId)) } },
                                        shape = RoundedCornerShape(TuxRadius.pill)
                                    ) { Text("+ Neighbor") }
                                }
                                Button(
                                    onClick = {
                                        scope.launch {
                                            val msg = if (data.relationship.isFollowing) {
                                                repo.unfollowAsAngel(data.god.id)
                                            } else {
                                                repo.followAsAngel(data.god)
                                            }
                                            onNotify(msg)
                                            profile = runCatching { ApiClient.service.getGodProfile(godId) }.getOrNull()
                                        }
                                    },
                                    shape = RoundedCornerShape(TuxRadius.pill),
                                    colors = ButtonDefaults.buttonColors(
                                        containerColor = if (data.relationship.isFollowing) TuxColors.SurfaceInput else TuxColors.AccentCrimson,
                                        contentColor = Color.White
                                    )
                                ) {
                                    Text(if (data.relationship.isFollowing) "Unfollow Angel" else "Follow as Angel")
                                }
                            }
                            Row(Modifier.fillMaxWidth().padding(top = 8.dp), horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                                OutlinedTextField(
                                    value = pmText,
                                    onValueChange = { pmText = it },
                                    placeholder = { Text("Whisper…") },
                                    shape = RoundedCornerShape(TuxRadius.pill),
                                    colors = tuxTextFieldColors(),
                                    singleLine = true,
                                    modifier = Modifier.weight(1f)
                                )
                                Button(
                                    onClick = {
                                        if (pmText.isBlank()) return@Button
                                        scope.launch {
                                            onNotify(repo.sendWhisper(godId, pmText.trim()))
                                            pmText = ""
                                        }
                                    },
                                    shape = RoundedCornerShape(TuxRadius.pill)
                                ) { Text("Send") }
                            }
                            Row(Modifier.fillMaxWidth().padding(top = 6.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                OutlinedButton(
                                    onClick = {
                                        scope.launch {
                                            val msg = if (data.relationship.isBlocked) repo.unblockGod(godId) else repo.blockGod(godId)
                                            onNotify(msg)
                                            profile = runCatching { ApiClient.service.getGodProfile(godId) }.getOrNull()
                                        }
                                    },
                                    shape = RoundedCornerShape(TuxRadius.pill),
                                    modifier = Modifier.weight(1f)
                                ) { Text(if (data.relationship.isBlocked) "Unblock" else "Block", color = TuxColors.WarningCoral, fontSize = 11.sp) }
                                OutlinedButton(
                                    onClick = { showReportBox = !showReportBox },
                                    shape = RoundedCornerShape(TuxRadius.pill),
                                    modifier = Modifier.weight(1f)
                                ) { Text("Report", color = TuxColors.TextSecondary, fontSize = 11.sp) }
                            }
                            if (showReportBox) {
                                Row(Modifier.fillMaxWidth().padding(top = 6.dp), horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                                    OutlinedTextField(
                                        value = reportReason,
                                        onValueChange = { reportReason = it },
                                        placeholder = { Text("Reason…") },
                                        singleLine = true,
                                        colors = tuxTextFieldColors(),
                                        modifier = Modifier.weight(1f)
                                    )
                                    Button(
                                        onClick = {
                                            if (reportReason.isBlank()) return@Button
                                            scope.launch {
                                                runCatching {
                                                    ApiClient.service.submitReport(
                                                        mapOf("target_type" to "GOD", "target_id" to godId, "reason" to reportReason.trim())
                                                    )
                                                }.onSuccess {
                                                    onNotify("Report submitted to Guardians.")
                                                    reportReason = ""
                                                    showReportBox = false
                                                }.onFailure { onNotify(it.message ?: "Report failed.") }
                                            }
                                        },
                                        shape = RoundedCornerShape(TuxRadius.pill)
                                    ) { Text("Submit") }
                                }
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
fun AdvancedSettingsTab(
    repo: UniverseRepository,
    onOpenActivityHistory: () -> Unit = {},
    onOpenPrivacy: () -> Unit = {},
    onNotify: (String) -> Unit
) {
    val scope = rememberCoroutineScope()
    val context = LocalContext.current
    var showUpdateDialog by remember { mutableStateOf(false) }
    var showDeleteDialog by remember { mutableStateOf(false) }
    var deleteConfirmationText by remember { mutableStateOf("") }
    var isDeletingAccount by remember { mutableStateOf(false) }
    var latestVersionTag by remember { mutableStateOf("") }
    var latestReleaseUrl by remember { mutableStateOf("https://github.com/SabijonCLTensei/GOD-S_TALES/releases/latest") }
    var checkingUpdates by remember { mutableStateOf(false) }

    val fontScale = repo.fontScale.value
    val uiDensity = repo.uiDensity.value
    val animationsEnabled = repo.animationsEnabled.value
    val glowIntensity = repo.glowIntensity.value
    val glassOpacity = repo.glassOpacity.value
    val soundEnabled = repo.soundEffectsEnabled.value
    val hapticEnabled = repo.hapticFeedbackEnabled.value
    val particleEnabled = repo.particleEffectsEnabled.value
    val highContrast = repo.highContrastMode.value
    val instagramMode = repo.instagramMode.value
    val immersive = repo.immersiveMode.value
    val diagnostics = repo.developerDiagnostics.value

    LazyColumn(
        modifier = Modifier.fillMaxSize().background(TuxColors.BaseSurface),
        contentPadding = PaddingValues(TuxSpacing.lg),
        verticalArrangement = Arrangement.spacedBy(TuxSpacing.md)
    ) {
        item {
            Text("Settings & Controls", style = MaterialTheme.typography.displaySmall, color = TuxColors.TextPrimary)
            Text("Account, Privacy, Activity History, Appearance & Release Updates.", style = MaterialTheme.typography.bodySmall, color = TuxColors.TextSecondary)
        }

        item {
            TuxCard(modifier = Modifier.fillMaxWidth()) {
                Text("Account, Privacy & Activity", style = MaterialTheme.typography.titleSmall, color = TuxColors.AccentGold)
                Spacer(Modifier.height(8.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                    Button(
                        onClick = onOpenActivityHistory,
                        shape = RoundedCornerShape(TuxRadius.pill),
                        colors = ButtonDefaults.buttonColors(containerColor = TuxColors.AccentGold, contentColor = TuxColors.CanvasBlack),
                        modifier = Modifier.weight(1f)
                    ) {
                        Icon(Icons.Default.History, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(4.dp))
                        Text("Activity History", fontWeight = FontWeight.Bold, fontSize = 12.sp)
                    }
                    OutlinedButton(
                        onClick = onOpenPrivacy,
                        shape = RoundedCornerShape(TuxRadius.pill),
                        border = BorderStroke(1.dp, TuxColors.BorderControl),
                        modifier = Modifier.weight(1f)
                    ) {
                        Text("Privacy Settings", fontSize = 12.sp)
                    }
                }
                Spacer(Modifier.height(8.dp))
                OutlinedButton(
                    onClick = {
                        deleteConfirmationText = ""
                        showDeleteDialog = true
                    },
                    shape = RoundedCornerShape(TuxRadius.pill),
                    border = BorderStroke(1.dp, TuxColors.WarningCoral),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text("Delete My Account and Personal Data", color = TuxColors.WarningCoral)
                }
            }
        }

        item {
            DeveloperServerCard(
                onNotify = onNotify,
                onApplied = { _, ok ->
                    if (ok && repo.isLiveMode.value) {
                        scope.launch {
                            runCatching { repo.refreshAllLive() }
                                .onFailure { onNotify("Connected — sign in again if your token belongs to another server.") }
                        }
                    }
                }
            )
        }

        item {
            TuxCard(modifier = Modifier.fillMaxWidth()) {
                Text("GitHub Updates & Version Control", style = MaterialTheme.typography.titleSmall, color = TuxColors.AccentGold)
                Text("Current: v3.0.0 • SabijonCLTensei/GOD-S_TALES", style = MaterialTheme.typography.bodySmall, color = TuxColors.TextTertiary)
                Spacer(Modifier.height(10.dp))
                Button(
                    enabled = !checkingUpdates,
                    onClick = {
                        checkingUpdates = true
                        scope.launch {
                            val result = withContext(Dispatchers.IO) {
                                runCatching {
                                    val client = okhttp3.OkHttpClient()
                                    val request = okhttp3.Request.Builder()
                                        .url("https://api.github.com/repos/SabijonCLTensei/GOD-S_TALES/releases/latest")
                                        .build()
                                    client.newCall(request).execute().use { response ->
                                        if (!response.isSuccessful) error("HTTP ${response.code}")
                                        val body = response.body?.string() ?: ""
                                        val tag = "\"tag_name\"\\s*:\\s*\"([^\"]+)\"".toRegex().find(body)?.groupValues?.get(1).orEmpty()
                                        val url = "\"html_url\"\\s*:\\s*\"([^\"]+)\"".toRegex().find(body)?.groupValues?.get(1)
                                            ?: "https://github.com/SabijonCLTensei/GOD-S_TALES/releases/latest"
                                        tag to url
                                    }
                                }
                            }
                            checkingUpdates = false
                            result.onSuccess { (tag, url) ->
                                latestVersionTag = tag.ifBlank { "Unavailable" }
                                latestReleaseUrl = url
                                showUpdateDialog = true
                            }.onFailure {
                                onNotify("Unable to check updates: ${it.message ?: "Network error"}")
                            }
                        }
                    },
                    shape = RoundedCornerShape(TuxRadius.pill),
                    modifier = Modifier.fillMaxWidth().height(TuxSpacing.TouchMin)
                ) {
                    Icon(Icons.Default.SystemUpdate, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(8.dp))
                    Text(if (checkingUpdates) "Checking…" else "Check for GitHub Updates")
                }
            }
        }

        item {
            TuxCard(modifier = Modifier.fillMaxWidth()) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text("Random YouTube Music Posts", style = MaterialTheme.typography.titleSmall, color = TuxColors.TextPrimary)
                        Text("Share mythological soundtracks in feeds.", style = MaterialTheme.typography.bodySmall, color = TuxColors.TextTertiary)
                    }
                    Switch(checked = repo.enableRandomYouTubeMusicPosts.value, onCheckedChange = { repo.enableRandomYouTubeMusicPosts.value = it })
                }
            }
        }

        item {
            TuxCard(modifier = Modifier.fillMaxWidth()) {
                Text("Typography Scaling (${String.format("%.2f", fontScale)}x)", style = MaterialTheme.typography.titleSmall, color = TuxColors.TextPrimary)
                Slider(value = fontScale, onValueChange = { repo.setFontScale(it) }, valueRange = 0.8f..1.5f, steps = 14)
                Spacer(Modifier.height(6.dp))
                Text("UI Density (${String.format("%.2f", uiDensity)}x)", style = MaterialTheme.typography.titleSmall, color = TuxColors.TextPrimary)
                Slider(value = uiDensity, onValueChange = { repo.uiDensity.value = it }, valueRange = 0.6f..1.5f, steps = 18)
                Spacer(Modifier.height(6.dp))
                Text("Glow Intensity (${String.format("%.2f", glowIntensity)}x)", style = MaterialTheme.typography.titleSmall, color = TuxColors.TextPrimary)
                Slider(value = glowIntensity, onValueChange = { repo.glowIntensity.value = it }, valueRange = 0.0f..2.0f, steps = 20)
                Spacer(Modifier.height(6.dp))
                Text("Glass Opacity (${String.format("%.2f", glassOpacity)})", style = MaterialTheme.typography.titleSmall, color = TuxColors.TextPrimary)
                Slider(value = glassOpacity, onValueChange = { repo.glassOpacity.value = it }, valueRange = 0.4f..1.0f, steps = 12)
            }
        }

        item {
            TuxCard(modifier = Modifier.fillMaxWidth()) {
                Text("Motion & Effects", style = MaterialTheme.typography.titleSmall, color = TuxColors.TextPrimary)
                Spacer(Modifier.height(4.dp))
                SettingsToggleRow("Interactive Animations", animationsEnabled) { repo.animationsEnabled.value = it }
                SettingsToggleRow("Sound Effects", soundEnabled) { repo.soundEffectsEnabled.value = it }
                SettingsToggleRow("Haptic Feedback", hapticEnabled) { repo.hapticFeedbackEnabled.value = it }
                SettingsToggleRow("Hub Particle Effects", particleEnabled) { repo.particleEffectsEnabled.value = it }
            }
        }

        item {
            TuxCard(modifier = Modifier.fillMaxWidth()) {
                Text("Accessibility & Diagnostics", style = MaterialTheme.typography.titleSmall, color = TuxColors.TextPrimary)
                Spacer(Modifier.height(4.dp))
                SettingsToggleRow("Instagram-Style Mode (Gram View)", instagramMode) {
                    repo.setAppMode(if (it) "GRAM" else "CLASSIC")
                    onNotify(if (it) "Instagram-style Gram Mode ON!" else "Switched back to Classic layout.")
                }
                SettingsToggleRow("High Contrast Text Mode", highContrast) { repo.setHighContrast(it) }
                SettingsToggleRow("Immersive Fullscreen Mode", immersive) { repo.immersiveMode.value = it }
                SettingsToggleRow("Developer Diagnostics Overlay", diagnostics) { repo.developerDiagnostics.value = it }
                Spacer(Modifier.height(10.dp))
                OutlinedButton(
                    onClick = {
                        repo.fontScale.value = 1.0f
                        repo.uiDensity.value = 1.0f
                        repo.animationsEnabled.value = true
                        repo.glowIntensity.value = 1.0f
                        repo.glassOpacity.value = 0.85f
                        repo.highContrastMode.value = false
                        onNotify("Reset preferences to TUX defaults.")
                    },
                    shape = RoundedCornerShape(TuxRadius.pill),
                    border = BorderStroke(1.dp, TuxColors.WarningCoral.copy(alpha = 0.5f)),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text("Reset All Settings", color = TuxColors.WarningCoral)
                }
            }
        }
    }

    if (showDeleteDialog) {
        AlertDialog(
            onDismissRequest = {
                showDeleteDialog = false
                deleteConfirmationText = ""
            },
            containerColor = TuxColors.ElevatedCard,
            title = { Text("Delete account?", color = TuxColors.WarningCoral) },
            text = {
                Column {
                    Text("This permanently deletes your account and account-linked database records, including posts, Whispers, DP records, stories, and sessions. Unshared files in active storage are removed when possible; copies in manual backups or previous storage folders may remain. This cannot be undone.")
                    Spacer(Modifier.height(10.dp))
                    OutlinedTextField(
                        value = deleteConfirmationText,
                        onValueChange = { deleteConfirmationText = it },
                        label = { Text("Type DELETE MY ACCOUNT") },
                        colors = tuxTextFieldColors(),
                        modifier = Modifier.fillMaxWidth(),
                        singleLine = true
                    )
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        if (isDeletingAccount) return@Button
                        isDeletingAccount = true
                        scope.launch {
                            val msg = repo.deleteAccount(deleteConfirmationText)
                            isDeletingAccount = false
                            showDeleteDialog = false
                            deleteConfirmationText = ""
                            onNotify(msg)
                        }
                    },
                    enabled = !isDeletingAccount && deleteConfirmationText == "DELETE MY ACCOUNT",
                    colors = ButtonDefaults.buttonColors(containerColor = TuxColors.WarningCoral, contentColor = Color.White),
                    shape = RoundedCornerShape(TuxRadius.pill)
                ) { Text(if (isDeletingAccount) "Deleting…" else "Delete Permanently") }
            },
            dismissButton = {
                TextButton(onClick = {
                    showDeleteDialog = false
                    deleteConfirmationText = ""
                }) { Text("Cancel") }
            }
        )
    }

    if (showUpdateDialog) {
        AlertDialog(
            onDismissRequest = { showUpdateDialog = false },
            containerColor = TuxColors.ElevatedCard,
            title = { Text("GitHub Release Update") },
            text = { Text("Latest tag: $latestVersionTag on SabijonCLTensei/GOD-S_TALES.") },
            confirmButton = {
                Button(onClick = {
                    showUpdateDialog = false
                    runCatching {
                        context.startActivity(
                            Intent(Intent.ACTION_VIEW, Uri.parse(latestReleaseUrl))
                                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                        )
                    }.onFailure {
                        onNotify("Could not open browser for GitHub Releases.")
                    }
                }, shape = RoundedCornerShape(TuxRadius.pill)) { Text("Open Release Page") }
            },
            dismissButton = { TextButton(onClick = { showUpdateDialog = false }) { Text("Later") } }
        )
    }
}

@Composable
fun DeveloperServerCard(
    onNotify: (String) -> Unit = {},
    onApplied: (origin: String, online: Boolean) -> Unit = { _, _ -> }
) {
    val scope = rememberCoroutineScope()
    val activeOrigin = ApiClient.apiOriginState.value
    var isCustom by remember(activeOrigin) { mutableStateOf(ApiClient.isUsingCustomOrigin()) }
    var draftUrl by remember(activeOrigin) { mutableStateOf(activeOrigin) }
    var checking by remember { mutableStateOf(false) }
    var statusOk by remember { mutableStateOf<Boolean?>(null) }
    var statusText by remember { mutableStateOf<String?>(null) }

    TuxCard(modifier = Modifier.fillMaxWidth()) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                Icon(Icons.Default.Dns, contentDescription = null, tint = TuxColors.AccentCyan, modifier = Modifier.size(18.dp))
                Text("Developer • Server Link", style = MaterialTheme.typography.titleSmall, color = TuxColors.TextPrimary)
            }
            TuxBadge(
                text = if (isCustom) "Custom" else "Default",
                textColor = if (isCustom) TuxColors.AccentGold else TuxColors.AccentCyan,
                containerColor = if (isCustom) TuxColors.AccentGoldDim else TuxColors.AccentCyanDim
            )
        }
        Spacer(Modifier.height(4.dp))
        Text(
            "Active: $activeOrigin",
            style = MaterialTheme.typography.labelSmall,
            color = TuxColors.TextTertiary,
            maxLines = 2,
            overflow = TextOverflow.Ellipsis
        )
        Spacer(Modifier.height(8.dp))
        OutlinedTextField(
            value = draftUrl,
            onValueChange = { draftUrl = it },
            label = { Text("API / Tunnel URL") },
            placeholder = { Text(ApiClient.PROD_API_ORIGIN) },
            singleLine = true,
            colors = tuxTextFieldColors(),
            modifier = Modifier.fillMaxWidth()
        )
        Spacer(Modifier.height(8.dp))
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.fillMaxWidth()) {
            AssistChip(
                onClick = { draftUrl = ApiClient.PROD_API_ORIGIN; statusText = null },
                label = { Text("Production", fontSize = 11.sp) }
            )
            AssistChip(
                onClick = { draftUrl = ApiClient.LAN_API_ORIGIN; statusText = null },
                label = { Text("LAN", fontSize = 11.sp) }
            )
            AssistChip(
                onClick = { draftUrl = ApiClient.EMULATOR_API_ORIGIN; statusText = null },
                label = { Text("Emulator", fontSize = 11.sp) }
            )
        }
        Spacer(Modifier.height(8.dp))
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            OutlinedButton(
                onClick = {
                    scope.launch {
                        checking = true
                        statusText = null
                        val res = ApiClient.testConnection(draftUrl)
                        checking = false
                        statusOk = res.ok
                        if (res.ok) {
                            draftUrl = res.origin
                            statusText = "ONLINE • ${res.latencyMs}ms • ${res.mode}" + (if (res.version.isNotBlank()) " • v${res.version}" else "")
                        } else {
                            statusText = res.error.ifBlank { "Server unreachable" }
                        }
                    }
                },
                enabled = !checking,
                shape = RoundedCornerShape(TuxRadius.pill),
                modifier = Modifier.weight(1f)
            ) {
                Text(if (checking) "…" else "Test", fontSize = 12.sp)
            }
            Button(
                onClick = {
                    scope.launch {
                        checking = true
                        statusText = null
                        val normRes = ApiClient.normalizeOrigin(draftUrl)
                        if (normRes.isFailure) {
                            checking = false
                            statusOk = false
                            statusText = normRes.exceptionOrNull()?.message ?: "Invalid server URL"
                            return@launch
                        }
                        val normalized = normRes.getOrThrow()
                        val check = ApiClient.testConnection(normalized)
                        val saveRes = ApiClient.updateBaseUrl(normalized)
                        checking = false
                        if (saveRes.isFailure) {
                            statusOk = false
                            statusText = saveRes.exceptionOrNull()?.message ?: "Failed to save URL"
                            return@launch
                        }
                        isCustom = true
                        draftUrl = normalized
                        statusOk = check.ok
                        if (check.ok) {
                            statusText = "Saved & connected • ${check.latencyMs}ms • ${check.mode}"
                            onNotify("Server switched to $normalized")
                        } else {
                            statusText = "Saved, but unreachable: ${check.error}"
                            onNotify("Saved $normalized (currently unreachable)")
                        }
                        onApplied(normalized, check.ok)
                    }
                },
                enabled = !checking,
                shape = RoundedCornerShape(TuxRadius.pill),
                colors = ButtonDefaults.buttonColors(containerColor = TuxColors.AccentGold, contentColor = Color.Black),
                modifier = Modifier.weight(1.3f)
            ) {
                Text("Save", fontWeight = FontWeight.Bold, fontSize = 12.sp)
            }
            TextButton(
                onClick = {
                    val def = ApiClient.resetBaseUrl()
                    isCustom = false
                    draftUrl = def
                    statusOk = true
                    statusText = "Reset to default: $def"
                    onNotify("Server reset to $def")
                    onApplied(def, true)
                },
                enabled = !checking
            ) {
                Text("Reset", color = TuxColors.TextSecondary, fontSize = 12.sp)
            }
        }
        statusText?.let { msg ->
            Spacer(Modifier.height(6.dp))
            Text(
                text = msg,
                style = MaterialTheme.typography.bodySmall,
                color = if (statusOk == true) Color(0xFF6EE7B7) else TuxColors.WarningCoral
            )
        }
    }
}

@Composable
private fun SettingsToggleRow(label: String, checked: Boolean, onCheckedChange: (Boolean) -> Unit) {
    Row(
        modifier = Modifier.fillMaxWidth().padding(vertical = 2.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(label, style = MaterialTheme.typography.bodyMedium, color = TuxColors.TextHigh)
        Switch(checked = checked, onCheckedChange = onCheckedChange)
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
    val scope = rememberCoroutineScope()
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
        onLikeToggle = { taleId ->
            val worldId = repo.worlds.firstOrNull { w -> w.tales.any { it.taleId == taleId } }?.id
            if (worldId != null) {
                scope.launch { repo.likeTale(worldId, taleId) }
            }
        },
        onGift10x = onGift10x,
        onOpenWorld = onOpenWorld
    )
}

@Composable
fun SavedBookmarkPlayerDialog(
    bookmark: BookmarkItem,
    repo: UniverseRepository,
    onDismiss: () -> Unit,
    onOpenWorld: (String) -> Unit,
    onRemove: () -> Unit
) {
    var resolvedType by remember(bookmark.bookmarkId, bookmark.targetId) { mutableStateOf(bookmark.mediaType) }
    var resolvedUrl by remember(bookmark.bookmarkId, bookmark.targetId) { mutableStateOf(bookmark.mediaUrl) }
    var resolvedBody by remember(bookmark.bookmarkId, bookmark.targetId) { mutableStateOf(bookmark.body) }
    var resolvedAuthor by remember(bookmark.bookmarkId, bookmark.targetId) { mutableStateOf(bookmark.authorGodname) }
    var unavailable by remember(bookmark.bookmarkId, bookmark.targetId) { mutableStateOf(bookmark.isUnavailable) }
    var unavailableMsg by remember(bookmark.bookmarkId, bookmark.targetId) { mutableStateOf(bookmark.unavailableReason) }
    var isFullscreen by remember { mutableStateOf(false) }

    // Fallback lookup against repo cache or single-post endpoint if backend did not enrich mediaUrl yet
    LaunchedEffect(bookmark.targetId, bookmark.targetType) {
        if (resolvedUrl.isNotBlank() || unavailable) return@LaunchedEffect
        when (bookmark.targetType) {
            "HEAVENLY_POST" -> {
                val cached = repo.heavenlyPosts.find { it.postId == bookmark.targetId }
                if (cached != null) {
                    resolvedType = cached.postType
                    resolvedUrl = cached.mediaUrl
                    if (resolvedBody.isBlank()) resolvedBody = cached.body
                    if (resolvedAuthor.isBlank()) resolvedAuthor = cached.authorGodname
                } else {
                    runCatching { ApiClient.service.getHeavenlyPost(bookmark.targetId) }
                        .onSuccess { res ->
                            val p = res.post
                            if (p != null) {
                                resolvedType = p.postType
                                resolvedUrl = p.mediaUrl
                                resolvedBody = p.body
                                resolvedAuthor = p.authorGodname
                            } else {
                                unavailable = true
                                unavailableMsg = "This saved post has been deleted."
                            }
                        }
                        .onFailure {
                            unavailable = true
                            unavailableMsg = "This saved post is unavailable or private."
                        }
                }
            }
            "MEDIA" -> {
                val cached = repo.fypMedia.find { it.mediaId == bookmark.targetId }
                if (cached != null) {
                    resolvedType = cached.mediaType
                    resolvedUrl = cached.fileUrl
                    if (resolvedBody.isBlank()) resolvedBody = cached.description
                    if (resolvedAuthor.isBlank()) resolvedAuthor = cached.uploaderLabel
                }
            }
        }
    }

    val isVideo = !unavailable && resolvedType.equals("VIDEO", ignoreCase = true) && resolvedUrl.isNotBlank()
    val isImage = !unavailable && resolvedType.equals("IMAGE", ignoreCase = true) && resolvedUrl.isNotBlank()

    androidx.compose.ui.window.Dialog(
        onDismissRequest = onDismiss,
        properties = androidx.compose.ui.window.DialogProperties(
            usePlatformDefaultWidth = !isFullscreen,
            decorFitsSystemWindows = !isFullscreen
        )
    ) {
        if (isFullscreen && isVideo) {
            Box(Modifier.fillMaxSize().background(Color.Black)) {
                ExoVideoPlayer(
                    url = resolvedUrl,
                    title = bookmark.title,
                    autoPlay = true,
                    useController = true,
                    preserveAspectRatio = false,
                    modifier = Modifier.fillMaxSize()
                )
                IconButton(
                    onClick = { isFullscreen = false },
                    modifier = Modifier
                        .align(Alignment.TopEnd)
                        .statusBarsPadding()
                        .padding(12.dp)
                        .background(Color.Black.copy(alpha = 0.65f), CircleShape)
                ) {
                    Icon(Icons.Default.FullscreenExit, contentDescription = "Exit fullscreen", tint = Color.White)
                }
            }
        } else {
            Surface(
                color = TuxColors.ElevatedCard,
                shape = RoundedCornerShape(TuxRadius.lg),
                modifier = Modifier.fillMaxWidth().padding(12.dp)
            ) {
                Column(
                    modifier = Modifier.fillMaxWidth().padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                            TuxBadge(text = resolvedType.ifBlank { bookmark.targetType }, textColor = TuxColors.AccentCyan, containerColor = TuxColors.AccentCyanDim)
                            if (resolvedAuthor.isNotBlank()) {
                                Text("@$resolvedAuthor", style = MaterialTheme.typography.labelSmall, color = TuxColors.AccentGold)
                            }
                        }
                        Row {
                            if (isVideo) {
                                IconButton(onClick = { isFullscreen = true }) {
                                    Icon(Icons.Default.Fullscreen, contentDescription = "Fullscreen", tint = TuxColors.AccentGold)
                                }
                            }
                            IconButton(onClick = onDismiss) {
                                Icon(Icons.Default.Close, contentDescription = "Close", tint = TuxColors.TextPrimary)
                            }
                        }
                    }

                    Text(bookmark.title, style = MaterialTheme.typography.titleMedium, color = TuxColors.TextPrimary)
                    if (bookmark.worldName.isNotBlank()) {
                        Text("World: ${bookmark.worldName}", style = MaterialTheme.typography.labelSmall, color = TuxColors.TextTertiary)
                    }

                    when {
                        unavailable -> {
                            Text(
                                unavailableMsg.ifBlank { "This saved content has been deleted or made private." },
                                color = TuxColors.WarningCoral,
                                style = MaterialTheme.typography.bodyMedium
                            )
                        }
                        isVideo -> {
                            ExoVideoPlayer(
                                url = resolvedUrl,
                                title = bookmark.title,
                                autoPlay = true,
                                useController = true,
                                preserveAspectRatio = true,
                                modifier = Modifier.fillMaxWidth().heightIn(min = 220.dp, max = 380.dp)
                            )
                        }
                        isImage -> {
                            AsyncImage(
                                model = ApiClient.resolveMediaUrl(resolvedUrl),
                                contentDescription = bookmark.title,
                                contentScale = ContentScale.Fit,
                                modifier = Modifier.fillMaxWidth().heightIn(max = 360.dp).clip(RoundedCornerShape(TuxRadius.md)).background(Color.Black)
                            )
                        }
                    }

                    if (!unavailable && resolvedBody.isNotBlank()) {
                        Text(resolvedBody, style = MaterialTheme.typography.bodySmall, color = TuxColors.TextHigh)
                    }

                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        if (!bookmark.worldId.isNullOrBlank()) {
                            TextButton(onClick = { onOpenWorld(bookmark.worldId) }) {
                                Text("Open World", color = TuxColors.AccentCyan)
                            }
                        } else {
                            Spacer(Modifier.width(1.dp))
                        }
                        TextButton(onClick = onRemove) {
                            Text("Remove Saved", color = TuxColors.AccentCrimson)
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun DeepLinkPostDialog(
    postId: String,
    onDismiss: () -> Unit,
    onOpenGod: (String) -> Unit
) {
    var loading by remember(postId) { mutableStateOf(true) }
    var error by remember(postId) { mutableStateOf<String?>(null) }
    var postData by remember(postId) { mutableStateOf<com.godstales.app.model.SinglePostResponse?>(null) }

    LaunchedEffect(postId) {
        loading = true
        error = null
        runCatching { ApiClient.service.getHeavenlyPost(postId) }
            .onSuccess { postData = it }
            .onFailure { error = it.message ?: "Post unavailable, deleted, or private." }
        loading = false
    }

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = TuxColors.ElevatedCard,
        title = { Text(postData?.post?.title?.ifBlank { "Heavenly Post" } ?: "Post Destination") },
        text = {
            when {
                loading -> Text("Loading post…", color = TuxColors.TextSecondary)
                error != null -> Text(error ?: "Unavailable", color = TuxColors.WarningCoral)
                postData?.post != null -> {
                    val p = postData!!.post!!
                    LazyColumn(modifier = Modifier.heightIn(max = 340.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        item {
                            Text(
                                "@${p.authorGodname}",
                                color = TuxColors.AccentCyan,
                                fontWeight = FontWeight.Bold,
                                modifier = Modifier.clickable { onOpenGod(p.authorGodId) }
                            )
                            if (p.postType.equals("VIDEO", ignoreCase = true) && p.mediaUrl.isNotBlank()) {
                                Spacer(Modifier.height(6.dp))
                                ExoVideoPlayer(
                                    url = p.mediaUrl,
                                    title = p.title.ifBlank { "Video" },
                                    autoPlay = true,
                                    useController = true,
                                    preserveAspectRatio = true,
                                    modifier = Modifier.fillMaxWidth().heightIn(min = 200.dp, max = 320.dp)
                                )
                            } else if (p.postType.equals("IMAGE", ignoreCase = true) && p.mediaUrl.isNotBlank()) {
                                Spacer(Modifier.height(6.dp))
                                AsyncImage(
                                    model = ApiClient.resolveMediaUrl(p.mediaUrl),
                                    contentDescription = p.title,
                                    contentScale = ContentScale.Fit,
                                    modifier = Modifier.fillMaxWidth().heightIn(max = 300.dp).clip(RoundedCornerShape(TuxRadius.md)).background(Color.Black)
                                )
                            }
                            if (p.body.isNotBlank()) Text(p.body, style = MaterialTheme.typography.bodySmall, color = TuxColors.TextHigh)
                            Text("❤️ ${p.likesCount} • ${p.postType}", style = MaterialTheme.typography.labelSmall, color = TuxColors.AccentGold)
                        }
                        if (postData!!.comments.isNotEmpty()) {
                            item { Text("Comments (${postData!!.comments.size})", fontWeight = FontWeight.Bold, color = TuxColors.TextPrimary) }
                            items(postData!!.comments) { cm ->
                                Text("💬 ${cm.authorLabel}: ${cm.body}", style = MaterialTheme.typography.bodySmall, color = TuxColors.TextSecondary)
                            }
                        }
                    }
                }
            }
        },
        confirmButton = { TextButton(onClick = onDismiss) { Text("Close") } }
    )
}
