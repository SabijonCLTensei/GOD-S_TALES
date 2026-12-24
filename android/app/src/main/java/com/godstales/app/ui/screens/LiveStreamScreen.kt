package com.godstales.app.ui.screens

import android.Manifest
import android.annotation.SuppressLint
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.util.Log
import android.webkit.ConsoleMessage
import android.webkit.JavascriptInterface
import android.webkit.PermissionRequest
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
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
import com.godstales.app.data.UniverseRepository
import com.godstales.app.model.GodAccount
import com.godstales.app.network.ApiClient
import com.godstales.app.ui.theme.TuxColors
import kotlinx.coroutines.launch
import org.json.JSONObject
import java.net.URLEncoder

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
    var viewerCount by remember { mutableStateOf(0) }
    var likesCount by remember { mutableStateOf(0) }
    var statusLabel by remember { mutableStateOf(if (isHost) "LIVE" else "LIVE") }
    var diagLabel by remember { mutableStateOf("") }
    var loadError by remember { mutableStateOf<String?>(null) }
    var showMenu by remember { mutableStateOf(false) }
    var showDiag by remember { mutableStateOf(false) }
    var fitCover by remember { mutableStateOf(true) }
    var renderMode by remember { mutableStateOf("video") } // video | canvas | frame
    var codecMode by remember { mutableStateOf("vp9") } // vp9 | h264 | vp8
    var webViewRef by remember { mutableStateOf<WebView?>(null) }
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

    // Load persisted live comments
    LaunchedEffect(streamId) {
        runCatching {
            val res = ApiClient.service.getLiveComments(streamId)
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
        }
    }

    val activeOrigin = ApiClient.apiOriginState.value
    val bridgeUrl = remember(streamId, mode, me?.godname, activeOrigin) {
        val encName = URLEncoder.encode(me?.godname ?: hostGodName, "UTF-8")
        val encId = URLEncoder.encode(streamId, "UTF-8")
        val encRole = if (isHost) "HOST" else "VIEWER"
        "$activeOrigin/live-bridge?streamId=$encId&role=$encRole&godname=$encName&codec=vp9"
    }

    DisposableEffect(Unit) {
        onDispose {
            webViewRef?.apply {
                stopLoading()
                loadUrl("about:blank")
                removeJavascriptInterface("AndroidLiveBridge")
                destroy()
            }
            webViewRef = null
        }
    }

    Box(modifier = Modifier.fillMaxSize().background(Color.Black)) {
        if (permsGranted) {
            AndroidView(
                factory = { ctx ->
                    WebView(ctx).apply {
                        setBackgroundColor(android.graphics.Color.TRANSPARENT)
                        WebView.setWebContentsDebuggingEnabled(true)
                        settings.javaScriptEnabled = true
                        settings.mediaPlaybackRequiresUserGesture = false
                        settings.domStorageEnabled = true
                        settings.useWideViewPort = true
                        settings.loadWithOverviewMode = true
                        settings.mixedContentMode = WebSettings.MIXED_CONTENT_ALWAYS_ALLOW
                        webViewClient = object : WebViewClient() {
                            override fun onReceivedError(
                                view: WebView?,
                                request: WebResourceRequest?,
                                error: WebResourceError?
                            ) {
                                if (request?.isForMainFrame == true) {
                                    loadError = "Cannot reach live server (${error?.description ?: "network error"})."
                                }
                            }

                            override fun onReceivedHttpError(
                                view: WebView?,
                                request: WebResourceRequest?,
                                errorResponse: WebResourceResponse?
                            ) {
                                if (request?.isForMainFrame == true) {
                                    loadError = "Live bridge HTTP ${errorResponse?.statusCode ?: 0}"
                                }
                            }

                            override fun onRenderProcessGone(
                                view: WebView?,
                                detail: RenderProcessGoneDetail?
                            ): Boolean {
                                loadError = "Video renderer restarted. Tap Retry."
                                return true
                            }
                        }
                        webChromeClient = object : WebChromeClient() {
                            override fun getDefaultVideoPoster(): Bitmap {
                                return Bitmap.createBitmap(1, 1, Bitmap.Config.ARGB_8888)
                            }

                            override fun onPermissionRequest(request: PermissionRequest?) {
                                request?.grant(request.resources)
                            }

                            override fun onConsoleMessage(consoleMessage: ConsoleMessage?): Boolean {
                                consoleMessage?.let {
                                    Log.d("LiveBridge", "${it.messageLevel()}: ${it.message()} (${it.sourceId()}:${it.lineNumber()})")
                                }
                                return super.onConsoleMessage(consoleMessage)
                            }
                        }
                        addJavascriptInterface(
                            object {
                                @JavascriptInterface
                                fun onEvent(rawJson: String) {
                                    runCatching {
                                        val obj = JSONObject(rawJson)
                                        when (obj.optString("type")) {
                                            "STATUS" -> {
                                                val text = obj.optString("text", "")
                                                if (text.contains("V:")) {
                                                    diagLabel = text
                                                } else if (text.isNotBlank()) {
                                                    statusLabel = text
                                                }
                                            }
                                            "VIEWER_COUNT" -> viewerCount = obj.optInt("viewerCount", viewerCount)
                                            "CHAT" -> messages.add(
                                                LiveChatMessage(
                                                    id = obj.optString("id", "${System.currentTimeMillis()}"),
                                                    user = obj.optString("user", "God"),
                                                    text = obj.optString("text", "")
                                                )
                                            )
                                            "INTERACT" -> {
                                                val lc = obj.optInt("likes_count", -1)
                                                if (lc >= 0) likesCount = lc
                                            }
                                            "STREAM_ENDED" -> {
                                                statusLabel = "ENDED"
                                                onNotify("Host ended the live stream.")
                                            }
                                            "RENDER_MODE" -> {
                                                val rm = obj.optString("mode", "")
                                                if (rm in listOf("video", "canvas", "frame")) {
                                                    renderMode = rm
                                                }
                                            }
                                            "ERROR" -> onNotify(obj.optString("message", "Live stream error"))
                                        }
                                    }
                                }
                            },
                            "AndroidLiveBridge"
                        )
                        loadUrl(bridgeUrl)
                        webViewRef = this
                    }
                },
                modifier = Modifier.fillMaxSize()
            )
            if (loadError != null) {
                Box(
                    modifier = Modifier.fillMaxSize().background(Color.Black.copy(alpha = 0.86f)),
                    contentAlignment = Alignment.Center
                ) {
                    Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        Text(loadError!!, color = Color.White, fontSize = 14.sp, fontWeight = FontWeight.Medium)
                        Button(
                            onClick = {
                                loadError = null
                                webViewRef?.loadUrl(bridgeUrl)
                            },
                            colors = ButtonDefaults.buttonColors(containerColor = TuxColors.AccentCrimson)
                        ) {
                            Text("Retry", color = Color.White)
                        }
                    }
                }
            }
        } else {
            Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                Button(onClick = { permLauncher.launch(arrayOf(Manifest.permission.CAMERA, Manifest.permission.RECORD_AUDIO)) }) {
                    Text("Allow Camera & Mic to Go Live")
                }
            }
        }

        // Subtle top gradient scrim so floating header stays legible without solid top bar
        Box(
            modifier = Modifier
                .align(Alignment.TopCenter)
                .fillMaxWidth()
                .height(110.dp)
                .background(Brush.verticalGradient(listOf(Color.Black.copy(alpha = 0.65f), Color.Transparent)))
        )

        // Subtle bottom gradient scrim so floating chat & controls stay legible without solid bar
        Box(
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .fillMaxWidth()
                .height(150.dp)
                .background(Brush.verticalGradient(listOf(Color.Transparent, Color.Black.copy(alpha = 0.7f))))
        )

        // Minimal Top Floating Header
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
                        if (showDiag && diagLabel.isNotBlank()) {
                            Text(diagLabel, color = Color(0xFF20D5EC), fontSize = 9.sp, fontWeight = FontWeight.Medium)
                        }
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
                            text = { Text(if (fitCover) "Video: Fill Screen (switch to Fit)" else "Video: Fit Frame (switch to Fill)") },
                            onClick = {
                                showMenu = false
                                fitCover = !fitCover
                                val modeArg = if (fitCover) "cover" else "contain"
                                webViewRef?.evaluateJavascript("window.__setFitMode && window.__setFitMode('$modeArg');", null)
                            }
                        )
                        DropdownMenuItem(
                            text = {
                                val nextLabel = when (codecMode) {
                                    "vp9" -> "H264"
                                    "h264" -> "VP8"
                                    else -> "VP9"
                                }
                                Text("Codec: ${codecMode.uppercase()} (switch to $nextLabel)")
                            },
                            onClick = {
                                showMenu = false
                                codecMode = when (codecMode) {
                                    "vp9" -> "h264"
                                    "h264" -> "vp8"
                                    else -> "vp9"
                                }
                                webViewRef?.evaluateJavascript("window.__switchCodec && window.__switchCodec('$codecMode');", null)
                            }
                        )
                        DropdownMenuItem(
                            text = {
                                val curLabel = when (renderMode) {
                                    "frame" -> "Compat (WebP)"
                                    "canvas" -> "Canvas"
                                    else -> "Video"
                                }
                                val nextLabel = when (renderMode) {
                                    "video" -> "Compat (WebP)"
                                    "frame" -> "Canvas"
                                    else -> "Video"
                                }
                                Text("Renderer: $curLabel (switch to $nextLabel)")
                            },
                            onClick = {
                                showMenu = false
                                renderMode = when (renderMode) {
                                    "video" -> "frame"
                                    "frame" -> "canvas"
                                    else -> "video"
                                }
                                webViewRef?.evaluateJavascript("window.__setRenderMode && window.__setRenderMode('$renderMode');", null)
                            }
                        )
                        DropdownMenuItem(
                            text = { Text(if (showDiag) "Hide Diagnostics" else "Show Diagnostics") },
                            onClick = {
                                showMenu = false
                                showDiag = !showDiag
                            }
                        )
                    }
                }
                IconButton(
                    onClick = {
                        scope.launch {
                            if (isHost) {
                                webViewRef?.evaluateJavascript("window.__liveSend && window.__liveSend({type:'END_STREAM'});", null)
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

        // Unified Non-Overlapping Bottom Area (Chat Feed + Host controls above a single slim bar)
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
                                webViewRef?.evaluateJavascript("window.__toggleCam && window.__toggleCam($camOn);", null)
                            },
                            modifier = Modifier.size(42.dp).background(Color.Black.copy(alpha = 0.6f), CircleShape)
                        ) {
                            Icon(if (camOn) Icons.Default.Videocam else Icons.Default.VideocamOff, contentDescription = "Camera", tint = if (camOn) Color.White else TuxColors.AccentCrimson)
                        }
                        IconButton(
                            onClick = {
                                micOn = !micOn
                                webViewRef?.evaluateJavascript("window.__toggleMic && window.__toggleMic($micOn);", null)
                            },
                            modifier = Modifier.size(42.dp).background(Color.Black.copy(alpha = 0.6f), CircleShape)
                        ) {
                            Icon(if (micOn) Icons.Default.Mic else Icons.Default.MicOff, contentDescription = "Mic", tint = if (micOn) Color.White else TuxColors.AccentCrimson)
                        }
                    }
                }
            }

            // Single bottom action bar: compact "Say hi..." pill + Send + Like + Gift (zero overlap)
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
                                messages.add(LiveChatMessage("${System.currentTimeMillis()}", author, txt))
                                val safeTxt = JSONObject.quote(txt)
                                val safeUser = JSONObject.quote(author)
                                webViewRef?.evaluateJavascript("window.__liveSend && window.__liveSend({type:'CHAT',user:$safeUser,text:$safeTxt});", null)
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
                                webViewRef?.evaluateJavascript("window.__liveSend && window.__liveSend({type:'INTERACT',action:'LIKE',likes_count:$lc});", null)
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
                                    webViewRef?.evaluateJavascript("window.__liveSend && window.__liveSend({type:'INTERACT',action:'GIFT',amount:10,likes_count:$lc});", null)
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
