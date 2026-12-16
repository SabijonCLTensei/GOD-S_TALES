package com.godstales.app.ui.screens

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.godstales.app.data.UniverseRepository
import com.godstales.app.network.ApiClient
import kotlinx.coroutines.launch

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

    var selectedAngelIdx by remember { mutableIntStateOf(0) }
    var taskTitle by remember { mutableStateOf("") }
    var taskDesc by remember { mutableStateOf("") }
    var taskReward by remember { mutableStateOf("20") }
    var submissionNote by remember { mutableStateOf("") }

    LazyColumn(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item {
            Text("Neighbors, Angels & Task Delegation", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold, color = Color(0xFFF5C451))
        }

        if (pendingIncoming.isNotEmpty()) {
            item {
                Card(modifier = Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text("Pending Neighbor Requests", fontWeight = FontWeight.Bold, color = Color(0xFFF5C451))
                        pendingIncoming.forEach { n ->
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                Text("${n.godname} (${n.primaryConcept ?: "Cosmos"})", modifier = Modifier.weight(1f))
                                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                    Button(onClick = { scope.launch { onNotify(repo.respondNeighbor(n.neighborId, "ACCEPTED")) } }) { Text("Accept") }
                                    OutlinedButton(onClick = { scope.launch { onNotify(repo.respondNeighbor(n.neighborId, "DECLINED")) } }) { Text("Decline") }
                                }
                            }
                        }
                    }
                }
            }
        }

        item {
            Card(modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text("Accepted Neighbors (${acceptedNeighbors.size})", fontWeight = FontWeight.Bold, color = Color(0xFF38BDF8))
                    if (acceptedNeighbors.isEmpty()) {
                        Text("No Neighbors yet. Discover Gods in Heavenly Realm.", color = Color(0xFF94A3B8))
                    } else {
                        acceptedNeighbors.forEach { n ->
                            Row(Modifier.fillMaxWidth().clickable { onOpenGod(n.godId) }.padding(vertical = 4.dp), horizontalArrangement = Arrangement.SpaceBetween) {
                                Text("${n.godname} (${n.primaryConcept ?: "—"})", fontWeight = FontWeight.Bold)
                                Text(n.domainName, style = MaterialTheme.typography.bodySmall, color = Color(0xFF94A3B8))
                            }
                        }
                    }
                }
            }
        }

        item {
            Card(modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text("My Angels (${social.angels.size}) & Following (${social.following.size})", fontWeight = FontWeight.Bold, color = Color(0xFFF5C451))
                    if (social.angels.isEmpty()) {
                        Text("No Angels following you yet.", color = Color(0xFF94A3B8))
                    } else {
                        social.angels.forEach { a ->
                            Text("• ${a.godname} → Linked Concept: ${a.contributedConcept ?: "None"}", style = MaterialTheme.typography.bodySmall)
                        }
                    }
                    if (social.following.isNotEmpty()) {
                        HorizontalDivider(Modifier.padding(vertical = 4.dp))
                        Text("Gods I Follow:", fontWeight = FontWeight.SemiBold)
                        social.following.forEach { f ->
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                Text("${f.godname} (${f.primaryConcept ?: "—"})", modifier = Modifier.clickable { onOpenGod(f.godId) })
                                TextButton(onClick = {
                                    scope.launch {
                                        runCatching { ApiClient.service.unfollowAngel(mapOf("target_god_id" to f.godId)) }
                                        repo.refreshAllLive()
                                        onNotify("Unfollowed ${f.godname}.")
                                    }
                                }) { Text("Unfollow") }
                            }
                        }
                    }
                }
            }
        }

        item {
            Card(modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Delegate Task to an Angel", fontWeight = FontWeight.Bold, color = Color(0xFF34D399))
                    if (social.angels.isEmpty()) {
                        Text("Wait for a God to follow you as an Angel to delegate tasks.", color = Color(0xFF94A3B8))
                    } else {
                        val target = social.angels[selectedAngelIdx % social.angels.size]
                        OutlinedButton(onClick = { selectedAngelIdx++ }) {
                            Text("Angel: ${target.godname} (Tap to switch)")
                        }
                        OutlinedTextField(value = taskTitle, onValueChange = { taskTitle = it }, label = { Text("Task Title") }, modifier = Modifier.fillMaxWidth())
                        OutlinedTextField(value = taskDesc, onValueChange = { taskDesc = it }, label = { Text("Instructions") }, modifier = Modifier.fillMaxWidth())
                        OutlinedTextField(value = taskReward, onValueChange = { taskReward = it }, label = { Text("DP Reward") }, modifier = Modifier.fillMaxWidth())
                        Button(onClick = {
                            if (taskTitle.isBlank() || taskDesc.isBlank()) return@Button
                            scope.launch {
                                onNotify(repo.delegateTask(target.godId, taskTitle.trim(), taskDesc.trim(), taskReward.toDoubleOrNull() ?: 20.0))
                                taskTitle = ""
                                taskDesc = ""
                            }
                        }) { Text("Assign Mandate") }
                    }
                }
            }
        }

        if (repo.delegatedTasks.isNotEmpty()) {
            item { Text("Delegated Tasks (${repo.delegatedTasks.size})", fontWeight = FontWeight.Bold, color = Color(0xFFF5C451)) }
            items(repo.delegatedTasks) { t ->
                val isAssigner = t.assignerGodId == me.id
                val isAngel = t.angelGodId == me.id
                Card(modifier = Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text("${t.title} [${t.status} • ${t.dpReward} DP]", fontWeight = FontWeight.Bold)
                        Text("${t.assignerGodname} → ${t.angelGodname}: ${t.description}", style = MaterialTheme.typography.bodySmall)
                        if (isAngel && t.status == "ASSIGNED") {
                            OutlinedTextField(value = submissionNote, onValueChange = { submissionNote = it }, label = { Text("Submission note") }, modifier = Modifier.fillMaxWidth())
                            Button(onClick = {
                                scope.launch {
                                    onNotify(repo.completeTask(t.taskId, "SUBMIT", submissionNote.ifBlank { "Completed as decreed." }))
                                    submissionNote = ""
                                }
                            }) { Text("Submit Work") }
                        }
                        if (isAssigner && (t.status == "ASSIGNED" || t.status == "SUBMITTED")) {
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                Button(onClick = { scope.launch { onNotify(repo.completeTask(t.taskId, "APPROVE")) } }) { Text("Approve & Pay") }
                                OutlinedButton(onClick = { scope.launch { onNotify(repo.completeTask(t.taskId, "REJECT")) } }) { Text("Reject") }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun AdminGovernanceScreen(repo: UniverseRepository, onNotify: (String) -> Unit) {
    val scope = rememberCoroutineScope()
    LaunchedEffect(Unit) { repo.loadAdminOverview() }
    val ov = repo.adminOverview.value

    var selectedGodIdx by remember { mutableIntStateOf(0) }
    var dpAction by remember { mutableStateOf("CREATE") }
    var dpAmount by remember { mutableStateOf("100") }
    var dpReason by remember { mutableStateOf("") }
    var previewGameId by remember { mutableStateOf<String?>(null) }

    if (ov == null) {
        Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
            Text("Loading GOD Governance Console...", color = Color(0xFFF5C451))
        }
        return
    }

    LazyColumn(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item {
            Text("GOD Administration — Creation, Destruction & Modification", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold, color = Color(0xFFF5C451))
            Text("Gods: ${ov.metrics.totalGods} • Worlds: ${ov.metrics.totalWorlds} • Avatars: ${ov.metrics.totalAvatars} • Issued DP: ${ov.metrics.totalIssuedDp.toInt()}", style = MaterialTheme.typography.bodySmall, color = Color(0xFF38BDF8))
        }

        // Sovereign DP Control
        item {
            Card(modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Divine Power Sovereign Control", fontWeight = FontWeight.Bold, color = Color(0xFFF5C451))
                    if (ov.gods.isNotEmpty()) {
                        val target = ov.gods[selectedGodIdx % ov.gods.size]
                        OutlinedButton(onClick = { selectedGodIdx++ }) {
                            Text("Target: ${target.godname} (${target.dpBalance} DP) — Tap to switch")
                        }
                        LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            listOf("CREATE", "ERASE", "MODIFY").forEach { act ->
                                item { FilterChip(selected = dpAction == act, onClick = { dpAction = act }, label = { Text(act) }) }
                            }
                        }
                        OutlinedTextField(value = dpAmount, onValueChange = { dpAmount = it }, label = { Text(if (dpAction == "MODIFY") "Exact Balance (DP)" else "Amount (DP)") }, modifier = Modifier.fillMaxWidth())
                        OutlinedTextField(value = dpReason, onValueChange = { dpReason = it }, label = { Text("Sovereign Reason") }, modifier = Modifier.fillMaxWidth())
                        Button(onClick = {
                            scope.launch {
                                onNotify(repo.adminAdjustDp(target.id, dpAction, dpAmount.toDoubleOrNull() ?: 0.0, dpReason))
                                dpReason = ""
                            }
                        }) { Text("Execute $dpAction DP") }
                    }
                }
            }
        }

        // Game PaaS Approvals with Preview & Reward Tuning
        item { Text("Celestial Game PaaS Approvals (${ov.games.size})", fontWeight = FontWeight.Bold, color = Color(0xFF38BDF8)) }
        items(ov.games) { gm ->
            var rewardText by remember(gm.gameId) { mutableStateOf(gm.dpRewardPerWin.toInt().toString()) }
            var capText by remember(gm.gameId) { mutableStateOf(gm.dailyWinCap.toString()) }
            val isPreview = previewGameId == gm.gameId

            Card(modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text("${gm.title} [${gm.status}]", fontWeight = FontWeight.Bold)
                    Text("Creator: ${gm.creatorGodname} • ${gm.runtimeType}", style = MaterialTheme.typography.labelSmall, color = Color(0xFF94A3B8))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(value = rewardText, onValueChange = { rewardText = it }, label = { Text("DP/Win") }, modifier = Modifier.weight(1f))
                        OutlinedTextField(value = capText, onValueChange = { capText = it }, label = { Text("Daily Cap") }, modifier = Modifier.weight(1f))
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        OutlinedButton(onClick = { previewGameId = if (isPreview) null else gm.gameId }) {
                            Text(if (isPreview) "Hide Preview" else "Preview")
                        }
                        if (gm.status != "APPROVED") {
                            Button(onClick = {
                                scope.launch {
                                    onNotify(repo.adminReviewGame(gm.gameId, "APPROVED", rewardText.toDoubleOrNull() ?: 5.0, capText.toIntOrNull() ?: 5))
                                }
                            }) { Text("Approve") }
                        }
                        if (gm.status != "REJECTED") {
                            OutlinedButton(onClick = {
                                scope.launch {
                                    onNotify(repo.adminReviewGame(gm.gameId, "REJECTED", rewardText.toDoubleOrNull() ?: 5.0, capText.toIntOrNull() ?: 5))
                                }
                            }) { Text("Reject") }
                        }
                    }
                    if (isPreview) {
                        SandboxedGameWebView(game = gm, onWinScore = { onNotify("Admin preview score: $it") }, modifier = Modifier.fillMaxWidth().height(230.dp))
                    }
                }
            }
        }

        // Pending Concepts & Reports
        if (ov.pendingConcepts.isNotEmpty()) {
            item { Text("Pending Concepts (${ov.pendingConcepts.size})", fontWeight = FontWeight.Bold, color = Color(0xFFF5C451)) }
            items(ov.pendingConcepts) { c ->
                Card(modifier = Modifier.fillMaxWidth()) {
                    Row(Modifier.padding(12.dp).fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(c.name, fontWeight = FontWeight.Bold)
                            Text(c.description, style = MaterialTheme.typography.bodySmall)
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                            Button(onClick = { scope.launch { ApiClient.service.reviewConcept(c.id, mapOf("status" to "APPROVED")); repo.loadAdminOverview() } }) { Text("Approve") }
                            OutlinedButton(onClick = { scope.launch { ApiClient.service.reviewConcept(c.id, mapOf("status" to "REJECTED")); repo.loadAdminOverview() } }) { Text("Reject") }
                        }
                    }
                }
            }
        }

        if (ov.reports.isNotEmpty()) {
            item { Text("Safety Reports (${ov.reports.size})", fontWeight = FontWeight.Bold, color = Color(0xFFFB7185)) }
            items(ov.reports) { r ->
                Card(modifier = Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(12.dp)) {
                        Text("${r.targetType} [${r.status}] — by ${r.reporterGodname}", fontWeight = FontWeight.Bold)
                        Text(r.reason, style = MaterialTheme.typography.bodySmall)
                        if (r.status == "OPEN") {
                            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.padding(top = 4.dp)) {
                                Button(onClick = { scope.launch { ApiClient.service.resolveReport(r.reportId, mapOf("status" to "RESOLVED")); repo.loadAdminOverview() } }) { Text("Resolve") }
                                OutlinedButton(onClick = { scope.launch { ApiClient.service.resolveReport(r.reportId, mapOf("status" to "DISMISSED")); repo.loadAdminOverview() } }) { Text("Dismiss") }
                            }
                        }
                    }
                }
            }
        }
    }
}
