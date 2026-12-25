package com.godstales.app.ui.screens

import android.Manifest
import android.content.pm.PackageManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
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
import androidx.core.content.ContextCompat
import com.godstales.app.ui.theme.TuxColors
import com.godstales.app.webrtc.ActiveCallSession
import com.godstales.app.webrtc.WhisperCallManager
import kotlinx.coroutines.delay
import org.webrtc.SurfaceViewRenderer

@Composable
fun WhisperCallScreen(
    session: ActiveCallSession,
    onClose: () -> Unit
) {
    val context = LocalContext.current
    val uiState = WhisperCallManager.callUiState.value
    val statusNote = WhisperCallManager.statusNote.value
    val micOn = WhisperCallManager.micOn.value
    val camOn = WhisperCallManager.camOn.value
    val peerCamOn = WhisperCallManager.peerCamOn.value
    val speakerOn = WhisperCallManager.speakerOn.value
    val quality = WhisperCallManager.qualityLabel.value

    var fullscreen by remember { mutableStateOf(false) }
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
        // Remote video surface (fullscreen background)
        if (uiState == "ACTIVE" && peerCamOn) {
            AndroidView(
                factory = { ctx ->
                    SurfaceViewRenderer(ctx).also { WhisperCallManager.attachRemoteRenderer(it) }
                },
                modifier = Modifier.fillMaxSize()
            )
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
                Text(session.peerGodname, color = Color.White, fontSize = 24.sp, fontWeight = FontWeight.Bold)
                Text(
                    text = if (uiState == "ACTIVE") formatCallSeconds(elapsedSec) else statusNote,
                    color = Color(0xFFCBD5E1),
                    fontSize = 14.sp
                )
            }
        }

        // Top Bar
        Row(
            modifier = Modifier
                .align(Alignment.TopCenter)
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 14.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column {
                Text(session.peerGodname, color = Color.White, fontWeight = FontWeight.Bold, fontSize = 16.sp)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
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
            IconButton(
                onClick = { fullscreen = !fullscreen },
                modifier = Modifier.size(38.dp).clip(CircleShape).background(Color.Black.copy(alpha = 0.5f))
            ) {
                Icon(
                    if (fullscreen) Icons.Default.FullscreenExit else Icons.Default.Fullscreen,
                    contentDescription = "Fullscreen",
                    tint = Color.White
                )
            }
        }

        // Local Camera PiP
        if (session.isVideo && camOn && permissionsGranted) {
            Box(
                modifier = Modifier
                    .align(Alignment.BottomEnd)
                    .padding(end = 16.dp, bottom = 116.dp)
                    .size(width = 108.dp, height = 148.dp)
                    .clip(RoundedCornerShape(14.dp))
                    .border(2.dp, TuxColors.AccentGold.copy(alpha = 0.7f), RoundedCornerShape(14.dp))
                    .background(Color(0xFF0F172A))
            ) {
                AndroidView(
                    factory = { ctx ->
                        SurfaceViewRenderer(ctx).also { WhisperCallManager.attachLocalRenderer(it) }
                    },
                    modifier = Modifier.fillMaxSize()
                )
            }
        }

        // Call Controls
        Row(
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .fillMaxWidth()
                .padding(horizontal = 20.dp, vertical = 28.dp),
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
                        Icon(Icons.Default.Cameraswitch, contentDescription = "Flip Camera", tint = Color.White)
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
                        onClose()
                    },
                    modifier = Modifier.size(58.dp).clip(CircleShape).background(Color(0xFFEF4444))
                ) {
                    Icon(Icons.Default.CallEnd, contentDescription = "End Call", tint = Color.White, modifier = Modifier.size(26.dp))
                }
            }
        }
    }
}

private fun formatCallSeconds(sec: Int): String {
    val m = sec / 60
    val s = sec % 60
    return "%02d:%02d".format(m, s)
}
