package com.godstales.app.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Person
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.godstales.app.data.UniverseRepository
import com.godstales.app.network.ApiClient
import com.godstales.app.ui.components.TuxBadge
import com.godstales.app.ui.components.TuxCard
import com.godstales.app.ui.components.TuxSegmentedPillRow
import com.godstales.app.ui.components.TuxSheetHeader
import com.godstales.app.ui.components.TuxStatColumn
import com.godstales.app.ui.components.TuxUnderlineTabBar
import com.godstales.app.ui.components.tuxTextFieldColors
import com.godstales.app.ui.theme.TuxColors
import com.godstales.app.ui.theme.TuxRadius
import com.godstales.app.ui.theme.TuxSpacing
import kotlinx.coroutines.launch

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SocialScreen(
    repo: UniverseRepository,
    onOpenGod: (String) -> Unit,
    onNotify: (String) -> Unit
) {
    val scope = rememberCoroutineScope()
    val me = repo.currentGod.value ?: return
    val social = repo.socialOverview.value

    val pendingIncoming = social.neighbors.filter { it.status == "PENDING" && it.addresseeGodId == me.id }
    val acceptedNeighbors = social.neighbors.filter { it.status == "ACCEPTED" }

    var tabIndex by remember { mutableIntStateOf(0) }
    var showDelegateSheet by remember { mutableStateOf(false) }
    var showAngelPicker by remember { mutableStateOf(false) }

    var selectedAngelIdx by remember { mutableIntStateOf(0) }
    var taskTitle by remember { mutableStateOf("") }
    var taskDesc by remember { mutableStateOf("") }
    var taskReward by remember { mutableStateOf("20") }
    var submissionNote by remember { mutableStateOf("") }

    val tabs = listOf(
        "Neighbors (${acceptedNeighbors.size})",
        "Angels (${social.angels.size})",
        "Tasks (${repo.delegatedTasks.size})"
    )

    Column(modifier = Modifier.fillMaxSize().background(TuxColors.BaseSurface)) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = TuxSpacing.lg, vertical = TuxSpacing.sm),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text("Social", style = MaterialTheme.typography.displaySmall, color = TuxColors.TextPrimary)
            if (social.angels.isNotEmpty()) {
                Button(
                    onClick = { showDelegateSheet = true },
                    shape = RoundedCornerShape(TuxRadius.pill),
                    colors = ButtonDefaults.buttonColors(containerColor = TuxColors.AccentGold, contentColor = TuxColors.CanvasBlack),
                    contentPadding = PaddingValues(horizontal = 14.dp, vertical = 8.dp),
                    modifier = Modifier.height(36.dp)
                ) {
                    Icon(Icons.Default.Add, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(4.dp))
                    Text("Delegate", style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.Bold)
                }
            }
        }

        TuxUnderlineTabBar(tabs = tabs, selectedIndex = tabIndex, onSelect = { tabIndex = it })

        LazyColumn(
            modifier = Modifier.weight(1f).fillMaxWidth(),
            contentPadding = PaddingValues(TuxSpacing.lg),
            verticalArrangement = Arrangement.spacedBy(TuxSpacing.sm)
        ) {
            when (tabIndex) {
                // NEIGHBORS
                0 -> {
                    if (pendingIncoming.isNotEmpty()) {
                        item {
                            Text("Pending Requests (${pendingIncoming.size})", style = MaterialTheme.typography.titleSmall, color = TuxColors.AccentGold)
                        }
                        items(pendingIncoming) { n ->
                            TuxCard(modifier = Modifier.fillMaxWidth(), borderColor = TuxColors.AccentGold.copy(alpha = 0.35f)) {
                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                    Column(Modifier.weight(1f)) {
                                        Text(n.godname, fontWeight = FontWeight.Bold)
                                        Text(n.primaryConcept ?: "Cosmos", style = MaterialTheme.typography.labelSmall, color = TuxColors.AccentCyan)
                                    }
                                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                        Button(
                                            onClick = { scope.launch { onNotify(repo.respondNeighbor(n.neighborId, "ACCEPTED")) } },
                                            shape = RoundedCornerShape(TuxRadius.pill),
                                            colors = ButtonDefaults.buttonColors(containerColor = TuxColors.SuccessEmerald, contentColor = TuxColors.CanvasBlack),
                                            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 4.dp),
                                            modifier = Modifier.height(34.dp)
                                        ) { Text("Accept", style = MaterialTheme.typography.labelSmall) }
                                        OutlinedButton(
                                            onClick = { scope.launch { onNotify(repo.respondNeighbor(n.neighborId, "DECLINED")) } },
                                            shape = RoundedCornerShape(TuxRadius.pill),
                                            border = BorderStroke(1.dp, TuxColors.BorderControl),
                                            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 4.dp),
                                            modifier = Modifier.height(34.dp)
                                        ) { Text("Decline", style = MaterialTheme.typography.labelSmall) }
                                    }
                                }
                            }
                        }
                    }

                    if (acceptedNeighbors.isEmpty()) {
                        item {
                            Text("No Neighbors yet. Discover Gods in the Feed tab.", color = TuxColors.TextTertiary)
                        }
                    } else {
                        items(acceptedNeighbors) { n ->
                            TuxCard(modifier = Modifier.fillMaxWidth(), onClick = { onOpenGod(n.godId) }) {
                                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                                    CosmicAvatar(name = n.godname, concept = n.primaryConcept, size = 40.dp)
                                    Spacer(Modifier.width(10.dp))
                                    Column(Modifier.weight(1f)) {
                                        Text(n.godname, fontWeight = FontWeight.Bold, color = TuxColors.TextPrimary)
                                        Text(n.domainName, style = MaterialTheme.typography.labelSmall, color = TuxColors.TextTertiary)
                                    }
                                    TuxBadge(
                                        text = n.primaryConcept ?: "Cosmos",
                                        textColor = TuxColors.AccentCyan,
                                        containerColor = TuxColors.AccentCyanDim
                                    )
                                }
                            }
                        }
                    }
                }

                // ANGELS & FOLLOWING
                1 -> {
                    item {
                        Text("My Angels (${social.angels.size})", style = MaterialTheme.typography.titleSmall, color = TuxColors.AccentGold)
                    }
                    if (social.angels.isEmpty()) {
                        item { Text("No Angels following you yet.", color = TuxColors.TextTertiary) }
                    } else {
                        items(social.angels) { a ->
                            TuxCard(modifier = Modifier.fillMaxWidth(), onClick = { onOpenGod(a.godId) }) {
                                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                                    CosmicAvatar(name = a.godname, concept = a.contributedConcept, size = 38.dp)
                                    Spacer(Modifier.width(10.dp))
                                    Column(Modifier.weight(1f)) {
                                        Text(a.godname, fontWeight = FontWeight.Bold)
                                        Text("Linked: ${a.contributedConcept ?: "None"}", style = MaterialTheme.typography.labelSmall, color = TuxColors.AccentCyan)
                                    }
                                }
                            }
                        }
                    }

                    if (social.following.isNotEmpty()) {
                        item {
                            Spacer(Modifier.height(6.dp))
                            Text("Gods I Follow (${social.following.size})", style = MaterialTheme.typography.titleSmall, color = TuxColors.TextSecondary)
                        }
                        items(social.following) { f ->
                            TuxCard(modifier = Modifier.fillMaxWidth(), onClick = { onOpenGod(f.godId) }) {
                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                    Column(Modifier.weight(1f)) {
                                        Text(f.godname, fontWeight = FontWeight.Bold)
                                        Text(f.primaryConcept ?: "—", style = MaterialTheme.typography.labelSmall, color = TuxColors.TextTertiary)
                                    }
                                    TextButton(onClick = {
                                        scope.launch {
                                            runCatching { ApiClient.service.unfollowAngel(mapOf("target_god_id" to f.godId)) }
                                            repo.refreshAllLive()
                                            onNotify("Unfollowed ${f.godname}.")
                                        }
                                    }) {
                                        Text("Unfollow", color = TuxColors.AccentCrimson)
                                    }
                                }
                            }
                        }
                    }
                }

                // DELEGATED TASKS
                2 -> {
                    if (repo.delegatedTasks.isEmpty()) {
                        item {
                            Text(
                                if (social.angels.isEmpty()) "Gain an Angel follower to delegate tasks."
                                else "No delegated tasks yet. Tap Delegate to assign one.",
                                color = TuxColors.TextTertiary
                            )
                        }
                    }
                    items(repo.delegatedTasks) { t ->
                        val isAssigner = t.assignerGodId == me.id
                        val isAngel = t.angelGodId == me.id
                        TuxCard(modifier = Modifier.fillMaxWidth()) {
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                Text(t.title, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                                TuxBadge(
                                    text = "${t.status} • ${t.dpReward.toInt()} DP",
                                    textColor = TuxColors.AccentGold,
                                    containerColor = TuxColors.AccentGoldDim
                                )
                            }
                            Spacer(Modifier.height(4.dp))
                            Text("${t.assignerGodname} → ${t.angelGodname}: ${t.description}", style = MaterialTheme.typography.bodySmall, color = TuxColors.TextSecondary)
                            if (isAngel && t.status == "ASSIGNED") {
                                Spacer(Modifier.height(8.dp))
                                OutlinedTextField(value = submissionNote, onValueChange = { submissionNote = it }, label = { Text("Submission note") }, colors = tuxTextFieldColors(), modifier = Modifier.fillMaxWidth())
                                Spacer(Modifier.height(6.dp))
                                Button(
                                    onClick = {
                                        scope.launch {
                                            onNotify(repo.completeTask(t.taskId, "SUBMIT", submissionNote.ifBlank { "Completed as decreed." }))
                                            submissionNote = ""
                                        }
                                    },
                                    shape = RoundedCornerShape(TuxRadius.pill),
                                    colors = ButtonDefaults.buttonColors(containerColor = TuxColors.AccentGold, contentColor = TuxColors.CanvasBlack)
                                ) { Text("Submit Work") }
                            }
                            if (isAssigner && (t.status == "ASSIGNED" || t.status == "SUBMITTED")) {
                                Spacer(Modifier.height(8.dp))
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    Button(
                                        onClick = { scope.launch { onNotify(repo.completeTask(t.taskId, "APPROVE")) } },
                                        shape = RoundedCornerShape(TuxRadius.pill),
                                        colors = ButtonDefaults.buttonColors(containerColor = TuxColors.SuccessEmerald, contentColor = TuxColors.CanvasBlack)
                                    ) { Text("Approve & Pay") }
                                    OutlinedButton(
                                        onClick = { scope.launch { onNotify(repo.completeTask(t.taskId, "REJECT")) } },
                                        shape = RoundedCornerShape(TuxRadius.pill),
                                        border = BorderStroke(1.dp, TuxColors.BorderControl)
                                    ) { Text("Reject") }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    if (showDelegateSheet && social.angels.isNotEmpty()) {
        val target = social.angels[selectedAngelIdx % social.angels.size]
        ModalBottomSheet(
            onDismissRequest = { showDelegateSheet = false },
            containerColor = TuxColors.ElevatedCard,
            scrimColor = TuxColors.SheetBackdrop,
            shape = RoundedCornerShape(topStart = TuxRadius.lg, topEnd = TuxRadius.lg),
            dragHandle = null
        ) {
            TuxSheetHeader(title = "Delegate Task to Angel", onClose = { showDelegateSheet = false })
            Column(Modifier.padding(TuxSpacing.lg), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                OutlinedButton(
                    onClick = { showAngelPicker = true },
                    shape = RoundedCornerShape(TuxRadius.pill),
                    border = BorderStroke(1.dp, TuxColors.BorderControl),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Icon(Icons.Default.Person, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Angel: ${target.godname}  (Change)")
                }
                OutlinedTextField(value = taskTitle, onValueChange = { taskTitle = it }, label = { Text("Task Title") }, colors = tuxTextFieldColors(), modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = taskDesc, onValueChange = { taskDesc = it }, label = { Text("Instructions") }, minLines = 2, colors = tuxTextFieldColors(), modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = taskReward, onValueChange = { taskReward = it }, label = { Text("DP Reward") }, colors = tuxTextFieldColors(), modifier = Modifier.fillMaxWidth())
                Button(
                    onClick = {
                        if (taskTitle.isBlank() || taskDesc.isBlank()) return@Button
                        scope.launch {
                            onNotify(repo.delegateTask(target.godId, taskTitle.trim(), taskDesc.trim(), taskReward.toDoubleOrNull() ?: 20.0))
                            taskTitle = ""
                            taskDesc = ""
                            showDelegateSheet = false
                        }
                    },
                    shape = RoundedCornerShape(TuxRadius.pill),
                    colors = ButtonDefaults.buttonColors(containerColor = TuxColors.AccentGold, contentColor = TuxColors.CanvasBlack),
                    modifier = Modifier.fillMaxWidth().height(TuxSpacing.ButtonHeight)
                ) { Text("Assign Mandate", fontWeight = FontWeight.Bold) }
                Spacer(Modifier.height(TuxSpacing.md))
            }
        }
    }

    if (showAngelPicker) {
        AlertDialog(
            onDismissRequest = { showAngelPicker = false },
            containerColor = TuxColors.ElevatedCard,
            title = { Text("Choose Angel") },
            text = {
                LazyColumn(Modifier.heightIn(max = 260.dp)) {
                    items(social.angels.size) { idx ->
                        val a = social.angels[idx]
                        Row(
                            Modifier.fillMaxWidth().clickable {
                                selectedAngelIdx = idx
                                showAngelPicker = false
                            }.padding(vertical = 10.dp),
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Text(a.godname, fontWeight = FontWeight.SemiBold, color = TuxColors.TextPrimary)
                            Text(a.contributedConcept ?: "—", style = MaterialTheme.typography.labelSmall, color = TuxColors.AccentCyan)
                        }
                    }
                }
            },
            confirmButton = { TextButton(onClick = { showAngelPicker = false }) { Text("Close") } }
        )
    }
}

@Composable
fun AdminGovernanceScreen(repo: UniverseRepository, onNotify: (String) -> Unit) {
    val scope = rememberCoroutineScope()
    LaunchedEffect(Unit) { repo.loadAdminOverview() }
    val ov = repo.adminOverview.value

    var tabIndex by remember { mutableIntStateOf(0) }
    var selectedGodIdx by remember { mutableIntStateOf(0) }
    var showGodPicker by remember { mutableStateOf(false) }
    var dpAction by remember { mutableStateOf("CREATE") }
    var dpAmount by remember { mutableStateOf("100") }
    var dpReason by remember { mutableStateOf("") }
    var previewGameId by remember { mutableStateOf<String?>(null) }

    if (ov == null) {
        Box(Modifier.fillMaxSize().background(TuxColors.BaseSurface), contentAlignment = Alignment.Center) {
            Text("Loading GOD Governance Console...", color = TuxColors.AccentGold)
        }
        return
    }

    val categories = listOf(
        "1. Platform Overview",
        "2. Users & Accounts",
        "3. Content Management",
        "4. Modes & Nav",
        "5. Whisper Messaging",
        "6. Live Streaming",
        "7. Arcade & Games",
        "8. Worlds & Communities",
        "9. DP & Payments",
        "10. System Notifications",
        "11. Media & Storage",
        "12. Security & Privacy",
        "13. System Config"
    )
    var selectedCat by remember { mutableIntStateOf(0) }

    Column(modifier = Modifier.fillMaxSize().background(TuxColors.BaseSurface)) {
        Text(
            "GOD Governance Console",
            style = MaterialTheme.typography.displaySmall,
            color = TuxColors.TextPrimary,
            modifier = Modifier.padding(horizontal = TuxSpacing.lg, vertical = TuxSpacing.sm)
        )

        // Compact 4-stat KPI row
        TuxCard(
            modifier = Modifier.fillMaxWidth().padding(horizontal = TuxSpacing.lg, vertical = TuxSpacing.xs),
            contentPadding = PaddingValues(vertical = TuxSpacing.sm)
        ) {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceEvenly) {
                TuxStatColumn("${ov.metrics.totalGods}", "Gods")
                TuxStatColumn("${ov.metrics.totalWorlds}", "Worlds", valueColor = TuxColors.AccentCyan)
                TuxStatColumn("${ov.metrics.totalAvatars}", "Avatars")
                TuxStatColumn("${ov.metrics.totalIssuedDp.toInt()}", "Issued DP", valueColor = TuxColors.AccentGold)
            }
        }

        // 13 Category Filter Chips
        LazyRow(
            modifier = Modifier.fillMaxWidth().padding(horizontal = TuxSpacing.lg, vertical = 4.dp),
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            items(categories.size) { idx ->
                FilterChip(
                    selected = selectedCat == idx,
                    onClick = { selectedCat = idx },
                    label = { Text(categories[idx], fontSize = 11.sp, fontWeight = if (selectedCat == idx) FontWeight.Bold else FontWeight.Normal) }
                )
            }
        }

        LazyColumn(
            modifier = Modifier.weight(1f).fillMaxWidth(),
            contentPadding = PaddingValues(TuxSpacing.lg),
            verticalArrangement = Arrangement.spacedBy(TuxSpacing.md)
        ) {
            if (selectedCat == 10) {
                item { AdminMediaStorageSection(onNotify) }
            } else {
                val activeAdminTab = when (selectedCat) {
                    6 -> 1
                    2 -> 2
                    else -> tabIndex
                }
                when (activeAdminTab) {
                0 -> {
                    item {
                        TuxCard(modifier = Modifier.fillMaxWidth()) {
                            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                                Text("Sovereign DP Control", style = MaterialTheme.typography.titleMedium, color = TuxColors.AccentGold)
                                if (ov.gods.isNotEmpty()) {
                                    val target = ov.gods[selectedGodIdx % ov.gods.size]
                                    OutlinedButton(
                                        onClick = { showGodPicker = true },
                                        shape = RoundedCornerShape(TuxRadius.pill),
                                        border = BorderStroke(1.dp, TuxColors.BorderControl),
                                        modifier = Modifier.fillMaxWidth()
                                    ) {
                                        Text("${target.godname} (${target.dpBalance} DP)  •  Change Target")
                                    }
                                    TuxSegmentedPillRow(
                                        options = listOf("CREATE" to "Create", "ERASE" to "Erase", "MODIFY" to "Set Exact"),
                                        selectedKey = dpAction,
                                        onSelect = { dpAction = it }
                                    )
                                    OutlinedTextField(
                                        value = dpAmount,
                                        onValueChange = { dpAmount = it },
                                        label = { Text(if (dpAction == "MODIFY") "Exact Balance (DP)" else "Amount (DP)") },
                                        colors = tuxTextFieldColors(),
                                        modifier = Modifier.fillMaxWidth()
                                    )
                                    OutlinedTextField(
                                        value = dpReason,
                                        onValueChange = { dpReason = it },
                                        label = { Text("Sovereign Reason") },
                                        colors = tuxTextFieldColors(),
                                        modifier = Modifier.fillMaxWidth()
                                    )
                                    Button(
                                        onClick = {
                                            scope.launch {
                                                onNotify(repo.adminAdjustDp(target.id, dpAction, dpAmount.toDoubleOrNull() ?: 0.0, dpReason))
                                                dpReason = ""
                                            }
                                        },
                                        shape = RoundedCornerShape(TuxRadius.pill),
                                        colors = ButtonDefaults.buttonColors(
                                            containerColor = if (dpAction == "ERASE") TuxColors.WarningCoral else TuxColors.AccentGold,
                                            contentColor = TuxColors.CanvasBlack
                                        ),
                                        modifier = Modifier.fillMaxWidth().height(TuxSpacing.ButtonHeight)
                                    ) { Text("Execute $dpAction DP", fontWeight = FontWeight.Bold) }
                                }
                            }
                        }
                    }
                }

                1 -> items(ov.games) { gm ->
                    var rewardText by remember(gm.gameId) { mutableStateOf(gm.dpRewardPerWin.toInt().toString()) }
                    var capText by remember(gm.gameId) { mutableStateOf(gm.dailyWinCap.toString()) }
                    val isPreview = previewGameId == gm.gameId

                    TuxCard(modifier = Modifier.fillMaxWidth()) {
                        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                Text(gm.title, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                                TuxBadge(
                                    text = gm.status,
                                    textColor = if (gm.status == "APPROVED") TuxColors.SuccessEmerald else TuxColors.WarningOrange,
                                    containerColor = TuxColors.FillSubtle
                                )
                            }
                            Text("Creator: ${gm.creatorGodname} • ${gm.runtimeType}", style = MaterialTheme.typography.labelSmall, color = TuxColors.TextTertiary)
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                OutlinedTextField(value = rewardText, onValueChange = { rewardText = it }, label = { Text("DP/Win") }, colors = tuxTextFieldColors(), modifier = Modifier.weight(1f))
                                OutlinedTextField(value = capText, onValueChange = { capText = it }, label = { Text("Daily Cap") }, colors = tuxTextFieldColors(), modifier = Modifier.weight(1f))
                            }
                            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                OutlinedButton(
                                    onClick = { previewGameId = if (isPreview) null else gm.gameId },
                                    shape = RoundedCornerShape(TuxRadius.pill),
                                    border = BorderStroke(1.dp, TuxColors.BorderControl)
                                ) { Text(if (isPreview) "Hide" else "Preview") }
                                if (gm.status != "APPROVED") {
                                    Button(
                                        onClick = {
                                            scope.launch {
                                                onNotify(repo.adminReviewGame(gm.gameId, "APPROVED", rewardText.toDoubleOrNull() ?: 5.0, capText.toIntOrNull() ?: 5))
                                            }
                                        },
                                        shape = RoundedCornerShape(TuxRadius.pill),
                                        colors = ButtonDefaults.buttonColors(containerColor = TuxColors.SuccessEmerald, contentColor = TuxColors.CanvasBlack)
                                    ) { Text("Approve") }
                                }
                                if (gm.status != "REJECTED") {
                                    OutlinedButton(
                                        onClick = {
                                            scope.launch {
                                                onNotify(repo.adminReviewGame(gm.gameId, "REJECTED", rewardText.toDoubleOrNull() ?: 5.0, capText.toIntOrNull() ?: 5))
                                            }
                                        },
                                        shape = RoundedCornerShape(TuxRadius.pill),
                                        border = BorderStroke(1.dp, TuxColors.WarningCoral.copy(alpha = 0.5f))
                                    ) { Text("Reject", color = TuxColors.WarningCoral) }
                                }
                            }

                            if (isPreview) {
                                SandboxedGameWebView(game = gm, onWinScore = { onNotify("Admin preview score: $it") }, modifier = Modifier.fillMaxWidth().height(230.dp))
                            }
                        }
                    }
                }

                2 -> {
                    if (ov.pendingConcepts.isEmpty()) {
                        item { Text("No pending concepts.", color = TuxColors.TextTertiary) }
                    } else {
                        items(ov.pendingConcepts) { c ->
                            TuxCard(modifier = Modifier.fillMaxWidth()) {
                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                    Column(Modifier.weight(1f)) {
                                        Text(c.name, fontWeight = FontWeight.Bold)
                                        Text(c.description, style = MaterialTheme.typography.bodySmall, color = TuxColors.TextSecondary)
                                    }
                                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                        Button(
                                            onClick = { scope.launch { ApiClient.service.reviewConcept(c.id, mapOf("status" to "APPROVED")); repo.loadAdminOverview() } },
                                            shape = RoundedCornerShape(TuxRadius.pill),
                                            colors = ButtonDefaults.buttonColors(containerColor = TuxColors.SuccessEmerald, contentColor = TuxColors.CanvasBlack)
                                        ) { Text("Approve") }
                                        OutlinedButton(
                                            onClick = { scope.launch { ApiClient.service.reviewConcept(c.id, mapOf("status" to "REJECTED")); repo.loadAdminOverview() } },
                                            shape = RoundedCornerShape(TuxRadius.pill)
                                        ) { Text("Reject") }
                                    }
                                }
                            }
                        }
                    }
                    if (ov.reports.isEmpty()) {
                        item { Text("No safety reports.", color = TuxColors.TextTertiary) }
                    } else {
                        items(ov.reports) { r ->
                            TuxCard(modifier = Modifier.fillMaxWidth()) {
                                Text("${r.targetType} [${r.status}] — by ${r.reporterGodname}", fontWeight = FontWeight.Bold, color = TuxColors.WarningCoral)
                                Text(r.reason, style = MaterialTheme.typography.bodySmall, color = TuxColors.TextSecondary)
                                if (r.status == "OPEN") {
                                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.padding(top = 6.dp)) {
                                        Button(
                                            onClick = { scope.launch { ApiClient.service.resolveReport(r.reportId, mapOf("status" to "RESOLVED")); repo.loadAdminOverview() } },
                                            shape = RoundedCornerShape(TuxRadius.pill)
                                        ) { Text("Resolve") }
                                        OutlinedButton(
                                            onClick = { scope.launch { ApiClient.service.resolveReport(r.reportId, mapOf("status" to "DISMISSED")); repo.loadAdminOverview() } },
                                            shape = RoundedCornerShape(TuxRadius.pill)
                                        ) { Text("Dismiss") }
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

    if (showGodPicker) {
        AlertDialog(
            onDismissRequest = { showGodPicker = false },
            containerColor = TuxColors.ElevatedCard,
            title = { Text("Select Target God") },
            text = {
                LazyColumn(Modifier.heightIn(max = 280.dp)) {
                    items(ov.gods.size) { idx ->
                        val g = ov.gods[idx]
                        Row(
                            Modifier.fillMaxWidth().clickable {
                                selectedGodIdx = idx
                                showGodPicker = false
                            }.padding(vertical = 10.dp),
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Text(g.godname, fontWeight = FontWeight.SemiBold, color = TuxColors.TextPrimary)
                            Text("${g.dpBalance} DP", color = TuxColors.AccentGold, style = MaterialTheme.typography.labelMedium)
                        }
                    }
                }
            },
            confirmButton = { TextButton(onClick = { showGodPicker = false }) { Text("Close") } }
        )
    }
}
