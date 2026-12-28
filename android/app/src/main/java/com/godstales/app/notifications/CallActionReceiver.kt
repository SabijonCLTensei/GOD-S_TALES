package com.godstales.app.notifications

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import com.godstales.app.webrtc.WhisperCallManager

class CallActionReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val callId = intent.getStringExtra("callId").orEmpty()
        when (intent.action) {
            NotificationHelper.ACTION_DECLINE_CALL -> {
                if (callId.isNotBlank()) {
                    NotificationHelper.cancelCallNotification(context, callId)
                }
                if (WhisperCallManager.activeCall.value?.callId == callId) {
                    WhisperCallManager.declineIncomingCall()
                }
            }
        }
    }
}
