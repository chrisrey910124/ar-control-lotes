package com.example.data.remote

import retrofit2.Response
import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.POST
import retrofit2.http.PUT
import retrofit2.http.Path
import retrofit2.http.Query

interface ArControlLotesApiService {

    @GET("projects")
    suspend fun getProjects(): Response<List<ProjectDto>>

    @GET("lots")
    suspend fun getLots(@Query("projectId") projectId: Long? = null): Response<List<LotDto>>

    @GET("lots/{id}")
    suspend fun getLotById(@Path("id") lotId: Long): Response<LotDto>

    @PUT("lots/{id}/status")
    suspend fun updateLotStatus(
        @Path("id") lotId: Long,
        @Body statusPayload: Map<String, String>
    ): Response<LotDto>

    @GET("clients")
    suspend fun getClients(): Response<List<ClientDto>>

    @POST("clients")
    suspend fun createClient(@Body client: ClientDto): Response<ClientDto>

    @GET("quotes")
    suspend fun getQuotes(): Response<List<QuoteDto>>

    @POST("quotes")
    suspend fun createQuote(@Body quote: QuoteDto): Response<QuoteDto>

    @GET("reservations")
    suspend fun getReservations(): Response<List<ReservationDto>>

    @POST("reservations")
    suspend fun createReservation(@Body reservation: ReservationDto): Response<ReservationDto>

    @GET("payments")
    suspend fun getPayments(): Response<List<PaymentDto>>

    @POST("payments")
    suspend fun registerPayment(@Body payment: PaymentDto): Response<PaymentDto>

    @GET("commissions")
    suspend fun getCommissions(@Query("advisor") advisor: String? = null): Response<List<AdvisorCommissionDto>>

    @POST("sync/batch")
    suspend fun syncBatch(@Body request: SyncBatchRequest): Response<SyncBatchResponse>

    // Supabase PostgreSQL Atomic RPCs
    @POST("rpc/create_reservation_atomic")
    suspend fun createReservationAtomic(@Body request: AtomicReservationRpcRequest): Response<RpcActionResponse>

    @POST("rpc/create_sale_atomic")
    suspend fun createSaleAtomic(@Body request: AtomicSaleRpcRequest): Response<RpcActionResponse>

    @POST("rpc/register_payment_atomic")
    suspend fun registerPaymentAtomic(@Body request: AtomicPaymentRpcRequest): Response<RpcActionResponse>
}
