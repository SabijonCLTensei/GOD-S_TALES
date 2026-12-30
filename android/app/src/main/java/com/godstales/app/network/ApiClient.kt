package com.godstales.app.network

import android.content.Context
import android.content.SharedPreferences
import androidx.compose.runtime.mutableStateOf
import com.godstales.app.model.*
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okhttp3.MediaType.Companion.toMediaTypeOrNull
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
import retrofit2.Retrofit
import retrofit2.converter.gson.GsonConverterFactory
import retrofit2.http.*
import java.util.concurrent.TimeUnit

interface GodsTalesApi {
    @GET("health")
    suspend fun health(): Map<String, @JvmSuppressWildcards Any>

    @GET("concepts")
    suspend fun getConcepts(): ConceptsResponse

    @POST("concepts/combine")
    suspend fun combineConcepts(@Body body: Map<String, @JvmSuppressWildcards Any>): Map<String, @JvmSuppressWildcards Any>

    @POST("concepts/propose")
    suspend fun proposeConcept(@Body body: Map<String, String>): Map<String, @JvmSuppressWildcards Any>

    @POST("auth/login")
    suspend fun login(@Body body: Map<String, String>): AuthResponse

    @POST("auth/register")
    suspend fun register(@Body body: Map<String, @JvmSuppressWildcards Any>): AuthResponse

    @DELETE("auth/account")
    suspend fun deleteAccount(@Body body: Map<String, String>): Map<String, @JvmSuppressWildcards Any>

    @GET("auth/me")
    suspend fun getMe(): Map<String, @JvmSuppressWildcards Any>

    @GET("auth/sessions")
    suspend fun getSessions(): Map<String, @JvmSuppressWildcards Any>

    @DELETE("auth/sessions/{sessionId}")
    suspend fun revokeSession(@Path("sessionId") sessionId: String): Map<String, @JvmSuppressWildcards Any>

    @GET("domain/dashboard")
    suspend fun getDashboard(): DashboardResponse

    @PATCH("domain/rename")
    suspend fun renameDomain(@Body body: Map<String, String>): Map<String, @JvmSuppressWildcards Any>

    @PATCH("domain/profile")
    suspend fun updateProfile(@Body body: Map<String, @JvmSuppressWildcards Any>): Map<String, @JvmSuppressWildcards Any>

    // Heavenly Realm, Posts, Reactions, Echo, Whispers & Leaderboard
    @GET("heavenly/fyp")
    suspend fun getFyp(): FypResponse

    @GET("heavenly/feed")
    suspend fun getFeed(
        @Query("filter") filter: String = "ALL",
        @Query("page") page: Int? = null,
        @Query("limit") limit: Int? = null
    ): Map<String, @JvmSuppressWildcards Any>

    @GET("heavenly/discover")
    suspend fun getDiscover(): Map<String, @JvmSuppressWildcards Any>

    @GET("heavenly/leaderboard")
    suspend fun getLeaderboard(@Query("sort") sort: String = "angels"): LeaderboardResponse

    @GET("heavenly/messages")
    suspend fun getMessages(@Query("q") q: String? = null): MessagesResponse

    @GET("heavenly/conversations")
    suspend fun getWhisperConversations(): Map<String, @JvmSuppressWildcards Any>

    @POST("heavenly/messages")
    suspend fun sendMessage(@Body body: Map<String, @JvmSuppressWildcards Any>): Map<String, @JvmSuppressWildcards Any>

    @PATCH("heavenly/messages/{pmId}")
    suspend fun editMessage(@Path("pmId") pmId: String, @Body body: Map<String, String>): Map<String, @JvmSuppressWildcards Any>

    @DELETE("heavenly/messages/{pmId}")
    suspend fun deleteMessage(@Path("pmId") pmId: String): Map<String, @JvmSuppressWildcards Any>

    @DELETE("heavenly/messages/{pmId}")
    suspend fun deleteMessageScope(@Path("pmId") pmId: String, @Query("scope") scope: String): Map<String, @JvmSuppressWildcards Any>

    @POST("heavenly/messages/{pmId}/react")
    suspend fun reactMessage(@Path("pmId") pmId: String, @Body body: Map<String, String>): Map<String, @JvmSuppressWildcards Any>

    @POST("heavenly/messages/read")
    suspend fun markMessagesRead(@Body body: Map<String, String>): Map<String, @JvmSuppressWildcards Any>

    @GET("heavenly/notifications")
    suspend fun getNotifications(): NotificationsResponse

    @PATCH("heavenly/notifications/read")
    suspend fun markNotificationsRead(@Body body: Map<String, @JvmSuppressWildcards Any>): Map<String, @JvmSuppressWildcards Any>

    @POST("heavenly/posts")
    suspend fun createHeavenlyPost(@Body body: Map<String, @JvmSuppressWildcards Any>): Map<String, @JvmSuppressWildcards Any>

    @PATCH("heavenly/posts/{postId}")
    suspend fun updateHeavenlyPost(@Path("postId") postId: String, @Body body: Map<String, @JvmSuppressWildcards Any>): Map<String, @JvmSuppressWildcards Any>

    @DELETE("heavenly/posts/{postId}")
    suspend fun deleteHeavenlyPost(@Path("postId") postId: String): Map<String, @JvmSuppressWildcards Any>

    @POST("heavenly/posts/{postId}/react")
    suspend fun reactHeavenlyPost(@Path("postId") postId: String, @Body body: Map<String, String>): Map<String, @JvmSuppressWildcards Any>

    @GET("heavenly/posts/{postId}/comments")
    suspend fun getHeavenlyPostComments(@Path("postId") postId: String): CommentsResponse

    @POST("heavenly/posts/{postId}/comments")
    suspend fun addHeavenlyPostComment(@Path("postId") postId: String, @Body body: Map<String, String>): Map<String, @JvmSuppressWildcards Any>

    // Media Upload (raw bytes)
    @POST("media/upload")
    suspend fun uploadMedia(
        @Header("Content-Type") contentType: String,
        @Header("X-Filename") filename: String,
        @Body body: RequestBody
    ): MediaUploadResponse

    // Social & Delegation
    @GET("social/overview")
    suspend fun getSocialOverview(): SocialOverviewResponse

    @POST("social/angels/follow")
    suspend fun followAngel(@Body body: Map<String, String>): Map<String, @JvmSuppressWildcards Any>

    @POST("social/angels/unfollow")
    suspend fun unfollowAngel(@Body body: Map<String, String>): Map<String, @JvmSuppressWildcards Any>

    @POST("social/neighbors/request")
    suspend fun requestNeighbor(@Body body: Map<String, String>): Map<String, @JvmSuppressWildcards Any>

    @POST("social/neighbors/{id}/respond")
    suspend fun respondNeighbor(@Path("id") id: String, @Body body: Map<String, String>): Map<String, @JvmSuppressWildcards Any>

    @DELETE("social/neighbors/{godId}")
    suspend fun removeNeighbor(@Path("godId") godId: String): Map<String, @JvmSuppressWildcards Any>

    @POST("social/angels/delegate")
    suspend fun delegateTask(@Body body: Map<String, @JvmSuppressWildcards Any>): Map<String, @JvmSuppressWildcards Any>

    @POST("social/angels/tasks/{taskId}/complete")
    suspend fun completeTask(@Path("taskId") taskId: String, @Body body: Map<String, String>): Map<String, @JvmSuppressWildcards Any>

    @POST("social/block")
    suspend fun blockGod(@Body body: Map<String, String>): Map<String, @JvmSuppressWildcards Any>

    @DELETE("social/block/{godId}")
    suspend fun unblockGod(@Path("godId") godId: String): Map<String, @JvmSuppressWildcards Any>

    // Divine Power
    @GET("dp/ledger")
    suspend fun getLedger(): LedgerResponse

    @GET("dp/packages")
    suspend fun getDpPackages(): DpPackagesResponse

    @GET("dp/orders")
    suspend fun getDpOrders(): DpOrdersResponse

    @POST("dp/gift")
    suspend fun sendGift10x(@Body body: Map<String, @JvmSuppressWildcards Any>): Map<String, @JvmSuppressWildcards Any>

    @POST("dp/purchase/initiate")
    suspend fun initiateDpPurchase(@Body body: Map<String, @JvmSuppressWildcards Any>): Map<String, @JvmSuppressWildcards Any>

    @POST("dp/purchase/webhook")
    suspend fun verifyDpPurchaseWebhook(@Body body: Map<String, @JvmSuppressWildcards Any>): Map<String, @JvmSuppressWildcards Any>

    // Worlds, Tales, Media, Convo & Avatars
    @GET("worlds")
    suspend fun listWorlds(
        @Query("q") q: String? = null,
        @Query("category") category: String? = null
    ): WorldsListResponse

    @POST("worlds")
    suspend fun createWorld(@Body body: Map<String, @JvmSuppressWildcards Any>): Map<String, @JvmSuppressWildcards Any>

    @GET("worlds/{worldId}")
    suspend fun getWorldDetail(@Path("worldId") worldId: String): WorldDetailResponse

    @PATCH("worlds/{worldId}")
    suspend fun updateWorld(@Path("worldId") worldId: String, @Body body: Map<String, @JvmSuppressWildcards Any>): Map<String, @JvmSuppressWildcards Any>

    @POST("worlds/{worldId}/leave")
    suspend fun leaveWorld(@Path("worldId") worldId: String): Map<String, @JvmSuppressWildcards Any>

    @POST("worlds/{worldId}/channels")
    suspend fun createWorldChannel(@Path("worldId") worldId: String, @Body body: Map<String, String>): Map<String, @JvmSuppressWildcards Any>

    @POST("worlds/{worldId}/rules")
    suspend fun addWorldRule(@Path("worldId") worldId: String, @Body body: Map<String, String>): Map<String, @JvmSuppressWildcards Any>

    @DELETE("worlds/{worldId}/rules/{ruleId}")
    suspend fun deleteWorldRule(@Path("worldId") worldId: String, @Path("ruleId") ruleId: String): Map<String, @JvmSuppressWildcards Any>

    @POST("worlds/{worldId}/roles")
    suspend fun createWorldRole(@Path("worldId") worldId: String, @Body body: Map<String, @JvmSuppressWildcards Any>): Map<String, @JvmSuppressWildcards Any>

    @POST("worlds/{worldId}/members/{avatarId}/promote")
    suspend fun promoteMember(
        @Path("worldId") worldId: String,
        @Path("avatarId") avatarId: String,
        @Body body: Map<String, String>
    ): Map<String, @JvmSuppressWildcards Any>

    @GET("worlds/{worldId}/tales")
    suspend fun getTales(@Path("worldId") worldId: String): TalesResponse

    @POST("worlds/{worldId}/tales")
    suspend fun createTale(@Path("worldId") worldId: String, @Body body: Map<String, @JvmSuppressWildcards Any>): Map<String, @JvmSuppressWildcards Any>

    @POST("worlds/{worldId}/tales/{taleId}/chapters")
    suspend fun addTaleChapter(
        @Path("worldId") worldId: String,
        @Path("taleId") taleId: String,
        @Body body: Map<String, String>
    ): Map<String, @JvmSuppressWildcards Any>

    @PATCH("worlds/{worldId}/tales/{taleId}/chapters/{chapterId}")
    suspend fun editTaleChapter(
        @Path("worldId") worldId: String,
        @Path("taleId") taleId: String,
        @Path("chapterId") chapterId: String,
        @Body body: Map<String, String>
    ): Map<String, @JvmSuppressWildcards Any>

    @GET("worlds/{worldId}/tales/{taleId}/versions")
    suspend fun getTaleVersions(
        @Path("worldId") worldId: String,
        @Path("taleId") taleId: String
    ): Map<String, @JvmSuppressWildcards Any>

    @PATCH("worlds/{worldId}/tales/{taleId}/canon")
    suspend fun ratifyTaleCanon(
        @Path("worldId") worldId: String,
        @Path("taleId") taleId: String,
        @Body body: Map<String, String>
    ): Map<String, @JvmSuppressWildcards Any>

    @POST("worlds/{worldId}/tales/{taleId}/like")
    suspend fun likeTale(@Path("worldId") worldId: String, @Path("taleId") taleId: String): Map<String, @JvmSuppressWildcards Any>

    @GET("worlds/{worldId}/tales/{taleId}/comments")
    suspend fun getTaleComments(@Path("worldId") worldId: String, @Path("taleId") taleId: String): CommentsResponse

    @POST("worlds/{worldId}/tales/{taleId}/comments")
    suspend fun addTaleComment(@Path("worldId") worldId: String, @Path("taleId") taleId: String, @Body body: Map<String, String>): Map<String, @JvmSuppressWildcards Any>

    @GET("worlds/{worldId}/media")
    suspend fun getWorldMedia(@Path("worldId") worldId: String): MediaListResponse

    @POST("worlds/{worldId}/media")
    suspend fun createWorldMedia(@Path("worldId") worldId: String, @Body body: Map<String, @JvmSuppressWildcards Any>): Map<String, @JvmSuppressWildcards Any>

    @POST("worlds/{worldId}/media/{mediaId}/like")
    suspend fun likeMedia(@Path("worldId") worldId: String, @Path("mediaId") mediaId: String): Map<String, @JvmSuppressWildcards Any>

    @GET("worlds/{worldId}/media/{mediaId}/comments")
    suspend fun getMediaComments(@Path("worldId") worldId: String, @Path("mediaId") mediaId: String): CommentsResponse

    @POST("worlds/{worldId}/media/{mediaId}/comments")
    suspend fun addMediaComment(@Path("worldId") worldId: String, @Path("mediaId") mediaId: String, @Body body: Map<String, String>): Map<String, @JvmSuppressWildcards Any>

    @GET("worlds/{worldId}/convo")
    suspend fun getConvo(@Path("worldId") worldId: String): ConvoResponse

    @POST("worlds/{worldId}/convo")
    suspend fun sendConvo(@Path("worldId") worldId: String, @Body body: Map<String, @JvmSuppressWildcards Any>): Map<String, @JvmSuppressWildcards Any>

    @PATCH("worlds/{worldId}/convo/{messageId}/idea")
    suspend fun reviewConvoIdea(
        @Path("worldId") worldId: String,
        @Path("messageId") messageId: String,
        @Body body: Map<String, String>
    ): Map<String, @JvmSuppressWildcards Any>

    @POST("avatars")
    suspend fun createAvatar(@Body body: Map<String, @JvmSuppressWildcards Any>): Map<String, @JvmSuppressWildcards Any>

    @POST("avatars/{avatarId}/reveal")
    suspend fun revealAvatar(@Path("avatarId") avatarId: String): Map<String, @JvmSuppressWildcards Any>

    @GET("avatars/{avatarId}/history")
    suspend fun getAvatarHistory(@Path("avatarId") avatarId: String): Map<String, @JvmSuppressWildcards Any>

    @POST("worlds/{worldId}/requests/{requestId}/review")
    suspend fun reviewEntry(
        @Path("worldId") worldId: String,
        @Path("requestId") requestId: String,
        @Body body: Map<String, String>
    ): Map<String, @JvmSuppressWildcards Any>

    @POST("worlds/{worldId}/invitations/{invitationId}/respond")
    suspend fun respondWorldInvitation(
        @Path("worldId") worldId: String,
        @Path("invitationId") invitationId: String,
        @Body body: Map<String, String>
    ): Map<String, @JvmSuppressWildcards Any>

    // Celestial Game PaaS
    @GET("games")
    suspend fun listGames(
        @Query("category") category: String? = null,
        @Query("q") q: String? = null
    ): GamesListResponse

    @GET("games/history")
    suspend fun getGameHistory(@Query("limit") limit: Int = 30): GameHistoryResponse

    @GET("games/leaderboards")
    suspend fun getGameLeaderboards(
        @Query("period") period: String = "all",
        @Query("game_id") gameId: String? = null
    ): GameLeaderboardsResponse

    @DELETE("games/{gameId}")
    suspend fun deleteGame(@Path("gameId") gameId: String): Map<String, @JvmSuppressWildcards Any>

    @GET("heavenly/posts/{postId}")
    suspend fun getHeavenlyPost(@Path("postId") postId: String): SinglePostResponse

    @POST("games/{gameId}/session")
    suspend fun startGameSession(@Path("gameId") gameId: String): GameSessionResponse

    @POST("games")
    suspend fun deployGame(@Body body: Map<String, @JvmSuppressWildcards Any>): Map<String, @JvmSuppressWildcards Any>

    @POST("games/{gameId}/win")
    suspend fun recordGameWin(@Path("gameId") gameId: String, @Body body: Map<String, @JvmSuppressWildcards Any>): GameWinResponse

    // Activity History & Host-Only Live Analytics
    @GET("activity")
    suspend fun getActivity(
        @Query("page") page: Int = 1,
        @Query("limit") limit: Int = 25,
        @Query("category") category: String? = null,
        @Query("q") q: String? = null,
        @Query("from") from: String? = null,
        @Query("to") to: String? = null
    ): ActivityResponse

    @GET("activity/content")
    suspend fun getMyContentActivity(): ContentActivityResponse

    @GET("activity/live/mine")
    suspend fun getMyLiveActivity(
        @Query("page") page: Int = 1,
        @Query("limit") limit: Int = 25,
        @Query("type") type: String? = null
    ): LiveInteractionsResponse

    @GET("activity/live/hosted")
    suspend fun getHostedLiveActivity(
        @Query("page") page: Int = 1,
        @Query("limit") limit: Int = 25,
        @Query("type") type: String? = null,
        @Query("actor") actor: String? = null
    ): LiveInteractionsResponse

    // Cosmic Vault & Daily Check-In
    @GET("vault/bookmarks")
    suspend fun getBookmarks(): BookmarksResponse

    @POST("vault/bookmarks")
    suspend fun toggleBookmark(@Body body: Map<String, String>): Map<String, @JvmSuppressWildcards Any>

    @GET("vault/checkin")
    suspend fun getCheckinStatus(): CheckinStatus

    @POST("vault/checkin")
    suspend fun claimCheckin(): CheckinClaimResponse

    // Profiles, Search & Reports
    @GET("gods/{godId}")
    suspend fun getGodProfile(@Path("godId") godId: String): GodProfileResponse

    @GET("search")
    suspend fun searchUniverse(@Query("q") q: String): SearchResponse

    @POST("reports")
    suspend fun submitReport(@Body body: Map<String, String>): Map<String, @JvmSuppressWildcards Any>

    // Admin Governance (GOD)
    @GET("admin/overview")
    suspend fun getAdminOverview(): AdminOverviewResponse

    @GET("admin/storage")
    suspend fun getAdminStorage(): AdminStorageResponse

    @PATCH("admin/storage")
    suspend fun updateAdminStorage(@Body body: Map<String, String>): AdminStorageResponse

    @POST("admin/storage/backup")
    suspend fun createAdminMediaBackup(@Body body: Map<String, String>): AdminStorageResponse

    @POST("admin/storage/promote-backup")
    suspend fun promoteAdminMediaBackup(@Body body: Map<String, String>): AdminStorageResponse

    // Live Streaming (Web <-> Android <-> Web + MediaMTX config)
    @GET("live/health")
    suspend fun getLiveHealth(): Map<String, @JvmSuppressWildcards Any>

    @GET("live/active")
    suspend fun getActiveLiveStreams(): Map<String, @JvmSuppressWildcards Any>

    @GET("live/{streamId}")
    suspend fun getLiveStream(@Path("streamId") streamId: String): Map<String, @JvmSuppressWildcards Any>

    @POST("live/start")
    suspend fun startLiveStream(@Body body: Map<String, String>): Map<String, @JvmSuppressWildcards Any>

    @POST("live/{streamId}/end")
    suspend fun endLiveStream(@Path("streamId") streamId: String): Map<String, @JvmSuppressWildcards Any>

    @POST("live/{streamId}/join")
    suspend fun joinLiveStream(@Path("streamId") streamId: String): Map<String, @JvmSuppressWildcards Any>

    @POST("live/{streamId}/leave")
    suspend fun leaveLiveStream(@Path("streamId") streamId: String): Map<String, @JvmSuppressWildcards Any>

    @GET("live/{streamId}/comments")
    suspend fun getLiveComments(@Path("streamId") streamId: String): Map<String, @JvmSuppressWildcards Any>

    @POST("live/{streamId}/comments")
    suspend fun addLiveComment(@Path("streamId") streamId: String, @Body body: Map<String, String>): Map<String, @JvmSuppressWildcards Any>

    @POST("live/{streamId}/interact")
    suspend fun interactLiveStream(@Path("streamId") streamId: String, @Body body: Map<String, @JvmSuppressWildcards Any>): Map<String, @JvmSuppressWildcards Any>

    // 24h Instagram-style Stories
    @GET("stories")
    suspend fun getStories(): Map<String, @JvmSuppressWildcards Any>

    @POST("stories")
    suspend fun createStory(@Body body: Map<String, String>): Map<String, @JvmSuppressWildcards Any>

    @POST("stories/{storyId}/view")
    suspend fun viewStory(@Path("storyId") storyId: String): Map<String, @JvmSuppressWildcards Any>

    @DELETE("stories/{storyId}")
    suspend fun deleteStory(@Path("storyId") storyId: String): Map<String, @JvmSuppressWildcards Any>

    @POST("admin/dp/adjust")
    suspend fun adjustDp(@Body body: Map<String, @JvmSuppressWildcards Any>): Map<String, @JvmSuppressWildcards Any>

    @POST("admin/games/{gameId}/review")
    suspend fun reviewPaaSGame(@Path("gameId") gameId: String, @Body body: Map<String, @JvmSuppressWildcards Any>): Map<String, @JvmSuppressWildcards Any>

    @POST("admin/concepts/{conceptId}/review")
    suspend fun reviewConcept(@Path("conceptId") conceptId: String, @Body body: Map<String, String>): Map<String, @JvmSuppressWildcards Any>

    @POST("admin/reports/{reportId}/resolve")
    suspend fun resolveReport(@Path("reportId") reportId: String, @Body body: Map<String, String>): Map<String, @JvmSuppressWildcards Any>

    @PATCH("admin/gods/{godId}/status")
    suspend fun setGodStatus(@Path("godId") godId: String, @Body body: Map<String, String>): Map<String, @JvmSuppressWildcards Any>

    @PATCH("admin/policies/{key}")
    suspend fun updateAdminPolicy(@Path("key") key: String, @Body body: Map<String, @JvmSuppressWildcards Any>): Map<String, @JvmSuppressWildcards Any>

    @POST("admin/dp/orders/{orderId}/refund")
    suspend fun refundAdminDpOrder(@Path("orderId") orderId: String, @Body body: Map<String, String>): Map<String, @JvmSuppressWildcards Any>
}

data class ServerHealthResult(
    val ok: Boolean,
    val origin: String,
    val latencyMs: Long = 0L,
    val mode: String = "",
    val version: String = "",
    val error: String = ""
)

object ApiClient {
    const val PROD_WEB_ORIGIN = "https://godstales.dpdns.org"
    const val PROD_API_ORIGIN = "https://api.godstales.dpdns.org"
    const val DEFAULT_API_ORIGIN = "http://10.0.2.2:4000"
    const val LAN_API_ORIGIN = "http://192.168.1.1:4000"
    const val EMULATOR_API_ORIGIN = DEFAULT_API_ORIGIN
    private const val PREFS_NAME = "gods_tales_dev_prefs"
    private const val KEY_API_ORIGIN = "api_origin"
    private const val KEY_AUTH_TOKEN = "auth_token"

    @Volatile
    private var prefs: SharedPreferences? = null

    @Volatile
    private var currentOrigin: String = DEFAULT_API_ORIGIN

    val apiOriginState = mutableStateOf(DEFAULT_API_ORIGIN)

    val API_ORIGIN: String
        get() = currentOrigin

    @Volatile
    var authToken: String? = null

    private val client: OkHttpClient by lazy {
        OkHttpClient.Builder()
            .connectTimeout(20, TimeUnit.SECONDS)
            .readTimeout(60, TimeUnit.SECONDS)
            .writeTimeout(60, TimeUnit.SECONDS)
            .addInterceptor { chain ->
                val reqBuilder = chain.request().newBuilder()
                authToken?.let { token ->
                    reqBuilder.addHeader("Authorization", "Bearer $token")
                }
                chain.proceed(reqBuilder.build())
            }
            .build()
    }

    private val healthClient: OkHttpClient by lazy {
        OkHttpClient.Builder()
            .connectTimeout(5, TimeUnit.SECONDS)
            .readTimeout(5, TimeUnit.SECONDS)
            .build()
    }

    @Volatile
    private var serviceInstance: GodsTalesApi? = null

    val service: GodsTalesApi
        get() = serviceInstance ?: synchronized(this) {
            serviceInstance ?: buildService(currentOrigin).also { serviceInstance = it }
        }

    fun init(context: Context) {
        val sp = context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        prefs = sp
        com.godstales.app.data.SecureAuthStore.init(context.applicationContext, sp)
        com.godstales.app.webrtc.WhisperCallManager.init(context.applicationContext)
        val saved = sp.getString(KEY_API_ORIGIN, null)
        if (!saved.isNullOrBlank()) {
            normalizeOrigin(saved).onSuccess { valid ->
                applyOriginInternal(valid)
            }
        }
        val savedToken = com.godstales.app.data.SecureAuthStore.getActiveToken()
        if (!savedToken.isNullOrBlank()) {
            authToken = savedToken
        }
    }

    fun saveAuthToken(token: String?) {
        authToken = token
        com.godstales.app.data.SecureAuthStore.saveActiveToken(token)
    }

    fun fetchIceServersBlocking(): List<org.webrtc.PeerConnection.IceServer> {
        val tok = authToken ?: return emptyList()
        return runCatching {
            val req = Request.Builder()
                .url("$currentOrigin/api/live/ice-config")
                .addHeader("Authorization", "Bearer $tok")
                .get()
                .build()
            healthClient.newCall(req).execute().use { resp ->
                if (!resp.isSuccessful) return emptyList()
                val json = JSONObject(resp.body?.string().orEmpty())
                val arr = json.optJSONArray("iceServers") ?: return emptyList()
                buildList {
                    for (i in 0 until arr.length()) {
                        val obj = arr.optJSONObject(i) ?: continue
                        val urls = obj.optString("urls")
                        if (urls.isBlank()) continue
                        val b = org.webrtc.PeerConnection.IceServer.builder(urls)
                        val u = obj.optString("username")
                        val c = obj.optString("credential")
                        if (u.isNotBlank()) b.setUsername(u)
                        if (c.isNotBlank()) b.setPassword(c)
                        add(b.createIceServer())
                    }
                }
            }
        }.getOrDefault(emptyList())
    }

    suspend fun createCall(recipientGodId: String, callType: String = "VIDEO"): JSONObject =
        withContext(Dispatchers.IO) {
            val tok = authToken ?: throw IllegalStateException("Not authenticated")
            val body = JSONObject()
                .put("recipient_god_id", recipientGodId)
                .put("call_type", callType)
                .toString()
                .toRequestBody("application/json".toMediaTypeOrNull())
            val req = Request.Builder()
                .url("$currentOrigin/api/calls")
                .addHeader("Authorization", "Bearer $tok")
                .post(body)
                .build()
            healthClient.newCall(req).execute().use { resp ->
                val text = resp.body?.string().orEmpty()
                if (!resp.isSuccessful) throw IllegalStateException(JSONObject(text).optString("error", "Call failed"))
                JSONObject(text)
            }
        }

    suspend fun getCallHistory(peerId: String = ""): List<JSONObject> =
        withContext(Dispatchers.IO) {
            val tok = authToken ?: return@withContext emptyList()
            runCatching {
                val suffix = if (peerId.isNotBlank()) "?peerId=${java.net.URLEncoder.encode(peerId, "UTF-8")}" else ""
                val req = Request.Builder()
                    .url("$currentOrigin/api/calls/history$suffix")
                    .addHeader("Authorization", "Bearer $tok")
                    .get()
                    .build()
                healthClient.newCall(req).execute().use { resp ->
                    if (!resp.isSuccessful) return@use emptyList()
                    val arr = JSONObject(resp.body?.string().orEmpty()).optJSONArray("calls") ?: return@use emptyList()
                    buildList {
                        for (i in 0 until arr.length()) {
                            arr.optJSONObject(i)?.let { add(it) }
                        }
                    }
                }
            }.getOrDefault(emptyList())
        }

    suspend fun getCallDetails(callId: String): JSONObject =
        withContext(Dispatchers.IO) {
            val tok = authToken ?: throw IllegalStateException("Not authenticated")
            val req = Request.Builder()
                .url("$currentOrigin/api/calls/$callId")
                .addHeader("Authorization", "Bearer $tok")
                .get()
                .build()
            healthClient.newCall(req).execute().use { resp ->
                val text = resp.body?.string().orEmpty()
                if (!resp.isSuccessful) {
                    throw IllegalStateException(JSONObject(text).optString("error", "Call is no longer available"))
                }
                JSONObject(text).optJSONObject("call")
                    ?: throw IllegalStateException("Call details were unavailable")
            }
        }

    suspend fun updateCallStatus(callId: String, status: String, endReason: String = ""): Boolean =
        withContext(Dispatchers.IO) {
            val tok = authToken ?: return@withContext false
            runCatching {
                val body = JSONObject()
                    .put("status", status)
                    .put("end_reason", endReason)
                    .toString()
                    .toRequestBody("application/json".toMediaTypeOrNull())
                val req = Request.Builder()
                    .url("$currentOrigin/api/calls/$callId")
                    .addHeader("Authorization", "Bearer $tok")
                    .patch(body)
                    .build()
                healthClient.newCall(req).execute().use { it.isSuccessful }
            }.getOrDefault(false)
        }

    suspend fun heartbeatLiveStream(streamId: String): Boolean =
        withContext(Dispatchers.IO) {
            val tok = authToken ?: return@withContext false
            runCatching {
                val body = JSONObject()
                    .put("status", "LIVE")
                    .toString()
                    .toRequestBody("application/json".toMediaTypeOrNull())
                val req = Request.Builder()
                    .url("$currentOrigin/api/live/$streamId/heartbeat")
                    .addHeader("Authorization", "Bearer $tok")
                    .post(body)
                    .build()
                healthClient.newCall(req).execute().use { it.isSuccessful }
            }.getOrDefault(false)
        }

    suspend fun logoutServer(tokenOverride: String? = authToken) = withContext(Dispatchers.IO) {
        val tok = tokenOverride?.takeIf { it.isNotBlank() } ?: return@withContext
        runCatching {
            val req = Request.Builder()
                .url("$currentOrigin/api/auth/logout")
                .addHeader("Authorization", "Bearer $tok")
                .post(ByteArray(0).toRequestBody(null))
                .build()
            healthClient.newCall(req).execute().close()
        }
    }

    suspend fun uploadWhisperAttachment(
        bytes: ByteArray,
        filename: String,
        mimeType: String
    ): Result<Map<String, Any>> = withContext(Dispatchers.IO) {
        val tok = authToken ?: return@withContext Result.failure(IllegalStateException("Not authenticated"))
        runCatching {
            val safeName = filename.ifBlank { "attachment.bin" }.replace(Regex("[^\\w.\\- ()]"), "_")
            val mediaType = (mimeType.ifBlank { "application/octet-stream" }).toMediaTypeOrNull()
            val req = Request.Builder()
                .url("$currentOrigin/api/whispers/attachments")
                .addHeader("Authorization", "Bearer $tok")
                .addHeader("X-Filename", safeName)
                .post(bytes.toRequestBody(mediaType))
                .build()
            client.newCall(req).execute().use { resp ->
                val raw = resp.body?.string().orEmpty()
                val json = runCatching { JSONObject(raw) }.getOrNull() ?: JSONObject()
                if (!resp.isSuccessful) {
                    throw IllegalStateException(json.optString("error").ifBlank { "Upload failed (HTTP ${resp.code})" })
                }
                mapOf(
                    "attachment_url" to json.optString("attachment_url"),
                    "attachment_name" to json.optString("attachment_name", safeName),
                    "attachment_mime" to json.optString("attachment_mime", mimeType),
                    "attachment_type" to json.optString("attachment_type", "FILE"),
                    "attachment_size_bytes" to json.optLong("attachment_size_bytes", bytes.size.toLong())
                )
            }
        }
    }

    fun isUsingCustomOrigin(): Boolean {
        val saved = prefs?.getString(KEY_API_ORIGIN, null)
        return !saved.isNullOrBlank()
    }

    private fun isPrivateOrLocalHost(host: String): Boolean {
        val h = host.lowercase()
        if (h == "localhost" || h == "127.0.0.1" || h == "10.0.2.2" || h == "::1") return true
        if (Regex("^192\\.168\\.\\d{1,3}\\.\\d{1,3}$").matches(h)) return true
        if (Regex("^10\\.\\d{1,3}\\.\\d{1,3}\\.\\d{1,3}$").matches(h)) return true
        if (Regex("^172\\.(1[6-9]|2\\d|3[0-1])\\.\\d{1,3}\\.\\d{1,3}$").matches(h)) return true
        return false
    }

    fun normalizeOrigin(raw: String): Result<String> {
        val trimmed = raw.trim()
        if (trimmed.isEmpty()) {
            return Result.failure(IllegalArgumentException("Enter a server URL (e.g. https://your-tunnel.trycloudflare.com)."))
        }
        if (trimmed.any { it.isWhitespace() }) {
            return Result.failure(IllegalArgumentException("Server URL cannot contain spaces."))
        }
        val candidate = if (Regex("^[a-zA-Z][a-zA-Z0-9+.-]*://").containsMatchIn(trimmed)) {
            trimmed
        } else {
            val bareHost = trimmed.substringBefore("/").substringBefore(":")
            val scheme = if (isPrivateOrLocalHost(bareHost)) "http://" else "https://"
            "$scheme$trimmed"
        }
        val parsed = candidate.toHttpUrlOrNull()
            ?: return Result.failure(IllegalArgumentException("Invalid server URL format."))
        if (parsed.scheme != "http" && parsed.scheme != "https") {
            return Result.failure(IllegalArgumentException("Only http:// and https:// URLs are supported."))
        }
        val basePath = parsed.encodedPath.trimEnd('/').removeSuffix("/api").trimEnd('/')
        val portPart = when {
            (parsed.scheme == "http" && parsed.port == 80) || (parsed.scheme == "https" && parsed.port == 443) -> ""
            else -> ":${parsed.port}"
        }
        val hostPart = if (parsed.host.contains(":")) "[${parsed.host}]" else parsed.host
        return Result.success("${parsed.scheme}://$hostPart$portPart$basePath")
    }

    private fun buildService(origin: String): GodsTalesApi {
        val baseUrl = "${origin.trimEnd('/')}/api/"
        return Retrofit.Builder()
            .baseUrl(baseUrl)
            .client(client)
            .addConverterFactory(GsonConverterFactory.create())
            .build()
            .create(GodsTalesApi::class.java)
    }

    @Synchronized
    private fun applyOriginInternal(validOrigin: String) {
        val rebuilt = buildService(validOrigin)
        currentOrigin = validOrigin
        serviceInstance = rebuilt
        apiOriginState.value = validOrigin
    }

    fun updateBaseUrl(raw: String): Result<String> {
        return normalizeOrigin(raw).mapCatching { normalized ->
            applyOriginInternal(normalized)
            prefs?.edit()?.putString(KEY_API_ORIGIN, normalized)?.apply()
            normalized
        }
    }

    fun resetBaseUrl(): String {
        applyOriginInternal(DEFAULT_API_ORIGIN)
        prefs?.edit()?.remove(KEY_API_ORIGIN)?.apply()
        return DEFAULT_API_ORIGIN
    }

    fun getUiPref(key: String, defaultValue: String): String =
        prefs?.getString("ui_$key", defaultValue) ?: defaultValue

    fun saveUiPref(key: String, value: String) {
        prefs?.edit()?.putString("ui_$key", value)?.apply()
    }

    fun getUiBool(key: String, defaultValue: Boolean): Boolean =
        prefs?.getBoolean("ui_$key", defaultValue) ?: defaultValue

    fun saveUiBool(key: String, value: Boolean) {
        prefs?.edit()?.putBoolean("ui_$key", value)?.apply()
    }

    fun getUiFloat(key: String, defaultValue: Float): Float =
        prefs?.getFloat("ui_$key", defaultValue) ?: defaultValue

    fun saveUiFloat(key: String, value: Float) {
        prefs?.edit()?.putFloat("ui_$key", value)?.apply()
    }

    suspend fun testConnection(raw: String): ServerHealthResult {
        val normalized = normalizeOrigin(raw).getOrElse { err ->
            return ServerHealthResult(ok = false, origin = "", error = err.message ?: "Invalid URL")
        }
        return withContext(Dispatchers.IO) {
            val started = System.currentTimeMillis()
            try {
                val req = Request.Builder().url("$normalized/api/health").get().build()
                healthClient.newCall(req).execute().use { resp ->
                    val latency = System.currentTimeMillis() - started
                    val text = resp.body?.string().orEmpty()
                    if (!resp.isSuccessful) {
                        val msg = runCatching { JSONObject(text).optString("error") }.getOrNull()
                        ServerHealthResult(
                            ok = false,
                            origin = normalized,
                            latencyMs = latency,
                            error = if (!msg.isNullOrBlank()) msg else "HTTP ${resp.code}"
                        )
                    } else {
                        val json = runCatching { JSONObject(text) }.getOrNull()
                        ServerHealthResult(
                            ok = true,
                            origin = normalized,
                            latencyMs = latency,
                            mode = json?.optString("mode", "ONLINE") ?: "ONLINE",
                            version = json?.optString("version", "") ?: ""
                        )
                    }
                }
            } catch (e: Exception) {
                ServerHealthResult(
                    ok = false,
                    origin = normalized,
                    error = e.message ?: "Unreachable server"
                )
            }
        }
    }

    fun resolveMediaUrl(url: String?): String {
        val raw = url?.trim().orEmpty()
        if (raw.isEmpty()) return ""
        return when {
            raw.startsWith("/api/") -> "$currentOrigin$raw"
            raw.startsWith("/uploads/") -> "$currentOrigin/api$raw"
            raw.startsWith("/") -> "$currentOrigin$raw"
            else -> raw
        }
    }
}
