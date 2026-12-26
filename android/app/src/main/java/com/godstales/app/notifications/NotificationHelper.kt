package com.godstales.app.notifications

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.core.app.NotificationCompat
import com.godstales.app.MainActivity

object NotificationHelper {
    const val CHANNEL_CALLS = "gods_tales_calls"
    const val CHANNEL_MESSAGES = "gods_tales_messages"
    const val CHANNEL_SOCIAL = "gods_tales_social"

    fun createNotificationChannels(context: Context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

            val callChannel = NotificationChannel(
                CHANNEL_CALLS,
                "Whisper Calls",
                NotificationManager.IMPORTANCE_HIGH
            ).apply {
                description = "Incoming video and audio calls on Whisper"
                enableVibration(true)
            }

            val msgChannel = NotificationChannel(
                CHANNEL_MESSAGES,
                "Whisper Messages",
                NotificationManager.IMPORTANCE_DEFAULT
            ).apply {
                description = "Private messages and chat notifications"
            }

            val socialChannel = NotificationChannel(
                CHANNEL_SOCIAL,
                "Social & Live Updates",
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "Followers, likes, gifts, and live stream notifications"
            }

            nm.createNotificationChannel(callChannel)
            nm.createNotificationChannel(msgChannel)
            nm.createNotificationChannel(socialChannel)
        }
    }

    fun showIncomingCallNotification(
        context: Context,
        callId: String,
        callerName: String,
        callerId: String,
        isVideo: Boolean
    ) {
        val intent = Intent(context, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
            putExtra("action", "INCOMING_CALL")
            putExtra("callId", callId)
            putExtra("callerId", callerId)
        }

        val pendingIntent = PendingIntent.getActivity(
            context,
            callId.hashCode(),
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val builder = NotificationCompat.Builder(context, CHANNEL_CALLS)
            .setSmallIcon(android.R.drawable.ic_menu_call)
            .setContentTitle("Incoming ${if (isVideo) "Video" else "Voice"} Call")
            .setContentText("$callerName is calling you on Whisper")
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_CALL)
            .setFullScreenIntent(pendingIntent, true)
            .setContentIntent(pendingIntent)
            .setAutoCancel(true)

        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        nm.notify(callId.hashCode(), builder.build())
    }

    fun cancelCallNotification(context: Context, callId: String) {
        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        nm.cancel(callId.hashCode())
    }
}
