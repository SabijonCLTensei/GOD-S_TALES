package com.godstales.app.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.godstales.app.model.AdminBackupVerification
import com.godstales.app.model.AdminStorageInfo
import com.godstales.app.network.ApiClient
import com.godstales.app.ui.components.TuxCard
import com.godstales.app.ui.components.tuxTextFieldColors
import com.godstales.app.ui.theme.TuxColors
import kotlinx.coroutines.launch

@Composable
internal fun AdminMediaStorageSection(onNotify: (String) -> Unit) {
    val scope = rememberCoroutineScope()
    var storage by remember { mutableStateOf<AdminStorageInfo?>(null) }
    var backupPath by remember { mutableStateOf("") }
    var storageLoading by remember { mutableStateOf(true) }
    var storageBusy by remember { mutableStateOf("") }
    var storageError by remember { mutableStateOf<String?>(null) }
    var backupVerification by remember { mutableStateOf<AdminBackupVerification?>(null) }
    var showPromoteConfirmation by remember { mutableStateOf(false) }

    LaunchedEffect(Unit) {
        storageLoading = true
        try {
            val response = ApiClient.service.getAdminStorage()
            storage = response.storage
            backupPath = response.storage.backupRelativePath
            storageError = null
        } catch (error: Exception) {
            storageError = error.message ?: "Could not load admin storage settings."
        } finally {
            storageLoading = false
        }
    }

    TuxCard(modifier = Modifier.fillMaxWidth()) {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Text("Upload Backup & Active Storage", style = MaterialTheme.typography.titleMedium, color = TuxColors.AccentGold)
            Text(
                "Choose a server-side folder relative to MEDIA_STORAGE_ROOT. Mount the external drive on the backend host and configure that root there; Android cannot browse the server's drives.",
                style = MaterialTheme.typography.bodySmall,
                color = TuxColors.TextSecondary
            )

            if (storageLoading) {
                CircularProgressIndicator(color = TuxColors.AccentGold, modifier = Modifier.size(24.dp))
            }
            storage?.let { current ->
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text("Active upload folder: ${current.activeRelativePath.ifBlank { "(storage root)" }}", style = MaterialTheme.typography.bodySmall, color = TuxColors.TextPrimary)
                    Text("Backup destination: ${current.backupRelativePath.ifBlank { "Not set" }}", style = MaterialTheme.typography.bodySmall, color = TuxColors.TextPrimary)
                    Text("Latest backup: ${current.lastBackupRelativePath.ifBlank { "None" }}", style = MaterialTheme.typography.bodySmall, color = TuxColors.TextPrimary)
                    current.lastBackupAt?.let {
                        Text("Created: $it", style = MaterialTheme.typography.labelSmall, color = TuxColors.TextTertiary)
                    }
                }
            }
            storageError?.let {
                Text(it, color = TuxColors.WarningCoral, style = MaterialTheme.typography.bodySmall)
            }

            OutlinedTextField(
                value = backupPath,
                onValueChange = { backupPath = it },
                label = { Text("Backup folder under MEDIA_STORAGE_ROOT") },
                placeholder = { Text("backups/external-drive") },
                colors = tuxTextFieldColors(),
                singleLine = true,
                enabled = storageBusy.isEmpty(),
                modifier = Modifier.fillMaxWidth()
            )

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                OutlinedButton(
                    onClick = {
                        scope.launch {
                            storageBusy = "save"
                            try {
                                val response = ApiClient.service.updateAdminStorage(
                                    mapOf("backup_relative_path" to backupPath.trim())
                                )
                                storage = response.storage
                                storageError = null
                                onNotify(response.message)
                            } catch (error: Exception) {
                                storageError = error.message ?: "Could not save backup destination."
                            } finally {
                                storageBusy = ""
                            }
                        }
                    },
                    enabled = storageBusy.isEmpty() && backupPath.isNotBlank(),
                    modifier = Modifier.weight(1f)
                ) {
                    Text(if (storageBusy == "save") "Saving…" else "Save Destination")
                }
                Button(
                    onClick = {
                        scope.launch {
                            storageBusy = "backup"
                            backupVerification = null
                            try {
                                val response = ApiClient.service.createAdminMediaBackup(emptyMap())
                                storage = response.storage
                                backupPath = response.storage.backupRelativePath
                                backupVerification = response.verification
                                storageError = null
                                onNotify(response.message)
                            } catch (error: Exception) {
                                storageError = error.message ?: "Could not create and verify backup."
                            } finally {
                                storageBusy = ""
                            }
                        }
                    },
                    enabled = storageBusy.isEmpty() && !storage?.backupRelativePath.isNullOrBlank(),
                    modifier = Modifier.weight(1f)
                ) {
                    Text(if (storageBusy == "backup") "Copying…" else "Create Backup")
                }
            }

            OutlinedButton(
                onClick = { showPromoteConfirmation = true },
                enabled = storageBusy.isEmpty() && !storage?.lastBackupRelativePath.isNullOrBlank(),
                modifier = Modifier.fillMaxWidth()
            ) {
                Text(if (storageBusy == "promote") "Promoting…" else "Use Latest Backup as Storage")
            }

            backupVerification?.let { verification ->
                val sizeMb = verification.totalBytes / (1024.0 * 1024.0)
                Text(
                    "Verified ${verification.fileCount} files (${String.format("%.1f", sizeMb)} MB)." +
                        if (verification.skippedSymlinks > 0) " Skipped ${verification.skippedSymlinks} symbolic links." else "",
                    color = TuxColors.SuccessEmerald,
                    style = MaterialTheme.typography.bodySmall
                )
            }
            Text(
                "Backups are SHA-256 verified. Promoting a backup does not delete the previous active folder; keep the drive connected and retain another backup.",
                style = MaterialTheme.typography.labelSmall,
                color = TuxColors.TextTertiary
            )
        }
    }

    if (showPromoteConfirmation) {
        AlertDialog(
            onDismissRequest = { showPromoteConfirmation = false },
            containerColor = TuxColors.ElevatedCard,
            title = { Text("Use verified backup as active storage?") },
            text = {
                Text(
                    "Switch uploads to ${storage?.lastBackupRelativePath.orEmpty()}? The current active folder will not be deleted."
                )
            },
            confirmButton = {
                TextButton(
                    onClick = {
                        showPromoteConfirmation = false
                        scope.launch {
                            storageBusy = "promote"
                            try {
                                val response = ApiClient.service.promoteAdminMediaBackup(
                                    mapOf("backup_relative_path" to storage?.lastBackupRelativePath.orEmpty())
                                )
                                storage = response.storage
                                storageError = null
                                onNotify(response.message)
                            } catch (error: Exception) {
                                storageError = error.message ?: "Could not promote the verified backup."
                            } finally {
                                storageBusy = ""
                            }
                        }
                    }
                ) {
                    Text("Promote")
                }
            },
            dismissButton = {
                TextButton(onClick = { showPromoteConfirmation = false }) {
                    Text("Cancel")
                }
            }
        )
    }
}
