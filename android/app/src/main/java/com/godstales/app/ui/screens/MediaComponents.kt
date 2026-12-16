package com.godstales.app.ui.screens

import android.net.Uri
import android.provider.OpenableColumns
import android.view.ViewGroup
import android.widget.FrameLayout
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CloudUpload
import androidx.compose.material.icons.filled.Movie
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
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.media3.common.MediaItem
import androidx.media3.common.Player
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.ui.PlayerView
import coil.compose.AsyncImage
import com.godstales.app.data.UniverseRepository
import com.godstales.app.model.EchoPreviewItem
import com.godstales.app.network.ApiClient
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

data class UnifiedFeedItem(
    val key: String,
    val feedType: String, // HEAVENLY_POST | TALE | MEDIA
    val targetId: String,
    val title: String,
    val body: String,
    val authorLabel: String,
    val authorAvatarUrl: String = "",
    val revealedGodId: String? = null,
    val conceptName: String? = null,
    val worldId: String? = null,
    val worldName: String? = null,
    val mediaType: String = "TEXT",
    val mediaUrl: String = "",
    val visibility: String = "PUBLIC",
    val likesCount: Int = 0,
    val commentsCount: Int = 0,
    val myReaction: String? = null,
    val reactionCounts: Map<String, Int> = emptyMap(),
    val echoPreview: EchoPreviewItem? = null,
    val recommendationReason: String = "",
    val createdAt: String = ""
)

fun conceptAccentColor(concept: String?): Color {
    return when (concept?.trim()?.lowercase()) {
        "fire" -> Color(0xFFFB7185)
        "water" -> Color(0xFF38BDF8)
        "time" -> Color(0xFFF5C451)
        "space" -> Color(0xFFA78BFA)
        "shadow" -> Color(0xFF64748B)
        "light" -> Color(0xFFFDE047)
        else -> Color(0xFF7C8CFF)
    }
}

fun initialsFor(label: String): String {
    val words = label.trim().split(Regex("\\s+")).filter { it.isNotBlank() }
    return when {
        words.isEmpty() -> "GT"
        words.size == 1 -> words[0].take(2).uppercase()
        else -> "${words[0].first()}${words[1].first()}".uppercase()
    }
}

fun isPlayableVideoUrl(url: String): Boolean {
    val resolved = ApiClient.resolveMediaUrl(url)
    if (resolved.isBlank()) return false
    if (resolved.startsWith("cosmic-reel://") || resolved.startsWith("lore://")) return false
    if (resolved.contains("youtube.com") || resolved.contains("youtu.be")) return false
    return true
}

@Composable
fun CosmicAvatar(
    name: String,
    avatarUrl: String? = null,
    concept: String? = null,
    size: Dp = 42.dp,
    onClick: (() -> Unit)? = null
) {
    val resolved = ApiClient.resolveMediaUrl(avatarUrl)
    val accent = conceptAccentColor(concept)
    Box(
        modifier = Modifier
            .size(size)
            .clip(CircleShape)
            .background(Brush.linearGradient(listOf(accent.copy(alpha = 0.7f), Color(0xFF1E293B))))
            .border(1.5.dp, Color(0xFFF5C451).copy(alpha = 0.6f), CircleShape)
            .let { if (onClick != null) it.clickable { onClick() } else it },
        contentAlignment = Alignment.Center
    ) {
        if (resolved.isNotBlank()) {
            AsyncImage(
                model = resolved,
                contentDescription = name,
                contentScale = ContentScale.Crop,
                modifier = Modifier.fillMaxSize()
            )
        } else {
            Text(initialsFor(name), color = Color.White, fontWeight = FontWeight.ExtraBold)
        }
    }
}

@Composable
fun ExoVideoPlayer(
    url: String,
    title: String = "Video",
    autoPlay: Boolean = false,
    muted: Boolean = false,
    useController: Boolean = true,
    modifier: Modifier = Modifier
) {
    val context = LocalContext.current
    val resolved = remember(url) { ApiClient.resolveMediaUrl(url) }

    if (!isPlayableVideoUrl(resolved)) {
        Card(
            colors = CardDefaults.cardColors(containerColor = Color(0xFF151C34)),
            modifier = modifier
        ) {
            Column(
                modifier = Modifier.fillMaxSize().padding(16.dp),
                verticalArrangement = Arrangement.Center,
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                Icon(Icons.Default.Movie, contentDescription = null, tint = Color(0xFF38BDF8), modifier = Modifier.size(36.dp))
                Spacer(Modifier.height(6.dp))
                Text("$title — Cosmic Reel", fontWeight = FontWeight.Bold, color = Color(0xFFF5C451))
                Text(resolved.ifBlank { "No stream URL" }, style = MaterialTheme.typography.bodySmall, color = Color(0xFF94A3B8))
            }
        }
        return
    }

    val player = remember(resolved) {
        ExoPlayer.Builder(context).build().apply {
            setMediaItem(MediaItem.fromUri(resolved))
            repeatMode = Player.REPEAT_MODE_ONE
            prepare()
        }
    }

    LaunchedEffect(autoPlay) {
        player.playWhenReady = autoPlay
        if (!autoPlay && player.isPlaying) player.pause()
    }

    LaunchedEffect(muted) {
        player.volume = if (muted) 0f else 1f
    }

    DisposableEffect(player) {
        onDispose {
            player.release()
        }
    }

    AndroidView(
        factory = { ctx ->
            PlayerView(ctx).apply {
                this.player = player
                this.useController = useController
                layoutParams = FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.MATCH_PARENT
                )
            }
        },
        update = { view ->
            view.player = player
            view.useController = useController
        },
        modifier = modifier.clip(RoundedCornerShape(12.dp)).background(Color.Black)
    )
}

@Composable
fun AndroidMediaPickerButton(
    repo: UniverseRepository,
    mimeFilter: String = "*/*",
    buttonLabel: String = "Pick & Upload File from Device",
    onUploaded: (fileUrl: String, mediaType: String, filename: String) -> Unit,
    onError: (String) -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var uploading by remember { mutableStateOf(false) }

    val launcher = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri: Uri? ->
        if (uri == null) return@rememberLauncherForActivityResult
        scope.launch {
            uploading = true
            try {
                val (bytes, filename, mime) = withContext(Dispatchers.IO) {
                    val cr = context.contentResolver
                    val detectedMime = cr.getType(uri) ?: "application/octet-stream"
                    var name = "upload.bin"
                    cr.query(uri, null, null, null, null)?.use { c ->
                        val idx = c.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                        if (idx >= 0 && c.moveToFirst()) name = c.getString(idx) ?: name
                    }
                    val data = cr.openInputStream(uri)?.use { it.readBytes() }
                        ?: throw IllegalStateException("Cannot read selected file.")
                    Triple(data, name, detectedMime)
                }
                val res = repo.uploadMediaBytes(bytes, filename, mime)
                if (res != null) {
                    onUploaded(res.fileUrl, res.mediaType, filename)
                } else {
                    onError("Upload requires Live API mode.")
                }
            } catch (e: Exception) {
                onError(e.message ?: "Upload failed")
            } finally {
                uploading = false
            }
        }
    }

    OutlinedButton(
        onClick = { launcher.launch(mimeFilter) },
        enabled = !uploading,
        modifier = Modifier.fillMaxWidth()
    ) {
        Icon(Icons.Default.CloudUpload, contentDescription = null)
        Spacer(Modifier.width(8.dp))
        Text(if (uploading) "Uploading to Universe..." else buttonLabel)
    }
}
