package com.godstales.app.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.godstales.app.data.UniverseRepository
import com.godstales.app.model.ConceptItem
import com.godstales.app.model.ConceptRelationItem
import com.godstales.app.network.ApiClient
import com.godstales.app.ui.components.TuxBadge
import com.godstales.app.ui.components.TuxCard
import com.godstales.app.ui.components.tuxTextFieldColors
import com.godstales.app.ui.theme.TuxColors
import com.godstales.app.ui.theme.TuxRadius
import com.godstales.app.ui.theme.TuxSpacing
import kotlinx.coroutines.launch

@Composable
fun ConceptsScreen(
    repo: UniverseRepository,
    onBack: () -> Unit,
    onNotify: (String) -> Unit
) {
    val scope = rememberCoroutineScope()
    var concepts by remember { mutableStateOf<List<ConceptItem>>(emptyList()) }
    var relations by remember { mutableStateOf<List<ConceptRelationItem>>(emptyList()) }
    var loading by remember { mutableStateOf(true) }
    var synthA by remember { mutableStateOf("") }
    var synthB by remember { mutableStateOf("") } // "" = Solo Evolution
    var showPickerA by remember { mutableStateOf(false) }
    var showPickerB by remember { mutableStateOf(false) }
    var synthesizing by remember { mutableStateOf(false) }

    var propName by remember { mutableStateOf("") }
    var propCategory by remember { mutableStateOf("ELEMENTAL") }
    var propDesc by remember { mutableStateOf("") }
    var proposing by remember { mutableStateOf(false) }

    val loadConcepts: () -> Unit = {
        scope.launch {
            loading = true
            runCatching { ApiClient.service.getConcepts() }.onSuccess { res ->
                val list = res.concepts.filter { !it.isAdminOnly }
                concepts = list
                relations = res.relations
                if (synthA.isBlank() && list.isNotEmpty()) {
                    synthA = (list.find { it.name.equals("Fire", true) } ?: list.first()).id
                    synthB = (list.find { it.name.equals("Water", true) } ?: list.getOrNull(1))?.id.orEmpty()
                }
            }.onFailure {
                onNotify(it.message ?: "Failed to load Concepts.")
            }
            loading = false
        }
    }

    LaunchedEffect(Unit) { loadConcepts() }

    val nameOf: (String) -> String = { id -> concepts.find { it.id == id }?.name ?: "(Select)" }

    LazyColumn(
        modifier = Modifier.fillMaxSize().background(TuxColors.BaseSurface),
        contentPadding = PaddingValues(TuxSpacing.lg),
        verticalArrangement = Arrangement.spacedBy(TuxSpacing.md)
    ) {
        item {
            TextButton(onClick = onBack, contentPadding = PaddingValues(0.dp)) {
                Text("← Back to Domain", color = TuxColors.AccentCyan)
            }
            Text("Concept Dictionary & Synthesis", style = MaterialTheme.typography.titleLarge, color = TuxColors.TextPrimary)
            if (loading) {
                LinearProgressIndicator(
                    color = TuxColors.AccentGold,
                    modifier = Modifier.fillMaxWidth().padding(top = 8.dp)
                )
            }
        }

        // Synthesis Card
        item {
            TuxCard(modifier = Modifier.fillMaxWidth(), borderColor = TuxColors.AccentGold.copy(alpha = 0.4f)) {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("Controlled Concept Evolution & Combination", style = MaterialTheme.typography.titleMedium, color = TuxColors.AccentGold)
                    Text(
                        "Combine or evolve approved dictionary concepts (e.g. Fire + Water → Steam, Time + Space → Chrono-Warp, or solo evolution).",
                        style = MaterialTheme.typography.bodySmall,
                        color = TuxColors.TextSecondary
                    )
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        OutlinedButton(
                            onClick = { showPickerA = true },
                            shape = RoundedCornerShape(TuxRadius.pill),
                            border = BorderStroke(1.dp, TuxColors.BorderControl),
                            modifier = Modifier.weight(1f)
                        ) { Text(nameOf(synthA), maxLines = 1, fontSize = 12.sp) }
                        Text("+", color = TuxColors.AccentGold, fontWeight = FontWeight.Bold)
                        OutlinedButton(
                            onClick = { showPickerB = true },
                            shape = RoundedCornerShape(TuxRadius.pill),
                            border = BorderStroke(1.dp, TuxColors.BorderControl),
                            modifier = Modifier.weight(1f)
                        ) { Text(if (synthB.isBlank()) "Solo Evolution" else nameOf(synthB), maxLines = 1, fontSize = 12.sp) }
                    }
                    Button(
                        onClick = {
                            if (synthA.isBlank() || synthesizing) return@Button
                            scope.launch {
                                synthesizing = true
                                runCatching {
                                    val body = mutableMapOf<String, Any>("concept_a_id" to synthA)
                                    if (synthB.isNotBlank()) body["concept_b_id"] = synthB
                                    ApiClient.service.combineConcepts(body)
                                }.onSuccess { res ->
                                    onNotify(res["message"]?.toString() ?: "Concept synthesized!")
                                    repo.refreshAllLive()
                                }.onFailure {
                                    onNotify(it.message ?: "Synthesis failed.")
                                }
                                synthesizing = false
                            }
                        },
                        enabled = !synthesizing && synthA.isNotBlank(),
                        shape = RoundedCornerShape(TuxRadius.pill),
                        colors = ButtonDefaults.buttonColors(containerColor = TuxColors.AccentGold, contentColor = TuxColors.CanvasBlack),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Icon(Icons.Default.AutoAwesome, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(6.dp))
                        Text(if (synthesizing) "Synthesizing…" else "Synthesize", fontWeight = FontWeight.Bold)
                    }

                    if (relations.isNotEmpty()) {
                        HorizontalDivider(color = TuxColors.FillSubtle)
                        Text("Approved Lineage Recipes", style = MaterialTheme.typography.titleSmall, color = TuxColors.AccentCyan)
                        relations.forEach { r ->
                            val lhs = if (!r.secondaryInputName.isNullOrBlank()) "${r.sourceName} + ${r.secondaryInputName}" else r.sourceName
                            Text(
                                "$lhs → ${r.targetName} (${r.relationType})",
                                style = MaterialTheme.typography.bodySmall,
                                color = TuxColors.TextSecondary
                            )
                        }
                    }
                }
            }
        }

        // Propose Concept Form
        item {
            TuxCard(modifier = Modifier.fillMaxWidth()) {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Propose New Concept to Dictionary", style = MaterialTheme.typography.titleMedium, color = TuxColors.TextPrimary)
                    OutlinedTextField(
                        value = propName,
                        onValueChange = { propName = it },
                        label = { Text("Concept Name") },
                        placeholder = { Text("e.g. Gravity") },
                        singleLine = true,
                        colors = tuxTextFieldColors(),
                        modifier = Modifier.fillMaxWidth()
                    )
                    LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        items(listOf("COSMIC", "ELEMENTAL", "KINETIC", "CELESTIAL", "UMBRAL")) { cat ->
                            FilterChip(
                                selected = propCategory == cat,
                                onClick = { propCategory = cat },
                                label = { Text(cat, fontSize = 11.sp) }
                            )
                        }
                    }
                    OutlinedTextField(
                        value = propDesc,
                        onValueChange = { propDesc = it },
                        label = { Text("Description") },
                        placeholder = { Text("Explain what this concept governs…") },
                        minLines = 2,
                        colors = tuxTextFieldColors(),
                        modifier = Modifier.fillMaxWidth()
                    )
                    Button(
                        onClick = {
                            if (propName.isBlank() || proposing) {
                                if (propName.isBlank()) onNotify("Enter a concept name.")
                                return@Button
                            }
                            scope.launch {
                                proposing = true
                                runCatching {
                                    ApiClient.service.proposeConcept(
                                        mapOf(
                                            "name" to propName.trim(),
                                            "category" to propCategory,
                                            "description" to propDesc.trim()
                                        )
                                    )
                                }.onSuccess { res ->
                                    propName = ""
                                    propDesc = ""
                                    onNotify(res["message"]?.toString() ?: "Concept submitted for review.")
                                }.onFailure {
                                    onNotify(it.message ?: "Failed to propose concept.")
                                }
                                proposing = false
                            }
                        },
                        enabled = !proposing,
                        shape = RoundedCornerShape(TuxRadius.pill),
                        colors = ButtonDefaults.buttonColors(containerColor = TuxColors.AccentGold, contentColor = TuxColors.CanvasBlack),
                        modifier = Modifier.fillMaxWidth()
                    ) { Text(if (proposing) "Submitting…" else "Submit for Guardian Review", fontWeight = FontWeight.Bold) }
                }
            }
        }

        // Dictionary Cards
        item {
            Text("Approved Dictionary (${concepts.size})", style = MaterialTheme.typography.titleSmall, color = TuxColors.TextSecondary)
        }
        items(concepts, key = { it.id }) { c ->
            TuxCard(modifier = Modifier.fillMaxWidth()) {
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                    TuxBadge(text = c.category.ifBlank { "BASE" }, textColor = TuxColors.AccentGold, containerColor = TuxColors.AccentGoldDim)
                    TuxBadge(text = "${c.godHolders} Gods", textColor = TuxColors.AccentCyan, containerColor = TuxColors.AccentCyanDim)
                }
                Spacer(Modifier.height(4.dp))
                Text(c.name, fontWeight = FontWeight.Bold, color = TuxColors.TextPrimary)
                if (c.description.isNotBlank()) {
                    Text(c.description, style = MaterialTheme.typography.bodySmall, color = TuxColors.TextSecondary)
                }
            }
        }
    }

    if (showPickerA) {
        AlertDialog(
            onDismissRequest = { showPickerA = false },
            containerColor = TuxColors.ElevatedCard,
            title = { Text("Select Primary Concept") },
            text = {
                LazyColumn(Modifier.heightIn(max = 280.dp)) {
                    items(concepts, key = { it.id }) { c ->
                        Row(
                            Modifier.fillMaxWidth().clickable {
                                synthA = c.id
                                showPickerA = false
                            }.padding(vertical = 10.dp),
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Text(c.name, color = TuxColors.TextPrimary, fontWeight = FontWeight.SemiBold)
                            Text(c.category, color = TuxColors.AccentCyan, fontSize = 11.sp)
                        }
                    }
                }
            },
            confirmButton = { TextButton(onClick = { showPickerA = false }) { Text("Close") } }
        )
    }

    if (showPickerB) {
        AlertDialog(
            onDismissRequest = { showPickerB = false },
            containerColor = TuxColors.ElevatedCard,
            title = { Text("Select Secondary Concept") },
            text = {
                LazyColumn(Modifier.heightIn(max = 280.dp)) {
                    item {
                        Text(
                            "(Solo Evolution)",
                            color = TuxColors.AccentGold,
                            fontWeight = FontWeight.SemiBold,
                            modifier = Modifier.fillMaxWidth().clickable {
                                synthB = ""
                                showPickerB = false
                            }.padding(vertical = 10.dp)
                        )
                    }
                    items(concepts, key = { it.id }) { c ->
                        Row(
                            Modifier.fillMaxWidth().clickable {
                                synthB = c.id
                                showPickerB = false
                            }.padding(vertical = 10.dp),
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Text(c.name, color = TuxColors.TextPrimary, fontWeight = FontWeight.SemiBold)
                            Text(c.category, color = TuxColors.AccentCyan, fontSize = 11.sp)
                        }
                    }
                }
            },
            confirmButton = { TextButton(onClick = { showPickerB = false }) { Text("Close") } }
        )
    }
}
