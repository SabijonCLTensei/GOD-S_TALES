package com.godstales.app.ui.screens

import android.annotation.SuppressLint
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.EmojiEvents
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import com.godstales.app.data.UniverseRepository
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
    onWinScore: (Int) -> Unit,
    modifier: Modifier = Modifier
) {
    val latestOnWin by rememberUpdatedState(onWinScore)

    AndroidView(
        factory = { ctx ->
            WebView(ctx).apply {
                settings.javaScriptEnabled = true
                settings.domStorageEnabled = true
                settings.allowFileAccess = false
                settings.allowContentAccess = false
                webChromeClient = WebChromeClient()
                addJavascriptInterface(
                    PaasGameBridge { score ->
                        post { latestOnWin(score) }
                    },
                    "GodsTalesAndroidBridge"
                )
                webViewClient = object : WebViewClient() {
                    override fun onPageFinished(view: WebView?, url: String?) {
                        super.onPageFinished(view, url)
                        view?.evaluateJavascript(
                            """
                            (function() {
                              if (window.__gtPatched) return;
                              window.__gtPatched = true;
                              var origParent = window.parent;
                              window.addEventListener('message', function(ev) {
                                if (ev && ev.data && ev.data.type === 'GODS_TALES_GAME_WIN') {
                                  GodsTalesAndroidBridge.postWin(Number(ev.data.score || 100));
                                }
                              });
                              try {
                                Object.defineProperty(window, 'parent', {
                                  value: {
                                    postMessage: function(msg) {
                                      if (msg && msg.type === 'GODS_TALES_GAME_WIN') {
                                        GodsTalesAndroidBridge.postWin(Number(msg.score || 100));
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
            }
        },
        update = { webView ->
            val currentTag = webView.tag as? String
            val nextTag = "${game.gameId}:${game.runtimeType}:${game.appUrl}"
            if (currentTag != nextTag) {
                webView.tag = nextTag
                if (game.runtimeType == "SANDBOX_HTML") {
                    webView.loadDataWithBaseURL("https://sandbox.godstales.local/", game.htmlBundle, "text/html", "utf-8", null)
                } else {
                    webView.loadUrl(ApiClient.resolveMediaUrl(game.appUrl))
                }
            }
        },
        modifier = modifier
    )
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun GameArcadeScreen(repo: UniverseRepository, onNotify: (String) -> Unit) {
    val scope = rememberCoroutineScope()
    var showForge by remember { mutableStateOf(false) }
    var showLeaders by remember { mutableStateOf(false) }
    var activeGame by remember { mutableStateOf(repo.games.firstOrNull { it.status == "APPROVED" } ?: repo.games.firstOrNull()) }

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
                                onClick = { scope.launch { onNotify(repo.recordGameWin(gm.gameId, 100)) } },
                                shape = RoundedCornerShape(TuxRadius.pill),
                                colors = ButtonDefaults.buttonColors(containerColor = TuxColors.SuccessEmerald, contentColor = TuxColors.CanvasBlack)
                            ) {
                                Text("Claim Win")
                            }
                        }
                    }

                    Spacer(Modifier.height(10.dp))
                    SandboxedGameWebView(
                        game = gm,
                        onWinScore = { score ->
                            if (gm.status != "APPROVED") {
                                onNotify("Preview win! Needs GOD approval for DP rewards.")
                            } else {
                                scope.launch { onNotify(repo.recordGameWin(gm.gameId, score)) }
                            }
                        },
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(340.dp)
                            .clip(RoundedCornerShape(TuxRadius.sm))
                            .background(TuxColors.CanvasBlack)
                    )

                    if (gm.description.isNotBlank()) {
                        Spacer(Modifier.height(8.dp))
                        Text(gm.description, style = MaterialTheme.typography.bodySmall, color = TuxColors.TextSecondary)
                    }

                    val leaders = repo.gameHighScores.filter { it.gameId == gm.gameId }.take(5)
                    if (leaders.isNotEmpty()) {
                        Spacer(Modifier.height(6.dp))
                        TextButton(
                            onClick = { showLeaders = !showLeaders },
                            contentPadding = PaddingValues(horizontal = 4.dp, vertical = 2.dp)
                        ) {
                            Icon(Icons.Default.EmojiEvents, contentDescription = null, tint = TuxColors.AccentGold, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(6.dp))
                            Text(
                                if (showLeaders) "Hide Champions" else "Top Champions (${leaders.size})",
                                color = TuxColors.AccentGold,
                                style = MaterialTheme.typography.labelMedium
                            )
                        }
                        if (showLeaders) {
                            leaders.forEachIndexed { idx, h ->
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

        items(repo.games) { gm ->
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

                TuxSegmentedPillRow(
                    options = listOf("SANDBOX_HTML" to "HTML5", "UPLOADED_HTML" to "Upload", "EXTERNAL_URL" to "URL"),
                    selectedKey = runtimeType,
                    onSelect = { runtimeType = it }
                )

                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = dpReward, onValueChange = { dpReward = it }, label = { Text("DP / Win") }, colors = tuxTextFieldColors(), modifier = Modifier.weight(1f))
                    OutlinedTextField(value = dailyCap, onValueChange = { dailyCap = it }, label = { Text("Daily Cap") }, colors = tuxTextFieldColors(), modifier = Modifier.weight(1f))
                }

                if (runtimeType == "SANDBOX_HTML") {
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
                        if (title.isBlank()) {
                            onNotify("Game title is required.")
                            return@Button
                        }
                        scope.launch {
                            val conceptId = repo.allConcepts.firstOrNull()?.id
                            val msg = repo.deployGame(
                                title = title.trim(),
                                description = desc.trim(),
                                conceptId = conceptId,
                                runtimeType = runtimeType,
                                appUrl = appUrl.trim(),
                                htmlBundle = htmlBundle,
                                dpReward = dpReward.toDoubleOrNull() ?: 5.0,
                                dailyCap = dailyCap.toIntOrNull() ?: 5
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
}
