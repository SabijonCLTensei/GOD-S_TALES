package com.godstales.app.ui.screens

import android.net.Uri
import android.provider.OpenableColumns
import android.view.ViewGroup
import android.widget.FrameLayout
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CloudUpload
import androidx.compose.material.icons.filled.ErrorOutline
import androidx.compose.material.icons.filled.Movie
import androidx.compose.material.icons.filled.Pause
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.VolumeOff
import androidx.compose.material.icons.filled.VolumeUp
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLifecycleOwner
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.media3.common.MediaItem
import androidx.media3.common.Player
import androidx.media3.common.VideoSize
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.ui.AspectRatioFrameLayout
import androidx.media3.ui.PlayerView
import coil.compose.AsyncImage
import com.godstales.app.data.UniverseRepository
import com.godstales.app.model.EchoPreviewItem
import com.godstales.app.network.ApiClient
import com.godstales.app.ui.theme.TuxColors
import com.godstales.app.ui.theme.TuxMotion
import com.godstales.app.ui.theme.TuxRadius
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
        "fire" -> TuxColors.AccentCrimson
        "water" -> TuxColors.AccentCyan
        "time" -> TuxColors.AccentGold
        "space" -> TuxColors.AccentViolet
        "shadow" -> Color(0xFF64748B)
        "light" -> TuxColors.AccentGold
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
    showStoryRing: Boolean = false,
    animateRing: Boolean = false,
    onClick: (() -> Unit)? = null
) {
    val resolved = ApiClient.resolveMediaUrl(avatarUrl)
    val accent = conceptAccentColor(concept)
    val ringAlpha = if (showStoryRing && animateRing) {
        val infinite = rememberInfiniteTransition(label = "storyRing")
        infinite.animateFloat(
            initialValue = 0.55f,
            targetValue = 1.0f,
            animationSpec = infiniteRepeatable(
                animation = tween(durationMillis = TuxMotion.RingLoopMs / 2, easing = LinearEasing),
                repeatMode = RepeatMode.Reverse
            ),
            label = "storyRingAlpha"
        ).value
    } else {
        0.75f
    }

    val outerBrush = if (showStoryRing) {
        Brush.linearGradient(
            listOf(
                TuxColors.AccentCrimson.copy(alpha = ringAlpha),
                TuxColors.AccentGold.copy(alpha = ringAlpha),
                TuxColors.AccentCyan.copy(alpha = ringAlpha)
            )
        )
    } else {
        Brush.linearGradient(listOf(accent.copy(alpha = 0.55f), TuxColors.BorderControl))
    }

    Box(
        modifier = Modifier
            .size(size)
            .clip(CircleShape)
            .border(if (showStoryRing) 2.dp else 1.dp, outerBrush, CircleShape)
            .padding(if (showStoryRing) 3.dp else 1.dp)
            .clip(CircleShape)
            .background(Brush.linearGradient(listOf(accent.copy(alpha = 0.65f), TuxColors.ElevatedCard)))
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
            Text(
                text = initialsFor(name),
                color = TuxColors.TextPrimary,
                fontWeight = FontWeight.Bold,
                style = if (size <= 32.dp) MaterialTheme.typography.labelSmall else MaterialTheme.typography.labelMedium
            )
        }
    }
}

@androidx.annotation.OptIn(UnstableApi::class)
@Composable
fun ExoVideoPlayer(
    url: String,
    title: String = "Video",
    autoPlay: Boolean = false,
    muted: Boolean = false,
    useController: Boolean = true,
    preserveAspectRatio: Boolean = false,
    showMuteButton: Boolean = true,
    showPlaybackButton: Boolean = false,
    modifier: Modifier = Modifier
) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    val resolved = remember(url) { ApiClient.resolveMediaUrl(url) }

    if (!isPlayableVideoUrl(resolved)) {
        Surface(
            color = TuxColors.CanvasBlack,
            shape = RoundedCornerShape(TuxRadius.md),
            border = BorderStroke(1.dp, TuxColors.FillSubtle),
            modifier = modifier
        ) {
            Column(
                modifier = Modifier.fillMaxSize().padding(16.dp),
                verticalArrangement = Arrangement.Center,
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                Icon(Icons.Default.Movie, contentDescription = null, tint = TuxColors.AccentCyan, modifier = Modifier.size(36.dp))
                Spacer(Modifier.height(6.dp))
                Text("$title — Cosmic Reel", fontWeight = FontWeight.SemiBold, color = TuxColors.AccentGold)
                Text(
                    text = "This media format is unavailable for in-app playback.",
                    style = MaterialTheme.typography.bodySmall,
                    color = TuxColors.TextTertiary
                )
            }
        }
        return
    }

    var videoAspect by remember(resolved) { mutableStateOf<Float?>(null) }
    var isBuffering by remember(resolved) { mutableStateOf(true) }
    var isPlayerPlaying by remember(resolved) { mutableStateOf(false) }
    var playerMuted by remember(resolved) { mutableStateOf(muted) }
    var playbackError by remember(resolved) { mutableStateOf<String?>(null) }

    val player = remember(resolved) {
        ExoPlayer.Builder(context).build().apply {
            setMediaItem(MediaItem.fromUri(resolved))
            repeatMode = Player.REPEAT_MODE_ONE
            prepare()
        }
    }

    DisposableEffect(player) {
        val listener = object : Player.Listener {
            override fun onVideoSizeChanged(videoSize: VideoSize) {
                if (videoSize.width > 0 && videoSize.height > 0) {
                    val par = if (videoSize.pixelWidthHeightRatio > 0f) videoSize.pixelWidthHeightRatio else 1f
                    videoAspect = (videoSize.width * par) / videoSize.height
                }
            }

            override fun onPlaybackStateChanged(playbackState: Int) {
                isBuffering = playbackState == Player.STATE_BUFFERING || playbackState == Player.STATE_IDLE
                if (playbackState == Player.STATE_READY) {
                    playbackError = null
                }
            }

            override fun onIsPlayingChanged(isPlaying: Boolean) {
                isPlayerPlaying = isPlaying
            }

            override fun onPlayerError(error: androidx.media3.common.PlaybackException) {
                isBuffering = false
                playbackError = "Unable to play this video. It may be unavailable, deleted, or unsupported."
            }
        }
        player.addListener(listener)
        onDispose {
            player.removeListener(listener)
        }
    }

    LaunchedEffect(autoPlay) {
        player.playWhenReady = autoPlay
        if (!autoPlay && player.isPlaying) player.pause()
    }

    LaunchedEffect(muted) {
        playerMuted = muted
    }

    LaunchedEffect(playerMuted) {
        player.volume = if (playerMuted) 0f else 1f
    }

    DisposableEffect(lifecycleOwner, player, autoPlay) {
        val observer = LifecycleEventObserver { _, event ->
            when (event) {
                Lifecycle.Event.ON_PAUSE, Lifecycle.Event.ON_STOP -> player.pause()
                Lifecycle.Event.ON_RESUME -> if (autoPlay) player.playWhenReady = true
                else -> Unit
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose {
            lifecycleOwner.lifecycle.removeObserver(observer)
        }
    }

    DisposableEffect(player) {
        onDispose {
            player.release()
        }
    }

    val sizedModifier = if (preserveAspectRatio && videoAspect != null) {
        modifier.aspectRatio(videoAspect!!.coerceIn(0.45f, 2.4f))
    } else {
        modifier
    }

    Box(
        modifier = sizedModifier.clip(RoundedCornerShape(TuxRadius.md)).background(TuxColors.CanvasBlack),
        contentAlignment = Alignment.Center
    ) {
        AndroidView(
            factory = { ctx ->
                PlayerView(ctx).apply {
                    this.player = player
                    this.useController = useController
                    this.resizeMode = AspectRatioFrameLayout.RESIZE_MODE_FIT
                    layoutParams = FrameLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT,
                        ViewGroup.LayoutParams.MATCH_PARENT
                    )
                }
            },
            update = { view ->
                view.player = player
                view.useController = useController
                view.resizeMode = AspectRatioFrameLayout.RESIZE_MODE_FIT
            },
            modifier = Modifier.fillMaxSize()
        )
        if (showPlaybackButton) {
            IconButton(
                onClick = {
                    if (player.isPlaying) player.pause() else player.play()
                },
                modifier = Modifier
                    .align(Alignment.CenterStart)
                    .padding(start = 14.dp)
                    .size(44.dp)
                    .background(Color.Black.copy(alpha = 0.62f), CircleShape)
            ) {
                Icon(
                    imageVector = if (isPlayerPlaying) Icons.Default.Pause else Icons.Default.PlayArrow,
                    contentDescription = if (isPlayerPlaying) "Pause video" else "Play video",
                    tint = Color.White
                )
            }
        }
        if (showMuteButton) {
            IconButton(
                onClick = { playerMuted = !playerMuted },
                modifier = Modifier
                    .align(Alignment.TopEnd)
                    .padding(10.dp)
                    .size(40.dp)
                    .background(Color.Black.copy(alpha = 0.62f), CircleShape)
            ) {
                Icon(
                    imageVector = if (playerMuted) Icons.Default.VolumeOff else Icons.Default.VolumeUp,
                    contentDescription = if (playerMuted) "Unmute video" else "Mute video",
                    tint = Color.White
                )
            }
        }
        if (isBuffering && playbackError == null) {
            CircularProgressIndicator(
                color = TuxColors.AccentGold,
                strokeWidth = 2.5.dp,
                modifier = Modifier.size(30.dp)
            )
        }
        playbackError?.let { msg ->
            Surface(
                color = Color(0xDD090B14),
                shape = RoundedCornerShape(TuxRadius.md),
                modifier = Modifier.fillMaxSize()
            ) {
                Column(
                    modifier = Modifier.fillMaxSize().padding(16.dp),
                    verticalArrangement = Arrangement.Center,
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    Icon(Icons.Default.ErrorOutline, contentDescription = null, tint = TuxColors.WarningCoral, modifier = Modifier.size(30.dp))
                    Spacer(Modifier.height(6.dp))
                    Text(msg, style = MaterialTheme.typography.bodySmall, color = TuxColors.TextHigh)
                    Spacer(Modifier.height(8.dp))
                    TextButton(onClick = {
                        playbackError = null
                        isBuffering = true
                        player.prepare()
                        player.playWhenReady = autoPlay
                    }) {
                        Icon(Icons.Default.Refresh, contentDescription = null, tint = TuxColors.AccentGold, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(4.dp))
                        Text("Retry", color = TuxColors.AccentGold)
                    }
                }
            }
        }
    }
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
        shape = RoundedCornerShape(TuxRadius.pill),
        border = BorderStroke(1.dp, TuxColors.BorderControl),
        modifier = Modifier.fillMaxWidth().height(44.dp)
    ) {
        Icon(Icons.Default.CloudUpload, contentDescription = null, modifier = Modifier.size(18.dp))
        Spacer(Modifier.width(8.dp))
        Text(if (uploading) "Uploading to Universe..." else buttonLabel)
    }
}
