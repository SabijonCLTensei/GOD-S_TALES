package com.godstales.app.notifications

import android.Manifest
import android.annotation.SuppressLint
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import com.godstales.app.MainActivity

object NotificationHelper {
    const val CHANNEL_CALLS = "gods_tales_calls"
    const val CHANNEL_MESSAGES = "gods_tales_messages"
    const val CHANNEL_LIVE = "gods_tales_live"
    const val CHANNEL_SOCIAL = "gods_tales_social"

    const val ACTION_ANSWER_CALL = "com.godstales.app.ACTION_ANSWER_CALL"
    const val ACTION_DECLINE_CALL = "com.godstales.app.ACTION_DECLINE_CALL"

    private val recentShownIds = LinkedHashMap<Int, Long>()
    private const val DEDUPE_MS = 10_000L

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
                vibrationPattern = longArrayOf(0, 400, 200, 400)
            }

            val msgChannel = NotificationChannel(
                CHANNEL_MESSAGES,
                "Whisper Messages & Missed Calls",
                NotificationManager.IMPORTANCE_HIGH
            ).apply {
                description = "Private messages and missed call alerts"
                enableVibration(true)
            }

            val liveChannel = NotificationChannel(
                CHANNEL_LIVE,
                "Live Streams",
                NotificationManager.IMPORTANCE_DEFAULT
            ).apply {
                description = "Live broadcast invitations and alerts"
            }

            val socialChannel = NotificationChannel(
                CHANNEL_SOCIAL,
                "Social, Gifts & Worlds",
                NotificationManager.IMPORTANCE_DEFAULT
            ).apply {
                description = "Followers, likes, comments, mentions, gifts, and world updates"
            }

            nm.createNotificationChannel(callChannel)
            nm.createNotificationChannel(msgChannel)
            nm.createNotificationChannel(liveChannel)
            nm.createNotificationChannel(socialChannel)
        }
    }

    fun areNotificationsAllowed(context: Context): Boolean {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val granted = ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
            if (!granted) return false
        }
        return NotificationManagerCompat.from(context).areNotificationsEnabled()
    }

    private fun canUseFullScreenIntent(context: Context): Boolean {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            nm.canUseFullScreenIntent()
        } else {
            true
        }
    }

    private fun shouldDedupe(id: Int): Boolean {
        synchronized(recentShownIds) {
            val now = System.currentTimeMillis()
            val prev = recentShownIds[id]
            if (prev != null && now - prev < DEDUPE_MS) return true
            recentShownIds[id] = now
            if (recentShownIds.size > 100) {
                val oldest = recentShownIds.entries.firstOrNull()?.key
                if (oldest != null) recentShownIds.remove(oldest)
            }
            return false
        }
    }

    @SuppressLint("MissingPermission")
    fun showIncomingCallNotification(
        context: Context,
        callId: String,
        callerName: String,
        callerId: String,
        isVideo: Boolean
    ) {
        if (!areNotificationsAllowed(context)) return
        val notifId = "call:$callId".hashCode()
        if (shouldDedupe(notifId)) return

        val openIntent = Intent(context, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP
            putExtra("action", "INCOMING_CALL")
            putExtra("callId", callId)
            putExtra("callerId", callerId)
            putExtra("targetTab", "WHISPERS")
        }
        val contentPendingIntent = PendingIntent.getActivity(
            context,
            notifId,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val answerIntent = Intent(context, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP
            putExtra("action", "ANSWER_CALL")
            putExtra("callId", callId)
            putExtra("callerId", callerId)
            putExtra("targetTab", "WHISPERS")
        }
        val answerPendingIntent = PendingIntent.getActivity(
            context,
            notifId + 1,
            answerIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val declineIntent = Intent(context, CallActionReceiver::class.java).apply {
            action = ACTION_DECLINE_CALL
            putExtra("callId", callId)
        }
        val declinePendingIntent = PendingIntent.getBroadcast(
            context,
            notifId + 2,
            declineIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val builder = NotificationCompat.Builder(context, CHANNEL_CALLS)
            .setSmallIcon(android.R.drawable.ic_menu_call)
            .setContentTitle("Incoming ${if (isVideo) "Video" else "Voice"} Call")
            .setContentText("$callerName is calling you on Whisper")
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_CALL)
            .setOngoing(true)
            .setAutoCancel(true)
            .setContentIntent(contentPendingIntent)
            .addAction(android.R.drawable.ic_menu_close_clear_cancel, "Decline", declinePendingIntent)
            .addAction(android.R.drawable.ic_menu_call, "Answer", answerPendingIntent)

        if (canUseFullScreenIntent(context)) {
            builder.setFullScreenIntent(contentPendingIntent, true)
        }

        NotificationManagerCompat.from(context).notify(notifId, builder.build())
    }

    @SuppressLint("MissingPermission")
    fun showGeneralNotification(
        context: Context,
        notificationId: Int,
        channelId: String,
        title: String,
        body: String,
        groupKey: String = "gods_tales_general",
        targetTab: String = "HEAVENLY",
        targetId: String = ""
    ) {
        if (!areNotificationsAllowed(context)) return
        if (shouldDedupe(notificationId)) return

        val intent = Intent(context, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP
            putExtra("targetTab", targetTab)
            putExtra("targetId", targetId)
        }
        val pendingIntent = PendingIntent.getActivity(
            context,
            notificationId,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val notif = NotificationCompat.Builder(context, channelId)
            .setSmallIcon(android.R.drawable.ic_dialog_info)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setGroup(groupKey)
            .setAutoCancel(true)
            .setContentIntent(pendingIntent)
            .build()

        NotificationManagerCompat.from(context).notify(notificationId, notif)
    }

    fun cancelCallNotification(context: Context, callId: String) {
        NotificationManagerCompat.from(context).cancel("call:$callId".hashCode())
    }
}
