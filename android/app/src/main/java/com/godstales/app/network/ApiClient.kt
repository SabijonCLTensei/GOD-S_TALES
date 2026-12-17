package com.godstales.app.network

import com.godstales.app.model.*
import okhttp3.OkHttpClient
import okhttp3.RequestBody
import retrofit2.Retrofit
import retrofit2.converter.gson.GsonConverterFactory
import retrofit2.http.*
import java.util.concurrent.TimeUnit

interface GodsTalesApi {
    @GET("health")
    suspend fun health(): Map<String, @JvmSuppressWildcards Any>

    @GET("concepts")
    suspend fun getConcepts(): ConceptsResponse

    @POST("auth/login")
    suspend fun login(@Body body: Map<String, String>): AuthResponse

    @POST("auth/register")
    suspend fun register(@Body body: Map<String, String>): AuthResponse

    @GET("domain/dashboard")
    suspend fun getDashboard(): DashboardResponse

    @PATCH("domain/rename")
    suspend fun renameDomain(@Body body: Map<String, String>): Map<String, @JvmSuppressWildcards Any>

    @PATCH("domain/profile")
    suspend fun updateProfile(@Body body: Map<String, @JvmSuppressWildcards Any>): Map<String, @JvmSuppressWildcards Any>

    // Heavenly Realm, Posts, Reactions, Echo, Whispers & Leaderboard
    @GET("heavenly/fyp")
    suspend fun getFyp(): FypResponse

    @GET("heavenly/leaderboard")
    suspend fun getLeaderboard(@Query("sort") sort: String = "angels"): LeaderboardResponse

    @GET("heavenly/messages")
    suspend fun getMessages(): MessagesResponse

    @POST("heavenly/messages")
    suspend fun sendMessage(@Body body: Map<String, String>): Map<String, @JvmSuppressWildcards Any>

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

    @POST("dp/gift")
    suspend fun sendGift10x(@Body body: Map<String, @JvmSuppressWildcards Any>): Map<String, @JvmSuppressWildcards Any>

    // Worlds, Tales, Media, Convo & Avatars
    @GET("worlds")
    suspend fun listWorlds(): WorldsListResponse

    @POST("worlds")
    suspend fun createWorld(@Body body: Map<String, @JvmSuppressWildcards Any>): Map<String, @JvmSuppressWildcards Any>

    @GET("worlds/{worldId}")
    suspend fun getWorldDetail(@Path("worldId") worldId: String): WorldDetailResponse

    @GET("worlds/{worldId}/tales")
    suspend fun getTales(@Path("worldId") worldId: String): TalesResponse

    @POST("worlds/{worldId}/tales")
    suspend fun createTale(@Path("worldId") worldId: String, @Body body: Map<String, @JvmSuppressWildcards Any>): Map<String, @JvmSuppressWildcards Any>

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

    @POST("avatars")
    suspend fun createAvatar(@Body body: Map<String, @JvmSuppressWildcards Any>): Map<String, @JvmSuppressWildcards Any>

    @POST("avatars/{avatarId}/reveal")
    suspend fun revealAvatar(@Path("avatarId") avatarId: String): Map<String, @JvmSuppressWildcards Any>

    @POST("worlds/{worldId}/requests/{requestId}/review")
    suspend fun reviewEntry(
        @Path("worldId") worldId: String,
        @Path("requestId") requestId: String,
        @Body body: Map<String, String>
    ): Map<String, @JvmSuppressWildcards Any>

    // Celestial Game PaaS
    @GET("games")
    suspend fun listGames(): GamesListResponse

    @POST("games")
    suspend fun deployGame(@Body body: Map<String, @JvmSuppressWildcards Any>): Map<String, @JvmSuppressWildcards Any>

    @POST("games/{gameId}/win")
    suspend fun recordGameWin(@Path("gameId") gameId: String, @Body body: Map<String, @JvmSuppressWildcards Any>): GameWinResponse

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
}

object ApiClient {
    var apiOrigin: String = "http://192.168.1.107:4000"
        private set

    @Volatile
    var authToken: String? = null

    @Volatile
    var service: GodsTalesApi = createService(apiOrigin)
        private set

    fun updateBaseUrl(newUrl: String) {
        var cleaned = newUrl.trim().removeSuffix("/")
        if (cleaned.isNotBlank()) {
            if (!cleaned.startsWith("http://") && !cleaned.startsWith("https://")) {
                cleaned = "https://$cleaned"
            }
            apiOrigin = cleaned
            service = createService(apiOrigin)
        }
    }

    fun resolveMediaUrl(url: String?): String {
        val raw = url?.trim().orEmpty()
        if (raw.isEmpty()) return ""
        return if (raw.startsWith("/api/")) "$apiOrigin$raw" else raw
    }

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

    private fun createService(origin: String): GodsTalesApi {
        val baseUrl = if (origin.endsWith("/api")) "$origin/" else if (origin.endsWith("/api/")) origin else "$origin/api/"
        return Retrofit.Builder()
            .baseUrl(baseUrl)
            .client(client)
            .addConverterFactory(GsonConverterFactory.create())
            .build()
            .create(GodsTalesApi::class.java)
    }
}
