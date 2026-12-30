package com.godstales.app.ui.screens

import android.annotation.SuppressLint
import android.view.View
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.EmojiEvents
import androidx.compose.material.icons.filled.Fullscreen
import androidx.compose.material.icons.filled.FullscreenExit
import androidx.compose.material.icons.filled.History
import androidx.compose.material.icons.filled.Pause
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalLifecycleOwner
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import com.godstales.app.data.UniverseRepository
import com.godstales.app.model.GameHistoryItem
import com.godstales.app.model.GameLeaderboardEntry
import com.godstales.app.model.GameSessionItem
import com.godstales.app.model.PaasGameItem
import com.godstales.app.network.ApiClient
import com.godstales.app.ui.components.TuxBadge
import com.godstales.app.ui.components.TuxCard
import com.godstales.app.ui.components.TuxSegmentedPillRow
import com.godstales.app.ui.components.TuxSheetHeader
import com.godstales.app.ui.components.tuxTextFieldColors
import com.godstales.app.ui.theme.TuxColors
import com.godstales.app.ui.theme.TuxRadius
import com.godstales.app.ui.theme.TuxSpacing
import kotlinx.coroutines.launch

private const val ANDROID_STARTER_GAME_HTML = """<!DOCTYPE html>
<html>
<head>
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<style>
  body { margin: 0; background: #000000; color: #ffffff; font-family: sans-serif; display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100vh; text-align: center; }
  h2 { color: #face15; margin: 0 0 8px; }
  button { padding: 14px 28px; border-radius: 999px; border: none; background: #face15; color: #000000; font-weight: 800; font-size: 16px; cursor: pointer; }
  #status { margin-top: 12px; color: #20d5ec; font-weight: 700; }
</style>
</head>
<body>
  <h2>Star-Core Tap Challenge</h2>
  <p>Tap 10 times to charge the Star-Core and claim DP!</p>
  <button id="tap">Charge Core (0 / 10)</button>
  <div id="status"></div>
  <script>
    let count = 0;
    const btn = document.getElementById("tap");
    const status = document.getElementById("status");
    btn.onclick = () => {
      if (count >= 10) return;
      count++;
      btn.textContent = "Charge Core (" + count + " / 10)";
      if (count === 10) {
        status.textContent = "VICTORY! Sending win signal to GOD'S TALES...";
        window.parent.postMessage({ type: "GODS_TALES_GAME_WIN", score: 100 }, "*");
      }
    };
  </script>
</body>
</html>"""

private class PaasGameBridge(private val onWin: (Int) -> Unit) {
    @JavascriptInterface
    fun postWin(score: Int) {
        onWin(score)
    }
}

@SuppressLint("SetJavaScriptEnabled")
@Composable
fun SandboxedGameWebView(
    game: PaasGameItem,
    isPaused: Boolean = false,
    onWinScore: (Int) -> Unit,
    modifier: Modifier = Modifier
) {
    val latestOnWin by rememberUpdatedState(onWinScore)
    val lifecycleOwner = LocalLifecycleOwner.current
    var webViewRef by remember { mutableStateOf<WebView?>(null) }
    var isLoading by remember(game.gameId) { mutableStateOf(true) }
    var loadProgress by remember(game.gameId) { mutableIntStateOf(0) }
    var errorMessage by remember(game.gameId) { mutableStateOf<String?>(null) }
    var retryNonce by remember(game.gameId) { mutableIntStateOf(0) }

    val responsiveHtml = remember(game.gameId, game.htmlBundle) {
        val raw = game.htmlBundle
        if (raw.isBlank()) return@remember ""
        val viewportMeta = "<meta name=\"viewport\" content=\"width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no\"/>"
        val baseStyle = "<style>html,body{margin:0;padding:0;width:100%;height:100%;background:#0d1224;overflow:auto;}canvas{max-width:100%!important;max-height:100%!important;display:block;margin:0 auto;}</style>"
        val injection = if (raw.contains("viewport", ignoreCase = true)) baseStyle else "$viewportMeta$baseStyle"
        val headCloseIdx = raw.indexOf("</head>", ignoreCase = true)
        val bodyOpenIdx = raw.indexOf("<body", ignoreCase = true)
        when {
            headCloseIdx >= 0 -> raw.substring(0, headCloseIdx) + injection + raw.substring(headCloseIdx)
            bodyOpenIdx >= 0 -> raw.substring(0, bodyOpenIdx) + injection + raw.substring(bodyOpenIdx)
            raw.trimStart().startsWith("<!DOCTYPE", ignoreCase = true) -> raw + injection
            else -> "<!DOCTYPE html><html><head>$injection</head><body>$raw</body></html>"
        }
    }

    val isSandbox = game.runtimeType == "SANDBOX_HTML"
    val hasPlayableSource = if (isSandbox) responsiveHtml.isNotBlank() else game.appUrl.isNotBlank()

    DisposableEffect(lifecycleOwner, webViewRef) {
        val obs = LifecycleEventObserver { _, event ->
            when (event) {
                Lifecycle.Event.ON_PAUSE -> webViewRef?.onPause()
                Lifecycle.Event.ON_RESUME -> webViewRef?.onResume()
                else -> Unit
            }
        }
        lifecycleOwner.lifecycle.addObserver(obs)
        onDispose { lifecycleOwner.lifecycle.removeObserver(obs) }
    }

    LaunchedEffect(isPaused, webViewRef) {
        if (isPaused) webViewRef?.onPause() else webViewRef?.onResume()
    }

    DisposableEffect(Unit) {
        onDispose {
            webViewRef?.let { wv ->
                runCatching {
                    wv.stopLoading()
                    wv.loadUrl("about:blank")
                    wv.removeJavascriptInterface("GodsTalesAndroidBridge")
                    wv.destroy()
                }
            }
            webViewRef = null
        }
    }

    Box(modifier = modifier.background(Color(0xFF0D1224))) {
        if (!hasPlayableSource) {
            Column(
                modifier = Modifier.align(Alignment.Center).padding(20.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Text("Game package unavailable", color = TuxColors.AccentGold, fontWeight = FontWeight.Bold)
                Text(
                    "Runtime ${game.runtimeType} has no playable HTML bundle or URL.",
                    color = TuxColors.TextSecondary,
                    style = MaterialTheme.typography.bodySmall
                )
            }
        } else if (errorMessage != null) {
            Column(
                modifier = Modifier.align(Alignment.Center).padding(20.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Text("Failed to load ${game.title}", color = TuxColors.WarningCoral, fontWeight = FontWeight.Bold)
                Text(errorMessage.orEmpty(), color = TuxColors.TextSecondary, style = MaterialTheme.typography.bodySmall)
                Button(onClick = {
                    errorMessage = null
                    isLoading = true
                    retryNonce += 1
                }) { Text("Retry") }
            }
        } else {
            AndroidView(
                factory = { ctx ->
                    WebView(ctx).apply {
                        setBackgroundColor(android.graphics.Color.parseColor("#0D1224"))
                        settings.apply {
                            javaScriptEnabled = true
                            domStorageEnabled = true
                            databaseEnabled = true
                            allowFileAccess = false
                            allowContentAccess = false
                            useWideViewPort = true
                            loadWithOverviewMode = true
                            setSupportZoom(false)
                            builtInZoomControls = false
                            displayZoomControls = false
                            mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
                            mediaPlaybackRequiresUserGesture = false
                        }
                        webChromeClient = object : WebChromeClient() {
                            override fun onProgressChanged(view: WebView?, newProgress: Int) {
                                loadProgress = newProgress
                                if (newProgress >= 95) isLoading = false
                            }

                            override fun onConsoleMessage(msg: android.webkit.ConsoleMessage?): Boolean {
                                if (msg != null && msg.messageLevel() == android.webkit.ConsoleMessage.MessageLevel.ERROR) {
                                    android.util.Log.e("ArcadeWebView", "${msg.message()} (${msg.sourceId()}:${msg.lineNumber()})")
                                }
                                return super.onConsoleMessage(msg)
                            }
                        }
                        if (isSandbox || game.runtimeType != "EXTERNAL_URL") {
                            addJavascriptInterface(
                                PaasGameBridge { score ->
                                    post { latestOnWin(score) }
                                },
                                "GodsTalesAndroidBridge"
                            )
                        }
                        webViewClient = object : WebViewClient() {
                            override fun onPageStarted(view: WebView?, url: String?, favicon: android.graphics.Bitmap?) {
                                isLoading = true
                                errorMessage = null
                            }

                            override fun onPageFinished(view: WebView?, url: String?) {
                                super.onPageFinished(view, url)
                                isLoading = false
                                if (isSandbox || game.runtimeType != "EXTERNAL_URL") {
                                    view?.evaluateJavascript(
                                        """
                                        (function() {
                                          if (window.__gtPatched) return;
                                          window.__gtPatched = true;
                                          window.addEventListener('message', function(ev) {
                                            if (ev && ev.data && ev.data.type === 'GODS_TALES_GAME_WIN') {
                                              window.GodsTalesAndroidBridge && window.GodsTalesAndroidBridge.postWin(Number(ev.data.score || 100));
                                            }
                                          });
                                          try {
                                            Object.defineProperty(window, 'parent', {
                                              value: {
                                                postMessage: function(msg) {
                                                  if (msg && msg.type === 'GODS_TALES_GAME_WIN') {
                                                    window.GodsTalesAndroidBridge && window.GodsTalesAndroidBridge.postWin(Number(msg.score || 100));
                                                  }
                                                }
                                              }
                                            });
                                          } catch (e) {}
                                        })();
                                        """.trimIndent(),
                                        null
                                    )
                                }
                            }

                            override fun onReceivedError(
                                view: WebView?,
                                request: android.webkit.WebResourceRequest?,
                                error: android.webkit.WebResourceError?
                            ) {
                                if (request?.isForMainFrame == true) {
                                    isLoading = false
                                    errorMessage = error?.description?.toString() ?: "Unable to load game resource."
                                }
                            }

                            override fun onReceivedHttpError(
                                view: WebView?,
                                request: android.webkit.WebResourceRequest?,
                                errorResponse: android.webkit.WebResourceResponse?
                            ) {
                                if (request?.isForMainFrame == true && (errorResponse?.statusCode ?: 200) >= 400) {
                                    isLoading = false
                                    errorMessage = "Game returned HTTP ${errorResponse?.statusCode}."
                                }
                            }

                            override fun onRenderProcessGone(
                                view: WebView?,
                                detail: android.webkit.RenderProcessGoneDetail?
                            ): Boolean {
                                isLoading = false
                                errorMessage = "Game renderer crashed. Tap Retry to reload."
                                return true
                            }
                        }
                        webViewRef = this
                    }
                },
                update = { webView ->
                    val currentTag = webView.tag as? String
                    val nextTag = "${game.gameId}:${game.runtimeType}:${game.appUrl}:${game.htmlBundle.hashCode()}:$retryNonce"
                    if (currentTag != nextTag) {
                        webView.tag = nextTag
                        if (isSandbox) {
                            webView.loadDataWithBaseURL(
                                "${ApiClient.API_ORIGIN.trimEnd('/')}/",
                                responsiveHtml,
                                "text/html",
                                "utf-8",
                                null
                            )
                        } else {
                            webView.loadUrl(ApiClient.resolveMediaUrl(game.appUrl))
                        }
                    }
                },
                modifier = Modifier.fillMaxSize()
            )
        }

        if (isLoading && hasPlayableSource && errorMessage == null) {
            Column(
                modifier = Modifier.align(Alignment.Center),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                CircularProgressIndicator(color = TuxColors.AccentGold, strokeWidth = 2.5.dp)
                Text("Loading ${game.title} ($loadProgress%)", color = TuxColors.TextSecondary, style = MaterialTheme.typography.labelSmall)
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun GameArcadeScreen(
    repo: UniverseRepository,
    initialGameId: String? = null,
    onNotify: (String) -> Unit
) {
    val scope = rememberCoroutineScope()
    var showForge by remember { mutableStateOf(false) }
    var showLeaders by remember { mutableStateOf(false) }
    var showHistory by remember { mutableStateOf(false) }
    var isFullscreen by remember { mutableStateOf(false) }
    var isPaused by remember { mutableStateOf(false) }
    var categoryFilter by remember { mutableStateOf("ALL") }
    var searchQuery by remember { mutableStateOf("") }
    var leaderPeriod by remember { mutableStateOf("all") }
    var periodLeaders by remember { mutableStateOf<List<GameLeaderboardEntry>>(emptyList()) }
    var activeSession by remember { mutableStateOf<GameSessionItem?>(null) }
    var gameHistory by remember { mutableStateOf<List<GameHistoryItem>>(emptyList()) }
    var serverGames by remember { mutableStateOf<List<PaasGameItem>?>(null) }
    var activeGame by remember { mutableStateOf(repo.games.firstOrNull { it.status == "APPROVED" } ?: repo.games.firstOrNull()) }

    LaunchedEffect(categoryFilter, searchQuery) {
        if (categoryFilter == "ALL" && searchQuery.isBlank()) {
            serverGames = null
            return@LaunchedEffect
        }
        kotlinx.coroutines.delay(220)
        runCatching {
            ApiClient.service.listGames(
                category = if (categoryFilter == "ALL") null else categoryFilter,
                q = searchQuery.trim().ifBlank { null }
            ).games
        }.onSuccess { serverGames = it }
    }

    LaunchedEffect(initialGameId, repo.games.size) {
        if (!initialGameId.isNullOrBlank()) {
            val found = repo.games.find { it.gameId == initialGameId }
            if (found != null) activeGame = found
        }
    }

    LaunchedEffect(activeGame?.gameId) {
        isPaused = false
        val gm = activeGame
        activeSession = if (gm != null && gm.status == "APPROVED") {
            repo.startGameSession(gm.gameId)
        } else null
    }

    LaunchedEffect(showLeaders, leaderPeriod, activeGame?.gameId) {
        if (showLeaders) {
            runCatching {
                periodLeaders = ApiClient.service.getGameLeaderboards(leaderPeriod, activeGame?.gameId).leaderboard
            }
        }
    }

    LaunchedEffect(showHistory) {
        if (showHistory) {
            runCatching { gameHistory = ApiClient.service.getGameHistory(20).history }
        }
    }

    LaunchedEffect(repo.games.size) {
        if (activeGame == null) {
            activeGame = repo.games.firstOrNull { it.status == "APPROVED" } ?: repo.games.firstOrNull()
        } else {
            activeGame = repo.games.find { it.gameId == activeGame?.gameId } ?: activeGame
        }
    }

    var title by remember { mutableStateOf("") }
    var desc by remember { mutableStateOf("") }
    var runtimeType by remember { mutableStateOf("SANDBOX_HTML") }
    var forgeCategory by remember { mutableStateOf("CASUAL") }
    var forgeOrientation by remember { mutableStateOf("RESPONSIVE") }
    var forgeConceptId by remember { mutableStateOf(repo.allConcepts.firstOrNull()?.id.orEmpty()) }
    var forgeVersion by remember { mutableStateOf("1.0.0") }
    var controlsHint by remember { mutableStateOf("") }
    var appUrl by remember { mutableStateOf("") }
    var htmlBundle by remember { mutableStateOf(ANDROID_STARTER_GAME_HTML) }
    var dpReward by remember { mutableStateOf("5") }
    var dailyCap by remember { mutableStateOf("5") }

    LazyColumn(
        modifier = Modifier.fillMaxSize().background(TuxColors.BaseSurface),
        contentPadding = PaddingValues(horizontal = TuxSpacing.lg, vertical = TuxSpacing.sm),
        verticalArrangement = Arrangement.spacedBy(TuxSpacing.md)
    ) {
        item {
            Row(
                Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(Modifier.weight(1f)) {
                    Text("Arcade", style = MaterialTheme.typography.displaySmall, color = TuxColors.TextPrimary)
                    Text("Play approved mini-games for real DP", style = MaterialTheme.typography.bodySmall, color = TuxColors.TextTertiary)
                }
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        IconButton(onClick = { showHistory = !showHistory }) {
                            Icon(Icons.Default.History, contentDescription = "History", tint = TuxColors.AccentCyan)
                        }
                        Button(
                            onClick = { showForge = true },
                            shape = RoundedCornerShape(TuxRadius.pill),
                            colors = ButtonDefaults.buttonColors(containerColor = TuxColors.AccentGold, contentColor = TuxColors.CanvasBlack),
                            contentPadding = PaddingValues(horizontal = 14.dp, vertical = 8.dp),
                            modifier = Modifier.height(36.dp)
                        ) {
                            Icon(Icons.Default.Add, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(4.dp))
                            Text("Forge", style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.Bold)
                        }
                    }
                }
                Spacer(Modifier.height(6.dp))
                OutlinedTextField(
                    value = searchQuery,
                    onValueChange = { searchQuery = it },
                    placeholder = { Text("Search Arcade games…") },
                    leadingIcon = { Icon(Icons.Default.Search, contentDescription = null, tint = TuxColors.TextTertiary) },
                    singleLine = true,
                    colors = tuxTextFieldColors(),
                    shape = RoundedCornerShape(TuxRadius.pill),
                    modifier = Modifier.fillMaxWidth()
                )
                Spacer(Modifier.height(6.dp))
                LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    items(listOf("ALL", "ACTION", "PUZZLE", "CASUAL", "STRATEGY", "MULTIPLAYER", "ARCADE", "COMMUNITY")) { cat ->
                        FilterChip(
                            selected = categoryFilter == cat,
                            onClick = { categoryFilter = cat },
                            label = { Text(cat) }
                        )
                    }
                }
            }

            if (showHistory) {
                item {
                    TuxCard(modifier = Modifier.fillMaxWidth()) {
                        Text("Recently Played (${gameHistory.size})", style = MaterialTheme.typography.titleSmall, color = TuxColors.AccentGold)
                        Spacer(Modifier.height(4.dp))
                        if (gameHistory.isEmpty()) {
                            Text("No games played yet.", style = MaterialTheme.typography.bodySmall, color = TuxColors.TextTertiary)
                        } else {
                            gameHistory.take(20).forEach { h ->
                                Row(Modifier.fillMaxWidth().padding(vertical = 2.dp), horizontalArrangement = Arrangement.SpaceBetween) {
                                    Text("${h.gameTitle} • ${h.outcome} • ${h.score} pts", style = MaterialTheme.typography.bodySmall, color = TuxColors.TextHigh)
                                    Text(if (h.dpAwarded > 0) "+${String.format("%.1f", h.dpAwarded)} DP" else "—", style = MaterialTheme.typography.labelSmall, color = TuxColors.AccentGold)
                                }
                            }
                        }
                    }
                }
            }

        activeGame?.let { gm ->
            item {
                TuxCard(
                    modifier = Modifier.fillMaxWidth(),
                    contentPadding = PaddingValues(TuxSpacing.md),
                    borderColor = TuxColors.AccentGold.copy(alpha = 0.25f)
                ) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(gm.title, style = MaterialTheme.typography.titleMedium, color = TuxColors.TextPrimary)
                            Spacer(Modifier.height(4.dp))
                            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                TuxBadge(
                                    text = "+${gm.dpRewardPerWin.toInt()} DP/Win",
                                    textColor = TuxColors.AccentGold,
                                    containerColor = TuxColors.AccentGoldDim
                                )
                                TuxBadge(
                                    text = "Today ${gm.myRewardedWinsToday}/${gm.dailyWinCap}",
                                    textColor = TuxColors.AccentCyan,
                                    containerColor = TuxColors.AccentCyanDim
                                )
                            }
                        }
                        if (gm.runtimeType == "EXTERNAL_URL" && gm.status == "APPROVED") {
                            Button(
                                onClick = {
                                    scope.launch {
                                        val msg = repo.recordGameWin(gm.gameId, 100, activeSession)
                                        onNotify(msg)
                                        activeSession = repo.startGameSession(gm.gameId)
                                    }
                                },
                                shape = RoundedCornerShape(TuxRadius.pill),
                                colors = ButtonDefaults.buttonColors(containerColor = TuxColors.SuccessEmerald, contentColor = TuxColors.CanvasBlack)
                            ) {
                                Text("Claim Win")
                            }
                        }
                        IconButton(onClick = { isFullscreen = true }) {
                            Icon(Icons.Default.Fullscreen, contentDescription = "Fullscreen", tint = TuxColors.AccentGold)
                        }
                    }

                    Spacer(Modifier.height(10.dp))
                    SandboxedGameWebView(
                        game = gm,
                        isPaused = isPaused,
                        onWinScore = { score ->
                            if (gm.status != "APPROVED") {
                                onNotify("Preview win! Needs GOD approval for DP rewards.")
                            } else {
                                scope.launch {
                                    val msg = repo.recordGameWin(gm.gameId, score, activeSession)
                                    onNotify(msg)
                                    activeSession = repo.startGameSession(gm.gameId)
                                }
                            }
                        },
                        modifier = Modifier
                            .fillMaxWidth()
                            .heightIn(min = 300.dp, max = 420.dp)
                            .aspectRatio(if (gm.orientation == "LANDSCAPE") 16f / 9f else 4f / 5f, matchHeightConstraintsFirst = false)
                            .clip(RoundedCornerShape(TuxRadius.sm))
                            .background(TuxColors.CanvasBlack)
                    )

                    if (gm.description.isNotBlank()) {
                        Spacer(Modifier.height(8.dp))
                        Text(gm.description, style = MaterialTheme.typography.bodySmall, color = TuxColors.TextSecondary)
                    }

                    if (gm.controlsHint.isNotBlank()) {
                        Spacer(Modifier.height(4.dp))
                        Text("Controls: ${gm.controlsHint}", style = MaterialTheme.typography.labelSmall, color = TuxColors.AccentCyan)
                    }

                    val leaders = repo.gameHighScores.filter { it.gameId == gm.gameId }.take(5)
                    Spacer(Modifier.height(6.dp))
                    TextButton(
                        onClick = { showLeaders = !showLeaders },
                        contentPadding = PaddingValues(horizontal = 4.dp, vertical = 2.dp)
                    ) {
                        Icon(Icons.Default.EmojiEvents, contentDescription = null, tint = TuxColors.AccentGold, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(6.dp))
                        Text(
                            if (showLeaders) "Hide Leaderboard" else "Leaderboard (${if (periodLeaders.isNotEmpty()) periodLeaders.size else leaders.size})",
                            color = TuxColors.AccentGold,
                            style = MaterialTheme.typography.labelMedium
                        )
                    }
                    if (showLeaders) {
                        LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            items(listOf("daily" to "Daily", "weekly" to "Weekly", "monthly" to "Monthly", "all" to "All-Time")) { (k, lbl) ->
                                FilterChip(
                                    selected = leaderPeriod == k,
                                    onClick = { leaderPeriod = k },
                                    label = { Text(lbl) }
                                )
                            }
                        }
                        Spacer(Modifier.height(4.dp))
                        val shown = periodLeaders.ifEmpty {
                            leaders.map {
                                GameLeaderboardEntry(
                                    gameId = it.gameId,
                                    playerGodname = it.playerGodname,
                                    topScore = it.topScore,
                                    wins = it.wins
                                )
                            }
                        }
                        if (shown.isEmpty()) {
                            Text("No victories recorded for this period yet.", style = MaterialTheme.typography.bodySmall, color = TuxColors.TextTertiary)
                        } else {
                            shown.take(10).forEachIndexed { idx, h ->
                                Row(Modifier.fillMaxWidth().padding(vertical = 2.dp), horizontalArrangement = Arrangement.SpaceBetween) {
                                    Text("#${idx + 1} ${h.playerGodname}", style = MaterialTheme.typography.bodySmall, color = TuxColors.TextHigh)
                                    Text("${h.topScore} pts • ${h.wins}W", style = MaterialTheme.typography.labelSmall, color = TuxColors.AccentCyan)
                                }
                            }
                        }
                    }
                }
            }
        }

        item {
            Text(
                "All Celestial Apps (${repo.games.size})",
                style = MaterialTheme.typography.titleSmall,
                color = TuxColors.TextSecondary
            )
        }

        val filteredGames = serverGames ?: repo.games.filter { gm ->
            (categoryFilter == "ALL" || gm.category.equals(categoryFilter, ignoreCase = true)) &&
                (searchQuery.isBlank() ||
                    gm.title.contains(searchQuery.trim(), ignoreCase = true) ||
                    gm.description.contains(searchQuery.trim(), ignoreCase = true))
        }
        items(filteredGames) { gm ->
            TuxCard(modifier = Modifier.fillMaxWidth(), onClick = { activeGame = gm }) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                        Text(gm.title, style = MaterialTheme.typography.titleSmall, color = TuxColors.TextPrimary)
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                            TuxBadge(
                                text = gm.status,
                                textColor = if (gm.status == "APPROVED") TuxColors.SuccessEmerald else TuxColors.WarningOrange,
                                containerColor = if (gm.status == "APPROVED") TuxColors.SuccessEmeraldDim else TuxColors.FillSubtle
                            )
                            Text("By ${gm.creatorGodname} • +${gm.dpRewardPerWin.toInt()} DP", style = MaterialTheme.typography.labelSmall, color = TuxColors.TextTertiary)
                        }
                        if (gm.description.isNotBlank()) {
                            Text(gm.description, style = MaterialTheme.typography.bodySmall, color = TuxColors.TextSecondary, maxLines = 2)
                        }
                    }
                    Spacer(Modifier.width(8.dp))
                    Button(
                        onClick = { activeGame = gm },
                        shape = RoundedCornerShape(TuxRadius.pill),
                        colors = ButtonDefaults.buttonColors(containerColor = TuxColors.FillSubtle, contentColor = TuxColors.TextPrimary),
                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp),
                        modifier = Modifier.height(34.dp)
                    ) {
                        Icon(Icons.Default.PlayArrow, contentDescription = null, modifier = Modifier.size(16.dp))
                        Text(if (gm.status == "APPROVED") "Play" else "Preview", style = MaterialTheme.typography.labelSmall)
                    }
                }
            }
        }
    }

    if (showForge) {
        ModalBottomSheet(
            onDismissRequest = { showForge = false },
            containerColor = TuxColors.ElevatedCard,
            scrimColor = TuxColors.SheetBackdrop,
            shape = RoundedCornerShape(topStart = TuxRadius.lg, topEnd = TuxRadius.lg),
            dragHandle = null
        ) {
            TuxSheetHeader(title = "Forge Mini-Game (Pending Approval)", onClose = { showForge = false })
            Column(
                Modifier
                    .verticalScroll(rememberScrollState())
                    .padding(TuxSpacing.lg),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                OutlinedTextField(value = title, onValueChange = { title = it }, label = { Text("Game Title") }, colors = tuxTextFieldColors(), modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = desc, onValueChange = { desc = it }, label = { Text("Description") }, colors = tuxTextFieldColors(), modifier = Modifier.fillMaxWidth())

                LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    items(listOf("SANDBOX_HTML" to "HTML5", "UPLOADED_HTML" to "Upload", "WASM_WEB" to "WASM", "UNITY_WEBGL" to "Unity", "GODOT_HTML5" to "Godot", "EXTERNAL_URL" to "URL")) { (k, lbl) ->
                        FilterChip(selected = runtimeType == k, onClick = { runtimeType = k }, label = { Text(lbl) })
                    }
                }

                LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    items(listOf("CASUAL", "ACTION", "PUZZLE", "STRATEGY", "MULTIPLAYER", "ARCADE", "COMMUNITY")) { cat ->
                        FilterChip(selected = forgeCategory == cat, onClick = { forgeCategory = cat }, label = { Text(cat) })
                    }
                }

                TuxSegmentedPillRow(
                    options = listOf("RESPONSIVE" to "Auto", "PORTRAIT" to "Portrait", "LANDSCAPE" to "Landscape"),
                    selectedKey = forgeOrientation,
                    onSelect = { forgeOrientation = it }
                )

                OutlinedTextField(value = controlsHint, onValueChange = { controlsHint = it }, label = { Text("Controls Hint (e.g. Tap / Joystick)") }, colors = tuxTextFieldColors(), modifier = Modifier.fillMaxWidth())

                OutlinedTextField(value = forgeVersion, onValueChange = { forgeVersion = it }, label = { Text("Version (e.g. 1.0.0)") }, singleLine = true, colors = tuxTextFieldColors(), modifier = Modifier.fillMaxWidth())

                if (repo.allConcepts.isNotEmpty()) {
                    Text("Concept Alignment", style = MaterialTheme.typography.labelSmall, color = TuxColors.TextSecondary)
                    LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        items(repo.allConcepts, key = { it.id }) { c ->
                            FilterChip(
                                selected = forgeConceptId == c.id,
                                onClick = { forgeConceptId = c.id },
                                label = { Text(c.name, fontSize = 11.sp) }
                            )
                        }
                    }
                }

                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = dpReward, onValueChange = { dpReward = it }, label = { Text("DP / Win (1–25)") }, colors = tuxTextFieldColors(), modifier = Modifier.weight(1f))
                    OutlinedTextField(value = dailyCap, onValueChange = { dailyCap = it }, label = { Text("Daily Cap (1–20)") }, colors = tuxTextFieldColors(), modifier = Modifier.weight(1f))
                }

                if (runtimeType == "SANDBOX_HTML") {
                    TextButton(onClick = { htmlBundle = ANDROID_STARTER_GAME_HTML; onNotify("Starter template reloaded.") }) {
                        Text("Reload Starter Template", color = TuxColors.AccentCyan, fontSize = 12.sp)
                    }
                    OutlinedTextField(
                        value = htmlBundle,
                        onValueChange = { htmlBundle = it },
                        label = { Text("HTML5 / JS Bundle") },
                        minLines = 5,
                        maxLines = 8,
                        colors = tuxTextFieldColors(),
                        modifier = Modifier.fillMaxWidth()
                    )
                } else if (runtimeType == "UPLOADED_HTML") {
                    AndroidMediaPickerButton(
                        repo = repo,
                        mimeFilter = "text/html",
                        buttonLabel = "Upload .html Mini-Game File",
                        onUploaded = { url, _, _ ->
                            appUrl = url
                            onNotify("Uploaded HTML game bundle!")
                        },
                        onError = onNotify
                    )
                    if (appUrl.isNotBlank()) Text("Uploaded: $appUrl", style = MaterialTheme.typography.bodySmall, color = TuxColors.SuccessEmerald)
                } else {
                    OutlinedTextField(value = appUrl, onValueChange = { appUrl = it }, label = { Text("Hosted HTTPS URL") }, colors = tuxTextFieldColors(), modifier = Modifier.fillMaxWidth())
                }

                Button(
                    onClick = {
                        val rewardNum = dpReward.toDoubleOrNull()
                        val capNum = dailyCap.toIntOrNull()
                        when {
                            title.isBlank() -> { onNotify("Game title is required."); return@Button }
                            rewardNum == null || rewardNum < 1.0 || rewardNum > 25.0 -> { onNotify("DP/Win must be between 1 and 25."); return@Button }
                            capNum == null || capNum < 1 || capNum > 20 -> { onNotify("Daily win cap must be between 1 and 20."); return@Button }
                            runtimeType == "SANDBOX_HTML" && htmlBundle.isBlank() -> { onNotify("HTML5 bundle is required."); return@Button }
                            runtimeType != "SANDBOX_HTML" && appUrl.isBlank() -> { onNotify("Game URL or uploaded HTML file is required."); return@Button }
                        }
                        scope.launch {
                            val msg = repo.deployGame(
                                title = title.trim(),
                                description = desc.trim(),
                                conceptId = forgeConceptId.ifBlank { repo.allConcepts.firstOrNull()?.id },
                                runtimeType = runtimeType,
                                appUrl = appUrl.trim(),
                                htmlBundle = htmlBundle,
                                dpReward = rewardNum,
                                dailyCap = capNum,
                                category = forgeCategory,
                                orientation = forgeOrientation,
                                controlsHint = controlsHint.trim(),
                                version = forgeVersion.trim().ifBlank { "1.0.0" }
                            )
                            onNotify(msg)
                            title = ""
                            desc = ""
                            showForge = false
                        }
                    },
                    shape = RoundedCornerShape(TuxRadius.pill),
                    colors = ButtonDefaults.buttonColors(containerColor = TuxColors.AccentGold, contentColor = TuxColors.CanvasBlack),
                    modifier = Modifier.fillMaxWidth().height(TuxSpacing.ButtonHeight)
                ) {
                    Text("Submit for GOD Approval", fontWeight = FontWeight.Bold)
                }
                Spacer(Modifier.height(TuxSpacing.md))
            }
        }
    }

    if (isFullscreen && activeGame != null) {
        val gm = activeGame!!
        Dialog(
            onDismissRequest = { isFullscreen = false; isPaused = false },
            properties = DialogProperties(usePlatformDefaultWidth = false, decorFitsSystemWindows = false)
        ) {
            Box(Modifier.fillMaxSize().background(Color.Black)) {
                SandboxedGameWebView(
                    game = gm,
                    isPaused = isPaused,
                    onWinScore = { score ->
                        if (gm.status == "APPROVED") {
                            scope.launch {
                                val msg = repo.recordGameWin(gm.gameId, score, activeSession)
                                onNotify(msg)
                                activeSession = repo.startGameSession(gm.gameId)
                            }
                        }
                    },
                    modifier = Modifier.fillMaxSize()
                )
                Row(
                    modifier = Modifier
                        .align(Alignment.TopEnd)
                        .statusBarsPadding()
                        .padding(12.dp),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    IconButton(
                        onClick = { isPaused = !isPaused },
                        modifier = Modifier.background(Color.Black.copy(alpha = 0.65f), RoundedCornerShape(999.dp))
                    ) {
                        Icon(
                            if (isPaused) Icons.Default.PlayArrow else Icons.Default.Pause,
                            contentDescription = if (isPaused) "Resume" else "Pause",
                            tint = Color.White
                        )
                    }
                    IconButton(
                        onClick = { isFullscreen = false; isPaused = false },
                        modifier = Modifier.background(Color.Black.copy(alpha = 0.65f), RoundedCornerShape(999.dp))
                    ) {
                        Icon(Icons.Default.FullscreenExit, contentDescription = "Exit fullscreen", tint = Color.White)
                    }
                }
            }
        }
    }
}
