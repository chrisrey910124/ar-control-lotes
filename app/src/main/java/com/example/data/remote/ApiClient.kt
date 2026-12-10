package com.example.data.remote

import okhttp3.Interceptor
import okhttp3.OkHttpClient
import okhttp3.logging.HttpLoggingInterceptor
import retrofit2.Retrofit
import retrofit2.converter.moshi.MoshiConverterFactory
import java.util.concurrent.TimeUnit

/**
 * ============================================================================
 * GUÍA DE CONEXIÓN CON SUPABASE / POSTGRESQL (POST-EXPORTACIÓN O APK)
 * ============================================================================
 *
 * Para conectar AR CONTROL LOTES con tu proyecto de Supabase:
 *
 * 1. Obtén tus credenciales en el panel de Supabase:
 *    - URL del Proyecto: https://<project-ref>.supabase.co/rest/v1/
 *    - Clave Pública Anónima: eyJhbGciOi... (anon public key)
 *
 * 2. Reemplaza 'SUPABASE_REST_URL' y 'SUPABASE_ANON_KEY' a continuación:
 */
object ApiClient {

    // URL OFICIAL DE SUPABASE (AR CONTROL LOTES):
    const val SUPABASE_REST_URL = "https://sjjpdgdoexavpmugwhcb.supabase.co/rest/v1/"

    // SUPABASE ANON KEY OFICIAL:
    const val SUPABASE_ANON_KEY = "sb_publishable_5JnL3fqkeqiRw7ecWscxiA_bOcO3jG_"

    // URL por defecto para pruebas y modo Offline-First
    private const val DEFAULT_BASE_URL = "https://api.arcontrolinteligente.com/v1/"

    private val loggingInterceptor = HttpLoggingInterceptor().apply {
        level = HttpLoggingInterceptor.Level.BASIC
    }

    /**
     * Interceptor que inyecta automáticamente los encabezados requeridos por Supabase
     * (apikey y Authorization Bearer) cuando se activan las credenciales reales.
     */
    private val supabaseAuthInterceptor = Interceptor { chain ->
        val original = chain.request()
        val requestBuilder = original.newBuilder()

        if (SUPABASE_ANON_KEY != "your-supabase-anon-key-here") {
            requestBuilder.header("apikey", SUPABASE_ANON_KEY)
            requestBuilder.header("Authorization", "Bearer $SUPABASE_ANON_KEY")
        }

        requestBuilder.header("Content-Type", "application/json")
        requestBuilder.header("Prefer", "return=representation")
        chain.proceed(requestBuilder.build())
    }

    private val okHttpClient = OkHttpClient.Builder()
        .addInterceptor(supabaseAuthInterceptor)
        .addInterceptor(loggingInterceptor)
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(15, TimeUnit.SECONDS)
        .writeTimeout(15, TimeUnit.SECONDS)
        .build()

    val apiService: ArControlLotesApiService by lazy {
        val targetUrl = if (SUPABASE_REST_URL.contains("your-project-ref")) {
            DEFAULT_BASE_URL
        } else {
            SUPABASE_REST_URL
        }

        Retrofit.Builder()
            .baseUrl(targetUrl)
            .client(okHttpClient)
            .addConverterFactory(MoshiConverterFactory.create())
            .build()
            .create(ArControlLotesApiService::class.java)
    }
}
