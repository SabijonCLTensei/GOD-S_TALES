package com.godstales.app.ui.screens

import android.Manifest
import android.annotation.SuppressLint
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.view.View
import android.view.ViewGroup
import android.webkit.JavascriptInterface
import android.webkit.PermissionRequest
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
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
import androidx.compose.material.icons.automirrored.filled.VolumeOff
import androidx.compose.material.icons.automirrored.filled.VolumeUp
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
import androidx.compose.ui.platform.LocalLifecycleOwner
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.media3.common.MediaItem
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.ui.AspectRatioFrameLayout
import androidx.media3.ui.PlayerView
import com.godstales.app.data.UniverseRepository
import com.godstales.app.model.GodAccount
import com.godstales.app.network.ApiClient
import com.godstales.app.ui.theme.TuxColors
import com.godstales.app.ui.theme.TuxRadius
import kotlinx.coroutines.launch
import org.json.JSONObject

data class LiveChatMessage(val id: String, val user: String, val text: String)

private enum class PlaybackTransport {
    WEBRTC_BRIDGE,
    NATIVE_HLS
}

@androidx.annotation.OptIn(UnstableApi::class)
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
    val lifecycleOwner = LocalLifecycleOwner.current
    val scope = rememberCoroutineScope()
    val mainHandler = remember { Handler(Looper.getMainLooper()) }
    val isHost = mode.equals("HOST", ignoreCase = true)
    val me = repo.currentGod.value

    val messages = remember { mutableStateListOf<LiveChatMessage>() }
    var inputText by remember { mutableStateOf("") }
    var viewerCount by remember { mutableIntStateOf(0) }
    var likesCount by remember { mutableIntStateOf(0) }
    var statusLabel by remember { mutableStateOf("CONNECTING") }
    var diagText by remember { mutableStateOf("") }
    var errorMessage by remember { mutableStateOf<String?>(null) }
    var isLoadingStream by remember { mutableStateOf(true) }
    var hlsUrl by remember { mutableStateOf<String?>(null) }
    var hlsAvailable by remember { mutableStateOf(false) }
    var transport by remember { mutableStateOf(PlaybackTransport.WEBRTC_BRIDGE) }
    var codecMode by remember { mutableStateOf("vp8") }
    var renderMode by remember { mutableStateOf("video") }
    var fitCover by remember { mutableStateOf(false) }
    var switchingCamera by remember { mutableStateOf(false) }
    var showMenu by remember { mutableStateOf(false) }
    var showDiagnostics by remember { mutableStateOf(false) }
    var camOn by remember { mutableStateOf(true) }
    var micOn by remember { mutableStateOf(true) }
    var viewerMuted by remember { mutableStateOf(false) }
    var showGiftTray by remember { mutableStateOf(false) }
    var showObsInfo by remember { mutableStateOf(false) }
    var rtmpServerUrl by remember { mutableStateOf("") }
    var streamKey by remember { mutableStateOf("") }
    var hostEndedStream by remember { mutableStateOf(false) }
    var reloadNonce by remember { mutableIntStateOf(0) }
    var resolvedHostId by remember(hostGodId) { mutableStateOf(hostGodId) }
    var resolvedHostName by remember(hostGodName) { mutableStateOf(hostGodName) }
    var followed by remember(resolvedHostId) {
        mutableStateOf(resolvedHostId != null && repo.followingGodIds.contains(resolvedHostId))
    }
    var webViewRef by remember { mutableStateOf<WebView?>(null) }
    var joinedSession by remember { mutableStateOf(false) }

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
            errorMessage = "Camera & Microphone permissions are required to broadcast live."
            onNotify(errorMessage!!)
        } else {
            errorMessage = null
        }
    }

    LaunchedEffect(isHost) {
        if (isHost && !permsGranted) {
            permLauncher.launch(arrayOf(Manifest.permission.CAMERA, Manifest.permission.RECORD_AUDIO))
        }
    }

    // Fetch real stream metadata, MediaMTX availability, comments, and register real viewer session
    LaunchedEffect(streamId, reloadNonce) {
        errorMessage = null
        isLoadingStream = true
        if (streamId.isBlank()) {
            isLoadingStream = false
            statusLabel = "INVALID"
            errorMessage = "Missing live stream ID."
            return@LaunchedEffect
        }

        val detailRes = runCatching { ApiClient.service.getLiveStream(streamId) }
        detailRes.onSuccess { res ->
            @Suppress("UNCHECKED_CAST")
            val stream = res["stream"] as? Map<String, Any>
            @Suppress("UNCHECKED_CAST")
            val streamingStatus = res["streaming_status"] as? Map<String, Any>

            if (stream == null) {
                statusLabel = "OFFLINE"
                errorMessage = "Stream details unavailable."
            } else {
                val st = stream["status"]?.toString()?.uppercase().orEmpty()
                viewerCount = (stream["viewer_count"] as? Number)?.toInt() ?: 0
                likesCount = (stream["likes_count"] as? Number)?.toInt() ?: 0
                resolvedHostId = stream["host_god_id"]?.toString() ?: resolvedHostId
                resolvedHostName = stream["host_godname"]?.toString() ?: resolvedHostName
                hlsUrl = stream["hls_url"]?.toString()?.takeIf { it.isNotBlank() }
                hlsAvailable = streamingStatus?.get("hls_playback_available") == true
                stream["rtmp_server_url"]?.toString()?.takeIf { it.isNotBlank() }?.let { rtmpServerUrl = it }
                stream["stream_key"]?.toString()?.takeIf { it.isNotBlank() }?.let { streamKey = it }

                val backendMode = stream["playback_mode"]?.toString()?.uppercase().orEmpty()
                if (!isHost && hlsAvailable && !hlsUrl.isNullOrBlank() && (backendMode == "HLS" || backendMode == "RTMP_HLS")) {
                    transport = PlaybackTransport.NATIVE_HLS
                } else {
                    transport = PlaybackTransport.WEBRTC_BRIDGE
                }

                if (st == "ENDED" && !isHost) {
                    statusLabel = "ENDED"
                    errorMessage = "This live broadcast has already ended."
                } else {
                    statusLabel = "CONNECTING"
                    if (!isHost && !joinedSession) {
                        runCatching { ApiClient.service.joinLiveStream(streamId) }
                            .onSuccess { jr ->
                                joinedSession = true
                                (jr["viewer_count"] as? Number)?.toInt()?.let { viewerCount = it }
                            }
                            .onFailure { err ->
                                Log.w("LiveStream", "joinLiveStream failed: ${err.message}")
                            }
                    }
                }
            }
        }.onFailure { err ->
            Log.e("LiveStream", "getLiveStream failed for $streamId", err)
            statusLabel = "ERROR"
            errorMessage = err.message ?: "Unable to reach live stream server."
        }

        // Load real persisted comments
        runCatching {
            val res = ApiClient.service.getLiveComments(streamId)
            @Suppress("UNCHECKED_CAST")
            val list = res["comments"] as? List<Map<String, Any>> ?: emptyList()
            messages.clear()
            list.forEach { c ->
                messages.add(
                    LiveChatMessage(
                        id = c["comment_id"]?.toString() ?: "${System.currentTimeMillis()}-${messages.size}",
                        user = c["author_label"]?.toString() ?: "God",
                        text = c["body"]?.toString() ?: ""
                    )
                )
            }
        }.onFailure { err ->
            Log.w("LiveStream", "getLiveComments failed: ${err.message}")
        }

        isLoadingStream = false
    }

    // Properly leave viewer session on screen exit
    // Host heartbeat every 15s keeps stream genuinely LIVE; non-cancelled app scope cleans up on exit!
    LaunchedEffect(streamId, isHost) {
        if (isHost && streamId.isNotBlank()) {
            while (true) {
                runCatching { ApiClient.heartbeatLiveStream(streamId) }
                kotlinx.coroutines.delay(15_000)
            }
        }
    }

    DisposableEffect(streamId, isHost) {
        onDispose {
            if (streamId.isNotBlank()) {
                kotlinx.coroutines.CoroutineScope(kotlinx.coroutines.Dispatchers.IO).launch {
                    if (isHost && !hostEndedStream) {
                        hostEndedStream = true
                        runCatching { ApiClient.service.endLiveStream(streamId) }
                    } else if (!isHost && joinedSession) {
                        runCatching { ApiClient.service.leaveLiveStream(streamId) }
                    }
                }
            }
        }
    }

    // Pause/resume WebView timers with Android lifecycle
    DisposableEffect(lifecycleOwner, webViewRef) {
        val observer = LifecycleEventObserver { _, event ->
            when (event) {
                Lifecycle.Event.ON_PAUSE -> webViewRef?.onPause()
                Lifecycle.Event.ON_RESUME -> webViewRef?.onResume()
                else -> Unit
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
    }

    // Cleanup WebView on dispose
    DisposableEffect(Unit) {
        onDispose {
            webViewRef?.let { wv ->
                runCatching {
                    wv.stopLoading()
                    wv.loadUrl("about:blank")
                    wv.removeJavascriptInterface("AndroidLiveBridge")
                    wv.destroy()
                }
            }
            webViewRef = null
        }
    }

    val bridgeUrl = remember(streamId, mode, me?.godname, codecMode, reloadNonce) {
        val role = if (isHost) "HOST" else "VIEWER"
        val userName = Uri.encode(me?.godname ?: if (isHost) "Host" else "Viewer")
        val safeId = Uri.encode(streamId)
        "${ApiClient.API_ORIGIN.trimEnd('/')}/live-bridge?streamId=$safeId&role=$role&godname=$userName&codec=$codecMode&_r=$reloadNonce"
    }

    fun sendBridgeJs(js: String) {
        val wv = webViewRef
        if (wv == null) {
            Log.e("LiveStreamCamera", "WebView is not initialized")
            switchingCamera = false
            return
        }

        wv.post {
            runCatching {
                wv.evaluateJavascript(js) { result ->
                    Log.d("LiveStreamCamera", "JavaScript result: $result")
                }
            }.onFailure { error ->
                switchingCamera = false
                Log.e("LiveStreamCamera", "JavaScript execution failed", error)
            }
        }
    }

    fun handleBridgeEvent(raw: String) {
        mainHandler.post {
            runCatching {
                val json = JSONObject(raw)
                when (json.optString("type")) {
                    "STATUS" -> {
                        val txt = json.optString("text")
                        if (txt.isNotBlank()) {
                            diagText = txt
                            statusLabel = when {
                                txt.startsWith("LIVE") || txt.startsWith("BROADCAST") -> "LIVE"
                                txt.contains("Ended", ignoreCase = true) -> "ENDED"
                                txt.contains("Reconnect", ignoreCase = true) -> "RECONNECTING"
                                txt.contains("Error", ignoreCase = true) || txt.contains("blocked", ignoreCase = true) -> "ERROR"
                                else -> "CONNECTING"
                            }
                        }
                    }
                    "RENDER_MODE" -> {
                        renderMode = json.optString("mode", renderMode)
                    }
                    "VIEWER_COUNT" -> {
                        if (json.has("viewerCount")) viewerCount = json.optInt("viewerCount", viewerCount)
                    }
                    "CHAT" -> {
                        val u = json.optString("user", "God")
                        val t = json.optString("text", "")
                        if (t.isNotBlank()) {
                            messages.add(LiveChatMessage(json.optString("id", "${System.currentTimeMillis()}-${messages.size}"), u, t))
                        }
                    }
                    "INTERACT" -> {
                        if (json.has("likes_count")) likesCount = json.optInt("likes_count", likesCount)
                        if (json.optString("action") == "GIFT") {
                            val sender = json.optString("sender", "A God")
                            val amt = json.optInt("amount", 10)
                            val credit = json.optInt("recipient_credit", amt * 10)
                            messages.add(LiveChatMessage("${System.currentTimeMillis()}-gift", "✨ Blessing", "$sender gifted $amt DP (+$credit DP)!"))
                        }
                    }
                    "STREAM_ENDED" -> {
                        statusLabel = "ENDED"
                        errorMessage = "The host ended this live broadcast."
                        onNotify("The host ended this live broadcast.")
                    }
                    "CAMERA_SWITCH_SUCCESS" -> {
                        switchingCamera = false
                        val facing = json.optString("facing")
                        onNotify(
                            if (facing == "environment") {
                                "Switched to rear camera"
                            } else {
                                "Switched to front camera"
                            }
                        )
                    }
                    "CAMERA_SWITCH_ERROR" -> {
                        switchingCamera = false
                        val msg = json.optString("message", "Unable to switch camera")
                        onNotify(msg)
                    }
"ERROR" -> {
    val msg = json.optString("message")
    if (msg.isNotBlank()) {
        onNotify(msg)
    }
}
                }
            }.onFailure { err ->
                Log.w("LiveStream", "Invalid bridge event JSON: ${err.message}")
            }
        }
    }

    Box(modifier = Modifier.fillMaxSize().background(Color.Black)) {
        when {
            !permsGranted -> {
                Column(
                    modifier = Modifier.fillMaxSize().padding(24.dp),
                    verticalArrangement = Arrangement.Center,
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    Icon(Icons.Default.VideocamOff, contentDescription = null, tint = TuxColors.AccentCrimson, modifier = Modifier.size(48.dp))
                    Spacer(Modifier.height(12.dp))
                    Text("Camera & Microphone access required to broadcast live.", color = Color.White, fontSize = 14.sp)
                    Spacer(Modifier.height(16.dp))
                    Button(
                        onClick = { permLauncher.launch(arrayOf(Manifest.permission.CAMERA, Manifest.permission.RECORD_AUDIO)) },
                        colors = ButtonDefaults.buttonColors(containerColor = TuxColors.AccentCrimson)
                    ) {
                        Text("Allow Camera & Mic", color = Color.White)
                    }
                }
            }

            errorMessage != null -> {
                Column(
                    modifier = Modifier.fillMaxSize().padding(24.dp),
                    verticalArrangement = Arrangement.Center,
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    Icon(Icons.Default.LiveTv, contentDescription = null, tint = TuxColors.AccentCrimson, modifier = Modifier.size(48.dp))
                    Spacer(Modifier.height(12.dp))
                    Text(errorMessage ?: "Stream unavailable", color = Color.White, fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
                    Spacer(Modifier.height(16.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        if (statusLabel != "ENDED") {
                            Button(
                                onClick = {
                                    errorMessage = null
                                    reloadNonce += 1
                                },
                                colors = ButtonDefaults.buttonColors(containerColor = TuxColors.AccentCrimson)
                            ) {
                                Text("Retry", color = Color.White)
                            }
                            if (transport == PlaybackTransport.NATIVE_HLS) {
                                OutlinedButton(onClick = {
                                    transport = PlaybackTransport.WEBRTC_BRIDGE
                                    errorMessage = null
                                }) {
                                    Text("Use WebRTC", color = Color.White)
                                }
                            }
                        }
                        OutlinedButton(onClick = onClose) {
                            Text("Back", color = Color.White)
                        }
                    }
                }
            }

            isLoadingStream -> {
                Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        CircularProgressIndicator(color = TuxColors.AccentCrimson)
                        Text("Connecting to live broadcast…", color = Color.White.copy(alpha = 0.85f), fontSize = 13.sp)
                    }
                }
            }

            transport == PlaybackTransport.NATIVE_HLS && !hlsUrl.isNullOrBlank() -> {
                val targetUrl = hlsUrl!!
                val exoPlayer = remember(targetUrl, reloadNonce) {
                    ExoPlayer.Builder(context).build().apply {
                        setMediaItem(MediaItem.fromUri(targetUrl))
                        prepare()
                        playWhenReady = true
                    }
                }

                DisposableEffect(exoPlayer) {
                    val listener = object : Player.Listener {
                        override fun onPlaybackStateChanged(playbackState: Int) {
                            when (playbackState) {
                                Player.STATE_READY -> statusLabel = "LIVE"
                                Player.STATE_BUFFERING -> statusLabel = "BUFFERING"
                                Player.STATE_ENDED -> {
                                    statusLabel = "ENDED"
                                    errorMessage = "HLS broadcast ended."
                                }
                                else -> Unit
                            }
                        }

                        override fun onPlayerError(error: PlaybackException) {
                            Log.e("LiveStream", "HLS playback error: ${error.errorCodeName}", error)
                            errorMessage = "HLS playback failed (${error.errorCodeName}). Switching to WebRTC or Retry."
                        }
                    }
                    exoPlayer.addListener(listener)
                    onDispose {
                        exoPlayer.removeListener(listener)
                        exoPlayer.release()
                    }
                }

                DisposableEffect(lifecycleOwner, exoPlayer) {
                    val observer = LifecycleEventObserver { _, event ->
                        when (event) {
                            Lifecycle.Event.ON_PAUSE, Lifecycle.Event.ON_STOP -> exoPlayer.pause()
                            Lifecycle.Event.ON_RESUME -> exoPlayer.playWhenReady = true
                            else -> Unit
                        }
                    }
                    lifecycleOwner.lifecycle.addObserver(observer)
                    onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
                }

                AndroidView(
                    factory = { ctx ->
                        PlayerView(ctx).apply {
                            player = exoPlayer
                            useController = false
                            resizeMode = if (fitCover) AspectRatioFrameLayout.RESIZE_MODE_ZOOM else AspectRatioFrameLayout.RESIZE_MODE_FIT
                            layoutParams = FrameLayout.LayoutParams(
                                ViewGroup.LayoutParams.MATCH_PARENT,
                                ViewGroup.LayoutParams.MATCH_PARENT
                            )
                        }
                    },
                    update = { pv ->
                        if (pv.player !== exoPlayer) pv.player = exoPlayer
                        pv.resizeMode = if (fitCover) AspectRatioFrameLayout.RESIZE_MODE_ZOOM else AspectRatioFrameLayout.RESIZE_MODE_FIT
                    },
                    modifier = Modifier.fillMaxSize()
                )
            }

            else -> {
                key(bridgeUrl) {
                    AndroidView(
                        factory = { ctx ->
                            WebView(ctx).apply {
                                setLayerType(View.LAYER_TYPE_HARDWARE, null)
                                setBackgroundColor(android.graphics.Color.BLACK)
                                settings.apply {
                                    javaScriptEnabled = true
                                    domStorageEnabled = true
                                    mediaPlaybackRequiresUserGesture = false
                                    cacheMode = WebSettings.LOAD_NO_CACHE
                                    mixedContentMode = WebSettings.MIXED_CONTENT_ALWAYS_ALLOW
                                }
                                addJavascriptInterface(object {
                                    @JavascriptInterface
                                    fun onEvent(payload: String) {
                                        handleBridgeEvent(payload)
                                    }
                                }, "AndroidLiveBridge")
                                webChromeClient = object : WebChromeClient() {
    override fun onConsoleMessage(message: android.webkit.ConsoleMessage): Boolean {
        Log.d(
            "LiveStreamCamera",
            "JS ${message.messageLevel()}: ${message.message()} " +
                "(${message.sourceId()}:${message.lineNumber()})"
        )
        return true
    }

    override fun onPermissionRequest(request: PermissionRequest?) {
        mainHandler.post {
            runCatching {
                request?.grant(request.resources)
            }.onFailure {
                Log.e("LiveStreamCamera", "Web permission failed", it)
            }
        }
    }
}
                                webViewClient = object : WebViewClient() {
                                    override fun onPageFinished(view: WebView?, url: String?) {
                                        super.onPageFinished(view, url)
                                        val mode = if (fitCover) "cover" else "contain"
                                        view?.evaluateJavascript("window.__setFitMode && window.__setFitMode('$mode')", null)
                                    }

                                    override fun onReceivedError(
                                        view: WebView?,
                                        request: WebResourceRequest?,
                                        error: WebResourceError?
                                    ) {
                                        if (request?.isForMainFrame == true) {
                                            val desc = error?.description?.toString() ?: "Connection error"
                                            Log.e("LiveStream", "WebView bridge load error: $desc")
                                            mainHandler.post {
                                                errorMessage = "Unable to connect to live bridge ($desc)."
                                            }
                                        }
                                    }
                                }
                                layoutParams = FrameLayout.LayoutParams(
                                    ViewGroup.LayoutParams.MATCH_PARENT,
                                    ViewGroup.LayoutParams.MATCH_PARENT
                                )
                                loadUrl(bridgeUrl)
                                webViewRef = this
                            }
                        },
                        modifier = Modifier.fillMaxSize()
                    )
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
                color = Color.Black.copy(alpha = 0.48f),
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
                        Text(resolvedHostName.take(1).ifBlank { "H" }, color = Color.White, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                    }
                    Spacer(Modifier.width(8.dp))
                    Column {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(5.dp)) {
                            Text(resolvedHostName, color = Color.White, fontWeight = FontWeight.Bold, fontSize = 13.sp, maxLines = 1)
                            Box(
                                modifier = Modifier
                                    .size(6.dp)
                                    .clip(CircleShape)
                                    .background(if (statusLabel == "LIVE") TuxColors.AccentCrimson else TuxColors.AccentGold)
                            )
                            Text(statusLabel, color = Color.White, fontSize = 9.sp, fontWeight = FontWeight.Bold)
                        }
                        Text("$viewerCount watching", color = Color.White.copy(alpha = 0.78f), fontSize = 10.sp)
                        if (showDiagnostics && diagText.isNotBlank()) {
                            Text(diagText, color = TuxColors.AccentCyan, fontSize = 9.sp, maxLines = 2)
                        }
                    }
                }
            }

            Row(horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.CenterVertically) {
                if (!isHost && !followed && !resolvedHostId.isNullOrBlank() && resolvedHostId != me?.id) {
                    Button(
                        onClick = {
                            val targetId = resolvedHostId ?: return@Button
                            scope.launch {
                                val msg = repo.followAsAngel(GodAccount(id = targetId, godname = resolvedHostName))
                                followed = repo.followingGodIds.contains(targetId)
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
                            text = { Text(if (showDiagnostics) "Hide Diagnostics" else "Show Diagnostics") },
                            onClick = {
                                showDiagnostics = !showDiagnostics
                                showMenu = false
                            }
                        )
                        DropdownMenuItem(
                            text = { Text(if (fitCover) "Video Fit: Cover → Contain" else "Video Fit: Contain → Cover") },
                            onClick = {
                                fitCover = !fitCover
                                sendBridgeJs("window.__setFitMode && window.__setFitMode('${if (fitCover) "cover" else "contain"}')")
                                showMenu = false
                            }
                        )
                        if (transport == PlaybackTransport.WEBRTC_BRIDGE) {
                            DropdownMenuItem(
                                text = { Text("Codec: ${codecMode.uppercase()} (Switch)") },
                                onClick = {
                                    val order = listOf("vp8", "h264", "vp9", "auto")
                                    val next = order[(order.indexOf(codecMode) + 1) % order.size]
                                    codecMode = next
                                    sendBridgeJs("window.__switchCodec && window.__switchCodec('$next')")
                                    onNotify("Switched codec preference to ${next.uppercase()}")
                                    showMenu = false
                                }
                            )
                            DropdownMenuItem(
                                text = { Text(if (renderMode == "frame") "Renderer: WebP → WebRTC Video" else "Renderer: Compat Video (WebP)") },
                                onClick = {
                                    val toFrame = renderMode != "frame"
                                    sendBridgeJs("window.__setFrameMode && window.__setFrameMode($toFrame)")
                                    showMenu = false
                                }
                            )
                        }
                        if (!isHost && hlsAvailable && !hlsUrl.isNullOrBlank()) {
                            DropdownMenuItem(
                                text = { Text(if (transport == PlaybackTransport.NATIVE_HLS) "Switch to WebRTC Bridge" else "Switch to Native HLS (Media3)") },
                                onClick = {
                                    transport = if (transport == PlaybackTransport.NATIVE_HLS) PlaybackTransport.WEBRTC_BRIDGE else PlaybackTransport.NATIVE_HLS
                                    errorMessage = null
                                    showMenu = false
                                }
                            )
                        }
                        if (isHost) {
                            DropdownMenuItem(
                                text = { Text("OBS / RTMP Stream Key") },
                                onClick = {
                                    showObsInfo = true
                                    showMenu = false
                                }
                            )
                        }
                        DropdownMenuItem(
                            text = { Text("Reconnect") },
                            onClick = {
                                reloadNonce += 1
                                showMenu = false
                            }
                        )
                    }
                }
                IconButton(
                    onClick = {
                        scope.launch {
                            if (isHost && streamId.isNotBlank() && !hostEndedStream) {
                                hostEndedStream = true
                                sendBridgeJs("window.__liveSend && window.__liveSend({type:'END_STREAM'})")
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

        // Bottom Area (persisted comments, host controls, real like/gift actions)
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
                                micOn = !micOn
                                sendBridgeJs("window.__toggleMic && window.__toggleMic($micOn)")
                                onNotify(if (micOn) "Microphone On" else "Microphone Muted")
                            },
                            modifier = Modifier.size(42.dp).background(Color.Black.copy(alpha = 0.6f), CircleShape)
                        ) {
                            Icon(
                                if (micOn) Icons.Default.Mic else Icons.Default.MicOff,
                                contentDescription = if (micOn) "Mute Microphone" else "Unmute Microphone",
                                tint = if (micOn) Color.White else TuxColors.AccentCrimson
                            )
                        }
                        IconButton(
                            onClick = {
                                camOn = !camOn
                                sendBridgeJs("window.__toggleCam && window.__toggleCam($camOn)")
                                onNotify(if (camOn) "Camera On" else "Camera Off")
                            },
                            modifier = Modifier.size(42.dp).background(Color.Black.copy(alpha = 0.6f), CircleShape)
                        ) {
                            Icon(if (camOn) Icons.Default.Videocam else Icons.Default.VideocamOff, contentDescription = "Camera", tint = if (camOn) Color.White else TuxColors.AccentCrimson)
                        }
                        
                        IconButton(
                            enabled = !switchingCamera,
                            onClick = {
                                if (switchingCamera) return@IconButton
                                switchingCamera = true
                                Log.d("LiveStreamCamera", "ANDROID BUTTON CLICKED")

                                sendBridgeJs("""
                                    (function() {
                                        if (typeof window.__switchCamera !== "function") {
                                            window.AndroidLiveBridge.onEvent(JSON.stringify({
                                                type: "CAMERA_SWITCH_ERROR",
                                                message: "Camera switch function is unavailable."
                                            }));
                                            return "FUNCTION_UNAVAILABLE";
                                        }
                                        Promise.resolve(window.__switchCamera()).catch(function(error) {
                                            window.AndroidLiveBridge.onEvent(JSON.stringify({
                                                type: "CAMERA_SWITCH_ERROR",
                                                message: error.message || "Unable to switch camera."
                                            }));
                                        });
                                        return "SWITCH_REQUESTED";
                                    })();
                                """.trimIndent())
                            },
                            modifier = Modifier
                                .size(42.dp)
                                .background(Color.Black.copy(alpha = if (switchingCamera) 0.35f else 0.6f), CircleShape)
                        ) {
    Icon(
        imageVector = Icons.Default.Cameraswitch,
        contentDescription = "Switch Camera",
        tint = Color.White
    )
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
                        if (txt.isBlank() || streamId.isBlank()) return@IconButton
                        inputText = ""
                        val author = me?.godname ?: "You"
                        scope.launch {
                            runCatching {
                                ApiClient.service.addLiveComment(streamId, mapOf("body" to txt))
                                sendBridgeJs("window.__liveSend && window.__liveSend({type:'CHAT',user:${JSONObject.quote(author)},text:${JSONObject.quote(txt)}})")
                                messages.add(LiveChatMessage("${System.currentTimeMillis()}-${messages.size}", author, txt))
                            }.onFailure { onNotify(it.message ?: "Failed to send comment") }
                        }
                    },
                    modifier = Modifier.size(38.dp).background(TuxColors.AccentCrimson, CircleShape)
                ) {
                    Icon(Icons.AutoMirrored.Filled.Send, contentDescription = "Send", tint = Color.White, modifier = Modifier.size(16.dp))
                }

                IconButton(
                    onClick = {
                        if (streamId.isBlank()) return@IconButton
                        scope.launch {
                            runCatching {
                                val res = ApiClient.service.interactLiveStream(streamId, mapOf("action" to "LIKE"))
                                val lc = (res["likes_count"] as? Number)?.toInt() ?: (likesCount + 1)
                                likesCount = lc
                                sendBridgeJs("window.__liveSend && window.__liveSend({type:'INTERACT',action:'LIKE',likes_count:$lc})")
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
                            viewerMuted = !viewerMuted
                            sendBridgeJs("window.__setViewerMuted && window.__setViewerMuted($viewerMuted)")
                            onNotify(if (viewerMuted) "Stream muted" else "Stream unmuted")
                        },
                        modifier = Modifier.size(40.dp).background(Color.Black.copy(alpha = 0.58f), CircleShape)
                    ) {
                        Icon(
                            if (viewerMuted) Icons.AutoMirrored.Filled.VolumeOff else Icons.AutoMirrored.Filled.VolumeUp,
                            contentDescription = if (viewerMuted) "Unmute stream" else "Mute stream",
                            tint = Color.White,
                            modifier = Modifier.size(18.dp)
                        )
                    }
                    IconButton(
                        onClick = {
                            if (streamId.isBlank()) return@IconButton
                            showGiftTray = true
                        },
                        modifier = Modifier.size(40.dp).background(Color.Black.copy(alpha = 0.58f), CircleShape)
                    ) {
                        Icon(Icons.Default.CardGiftcard, contentDescription = "10:100 Gift", tint = TuxColors.AccentGold, modifier = Modifier.size(20.dp))
                    }
                }
            }
        }

        if (showObsInfo && isHost) {
            val clipboard = androidx.compose.ui.platform.LocalClipboardManager.current
            AlertDialog(
                onDismissRequest = { showObsInfo = false },
                containerColor = TuxColors.ElevatedCard,
                title = { Text("OBS / RTMP Setup", color = TuxColors.AccentGold) },
                text = {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text("Server URL", style = MaterialTheme.typography.labelSmall, color = TuxColors.TextSecondary)
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            Text(
                                rtmpServerUrl.ifBlank { "Not configured on server" },
                                color = TuxColors.TextPrimary,
                                fontSize = 12.sp,
                                modifier = Modifier.weight(1f)
                            )
                            if (rtmpServerUrl.isNotBlank()) {
                                TextButton(onClick = {
                                    clipboard.setText(androidx.compose.ui.text.AnnotatedString(rtmpServerUrl))
                                    onNotify("RTMP Server URL copied")
                                }) { Text("Copy") }
                            }
                        }
                        Text("Stream Key", style = MaterialTheme.typography.labelSmall, color = TuxColors.TextSecondary)
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            Text(
                                if (streamKey.isNotBlank()) "••••${streamKey.takeLast(6)}" else "Unavailable",
                                color = TuxColors.TextPrimary,
                                fontSize = 12.sp,
                                modifier = Modifier.weight(1f)
                            )
                            if (streamKey.isNotBlank()) {
                                TextButton(onClick = {
                                    clipboard.setText(androidx.compose.ui.text.AnnotatedString(streamKey))
                                    onNotify("Stream Key copied")
                                }) { Text("Copy") }
                            }
                        }
                    }
                },
                confirmButton = {
                    TextButton(onClick = { showObsInfo = false }) { Text("Close", color = TuxColors.AccentGold) }
                }
            )
        }

        if (showGiftTray && !isHost) {
            AlertDialog(
                onDismissRequest = { showGiftTray = false },
                containerColor = TuxColors.ElevatedCard,
                title = { Text("Celestial Gift Tray (10:100)", color = TuxColors.AccentGold) },
                text = {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        listOf(10, 25, 50, 100).forEach { tier ->
                            Button(
                                onClick = {
                                    showGiftTray = false
                                    scope.launch {
                                        runCatching {
                                            val res = ApiClient.service.interactLiveStream(streamId, mapOf("action" to "GIFT", "amount" to tier))
                                            val lc = (res["likes_count"] as? Number)?.toInt() ?: (likesCount + tier * 10)
                                            val credit = (res["recipient_credit"] as? Number)?.toInt() ?: (tier * 10)
                                            likesCount = lc
                                            val sender = me?.godname ?: "God"
                                            sendBridgeJs("window.__liveSend && window.__liveSend({type:'INTERACT',action:'GIFT',amount:$tier,sender:${JSONObject.quote(sender)},recipient_credit:$credit,likes_count:$lc})")
                                            repo.refreshAllLive()
                                            onNotify("Sent $tier DP gift! Host received +$credit DP.")
                                        }.onFailure { onNotify(it.message ?: "Gift failed") }
                                    }
                                },
                                shape = RoundedCornerShape(TuxRadius.pill),
                                colors = ButtonDefaults.buttonColors(containerColor = TuxColors.AccentGold, contentColor = Color.Black),
                                contentPadding = PaddingValues(horizontal = 6.dp, vertical = 6.dp),
                                modifier = Modifier.weight(1f)
                            ) {
                                Text("$tier", fontWeight = FontWeight.Bold, fontSize = 12.sp)
                            }
                        }
                    }
                },
                confirmButton = {},
                dismissButton = {
                    TextButton(onClick = { showGiftTray = false }) { Text("Close") }
                }
            )
        }
    }
}
