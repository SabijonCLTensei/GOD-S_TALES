package com.godstales.app.ui.screens

import android.annotation.SuppressLint
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.EmojiEvents
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import com.godstales.app.data.UniverseRepository
import com.godstales.app.model.PaasGameItem
import com.godstales.app.network.ApiClient
import kotlinx.coroutines.launch

private const val ANDROID_STARTER_GAME_HTML = """<!DOCTYPE html>
<html>
<head>
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<style>
  body { margin: 0; background: radial-gradient(circle at top, #1e1b4b, #070913); color: #f8fafc; font-family: sans-serif; display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100vh; text-align: center; }
  h2 { color: #f5c451; margin: 0 0 8px; }
  button { padding: 14px 28px; border-radius: 999px; border: none; background: linear-gradient(135deg, #f5c451, #d99b26); color: #090b14; font-weight: 800; font-size: 16px; cursor: pointer; }
  #status { margin-top: 12px; color: #38bdf8; font-weight: 700; }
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
                        // Intercept window.parent.postMessage({ type: "GODS_TALES_GAME_WIN", score }, "*")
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

@Composable
fun GameArcadeScreen(repo: UniverseRepository, onNotify: (String) -> Unit) {
    val scope = rememberCoroutineScope()
    var showForge by remember { mutableStateOf(false) }
    var activeGame by remember { mutableStateOf(repo.games.firstOrNull { it.status == "APPROVED" } ?: repo.games.firstOrNull()) }

    LaunchedEffect(repo.games.size) {
        if (activeGame == null) {
            activeGame = repo.games.firstOrNull { it.status == "APPROVED" } ?: repo.games.firstOrNull()
        } else {
            activeGame = repo.games.find { it.gameId == activeGame?.gameId } ?: activeGame
        }
    }

    // Forge form state
    var title by remember { mutableStateOf("") }
    var desc by remember { mutableStateOf("") }
    var runtimeType by remember { mutableStateOf("SANDBOX_HTML") }
    var appUrl by remember { mutableStateOf("") }
    var htmlBundle by remember { mutableStateOf(ANDROID_STARTER_GAME_HTML) }
    var dpReward by remember { mutableStateOf("5") }
    var dailyCap by remember { mutableStateOf("5") }

    LazyColumn(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text("Celestial Game PaaS Arcade", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold, color = Color(0xFFF5C451))
                    Text("Play GOD-approved mini-games for real DP, or forge your own HTML5 app.", style = MaterialTheme.typography.bodySmall, color = Color(0xFF94A3B8))
                }
                Button(onClick = { showForge = !showForge }) {
                    Icon(Icons.Default.Add, contentDescription = null)
                    Spacer(Modifier.width(4.dp))
                    Text(if (showForge) "Arcade" else "Forge App")
                }
            }
        }

        if (showForge) {
            item {
                Card(modifier = Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text("Game PaaS Forge (Submits as PENDING_APPROVAL)", fontWeight = FontWeight.Bold, color = Color(0xFFF5C451))
                        OutlinedTextField(value = title, onValueChange = { title = it }, label = { Text("Game Title") }, modifier = Modifier.fillMaxWidth())
                        OutlinedTextField(value = desc, onValueChange = { desc = it }, label = { Text("Description") }, modifier = Modifier.fillMaxWidth())

                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            listOf("SANDBOX_HTML", "UPLOADED_HTML", "EXTERNAL_URL").forEach { rt ->
                                FilterChip(selected = runtimeType == rt, onClick = { runtimeType = rt }, label = { Text(rt.replace("_", " ")) })
                            }
                        }

                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedTextField(value = dpReward, onValueChange = { dpReward = it }, label = { Text("DP / Win") }, modifier = Modifier.weight(1f))
                            OutlinedTextField(value = dailyCap, onValueChange = { dailyCap = it }, label = { Text("Daily Cap") }, modifier = Modifier.weight(1f))
                        }

                        if (runtimeType == "SANDBOX_HTML") {
                            OutlinedTextField(
                                value = htmlBundle,
                                onValueChange = { htmlBundle = it },
                                label = { Text("HTML5 / JS Bundle") },
                                minLines = 5,
                                maxLines = 8,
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
                            if (appUrl.isNotBlank()) Text("Uploaded: $appUrl", style = MaterialTheme.typography.bodySmall, color = Color(0xFF34D399))
                        } else {
                            OutlinedTextField(value = appUrl, onValueChange = { appUrl = it }, label = { Text("Hosted HTTPS URL") }, modifier = Modifier.fillMaxWidth())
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
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text("Submit Game for GOD Approval")
                        }
                    }
                }
            }
        }

        activeGame?.let { gm ->
            item {
                Card(modifier = Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            Column(Modifier.weight(1f)) {
                                Text(gm.title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = Color(0xFFF5C451))
                                Text("${gm.status} • +${gm.dpRewardPerWin} DP/Win • Today: ${gm.myRewardedWinsToday}/${gm.dailyWinCap}", style = MaterialTheme.typography.labelSmall, color = Color(0xFF38BDF8))
                            }
                            if (gm.runtimeType == "EXTERNAL_URL" && gm.status == "APPROVED") {
                                Button(onClick = {
                                    scope.launch { onNotify(repo.recordGameWin(gm.gameId, 100)) }
                                }) {
                                    Text("Claim Win")
                                }
                            }
                        }

                        SandboxedGameWebView(
                            game = gm,
                            onWinScore = { score ->
                                if (gm.status != "APPROVED") {
                                    onNotify("Preview win! Needs GOD approval for DP rewards.")
                                } else {
                                    scope.launch { onNotify(repo.recordGameWin(gm.gameId, score)) }
                                }
                            },
                            modifier = Modifier.fillMaxWidth().height(340.dp)
                        )

                        Text(gm.description, style = MaterialTheme.typography.bodySmall, color = Color(0xFF94A3B8))

                        val leaders = repo.gameHighScores.filter { it.gameId == gm.gameId }.take(5)
                        if (leaders.isNotEmpty()) {
                            HorizontalDivider()
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Icon(Icons.Default.EmojiEvents, contentDescription = null, tint = Color(0xFFF5C451), modifier = Modifier.size(16.dp))
                                Spacer(Modifier.width(4.dp))
                                Text("Top Champions", fontWeight = FontWeight.Bold)
                            }
                            leaders.forEachIndexed { idx, h ->
                                Text("#${idx + 1} ${h.playerGodname} — ${h.topScore} pts (${h.wins} wins)", style = MaterialTheme.typography.bodySmall)
                            }
                        }
                    }
                }
            }
        }

        item {
            Text("All Celestial Apps (${repo.games.size})", fontWeight = FontWeight.Bold, color = Color(0xFFF5C451))
        }

        items(repo.games) { gm ->
            Card(modifier = Modifier.fillMaxWidth()) {
                Row(Modifier.padding(14.dp).fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text(gm.title, fontWeight = FontWeight.Bold)
                        Text("${gm.status} • By ${gm.creatorGodname} • +${gm.dpRewardPerWin} DP", style = MaterialTheme.typography.labelSmall, color = Color(0xFF38BDF8))
                        if (gm.description.isNotBlank()) Text(gm.description, style = MaterialTheme.typography.bodySmall, color = Color(0xFF94A3B8))
                    }
                    Spacer(Modifier.width(8.dp))
                    Button(onClick = { activeGame = gm }) {
                        Icon(Icons.Default.PlayArrow, contentDescription = null)
                        Text(if (gm.status == "APPROVED") "Play" else "Preview")
                    }
                }
            }
        }
    }
}
