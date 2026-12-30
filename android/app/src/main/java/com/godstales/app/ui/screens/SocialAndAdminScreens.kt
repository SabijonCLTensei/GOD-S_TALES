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
        "Tasks (${repo.delegatedTasks.size})",
        "Blocked (${social.blocked.size})"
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
                                    Row(horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.CenterVertically) {
                                        TuxBadge(
                                            text = n.primaryConcept ?: "Cosmos",
                                            textColor = TuxColors.AccentCyan,
                                            containerColor = TuxColors.AccentCyanDim
                                        )
                                        TextButton(onClick = { scope.launch { onNotify(repo.removeNeighbor(n.godId)) } }) {
                                            Text("Remove", color = TuxColors.AccentCrimson, fontSize = 11.sp)
                                        }
                                    }
                                }
                            }
                        }
                    }
                }

                // ANGELS & FOLLOWING
                1 -> {
                    item {
                        Text("My Angels (${social.angels.size})", style = MaterialTheme.typography.titleSmall, color = TuxColors.AccentGold)
                        Text(
                            "Following as an Angel costs DP per platform policy and atomically links your Primary Concept while active.",
                            style = MaterialTheme.typography.labelSmall,
                            color = TuxColors.TextTertiary
                        )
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
                            if (!t.submissionNote.isNullOrBlank()) {
                                Text("Note: ${t.submissionNote}", style = MaterialTheme.typography.labelSmall, color = TuxColors.AccentCyan, modifier = Modifier.padding(top = 4.dp))
                            }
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

                // BLOCKED GODS
                3 -> {
                    if (social.blocked.isEmpty()) {
                        item { Text("You have not blocked any Gods.", color = TuxColors.TextTertiary) }
                    } else {
                        items(social.blocked, key = { it.godId }) { b ->
                            TuxCard(modifier = Modifier.fillMaxWidth()) {
                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                    Column(Modifier.weight(1f)) {
                                        Text(b.godname, fontWeight = FontWeight.Bold, color = TuxColors.TextPrimary)
                                        Text("Blocked", style = MaterialTheme.typography.labelSmall, color = TuxColors.WarningCoral)
                                    }
                                    OutlinedButton(
                                        onClick = { scope.launch { onNotify(repo.unblockGod(b.godId)) } },
                                        shape = RoundedCornerShape(TuxRadius.pill)
                                    ) { Text("Unblock") }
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
                OutlinedTextField(value = taskReward, onValueChange = { taskReward = it }, label = { Text("DP Reward (1–500)") }, colors = tuxTextFieldColors(), modifier = Modifier.fillMaxWidth())
                Button(
                    onClick = {
                        val rewardNum = taskReward.toDoubleOrNull()
                        if (taskTitle.isBlank() || taskDesc.isBlank()) {
                            onNotify("Title and instructions are required.")
                            return@Button
                        }
                        if (rewardNum == null || rewardNum < 1.0 || rewardNum > 500.0) {
                            onNotify("DP Reward must be between 1 and 500.")
                            return@Button
                        }
                        scope.launch {
                            onNotify(repo.delegateTask(target.godId, taskTitle.trim(), taskDesc.trim(), rewardNum))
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
private fun AdminPolicyEditorCard(
    policyKey: String,
    policies: Map<String, Any>,
    repo: UniverseRepository,
    onNotify: (String) -> Unit
) {
    val scope = rememberCoroutineScope()
    val gson = remember { com.google.gson.GsonBuilder().setPrettyPrinting().create() }
    val rawInitial = remember(policyKey, policies[policyKey]) {
        val v = policies[policyKey]
        if (v != null) gson.toJson(v) else "{}"
    }
    var jsonText by remember(rawInitial) { mutableStateOf(rawInitial) }
    var saving by remember { mutableStateOf(false) }

    TuxCard(modifier = Modifier.fillMaxWidth()) {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text("Policy: $policyKey", style = MaterialTheme.typography.titleSmall, color = TuxColors.AccentGold)
            OutlinedTextField(
                value = jsonText,
                onValueChange = { jsonText = it },
                minLines = 3,
                maxLines = 8,
                colors = tuxTextFieldColors(),
                modifier = Modifier.fillMaxWidth()
            )
            Button(
                onClick = {
                    if (saving) return@Button
                    scope.launch {
                        saving = true
                        runCatching {
                            @Suppress("UNCHECKED_CAST")
                            val parsed = gson.fromJson(jsonText, Map::class.java) as? Map<String, Any>
                                ?: throw IllegalArgumentException("Enter a valid JSON object.")
                            ApiClient.service.updateAdminPolicy(policyKey, mapOf("value" to parsed))
                        }.onSuccess { res ->
                            onNotify(res["message"]?.toString() ?: "Saved $policyKey.")
                            repo.loadAdminOverview()
                        }.onFailure {
                            onNotify(it.message ?: "Failed to save $policyKey.")
                        }
                        saving = false
                    }
                },
                enabled = !saving,
                shape = RoundedCornerShape(TuxRadius.pill),
                colors = ButtonDefaults.buttonColors(containerColor = TuxColors.AccentGold, contentColor = TuxColors.CanvasBlack)
            ) { Text(if (saving) "Saving…" else "Save $policyKey", fontWeight = FontWeight.Bold) }
        }
    }
}

@Composable
fun AdminGovernanceScreen(repo: UniverseRepository, onNotify: (String) -> Unit) {
    val scope = rememberCoroutineScope()
    LaunchedEffect(Unit) { repo.loadAdminOverview() }
    val ov = repo.adminOverview.value

    var selectedGodIdx by remember { mutableIntStateOf(0) }
    var showGodPicker by remember { mutableStateOf(false) }
    var showDpConfirm by remember { mutableStateOf(false) }
    var statusConfirmGod by remember { mutableStateOf<com.godstales.app.model.GodAccount?>(null) }
    var dpAction by remember { mutableStateOf("CREATE") }
    var dpAmount by remember { mutableStateOf("100") }
    var dpReason by remember { mutableStateOf("") }
    var resolutionNote by remember { mutableStateOf("") }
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

        // Compact 4-stat KPI row (includes Active Lives)
        TuxCard(
            modifier = Modifier.fillMaxWidth().padding(horizontal = TuxSpacing.lg, vertical = TuxSpacing.xs),
            contentPadding = PaddingValues(vertical = TuxSpacing.sm)
        ) {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceEvenly) {
                TuxStatColumn("${ov.metrics.totalGods}", "Gods")
                TuxStatColumn("${ov.metrics.totalWorlds}", "Worlds", valueColor = TuxColors.AccentCyan)
                TuxStatColumn("${ov.metrics.activeLives}", "Active Lives", valueColor = TuxColors.AccentCrimson)
                TuxStatColumn("${String.format("%.0f", ov.metrics.totalIssuedDp)}", "Issued DP", valueColor = TuxColors.AccentGold)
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
            when (selectedCat) {
                // 1. Platform Overview & Service Status
                0 -> {
                    item {
                        TuxCard(modifier = Modifier.fillMaxWidth()) {
                            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                Text("System Service Status", style = MaterialTheme.typography.titleMedium, color = TuxColors.AccentGold)
                                Text("Open Safety Reports: ${ov.metrics.openReports}", color = TuxColors.TextPrimary, style = MaterialTheme.typography.bodySmall)
                                Text("Total Avatars: ${ov.metrics.totalAvatars}", color = TuxColors.TextPrimary, style = MaterialTheme.typography.bodySmall)
                                ov.systemStatus.entries.sortedBy { it.key }.forEach { (k, v) ->
                                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                        Text(k, style = MaterialTheme.typography.labelSmall, color = TuxColors.TextSecondary)
                                        Text(v.toString(), style = MaterialTheme.typography.labelSmall, color = TuxColors.AccentCyan, fontWeight = FontWeight.Bold)
                                    }
                                }
                            }
                        }
                    }
                }

                // 2. Users & Accounts (Suspend / Restore)
                1 -> {
                    items(ov.gods, key = { it.id }) { g ->
                        val isSuspended = g.status.equals("SUSPENDED", ignoreCase = true)
                        TuxCard(modifier = Modifier.fillMaxWidth()) {
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                Column(Modifier.weight(1f)) {
                                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                                        Text(g.godname, fontWeight = FontWeight.Bold, color = TuxColors.TextPrimary)
                                        TuxBadge(
                                            text = g.status,
                                            textColor = if (isSuspended) TuxColors.WarningCoral else TuxColors.SuccessEmerald,
                                            containerColor = TuxColors.FillSubtle
                                        )
                                    }
                                    Text("${g.domainName} • ${String.format("%.1f", g.dpBalance)} DP", style = MaterialTheme.typography.labelSmall, color = TuxColors.TextTertiary)
                                }
                                if (!g.isAdmin) {
                                    OutlinedButton(
                                        onClick = { statusConfirmGod = g },
                                        shape = RoundedCornerShape(TuxRadius.pill),
                                        border = BorderStroke(1.dp, if (isSuspended) TuxColors.SuccessEmerald else TuxColors.WarningCoral)
                                    ) {
                                        Text(if (isSuspended) "Restore" else "Suspend", color = if (isSuspended) TuxColors.SuccessEmerald else TuxColors.WarningCoral, fontSize = 11.sp)
                                    }
                                }
                            }
                        }
                    }
                }

                // 3. Content Management (Concepts & Reports)
                2 -> {
                    item {
                        OutlinedTextField(
                            value = resolutionNote,
                            onValueChange = { resolutionNote = it },
                            label = { Text("Resolution Note (optional)") },
                            singleLine = true,
                            colors = tuxTextFieldColors(),
                            modifier = Modifier.fillMaxWidth()
                        )
                    }
                    if (ov.pendingConcepts.isEmpty()) {
                        item { Text("No pending concepts.", color = TuxColors.TextTertiary) }
                    } else {
                        items(ov.pendingConcepts, key = { it.id }) { c ->
                            TuxCard(modifier = Modifier.fillMaxWidth()) {
                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                    Column(Modifier.weight(1f)) {
                                        Text(c.name, fontWeight = FontWeight.Bold)
                                        Text(c.description, style = MaterialTheme.typography.bodySmall, color = TuxColors.TextSecondary)
                                    }
                                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                        Button(
                                            onClick = {
                                                scope.launch {
                                                    runCatching {
                                                        ApiClient.service.reviewConcept(c.id, mapOf("status" to "APPROVED"))
                                                    }.onSuccess { onNotify("Approved ${c.name}."); repo.loadAdminOverview() }
                                                        .onFailure { onNotify(it.message ?: "Failed to approve concept.") }
                                                }
                                            },
                                            shape = RoundedCornerShape(TuxRadius.pill),
                                            colors = ButtonDefaults.buttonColors(containerColor = TuxColors.SuccessEmerald, contentColor = TuxColors.CanvasBlack)
                                        ) { Text("Approve") }
                                        OutlinedButton(
                                            onClick = {
                                                scope.launch {
                                                    runCatching {
                                                        ApiClient.service.reviewConcept(c.id, mapOf("status" to "REJECTED"))
                                                    }.onSuccess { onNotify("Rejected ${c.name}."); repo.loadAdminOverview() }
                                                        .onFailure { onNotify(it.message ?: "Failed to reject concept.") }
                                                }
                                            },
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
                        items(ov.reports, key = { it.reportId }) { r ->
                            TuxCard(modifier = Modifier.fillMaxWidth()) {
                                Text("${r.targetType} [${r.status}] — by ${r.reporterGodname}", fontWeight = FontWeight.Bold, color = TuxColors.WarningCoral)
                                Text(r.reason, style = MaterialTheme.typography.bodySmall, color = TuxColors.TextSecondary)
                                if (r.status == "OPEN") {
                                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.padding(top = 6.dp)) {
                                        Button(
                                            onClick = {
                                                scope.launch {
                                                    runCatching {
                                                        ApiClient.service.resolveReport(
                                                            r.reportId,
                                                            mapOf("status" to "RESOLVED", "resolution_note" to resolutionNote.trim().ifBlank { "Resolved by Admin" })
                                                        )
                                                    }.onSuccess { onNotify("Report resolved."); repo.loadAdminOverview() }
                                                        .onFailure { onNotify(it.message ?: "Failed to resolve report.") }
                                                }
                                            },
                                            shape = RoundedCornerShape(TuxRadius.pill)
                                        ) { Text("Resolve") }
                                        OutlinedButton(
                                            onClick = {
                                                scope.launch {
                                                    runCatching {
                                                        ApiClient.service.resolveReport(
                                                            r.reportId,
                                                            mapOf("status" to "DISMISSED", "resolution_note" to resolutionNote.trim().ifBlank { "Dismissed by Admin" })
                                                        )
                                                    }.onSuccess { onNotify("Report dismissed."); repo.loadAdminOverview() }
                                                        .onFailure { onNotify(it.message ?: "Failed to dismiss report.") }
                                                }
                                            },
                                            shape = RoundedCornerShape(TuxRadius.pill)
                                        ) { Text("Dismiss") }
                                    }
                                }
                            }
                        }
                    }
                }

                // 4. Modes & Nav
                3 -> {
                    item { AdminPolicyEditorCard("MODE_CONFIG", ov.policies, repo, onNotify) }
                    item { AdminPolicyEditorCard("AUTOPLAY_CONFIG", ov.policies, repo, onNotify) }
                }

                // 5. Whisper Messaging
                4 -> {
                    item { AdminPolicyEditorCard("WHISPER_CONFIG", ov.policies, repo, onNotify) }
                }

                // 6. Live Streaming
                5 -> {
                    item { AdminPolicyEditorCard("LIVE_CONFIG", ov.policies, repo, onNotify) }
                    item { Text("Recent Live Streams (${ov.liveStreams.size})", style = MaterialTheme.typography.titleSmall, color = TuxColors.AccentGold) }
                    items(ov.liveStreams) { s ->
                        TuxCard(modifier = Modifier.fillMaxWidth()) {
                            Text("${s["title"] ?: "Live Stream"} [${s["status"] ?: ""}]", fontWeight = FontWeight.Bold, color = TuxColors.TextPrimary)
                            Text("Host: ${s["host_godname"] ?: "—"} • Viewers: ${s["viewer_count"] ?: 0}", style = MaterialTheme.typography.labelSmall, color = TuxColors.TextSecondary)
                        }
                    }
                }

                // 7. Arcade & Games
                6 -> items(ov.games, key = { it.gameId }) { gm ->
                    var rewardText by remember(gm.gameId) { mutableStateOf(String.format("%.1f", gm.dpRewardPerWin)) }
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
                                if (gm.status != "SUSPENDED") {
                                    OutlinedButton(
                                        onClick = {
                                            scope.launch {
                                                onNotify(repo.adminReviewGame(gm.gameId, "SUSPENDED", rewardText.toDoubleOrNull() ?: 5.0, capText.toIntOrNull() ?: 5))
                                            }
                                        },
                                        shape = RoundedCornerShape(TuxRadius.pill),
                                        border = BorderStroke(1.dp, TuxColors.WarningCoral.copy(alpha = 0.5f))
                                    ) { Text("Suspend", color = TuxColors.WarningCoral) }
                                }
                            }
                            if (isPreview) {
                                SandboxedGameWebView(game = gm, onWinScore = { onNotify("Admin preview score: $it") }, modifier = Modifier.fillMaxWidth().height(230.dp))
                            }
                        }
                    }
                }

                // 8. Worlds & Communities
                7 -> {
                    item { AdminPolicyEditorCard("OD-01_WORLD_CREATE_THRESHOLDS", ov.policies, repo, onNotify) }
                    item { AdminPolicyEditorCard("OD-02_WORLD_CREATE_LOGIC", ov.policies, repo, onNotify) }
                    item { AdminPolicyEditorCard("OD-03_ANGEL_FOLLOW_COST", ov.policies, repo, onNotify) }
                }

                // 9. DP & Payments (Sovereign Control + DP Packages + Orders Refund)
                8 -> {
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
                                    ) { Text("${target.godname} (${String.format("%.1f", target.dpBalance)} DP)  •  Change Target") }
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
                                        onClick = { showDpConfirm = true },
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
                    item { AdminPolicyEditorCard("DP_PACKAGES", ov.policies, repo, onNotify) }
                    item { AdminPolicyEditorCard("OD-06_GIFT_10X_LIMITS", ov.policies, repo, onNotify) }
                    item { Text("DP Purchase Orders (${ov.dpOrders.size})", style = MaterialTheme.typography.titleSmall, color = TuxColors.AccentGold) }
                    items(ov.dpOrders, key = { it.orderId }) { ord ->
                        TuxCard(modifier = Modifier.fillMaxWidth()) {
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                Column(Modifier.weight(1f)) {
                                    Text("${ord.godname ?: ord.godId} • ${ord.dpAmount.toInt()} DP (₱${String.format("%.2f", ord.phpAmount)})", fontWeight = FontWeight.Bold, color = TuxColors.TextPrimary)
                                    Text("${ord.status} • ${ord.paymentProvider}", style = MaterialTheme.typography.labelSmall, color = TuxColors.TextSecondary)
                                }
                                if (ord.status == "COMPLETED") {
                                    OutlinedButton(
                                        onClick = {
                                            scope.launch {
                                                runCatching {
                                                    ApiClient.service.refundAdminDpOrder(ord.orderId, mapOf("reason" to "Admin refund via Android"))
                                                }.onSuccess { res ->
                                                    onNotify(res["message"]?.toString() ?: "Order refunded.")
                                                    repo.loadAdminOverview()
                                                }.onFailure { onNotify(it.message ?: "Refund failed.") }
                                            }
                                        },
                                        shape = RoundedCornerShape(TuxRadius.pill)
                                    ) { Text("Mark Refunded", color = TuxColors.WarningCoral, fontSize = 11.sp) }
                                }
                            }
                        }
                    }
                }

                // 10. System Notifications
                9 -> {
                    item {
                        TuxCard(modifier = Modifier.fillMaxWidth()) {
                            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                Text("Push & Notification Status", style = MaterialTheme.typography.titleMedium, color = TuxColors.AccentGold)
                                val notifKeys = ov.systemStatus.entries.filter { it.key.contains("vapid", true) || it.key.contains("fcm", true) || it.key.contains("firebase", true) || it.key.contains("push", true) }
                                if (notifKeys.isEmpty()) {
                                    ov.systemStatus.forEach { (k, v) -> Text("$k: $v", style = MaterialTheme.typography.bodySmall, color = TuxColors.TextSecondary) }
                                } else {
                                    notifKeys.forEach { (k, v) -> Text("$k: $v", style = MaterialTheme.typography.bodySmall, color = TuxColors.AccentCyan) }
                                }
                            }
                        }
                    }
                }

                // 11. Media & Storage
                10 -> {
                    item { AdminMediaStorageSection(onNotify) }
                    item { AdminPolicyEditorCard("OD-10_MEDIA_LIMITS", ov.policies, repo, onNotify) }
                }

                // 12. Security & Privacy (Audit Logs)
                11 -> {
                    item { Text("Recent Audit Logs (${ov.auditLogs.size})", style = MaterialTheme.typography.titleSmall, color = TuxColors.AccentGold) }
                    items(ov.auditLogs.take(40)) { log ->
                        TuxCard(modifier = Modifier.fillMaxWidth(), contentPadding = PaddingValues(12.dp)) {
                            Text("${log.actionType} (${log.targetType})", fontWeight = FontWeight.Bold, style = MaterialTheme.typography.labelLarge, color = TuxColors.TextPrimary)
                            Text("By ${log.actorGodname ?: "System"} • ${log.targetId}", style = MaterialTheme.typography.labelSmall, color = TuxColors.TextSecondary)
                        }
                    }
                }

                // 13. System Config
                else -> {
                    item { AdminPolicyEditorCard("OD-04_POST_REWARD", ov.policies, repo, onNotify) }
                    item { AdminPolicyEditorCard("OD-05_DOMAIN_RENAME", ov.policies, repo, onNotify) }
                    item { AdminPolicyEditorCard("OD-07_UNFOLLOW_PENALTY", ov.policies, repo, onNotify) }
                }
            }
        }
    }

    if (showDpConfirm && ov.gods.isNotEmpty()) {
        val target = ov.gods[selectedGodIdx % ov.gods.size]
        val amt = dpAmount.toDoubleOrNull() ?: 0.0
        AlertDialog(
            onDismissRequest = { showDpConfirm = false },
            containerColor = TuxColors.ElevatedCard,
            title = { Text("Confirm $dpAction DP") },
            text = { Text("Apply $dpAction $amt DP to ${target.godname}?\nReason: ${dpReason.ifBlank { "(none)" }}") },
            confirmButton = {
                Button(onClick = {
                    showDpConfirm = false
                    scope.launch {
                        onNotify(repo.adminAdjustDp(target.id, dpAction, amt, dpReason))
                        dpReason = ""
                    }
                }) { Text("Confirm") }
            },
            dismissButton = { TextButton(onClick = { showDpConfirm = false }) { Text("Cancel") } }
        )
    }

    statusConfirmGod?.let { g ->
        val nextStatus = if (g.status.equals("SUSPENDED", ignoreCase = true)) "ACTIVE" else "SUSPENDED"
        AlertDialog(
            onDismissRequest = { statusConfirmGod = null },
            containerColor = TuxColors.ElevatedCard,
            title = { Text("${if (nextStatus == "SUSPENDED") "Suspend" else "Restore"} ${g.godname}?") },
            text = { Text("Change account status from ${g.status} to $nextStatus?") },
            confirmButton = {
                Button(onClick = {
                    statusConfirmGod = null
                    scope.launch {
                        runCatching {
                            ApiClient.service.setGodStatus(g.id, mapOf("status" to nextStatus))
                        }.onSuccess {
                            onNotify("${g.godname} is now $nextStatus.")
                            repo.loadAdminOverview()
                        }.onFailure { onNotify(it.message ?: "Failed to update status.") }
                    }
                }) { Text("Confirm") }
            },
            dismissButton = { TextButton(onClick = { statusConfirmGod = null }) { Text("Cancel") } }
        )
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
                            Text("${String.format("%.1f", g.dpBalance)} DP", color = TuxColors.AccentGold, style = MaterialTheme.typography.labelMedium)
                        }
                    }
                }
            },
            confirmButton = { TextButton(onClick = { showGodPicker = false }) { Text("Close") } }
        )
    }
}
