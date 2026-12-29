package com.godstales.app.webrtc

import android.content.Context
import android.media.AudioManager
import android.os.Handler
import android.os.Looper
import android.widget.Toast
import androidx.compose.runtime.mutableStateOf
import com.godstales.app.network.ApiClient
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import org.json.JSONArray
import org.json.JSONObject
import org.webrtc.*
import java.net.URLEncoder
import java.util.concurrent.TimeUnit

data class ActiveCallSession(
    val callId: String,
    val callerGodId: String,
    val callerGodname: String,
    val callerAvatarUrl: String,
    val recipientGodId: String,
    val recipientGodname: String,
    val recipientAvatarUrl: String,
    val callType: String, // VIDEO | AUDIO
    val isOutgoing: Boolean,
    val initialStatus: String = if (isOutgoing) "OUTGOING" else "INCOMING"
) {
    val peerGodId: String get() = if (isOutgoing) recipientGodId else callerGodId
    val peerGodname: String get() = if (isOutgoing) recipientGodname else callerGodname
    val peerAvatarUrl: String get() = if (isOutgoing) recipientAvatarUrl else callerAvatarUrl
    val isVideo: Boolean get() = !callType.equals("AUDIO", ignoreCase = true)
}

/**
 * Native Android WebRTC 1-to-1 Whisper video/audio call manager & authenticated /ws/calls client.
 */
object WhisperCallManager {
    private val mainHandler = Handler(Looper.getMainLooper())
    private val ioScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    private val wsClient = OkHttpClient.Builder()
        .readTimeout(0, TimeUnit.MILLISECONDS)
        .pingInterval(25, TimeUnit.SECONDS)
        .build()

    private var ws: WebSocket? = null
    private var connectedToken: String? = null
    private var shouldReconnect = false
    private var appContext: Context? = null
    private val signalLock = Any()
    private val pendingSignals = mutableListOf<String>()
    @Volatile private var signalingReady = false

    val onlineGodIds = mutableStateOf<Set<String>>(emptySet())
    val activeCall = mutableStateOf<ActiveCallSession?>(null)
    val callUiState = mutableStateOf("IDLE") // IDLE | OUTGOING | INCOMING | CONNECTING | ACTIVE | RECONNECTING | ENDED | MISSED | DECLINED | BUSY | FAILED
    val statusNote = mutableStateOf("")
    val micOn = mutableStateOf(true)
    val camOn = mutableStateOf(true)
    val peerCamOn = mutableStateOf(true)
    val speakerOn = mutableStateOf(true)
    val isFrontCamera = mutableStateOf(true)
    val qualityLabel = mutableStateOf("GOOD")
    val onWhisperEvent = mutableStateOf<Long>(0L)
    val onCallHistoryEvent = mutableStateOf<Long>(0L)
    val onNotificationEvent = mutableStateOf<Long>(0L)
    val onLiveStatusEvent = mutableStateOf<Long>(0L)
    @Volatile var isAppInForeground: Boolean = true

    // Native WebRTC handles
    var eglBase: EglBase? = null
        private set
    private var pcFactory: PeerConnectionFactory? = null
    private var peerConnection: PeerConnection? = null
    private var localAudioTrack: AudioTrack? = null
    private var localVideoTrack: VideoTrack? = null
    private var videoCapturer: CameraVideoCapturer? = null
    private var surfaceTextureHelper: SurfaceTextureHelper? = null
    private var localSink: VideoSink? = null
    private var remoteSink: VideoSink? = null
    private var remoteVideoTrack: VideoTrack? = null
    private val pendingIce = mutableListOf<IceCandidate>()
    private var offerCreated = false
    private var callEnded = false
    private var audioManager: AudioManager? = null

    fun init(context: Context) {
        appContext = context.applicationContext
        audioManager = appContext?.getSystemService(Context.AUDIO_SERVICE) as? AudioManager
    }

    fun connectSignaling() {
        val token = ApiClient.authToken ?: return
        shouldReconnect = true
        if (ws != null && connectedToken == token) return
        disconnectSignaling(keepReconnect = true)
        connectedToken = token

        val origin = ApiClient.API_ORIGIN.trimEnd('/')
        val wsBase = when {
            origin.startsWith("https://") -> "wss://" + origin.removePrefix("https://")
            origin.startsWith("http://") -> "ws://" + origin.removePrefix("http://")
            else -> "ws://$origin"
        }
        val encoded = URLEncoder.encode(token, "UTF-8")
        val req = Request.Builder().url("$wsBase/ws/calls?token=$encoded").build()

        ws = wsClient.newWebSocket(req, object : WebSocketListener() {
            override fun onOpen(webSocket: WebSocket, response: Response) {
                synchronized(signalLock) {
                    signalingReady = true
                    while (pendingSignals.isNotEmpty()) {
                        if (!webSocket.send(pendingSignals.first())) {
                            signalingReady = false
                            break
                        }
                        pendingSignals.removeAt(0)
                    }
                }
            }

            override fun onMessage(webSocket: WebSocket, text: String) {
                runCatching { JSONObject(text) }.onSuccess { handleSignal(it) }
            }

            override fun onClosed(webSocket: WebSocket, code: Int, reason: String) {
                synchronized(signalLock) { signalingReady = false }
                ws = null
                connectedToken = null
                if (shouldReconnect) {
                    mainHandler.postDelayed({ connectSignaling() }, 3500)
                }
            }

            override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) {
                synchronized(signalLock) { signalingReady = false }
                ws = null
                connectedToken = null
                if (shouldReconnect) {
                    mainHandler.postDelayed({ connectSignaling() }, 4000)
                }
            }
        })
    }

    fun disconnectSignaling(keepReconnect: Boolean = false) {
        if (!keepReconnect) shouldReconnect = false
        runCatching { ws?.close(1000, "disconnect") }
        ws = null
        connectedToken = null
        synchronized(signalLock) {
            signalingReady = false
            if (!keepReconnect) pendingSignals.clear()
        }
        if (!keepReconnect) onlineGodIds.value = emptySet()
    }

    private fun sendSignal(obj: JSONObject) {
        val message = obj.toString()
        synchronized(signalLock) {
            val socket = ws
            if (!signalingReady || socket == null || !runCatching { socket.send(message) }.getOrDefault(false)) {
                pendingSignals.add(message)
            }
        }
    }

    fun answerCallFromNotification(callId: String, currentGodId: String) {
        if (callId.isBlank()) return
        val currentCall = activeCall.value
        if (currentCall?.callId == callId) {
            if (!currentCall.isOutgoing) acceptIncomingCall()
            return
        }
        if (currentCall != null) return

        ioScope.launch {
            runCatching {
                val call = ApiClient.getCallDetails(callId)
                val isIncoming = call.optString("recipient_god_id") == currentGodId
                if (!isIncoming || call.optString("status").uppercase() != "RINGING") {
                    error("This call is no longer available.")
                }
                ActiveCallSession(
                    callId = callId,
                    callerGodId = call.optString("caller_god_id"),
                    callerGodname = call.optString("caller_godname", "Caller"),
                    callerAvatarUrl = call.optString("caller_avatar_url"),
                    recipientGodId = call.optString("recipient_god_id"),
                    recipientGodname = call.optString("recipient_godname", "Me"),
                    recipientAvatarUrl = call.optString("recipient_avatar_url"),
                    callType = call.optString("call_type", "VIDEO"),
                    isOutgoing = false
                )
            }
            .onSuccess { session ->
                mainHandler.post {
                    when {
                        activeCall.value == null -> {
                            activeCall.value = session
                            callUiState.value = "INCOMING"
                            statusNote.value = "Incoming ${if (session.isVideo) "Video" else "Voice"} Call"
                            acceptIncomingCall()
                        }
                        activeCall.value?.callId == session.callId && activeCall.value?.isOutgoing == false ->
                            acceptIncomingCall()
                    }
                }
            }
            .onFailure { error ->
                mainHandler.post {
                    appContext?.let { context ->
                        Toast.makeText(
                            context,
                            error.message ?: "This call is no longer available.",
                            Toast.LENGTH_LONG
                        ).show()
                    }
                }
            }
        }
    }

    private fun handleSignal(json: JSONObject) {
        val type = json.optString("type")
        mainHandler.post {
            when (type) {
                "CALL_WS_READY" -> {
                    val arr = json.optJSONArray("onlineGodIds") ?: JSONArray()
                    onlineGodIds.value = buildSet {
                        for (i in 0 until arr.length()) add(arr.optString(i))
                    }
                }
                "PRESENCE_UPDATE" -> {
                    val gid = json.optString("godId")
                    if (gid.isNotBlank()) {
                        val next = onlineGodIds.value.toMutableSet()
                        if (json.optBoolean("is_online")) next.add(gid) else next.remove(gid)
                        onlineGodIds.value = next
                    }
                }
                "WHISPER_MESSAGE", "WHISPER_EDIT", "WHISPER_DELETE", "WHISPER_REACT", "WHISPER_READ" -> {
                    onWhisperEvent.value = System.currentTimeMillis()
                    if (!isAppInForeground && type == "WHISPER_MESSAGE") {
                        val m = json.optJSONObject("message_item")
                        val sender = m?.optString("sender_godname", "Someone") ?: "Someone"
                        val senderId = m?.optString("sender_god_id", "") ?: ""
                        val body = m?.optString("body", "Sent you a Whisper") ?: "Sent you a Whisper"
                        val pmId = m?.optString("pm_id", System.currentTimeMillis().toString()) ?: System.currentTimeMillis().toString()
                        appContext?.let { ctx ->
                            com.godstales.app.notifications.NotificationHelper.showGeneralNotification(
                                context = ctx,
                                notificationId = "whisper:$pmId".hashCode(),
                                channelId = com.godstales.app.notifications.NotificationHelper.CHANNEL_MESSAGES,
                                title = "New Whisper from $sender",
                                body = body,
                                groupKey = "whisper_messages",
                                targetTab = "WHISPERS",
                                targetId = senderId
                            )
                        }
                    }
                }
                "CALL_HISTORY_UPDATED" -> {
                    onCallHistoryEvent.value = System.currentTimeMillis()
                }
                "LIVE_STATUS_CHANGE" -> {
                    onLiveStatusEvent.value = System.currentTimeMillis()
                }
                "NOTIFICATION_CREATED" -> {
                    onNotificationEvent.value = System.currentTimeMillis()
                    if (!isAppInForeground) {
                        val n = json.optJSONObject("notification")
                        val cat = n?.optString("category", "WORLD_UPDATE") ?: "WORLD_UPDATE"
                        if (cat != "INCOMING_CALL" && cat != "PRIVATE_MESSAGE") {
                            val nid = n?.optString("notification_id", System.currentTimeMillis().toString()) ?: System.currentTimeMillis().toString()
                            val channel = when (cat) {
                                "MISSED_CALL" -> com.godstales.app.notifications.NotificationHelper.CHANNEL_MESSAGES
                                "LIVE_BROADCAST", "LIVE_INVITATION" -> com.godstales.app.notifications.NotificationHelper.CHANNEL_LIVE
                                else -> com.godstales.app.notifications.NotificationHelper.CHANNEL_SOCIAL
                            }
                            appContext?.let { ctx ->
                                com.godstales.app.notifications.NotificationHelper.showGeneralNotification(
                                    context = ctx,
                                    notificationId = nid.hashCode(),
                                    channelId = channel,
                                    title = n?.optString("title", "GOD'S TALES") ?: "GOD'S TALES",
                                    body = n?.optString("body", "") ?: "",
                                    groupKey = "gt_$cat",
                                    targetTab = n?.optString("target_tab", "HEAVENLY") ?: "HEAVENLY",
                                    targetId = n?.optString("target_id", "") ?: ""
                                )
                            }
                        }
                    }
                }
                "CALL_INVITE" -> {
                    val c = json.optJSONObject("call") ?: return@post
                    val callId = c.optString("call_id")
                    if (activeCall.value != null) {
                        sendSignal(JSONObject().put("type", "CALL_BUSY").put("callId", callId))
                        ioScope.launch {
                            runCatching { ApiClient.updateCallStatus(callId, "BUSY", "BUSY") }
                        }
                        return@post
                    }
                    val sess = ActiveCallSession(
                        callId = callId,
                        callerGodId = c.optString("caller_god_id"),
                        callerGodname = c.optString("caller_godname", "Caller"),
                        callerAvatarUrl = c.optString("caller_avatar_url"),
                        recipientGodId = c.optString("recipient_god_id"),
                        recipientGodname = c.optString("recipient_godname", "Me"),
                        recipientAvatarUrl = c.optString("recipient_avatar_url"),
                        callType = c.optString("call_type", "VIDEO"),
                        isOutgoing = false
                    )
                    callEnded = false
                    offerCreated = false
                    camOn.value = sess.isVideo
                    peerCamOn.value = sess.isVideo
                    micOn.value = true
                    speakerOn.value = sess.isVideo
                    callUiState.value = "INCOMING"
                    statusNote.value = "Incoming ${if (sess.isVideo) "Video" else "Voice"} Call"
                    activeCall.value = sess
                    if (!isAppInForeground) {
                        appContext?.let { ctx ->
                            com.godstales.app.notifications.NotificationHelper.showIncomingCallNotification(
                                context = ctx,
                                callId = callId,
                                callerName = sess.callerGodname,
                                callerId = sess.callerGodId,
                                isVideo = sess.isVideo
                            )
                        }
                    }
                }
                "CALL_ACCEPT" -> {
                    val sess = activeCall.value ?: return@post
                    if (json.optString("callId") != sess.callId || !sess.isOutgoing || offerCreated) return@post
                    offerCreated = true
                    callUiState.value = "CONNECTING"
                    statusNote.value = "Connecting…"
                    ioScope.launch { createAndSendOffer(sess) }
                }
                "CALL_OFFER" -> {
                    val sess = activeCall.value ?: return@post
                    if (json.optString("callId") != sess.callId) return@post
                    val sdpObj = json.optJSONObject("sdp") ?: return@post
                    callUiState.value = "CONNECTING"
                    statusNote.value = "Establishing link…"
                    ioScope.launch { handleRemoteOffer(sess, sdpObj) }
                }
                "CALL_ANSWER" -> {
                    val sess = activeCall.value ?: return@post
                    if (json.optString("callId") != sess.callId) return@post
                    val sdpObj = json.optJSONObject("sdp") ?: return@post
                    val desc = SessionDescription(SessionDescription.Type.ANSWER, sdpObj.optString("sdp"))
                    peerConnection?.setRemoteDescription(object : NoopSdpObserver() {
                        override fun onSetSuccess() {
                            flushIce()
                        }
                    }, desc)
                }
                "CALL_ICE" -> {
                    val sess = activeCall.value ?: return@post
                    if (json.optString("callId") != sess.callId) return@post
                    val cand = json.optJSONObject("candidate") ?: return@post
                    val ice = IceCandidate(
                        cand.optString("sdpMid"),
                        cand.optInt("sdpMLineIndex", 0),
                        cand.optString("candidate")
                    )
                    val pc = peerConnection
                    if (pc != null && pc.remoteDescription != null) {
                        pc.addIceCandidate(ice)
                    } else {
                        pendingIce.add(ice)
                    }
                }
                "CALL_MEDIA_STATE" -> {
                    if (json.has("camOn")) peerCamOn.value = json.optBoolean("camOn", true)
                }
                "CALL_DECLINE" -> finishLocalOnly("DECLINED", "Call declined.")
                "CALL_MISSED" -> finishLocalOnly("MISSED", "No answer — call missed.")
                "CALL_BUSY" -> finishLocalOnly("BUSY", "User is busy on another call.")
                "CALL_END" -> finishLocalOnly("ENDED", "Call ended.")
            }
        }
    }

    fun startOutgoingCall(session: ActiveCallSession) {
        callEnded = false
        offerCreated = false
        micOn.value = true
        camOn.value = session.isVideo
        peerCamOn.value = session.isVideo
        speakerOn.value = session.isVideo
        callUiState.value = if (session.initialStatus == "BUSY") "BUSY" else "OUTGOING"
        statusNote.value = if (session.initialStatus == "BUSY") "${session.peerGodname} is busy." else "Ringing…"
        activeCall.value = session
        if (session.initialStatus == "BUSY") {
            mainHandler.postDelayed({ clearCall() }, 2200)
        } else {
            ioScope.launch { ensureLocalMedia(session.isVideo) }
        }
    }

    fun acceptIncomingCall() {
        val sess = activeCall.value ?: return
        appContext?.let { com.godstales.app.notifications.NotificationHelper.cancelCallNotification(it, sess.callId) }
        callUiState.value = "CONNECTING"
        statusNote.value = "Connecting…"
        ioScope.launch {
            ensurePeerConnection(sess)
            runCatching { ApiClient.updateCallStatus(sess.callId, "CONNECTING", "ACCEPTED") }
            sendSignal(JSONObject().put("type", "CALL_ACCEPT").put("callId", sess.callId))
        }
    }

    fun declineIncomingCall() {
        val sess = activeCall.value ?: return
        appContext?.let { com.godstales.app.notifications.NotificationHelper.cancelCallNotification(it, sess.callId) }
        sendSignal(JSONObject().put("type", "CALL_DECLINE").put("callId", sess.callId))
        ioScope.launch { runCatching { ApiClient.updateCallStatus(sess.callId, "DECLINED", "DECLINED") } }
        finishLocalOnly("DECLINED", "Call declined.")
    }

    fun endCurrentCall(reason: String = "ENDED") {
        val sess = activeCall.value ?: return
        appContext?.let { com.godstales.app.notifications.NotificationHelper.cancelCallNotification(it, sess.callId) }
        sendSignal(JSONObject().put("type", "CALL_END").put("callId", sess.callId))
        ioScope.launch { runCatching { ApiClient.updateCallStatus(sess.callId, reason, reason) } }
        finishLocalOnly(reason, "Call ended.")
    }

    fun toggleMic() {
        val next = !micOn.value
        micOn.value = next
        localAudioTrack?.setEnabled(next)
        activeCall.value?.let {
            sendSignal(JSONObject().put("type", "CALL_MEDIA_STATE").put("callId", it.callId).put("micOn", next).put("camOn", camOn.value))
        }
    }

    fun toggleCamera() {
        val next = !camOn.value
        camOn.value = next
        localVideoTrack?.setEnabled(next)
        activeCall.value?.let {
            sendSignal(JSONObject().put("type", "CALL_MEDIA_STATE").put("callId", it.callId).put("micOn", micOn.value).put("camOn", next))
        }
    }

    fun switchCamera() {
        val cap = videoCapturer ?: return
        cap.switchCamera(object : CameraVideoCapturer.CameraSwitchHandler {
            override fun onCameraSwitchDone(isFront: Boolean) {
                mainHandler.post { isFrontCamera.value = isFront }
            }
            override fun onCameraSwitchError(err: String?) {}
        })
    }

    fun toggleSpeaker() {
        val next = !speakerOn.value
        speakerOn.value = next
        audioManager?.let {
            it.mode = AudioManager.MODE_IN_COMMUNICATION
            @Suppress("DEPRECATION")
            it.isSpeakerphoneOn = next
        }
    }

    fun attachLocalRenderer(renderer: SurfaceViewRenderer) {
        ensureFactory()
        runCatching { renderer.init(eglBase?.eglBaseContext, null) }
        renderer.setMirror(isFrontCamera.value)
        renderer.setEnableHardwareScaler(true)
        localSink?.let { prev -> if (prev !== renderer) localVideoTrack?.removeSink(prev) }
        localSink = renderer
        localVideoTrack?.addSink(renderer)
    }

    fun detachLocalRenderer(renderer: SurfaceViewRenderer) {
        runCatching { localVideoTrack?.removeSink(renderer) }
        if (localSink === renderer) localSink = null
    }

    fun attachRemoteRenderer(renderer: SurfaceViewRenderer) {
        ensureFactory()
        runCatching { renderer.init(eglBase?.eglBaseContext, null) }
        renderer.setMirror(false)
        renderer.setEnableHardwareScaler(true)
        remoteSink?.let { prev -> if (prev !== renderer) remoteVideoTrack?.removeSink(prev) }
        remoteSink = renderer
        remoteVideoTrack?.addSink(renderer)
    }

    fun detachRemoteRenderer(renderer: SurfaceViewRenderer) {
        runCatching { remoteVideoTrack?.removeSink(renderer) }
        if (remoteSink === renderer) remoteSink = null
    }

    private fun ensureFactory() {
        val ctx = appContext ?: return
        if (eglBase == null) eglBase = EglBase.create()
        if (pcFactory == null) {
            PeerConnectionFactory.initialize(
                PeerConnectionFactory.InitializationOptions.builder(ctx)
                    .setEnableInternalTracer(false)
                    .createInitializationOptions()
            )
            val encoder = DefaultVideoEncoderFactory(eglBase!!.eglBaseContext, true, true)
            val decoder = DefaultVideoDecoderFactory(eglBase!!.eglBaseContext)
            pcFactory = PeerConnectionFactory.builder()
                .setVideoEncoderFactory(encoder)
                .setVideoDecoderFactory(decoder)
                .createPeerConnectionFactory()
        }
    }

    private fun ensureLocalMedia(withVideo: Boolean) {
        val ctx = appContext ?: return
        ensureFactory()
        val factory = pcFactory ?: return
        audioManager?.let {
            it.mode = AudioManager.MODE_IN_COMMUNICATION
            @Suppress("DEPRECATION")
            it.isSpeakerphoneOn = speakerOn.value
        }

        if (localAudioTrack == null) {
            val audioSource = factory.createAudioSource(MediaConstraints())
            localAudioTrack = factory.createAudioTrack("gt_audio_0", audioSource).apply { setEnabled(micOn.value) }
        }

        if (withVideo && localVideoTrack == null) {
            val enumerator = Camera2Enumerator(ctx)
            val frontName = enumerator.deviceNames.firstOrNull { enumerator.isFrontFacing(it) }
                ?: enumerator.deviceNames.firstOrNull()
            if (frontName != null) {
                val capturer = enumerator.createCapturer(frontName, null)
                if (capturer != null) {
                    val helper = SurfaceTextureHelper.create("GtCaptureThread", eglBase!!.eglBaseContext)
                    val videoSource = factory.createVideoSource(capturer.isScreencast)
                    capturer.initialize(helper, ctx, videoSource.capturerObserver)
                    runCatching { capturer.startCapture(640, 480, 24) }
                    videoCapturer = capturer
                    surfaceTextureHelper = helper
                    localVideoTrack = factory.createVideoTrack("gt_video_0", videoSource).apply {
                        setEnabled(camOn.value)
                        localSink?.let { addSink(it) }
                    }
                } else {
                    mainHandler.post {
                        camOn.value = false
                        statusNote.value = "Camera unavailable — continuing with audio only."
                    }
                }
            } else {
                mainHandler.post {
                    camOn.value = false
                    statusNote.value = "Camera unavailable — continuing with audio only."
                }
            }
        }
    }

    private fun ensurePeerConnection(sess: ActiveCallSession): PeerConnection? {
        peerConnection?.let { return it }
        ensureLocalMedia(sess.isVideo)
        val factory = pcFactory ?: return null

        val iceServers = mutableListOf(
            PeerConnection.IceServer.builder("stun:stun.l.google.com:19302").createIceServer(),
            PeerConnection.IceServer.builder("stun:stun1.l.google.com:19302").createIceServer()
        )
        runCatching {
            val cfg = ApiClient.fetchIceServersBlocking()
            if (cfg.isNotEmpty()) {
                iceServers.clear()
                iceServers.addAll(cfg)
            }
        }

        val rtcConfig = PeerConnection.RTCConfiguration(iceServers).apply {
            sdpSemantics = PeerConnection.SdpSemantics.UNIFIED_PLAN
        }

        val pc = factory.createPeerConnection(rtcConfig, object : PeerConnection.Observer {
            override fun onSignalingChange(p0: PeerConnection.SignalingState?) {}
            override fun onIceConnectionChange(state: PeerConnection.IceConnectionState?) {
                mainHandler.post {
                    when (state) {
                        PeerConnection.IceConnectionState.CONNECTED,
                        PeerConnection.IceConnectionState.COMPLETED -> {
                            callUiState.value = "ACTIVE"
                            statusNote.value = "Connected"
                            qualityLabel.value = "GOOD"
                            ioScope.launch { runCatching { ApiClient.updateCallStatus(sess.callId, "ACTIVE", "CONNECTED") } }
                        }
                        PeerConnection.IceConnectionState.DISCONNECTED -> {
                            callUiState.value = "RECONNECTING"
                            statusNote.value = "Reconnecting…"
                            qualityLabel.value = "POOR"
                            runCatching { peerConnection?.restartIce() }
                        }
                        PeerConnection.IceConnectionState.FAILED -> {
                            endCurrentCall("FAILED")
                        }
                        else -> Unit
                    }
                }
            }
            override fun onIceConnectionReceivingChange(p0: Boolean) {}
            override fun onIceGatheringChange(p0: PeerConnection.IceGatheringState?) {}
            override fun onIceCandidate(cand: IceCandidate?) {
                cand ?: return
                val cObj = JSONObject()
                    .put("sdpMid", cand.sdpMid)
                    .put("sdpMLineIndex", cand.sdpMLineIndex)
                    .put("candidate", cand.sdp)
                sendSignal(JSONObject().put("type", "CALL_ICE").put("callId", sess.callId).put("candidate", cObj))
            }
            override fun onIceCandidatesRemoved(p0: Array<out IceCandidate>?) {}
            override fun onAddStream(p0: MediaStream?) {}
            override fun onRemoveStream(p0: MediaStream?) {}
            override fun onDataChannel(p0: DataChannel?) {}
            override fun onRenegotiationNeeded() {}
            override fun onTrack(transceiver: RtpTransceiver?) {
                val track = transceiver?.receiver?.track()
                if (track is VideoTrack) {
                    remoteVideoTrack = track
                    remoteSink?.let { mainHandler.post { track.addSink(it) } }
                }
            }
        }) ?: return null

        localAudioTrack?.let { pc.addTrack(it, listOf("gt_local")) }
        localVideoTrack?.let { pc.addTrack(it, listOf("gt_local")) }
        peerConnection = pc
        return pc
    }

    private fun createAndSendOffer(sess: ActiveCallSession) {
        val pc = ensurePeerConnection(sess) ?: return
        val constraints = MediaConstraints().apply {
            mandatory.add(MediaConstraints.KeyValuePair("OfferToReceiveAudio", "true"))
            mandatory.add(MediaConstraints.KeyValuePair("OfferToReceiveVideo", if (sess.isVideo) "true" else "false"))
        }
        pc.createOffer(object : NoopSdpObserver() {
            override fun onCreateSuccess(desc: SessionDescription?) {
                desc ?: return
                pc.setLocalDescription(NoopSdpObserver(), desc)
                val sdpObj = JSONObject().put("type", "offer").put("sdp", desc.description)
                sendSignal(JSONObject().put("type", "CALL_OFFER").put("callId", sess.callId).put("sdp", sdpObj))
            }
        }, constraints)
    }

    private fun handleRemoteOffer(sess: ActiveCallSession, sdpObj: JSONObject) {
        val pc = ensurePeerConnection(sess) ?: return
        val offer = SessionDescription(SessionDescription.Type.OFFER, sdpObj.optString("sdp"))
        pc.setRemoteDescription(object : NoopSdpObserver() {
            override fun onSetSuccess() {
                flushIce()
                pc.createAnswer(object : NoopSdpObserver() {
                    override fun onCreateSuccess(ans: SessionDescription?) {
                        ans ?: return
                        pc.setLocalDescription(NoopSdpObserver(), ans)
                        val ansObj = JSONObject().put("type", "answer").put("sdp", ans.description)
                        sendSignal(JSONObject().put("type", "CALL_ANSWER").put("callId", sess.callId).put("sdp", ansObj))
                    }
                }, MediaConstraints())
            }
        }, offer)
    }

    private fun flushIce() {
        val pc = peerConnection ?: return
        val list = pendingIce.toList()
        pendingIce.clear()
        list.forEach { pc.addIceCandidate(it) }
    }

    private fun finishLocalOnly(state: String, note: String) {
        if (callEnded) return
        callEnded = true
        activeCall.value?.let { sess ->
            appContext?.let { com.godstales.app.notifications.NotificationHelper.cancelCallNotification(it, sess.callId) }
        }
        callUiState.value = state
        statusNote.value = note
        teardownMedia()
        onCallHistoryEvent.value = System.currentTimeMillis()
        mainHandler.postDelayed({ clearCall() }, 1600)
    }

    private fun teardownMedia() {
        runCatching { videoCapturer?.stopCapture() }
        runCatching { videoCapturer?.dispose() }
        videoCapturer = null
        runCatching { surfaceTextureHelper?.dispose() }
        surfaceTextureHelper = null
        runCatching { localVideoTrack?.dispose() }
        localVideoTrack = null
        runCatching { localAudioTrack?.dispose() }
        localAudioTrack = null
        remoteVideoTrack = null
        runCatching { peerConnection?.close() }
        runCatching { peerConnection?.dispose() }
        peerConnection = null
        pendingIce.clear()
        localSink = null
        remoteSink = null
        audioManager?.mode = AudioManager.MODE_NORMAL
    }

    private fun clearCall() {
        activeCall.value = null
        callUiState.value = "IDLE"
        statusNote.value = ""
        callEnded = false
        offerCreated = false
    }

    private open class NoopSdpObserver : SdpObserver {
        override fun onCreateSuccess(p0: SessionDescription?) {}
        override fun onSetSuccess() {}
        override fun onCreateFailure(p0: String?) {}
        override fun onSetFailure(p0: String?) {}
    }
}
