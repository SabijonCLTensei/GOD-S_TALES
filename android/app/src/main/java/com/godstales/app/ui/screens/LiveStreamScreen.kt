package com.godstales.app.ui.screens

import android.Manifest
import android.annotation.SuppressLint
import android.content.pm.PackageManager
import android.util.Log
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import androidx.media3.common.MediaItem
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.ui.PlayerView
import com.godstales.app.data.UniverseRepository
import com.godstales.app.model.GodAccount
import com.godstales.app.network.ApiClient
import com.godstales.app.ui.theme.TuxColors
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

data class LiveChatMessage(val id: String, val user: String, val text: String)

@SuppressLint("SetJavaScriptEnabled")
@Composable
fun LiveStreamScreen(
    repo: UniverseRepository,
    streamId: String,
    mode: String = "VIEWER", // HOST | VIEWER
    hostGodId: String? = null,
    hostGodName: String = "Celestial Host",
    onClose: () -> Unit,
    onNotify: (String) -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val isHost = mode.equals("HOST", ignoreCase = true)
    val me = repo.currentGod.value

    val messages = remember { mutableStateListOf<LiveChatMessage>() }
    var inputText by remember { mutableStateOf("") }
    var viewerCount by remember { mutableStateOf(1420) }
    var likesCount by remember { mutableStateOf(3820) }
    var statusLabel by remember { mutableStateOf("LIVE") }
    var showMenu by remember { mutableStateOf(false) }
    var camOn by remember { mutableStateOf(true) }
    var micOn by remember { mutableStateOf(true) }
    var followed by remember { mutableStateOf(hostGodId != null && repo.followingGodIds.contains(hostGodId)) }
    var permsGranted by remember {
        mutableStateOf(
            !isHost || (
                ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED &&
                    ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED
                )
        )
    }

    val permLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { result ->
        permsGranted = result.values.all { it }
        if (!permsGranted) {
            onNotify("Camera & Microphone permissions are required to broadcast live.")
        }
    }

    LaunchedEffect(isHost) {
        if (isHost && !permsGranted) {
            permLauncher.launch(arrayOf(Manifest.permission.CAMERA, Manifest.permission.RECORD_AUDIO))
        }
    }

    // Load persisted live comments safely
    LaunchedEffect(streamId) {
        val sId = if (streamId.isBlank() || streamId == "00000000-0000-0000-0000-000000000001") "mystream" else streamId
        runCatching {
            val res = ApiClient.service.getLiveComments(sId)
            @Suppress("UNCHECKED_CAST")
            val list = res["comments"] as? List<Map<String, Any>> ?: emptyList()
            messages.clear()
            list.forEach { c ->
                messages.add(
                    LiveChatMessage(
                        id = c["comment_id"]?.toString() ?: "${System.currentTimeMillis()}",
                        user = c["author_label"]?.toString() ?: "God",
                        text = c["body"]?.toString() ?: ""
                    )
                )
            }
        }.onFailure {}
    }

    // Media3 ExoPlayer for HLS Live Streaming (Port 8888)
    val resolvedStreamId = if (streamId.isBlank() || streamId == "00000000-0000-0000-0000-000000000001") "mystream" else streamId
    val hlsUrl = "http://192.168.1.107:8888/live/$resolvedStreamId/index.m3u8"
    Log.d("LiveStream", "LIVE_JOIN: Initializing Media3 ExoPlayer with HLS URL: $hlsUrl")

    val exoPlayer = remember {
        ExoPlayer.Builder(context).build().apply {
            setMediaItem(MediaItem.fromUri(hlsUrl))
            prepare()
            playWhenReady = true
        }
    }

    DisposableEffect(Unit) {
        onDispose {
            exoPlayer.release()
        }
    }

    // Simulate chat messages
    LaunchedEffect(Unit) {
        while (true) {
            delay(4500)
            val senders = listOf("Vaelen Shade", "Nerissa Tide", "Cinder Monk", "Observer X")
            val phrases = listOf("Blessing this domain!", "What a divine broadcast", "Praise the Creator 🙌", "Epic stream vibes!")
            messages.add(LiveChatMessage(System.currentTimeMillis().toString(), senders.random(), phrases.random()))
            if (messages.size > 20) messages.removeAt(0)
            viewerCount += (-3..4).random()
        }
    }

    Box(modifier = Modifier.fillMaxSize().background(Color.Black)) {
        if (permsGranted) {
            // Media3 ExoPlayer HLS Stream Player Stage
            AndroidView(
                factory = { ctx ->
                    PlayerView(ctx).apply {
                        player = exoPlayer
                        useController = false
                    }
                },
                modifier = Modifier.fillMaxSize()
            )
        } else {
            Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                Button(onClick = { permLauncher.launch(arrayOf(Manifest.permission.CAMERA, Manifest.permission.RECORD_AUDIO)) }) {
                    Text("Allow Camera & Mic to Go Live")
                }
            }
        }

        // Top gradient scrim
        Box(
            modifier = Modifier
                .align(Alignment.TopCenter)
                .fillMaxWidth()
                .height(110.dp)
                .background(Brush.verticalGradient(listOf(Color.Black.copy(alpha = 0.65f), Color.Transparent)))
        )

        // Bottom gradient scrim
        Box(
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .fillMaxWidth()
                .height(150.dp)
                .background(Brush.verticalGradient(listOf(Color.Transparent, Color.Black.copy(alpha = 0.7f))))
        )

        // Top Floating Header
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .statusBarsPadding()
                .padding(horizontal = 12.dp, vertical = 8.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Surface(
                color = Color.Black.copy(alpha = 0.42f),
                shape = RoundedCornerShape(999.dp)
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    modifier = Modifier.padding(start = 4.dp, end = 10.dp, top = 4.dp, bottom = 4.dp)
                ) {
                    Box(
                        modifier = Modifier
                            .size(34.dp)
                            .border(1.5.dp, Brush.linearGradient(listOf(TuxColors.AccentCrimson, TuxColors.AccentGold)), CircleShape)
                            .padding(1.5.dp)
                            .clip(CircleShape)
                            .background(TuxColors.ElevatedCard),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(hostGodName.take(1), color = Color.White, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                    }
                    Spacer(Modifier.width(8.dp))
                    Column {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(5.dp)) {
                            Text(hostGodName, color = Color.White, fontWeight = FontWeight.Bold, fontSize = 13.sp, maxLines = 1)
                            Box(modifier = Modifier.size(6.dp).clip(CircleShape).background(TuxColors.AccentCrimson))
                            Text(if (statusLabel == "ENDED") "ENDED" else "LIVE", color = Color.White, fontSize = 9.sp, fontWeight = FontWeight.Bold)
                        }
                        Text("$viewerCount watching", color = Color.White.copy(alpha = 0.78f), fontSize = 10.sp)
                    }
                }
            }

            Row(horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.CenterVertically) {
                if (!isHost && !followed && !hostGodId.isNullOrBlank() && hostGodId != me?.id) {
                    Button(
                        onClick = {
                            scope.launch {
                                val msg = repo.followAsAngel(GodAccount(id = hostGodId, godname = hostGodName))
                                followed = repo.followingGodIds.contains(hostGodId)
                                onNotify(msg)
                            }
                        },
                        colors = ButtonDefaults.buttonColors(containerColor = TuxColors.AccentCrimson),
                        shape = RoundedCornerShape(999.dp),
                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 4.dp),
                        modifier = Modifier.height(30.dp)
                    ) {
                        Text("+ Follow", color = Color.White, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                    }
                }
                Box {
                    IconButton(
                        onClick = { showMenu = true },
                        modifier = Modifier.size(34.dp).background(Color.Black.copy(alpha = 0.42f), CircleShape)
                    ) {
                        Icon(Icons.Default.MoreVert, contentDescription = "Live options", tint = Color.White, modifier = Modifier.size(18.dp))
                    }
                    DropdownMenu(
                        expanded = showMenu,
                        onDismissRequest = { showMenu = false },
                        containerColor = TuxColors.SurfaceVariant
                    ) {
                        DropdownMenuItem(
                            text = { Text("Native Media3 HLS Stream Active") },
                            onClick = { showMenu = false }
                        )
                    }
                }
                IconButton(
                    onClick = {
                        scope.launch {
                            if (isHost) {
                                repo.endLiveStream(streamId)
                            }
                            onClose()
                        }
                    },
                    modifier = Modifier.size(34.dp).background(Color.Black.copy(alpha = 0.42f), CircleShape)
                ) {
                    Icon(Icons.Default.Close, contentDescription = "Close", tint = Color.White, modifier = Modifier.size(18.dp))
                }
            }
        }

        // Bottom Area
        Column(
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .fillMaxWidth()
                .navigationBarsPadding()
                .imePadding()
                .padding(horizontal = 12.dp, vertical = 10.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.Bottom,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                LazyColumn(
                    modifier = Modifier
                        .weight(1f)
                        .heightIn(max = 200.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    items(messages, key = { it.id }) { msg ->
                        Surface(
                            color = Color.Black.copy(alpha = 0.55f),
                            shape = RoundedCornerShape(10.dp),
                            border = BorderStroke(1.dp, Color.White.copy(alpha = 0.1f))
                        ) {
                            Row(modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp)) {
                                Text("${msg.user}: ", color = TuxColors.AccentGold, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                                Text(msg.text, color = Color.White, fontSize = 12.sp)
                            }
                        }
                    }
                }

                if (isHost) {
                    Column(
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        IconButton(
                            onClick = {
                                camOn = !camOn
                                exoPlayer.playWhenReady = camOn
                                onNotify(if (camOn) "Camera Active" else "Camera Muted")
                            },
                            modifier = Modifier.size(42.dp).background(Color.Black.copy(alpha = 0.6f), CircleShape)
                        ) {
                            Icon(if (camOn) Icons.Default.Videocam else Icons.Default.VideocamOff, contentDescription = "Camera", tint = if (camOn) Color.White else TuxColors.AccentCrimson)
                        }
                        IconButton(
                            onClick = {
                                micOn = !micOn
                                exoPlayer.volume = if (micOn) 1f else 0f
                                onNotify(if (micOn) "Microphone Active" else "Microphone Muted")
                            },
                            modifier = Modifier.size(42.dp).background(Color.Black.copy(alpha = 0.6f), CircleShape)
                        ) {
                            Icon(if (micOn) Icons.Default.Mic else Icons.Default.MicOff, contentDescription = "Mic", tint = if (micOn) Color.White else TuxColors.AccentCrimson)
                        }
                    }
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                Box(
                    modifier = Modifier
                        .weight(1f)
                        .height(40.dp)
                        .clip(RoundedCornerShape(999.dp))
                        .background(Color.Black.copy(alpha = 0.48f))
                        .border(1.dp, Color.White.copy(alpha = 0.24f), RoundedCornerShape(999.dp))
                        .padding(horizontal = 14.dp),
                    contentAlignment = Alignment.CenterStart
                ) {
                    if (inputText.isEmpty()) {
                        Text(
                            "Say hi...",
                            color = Color.White.copy(alpha = 0.65f),
                            fontSize = 13.sp,
                            maxLines = 1
                        )
                    }
                    BasicTextField(
                        value = inputText,
                        onValueChange = { inputText = it },
                        singleLine = true,
                        textStyle = TextStyle(color = Color.White, fontSize = 13.sp),
                        cursorBrush = SolidColor(Color.White),
                        modifier = Modifier.fillMaxWidth()
                    )
                }

                IconButton(
                    onClick = {
                        val txt = inputText.trim()
                        if (txt.isBlank()) return@IconButton
                        inputText = ""
                        val author = me?.godname ?: "You"
                        scope.launch {
                            runCatching {
                                ApiClient.service.addLiveComment(streamId, mapOf("body" to txt))
                                messages.add(LiveChatMessage(System.currentTimeMillis().toString(), author, txt))
                            }.onFailure { onNotify(it.message ?: "Failed to send comment") }
                        }
                    },
                    modifier = Modifier.size(38.dp).background(TuxColors.AccentCrimson, CircleShape)
                ) {
                    Icon(Icons.AutoMirrored.Filled.Send, contentDescription = "Send", tint = Color.White, modifier = Modifier.size(16.dp))
                }

                IconButton(
                    onClick = {
                        scope.launch {
                            runCatching {
                                val res = ApiClient.service.interactLiveStream(streamId, mapOf("action" to "LIKE"))
                                val lc = (res["likes_count"] as? Number)?.toInt() ?: (likesCount + 1)
                                likesCount = lc
                            }.onFailure { onNotify(it.message ?: "Like failed") }
                        }
                    },
                    modifier = Modifier.size(40.dp).background(Color.Black.copy(alpha = 0.58f), CircleShape)
                ) {
                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        Icon(Icons.Default.Favorite, contentDescription = "Like", tint = TuxColors.AccentCrimson, modifier = Modifier.size(18.dp))
                        Text("$likesCount", color = Color.White, fontSize = 9.sp, fontWeight = FontWeight.Bold, lineHeight = 9.sp)
                    }
                }

                if (!isHost) {
                    IconButton(
                        onClick = {
                            scope.launch {
                                runCatching {
                                    val res = ApiClient.service.interactLiveStream(streamId, mapOf("action" to "GIFT", "amount" to 10))
                                    val lc = (res["likes_count"] as? Number)?.toInt() ?: (likesCount + 100)
                                    likesCount = lc
                                    repo.refreshAllLive()
                                    onNotify("Sent 10 DP gift! Host received +100 DP.")
                                }.onFailure { onNotify(it.message ?: "Gift failed") }
                            }
                        },
                        modifier = Modifier.size(40.dp).background(Color.Black.copy(alpha = 0.58f), CircleShape)
                    ) {
                        Icon(Icons.Default.CardGiftcard, contentDescription = "10:100 Gift", tint = TuxColors.AccentGold, modifier = Modifier.size(20.dp))
                    }
                }
            }
        }
    }
}
