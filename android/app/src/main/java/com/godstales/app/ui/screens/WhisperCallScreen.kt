package com.godstales.app.ui.screens

import android.Manifest
import android.content.pm.PackageManager
import android.view.View
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.compose.ui.zIndex
import androidx.core.content.ContextCompat
import com.godstales.app.ui.theme.TuxColors
import com.godstales.app.webrtc.ActiveCallSession
import com.godstales.app.webrtc.WhisperCallManager
import kotlinx.coroutines.delay
import org.webrtc.RendererCommon
import org.webrtc.SurfaceViewRenderer

private enum class CallLayoutMode {
    PIP,
    SPLIT,
    FULL
}

@Composable
fun WhisperCallScreen(
    session: ActiveCallSession,
    onClose: () -> Unit
) {
    // Separate FIT / FILL toggles per feed (default FIT so faces/frames are never cropped)
    var remoteScaling by remember { mutableStateOf(RendererCommon.ScalingType.SCALE_ASPECT_FIT) }
    var localScaling by remember { mutableStateOf(RendererCommon.ScalingType.SCALE_ASPECT_FIT) }
    val remoteIsFit = remoteScaling == RendererCommon.ScalingType.SCALE_ASPECT_FIT
    val localIsFit = localScaling == RendererCommon.ScalingType.SCALE_ASPECT_FIT

    val context = LocalContext.current
    val uiState = WhisperCallManager.callUiState.value
    val statusNote = WhisperCallManager.statusNote.value
    val micOn = WhisperCallManager.micOn.value
    val camOn = WhisperCallManager.camOn.value
    val peerCamOn = WhisperCallManager.peerCamOn.value
    val speakerOn = WhisperCallManager.speakerOn.value
    val isFrontCamera = WhisperCallManager.isFrontCamera.value
    val quality = WhisperCallManager.qualityLabel.value

    var fullscreen by remember { mutableStateOf(false) }
    var isSwapped by remember { mutableStateOf(false) }
    var layoutMode by remember { mutableStateOf(CallLayoutMode.PIP) }
    var elapsedSec by remember { mutableIntStateOf(0) }
    var permissionsGranted by remember {
        mutableStateOf(
            ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED &&
                (!session.isVideo || ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED)
        )
    }

    val permissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { grants ->
        val audioOk = grants[Manifest.permission.RECORD_AUDIO] == true
        val camOk = !session.isVideo || grants[Manifest.permission.CAMERA] == true
        permissionsGranted = audioOk && camOk
        if (!audioOk) WhisperCallManager.endCurrentCall("FAILED")
    }

    LaunchedEffect(session.callId) {
        if (!permissionsGranted) {
            val perms = if (session.isVideo) {
                arrayOf(Manifest.permission.CAMERA, Manifest.permission.RECORD_AUDIO)
            } else {
                arrayOf(Manifest.permission.RECORD_AUDIO)
            }
            permissionLauncher.launch(perms)
        }
    }

    LaunchedEffect(uiState) {
        if (uiState == "ACTIVE") {
            while (true) {
                delay(1000)
                elapsedSec += 1
            }
        }
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(Color(0xFF050710))
            .then(if (fullscreen) Modifier else Modifier.safeDrawingPadding())
    ) {
        val videoCallActive = session.isVideo && uiState in listOf("ACTIVE", "OUTGOING", "CONNECTING") && permissionsGranted

        if (videoCallActive) {
            when (layoutMode) {
                CallLayoutMode.SPLIT -> {
                    Column(
                        modifier = Modifier
                            .fillMaxSize()
                            .padding(top = 72.dp, bottom = 104.dp, start = 10.dp, end = 10.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Box(
                            modifier = Modifier
                                .weight(1f)
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(14.dp))
                                .border(1.dp, Color.White.copy(alpha = 0.14f), RoundedCornerShape(14.dp))
                                .background(Color(0xFF0F172A))
                        ) {
                            RemoteParticipantSurface(
                                session = session,
                                peerCamOn = peerCamOn,
                                videoScaling = remoteScaling,
                                isOverlay = false,
                                compact = false
                            )
                        }
                        Box(
                            modifier = Modifier
                                .weight(1f)
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(14.dp))
                                .border(1.dp, Color.White.copy(alpha = 0.14f), RoundedCornerShape(14.dp))
                                .background(Color(0xFF111827))
                        ) {
                            LocalParticipantSurface(
                                camOn = camOn,
                                isFrontCamera = isFrontCamera,
                                videoScaling = localScaling,
                                isOverlay = false,
                                compact = false
                            )
                        }
                    }
                }

                CallLayoutMode.FULL -> {
                    Box(modifier = Modifier.fillMaxSize().zIndex(0f)) {
                        if (!isSwapped) {
                            RemoteParticipantSurface(
                                session = session,
                                peerCamOn = peerCamOn,
                                videoScaling = remoteScaling,
                                isOverlay = false,
                                compact = false
                            )
                        } else {
                            LocalParticipantSurface(
                                camOn = camOn,
                                isFrontCamera = isFrontCamera,
                                videoScaling = localScaling,
                                isOverlay = false,
                                compact = false
                            )
                        }
                    }
                }

                CallLayoutMode.PIP -> {
                    val remoteIsMain = !isSwapped

                    // Main video surface (always rendered underneath at zIndex 0)
                    key("main-$remoteIsMain") {
                        Box(modifier = Modifier.fillMaxSize().zIndex(0f)) {
                            if (remoteIsMain) {
                                RemoteParticipantSurface(
                                    session = session,
                                    peerCamOn = peerCamOn,
                                    videoScaling = remoteScaling,
                                    isOverlay = false,
                                    compact = false
                                )
                            } else {
                                LocalParticipantSurface(
                                    camOn = camOn,
                                    isFrontCamera = isFrontCamera,
                                    videoScaling = localScaling,
                                    isOverlay = false,
                                    compact = false
                                )
                            }
                        }
                    }

                    // Floating PiP video surface (keyed separately with media overlay so it stays on top cleanly)
                    key("pip-$remoteIsMain") {
                        Box(
                            modifier = Modifier
                                .align(Alignment.BottomEnd)
                                .padding(end = 16.dp, bottom = 112.dp)
                                .size(116.dp, 158.dp)
                                .clip(RoundedCornerShape(14.dp))
                                .border(2.dp, TuxColors.AccentGold, RoundedCornerShape(14.dp))
                                .background(Color(0xFF0F172A))
                                .zIndex(3f)
                                .clickable { isSwapped = !isSwapped }
                        ) {
                            if (remoteIsMain) {
                                LocalParticipantSurface(
                                    camOn = camOn,
                                    isFrontCamera = isFrontCamera,
                                    videoScaling = localScaling,
                                    isOverlay = true,
                                    compact = true
                                )
                            } else {
                                RemoteParticipantSurface(
                                    session = session,
                                    peerCamOn = peerCamOn,
                                    videoScaling = remoteScaling,
                                    isOverlay = true,
                                    compact = true
                                )
                            }
                            Surface(
                                color = Color.Black.copy(alpha = 0.68f),
                                shape = RoundedCornerShape(999.dp),
                                modifier = Modifier
                                    .align(Alignment.TopStart)
                                    .padding(6.dp)
                            ) {
                                Text(
                                    text = if (remoteIsMain) "You • Swap" else "Swap",
                                    color = TuxColors.AccentGold,
                                    fontSize = 9.sp,
                                    fontWeight = FontWeight.Bold,
                                    modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp)
                                )
                            }
                        }
                    }
                }
            }
        } else {
            Column(
                modifier = Modifier.align(Alignment.Center).padding(24.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                CosmicAvatar(
                    name = session.peerGodname,
                    avatarUrl = session.peerAvatarUrl,
                    size = 112.dp,
                    showStoryRing = uiState == "INCOMING" || uiState == "OUTGOING"
                )
                Text(
                    session.peerGodname,
                    color = Color.White,
                    fontSize = 24.sp,
                    fontWeight = FontWeight.Bold
                )
                Text(
                    if (uiState == "ACTIVE") formatCallSeconds(elapsedSec) else statusNote,
                    color = Color(0xFFCBD5E1),
                    fontSize = 14.sp
                )
            }
        }

        // TOP BAR
        Row(
            modifier = Modifier
                .align(Alignment.TopCenter)
                .fillMaxWidth()
                .background(Color.Black.copy(alpha = 0.35f))
                .padding(horizontal = 14.dp, vertical = 10.dp)
                .zIndex(5f),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    session.peerGodname,
                    color = Color.White,
                    fontWeight = FontWeight.Bold,
                    fontSize = 16.sp,
                    maxLines = 1
                )
                Row(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        if (uiState == "ACTIVE") formatCallSeconds(elapsedSec) else statusNote,
                        color = TuxColors.TextSecondary,
                        fontSize = 12.sp
                    )
                    if (uiState == "ACTIVE") {
                        Text(
                            quality,
                            color = if (quality == "GOOD") Color(0xFF22C55E) else Color(0xFFF59E0B),
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold
                        )
                    }
                }
            }

            Row(
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                if (session.isVideo && uiState == "ACTIVE") {
                    // Layout switcher pill (PiP | Split | Full)
                    Surface(
                        color = Color.Black.copy(alpha = 0.58f),
                        shape = RoundedCornerShape(999.dp)
                    ) {
                        Row(modifier = Modifier.padding(2.dp)) {
                            listOf(
                                CallLayoutMode.PIP to "PiP",
                                CallLayoutMode.SPLIT to "Split",
                                CallLayoutMode.FULL to "Full"
                            ).forEach { (mode, label) ->
                                val selected = layoutMode == mode
                                Box(
                                    modifier = Modifier
                                        .clip(RoundedCornerShape(999.dp))
                                        .background(if (selected) TuxColors.AccentGold else Color.Transparent)
                                        .clickable { layoutMode = mode }
                                        .padding(horizontal = 8.dp, vertical = 5.dp)
                                ) {
                                    Text(
                                        text = label,
                                        color = if (selected) Color.Black else Color.White,
                                        fontSize = 10.sp,
                                        fontWeight = FontWeight.Bold
                                    )
                                }
                            }
                        }
                    }

                    if (layoutMode != CallLayoutMode.SPLIT) {
                        IconButton(
                            onClick = { isSwapped = !isSwapped },
                            modifier = Modifier
                                .size(34.dp)
                                .clip(CircleShape)
                                .background(Color.Black.copy(alpha = 0.55f))
                        ) {
                            Icon(
                                Icons.Default.SwapVert,
                                contentDescription = "Swap videos",
                                tint = Color.White,
                                modifier = Modifier.size(18.dp)
                            )
                        }
                    }

                    // Per-feed FIT / FILL toggles (Remote & Mine)
                    Box(
                        modifier = Modifier
                            .height(32.dp)
                            .clip(RoundedCornerShape(10.dp))
                            .background(Color.Black.copy(alpha = 0.55f))
                            .clickable {
                                remoteScaling = if (remoteIsFit) RendererCommon.ScalingType.SCALE_ASPECT_FILL else RendererCommon.ScalingType.SCALE_ASPECT_FIT
                            }
                            .padding(horizontal = 7.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(if (remoteIsFit) "R:FIT" else "R:FILL", color = Color.White, fontSize = 9.sp, fontWeight = FontWeight.Bold)
                    }
                    Box(
                        modifier = Modifier
                            .height(32.dp)
                            .clip(RoundedCornerShape(10.dp))
                            .background(Color.Black.copy(alpha = 0.55f))
                            .clickable {
                                localScaling = if (localIsFit) RendererCommon.ScalingType.SCALE_ASPECT_FILL else RendererCommon.ScalingType.SCALE_ASPECT_FIT
                            }
                            .padding(horizontal = 7.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(if (localIsFit) "M:FIT" else "M:FILL", color = TuxColors.AccentGold, fontSize = 9.sp, fontWeight = FontWeight.Bold)
                    }
                }

                IconButton(
                    onClick = { fullscreen = !fullscreen },
                    modifier = Modifier
                        .size(34.dp)
                        .clip(CircleShape)
                        .background(Color.Black.copy(alpha = 0.55f))
                ) {
                    Icon(
                        if (fullscreen) Icons.Default.FullscreenExit else Icons.Default.Fullscreen,
                        contentDescription = "Fullscreen",
                        tint = Color.White,
                        modifier = Modifier.size(18.dp)
                    )
                }
            }
        }

        // Call Controls
        Row(
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .fillMaxWidth()
                .background(Color.Black.copy(alpha = 0.35f))
                .padding(horizontal = 20.dp, vertical = 22.dp)
                .zIndex(5f),
            horizontalArrangement = Arrangement.SpaceEvenly,
            verticalAlignment = Alignment.CenterVertically
        ) {
            if (uiState == "INCOMING") {
                IconButton(
                    onClick = { WhisperCallManager.declineIncomingCall() },
                    modifier = Modifier.size(62.dp).clip(CircleShape).background(Color(0xFFEF4444))
                ) {
                    Icon(Icons.Default.CallEnd, contentDescription = "Decline", tint = Color.White, modifier = Modifier.size(28.dp))
                }
                IconButton(
                    onClick = {
                        if (permissionsGranted) WhisperCallManager.acceptIncomingCall()
                    },
                    modifier = Modifier.size(62.dp).clip(CircleShape).background(Color(0xFF22C55E))
                ) {
                    Icon(Icons.Default.Call, contentDescription = "Accept", tint = Color.White, modifier = Modifier.size(28.dp))
                }
            } else {
                IconButton(
                    onClick = { WhisperCallManager.toggleMic() },
                    modifier = Modifier.size(48.dp).clip(CircleShape).background(if (micOn) Color.White.copy(alpha = 0.16f) else Color(0xFFEF4444))
                ) {
                    Icon(if (micOn) Icons.Default.Mic else Icons.Default.MicOff, contentDescription = "Mic", tint = Color.White)
                }
                if (session.isVideo) {
                    IconButton(
                        onClick = { WhisperCallManager.toggleCamera() },
                        modifier = Modifier.size(48.dp).clip(CircleShape).background(if (camOn) Color.White.copy(alpha = 0.16f) else Color(0xFFEF4444))
                    ) {
                        Icon(if (camOn) Icons.Default.Videocam else Icons.Default.VideocamOff, contentDescription = "Camera", tint = Color.White)
                    }
                    IconButton(
                        onClick = { WhisperCallManager.switchCamera() },
                        modifier = Modifier.size(48.dp).clip(CircleShape).background(Color.White.copy(alpha = 0.16f))
                    ) {
                        Icon(Icons.Default.Cameraswitch, contentDescription = "Switch Camera", tint = Color.White)
                    }
                }
                IconButton(
                    onClick = { WhisperCallManager.toggleSpeaker() },
                    modifier = Modifier.size(48.dp).clip(CircleShape).background(if (speakerOn) TuxColors.AccentGold else Color.White.copy(alpha = 0.16f))
                ) {
                    Icon(
                        if (speakerOn) Icons.Default.VolumeUp else Icons.Default.Hearing,
                        contentDescription = "Audio Output",
                        tint = if (speakerOn) Color.Black else Color.White
                    )
                }
                IconButton(
                    onClick = {
                        WhisperCallManager.endCurrentCall("ENDED")
                    },
                    modifier = Modifier.size(58.dp).clip(CircleShape).background(Color(0xFFEF4444))
                ) {
                    Icon(Icons.Default.CallEnd, contentDescription = "End Call", tint = Color.White, modifier = Modifier.size(26.dp))
                }
            }
        }
    }
}

@Composable
private fun RemoteParticipantSurface(
    session: ActiveCallSession,
    peerCamOn: Boolean,
    videoScaling: RendererCommon.ScalingType,
    isOverlay: Boolean,
    compact: Boolean
) {
    val context = LocalContext.current
    val renderer = remember(isOverlay) { SurfaceViewRenderer(context) }

    DisposableEffect(renderer) {
        WhisperCallManager.attachRemoteRenderer(renderer)
        onDispose {
            WhisperCallManager.detachRemoteRenderer(renderer)
            runCatching { renderer.release() }
        }
    }

    Box(modifier = Modifier.fillMaxSize()) {
        AndroidView(
            factory = {
                renderer.apply {
                    setZOrderOnTop(false)
                    setZOrderMediaOverlay(isOverlay)
                    setEnableHardwareScaler(true)
                    setScalingType(videoScaling)
                }
            },
            update = { r ->
                r.setScalingType(videoScaling)
                r.visibility = if (peerCamOn) View.VISIBLE else View.INVISIBLE
            },
            modifier = Modifier.fillMaxSize()
        )
        if (!peerCamOn) {
            Column(
                Modifier.fillMaxSize().background(Color(0xFF101827)),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.Center
            ) {
                CosmicAvatar(
                    name = session.peerGodname,
                    avatarUrl = session.peerAvatarUrl,
                    size = if (compact) 48.dp else 80.dp
                )
                Spacer(Modifier.height(6.dp))
                Text(
                    if (compact) "Cam Off" else "${session.peerGodname} • Camera Off",
                    color = Color(0xFFCBD5E1),
                    fontSize = if (compact) 10.sp else 13.sp
                )
            }
        }
    }
}

@Composable
private fun LocalParticipantSurface(
    camOn: Boolean,
    isFrontCamera: Boolean,
    videoScaling: RendererCommon.ScalingType,
    isOverlay: Boolean,
    compact: Boolean
) {
    val context = LocalContext.current
    val renderer = remember(isOverlay) { SurfaceViewRenderer(context) }

    DisposableEffect(renderer) {
        WhisperCallManager.attachLocalRenderer(renderer)
        onDispose {
            WhisperCallManager.detachLocalRenderer(renderer)
            runCatching { renderer.release() }
        }
    }

    Box(modifier = Modifier.fillMaxSize()) {
        AndroidView(
            factory = {
                renderer.apply {
                    setZOrderOnTop(false)
                    setZOrderMediaOverlay(isOverlay)
                    setEnableHardwareScaler(true)
                    setScalingType(videoScaling)
                    setMirror(isFrontCamera)
                }
            },
            update = { r ->
                r.setScalingType(videoScaling)
                r.setMirror(isFrontCamera)
                r.visibility = if (camOn) View.VISIBLE else View.INVISIBLE
            },
            modifier = Modifier.fillMaxSize()
        )
        if (!camOn) {
            Column(
                Modifier.fillMaxSize().background(Color(0xFF101827)),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.Center
            ) {
                Icon(
                    Icons.Default.VideocamOff,
                    contentDescription = "Camera off",
                    tint = Color.White,
                    modifier = Modifier.size(if (compact) 26.dp else 36.dp)
                )
                Spacer(Modifier.height(4.dp))
                Text(
                    "You • Cam Off",
                    color = Color(0xFFCBD5E1),
                    fontSize = if (compact) 10.sp else 12.sp
                )
            }
        }
    }
}

private fun formatCallSeconds(sec: Int): String {
    val m = sec / 60
    val s = sec % 60
    return "%02d:%02d".format(m, s)
}
