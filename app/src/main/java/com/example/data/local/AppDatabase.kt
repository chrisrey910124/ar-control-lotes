package com.example.data.local

import android.content.Context
import androidx.room.Database
import androidx.room.Room
import androidx.room.RoomDatabase
import androidx.room.TypeConverters
import com.example.data.model.AdvisorCommission
import com.example.data.model.Client
import com.example.data.model.Lot
import com.example.data.model.Payment
import com.example.data.model.Project
import com.example.data.model.Quote
import com.example.data.model.Reservation
import com.example.data.model.Stage

@Database(
    entities = [
        Project::class,
        Stage::class,
        Lot::class,
        Client::class,
        Quote::class,
        Payment::class,
        Reservation::class,
        AdvisorCommission::class
    ],
    version = 3,
    exportSchema = false
)
@TypeConverters(Converters::class)
abstract class AppDatabase : RoomDatabase() {
    abstract fun projectDao(): ProjectDao
    abstract fun stageDao(): StageDao
    abstract fun lotDao(): LotDao
    abstract fun clientDao(): ClientDao
    abstract fun quoteDao(): QuoteDao
    abstract fun paymentDao(): PaymentDao
    abstract fun reservationDao(): ReservationDao
    abstract fun advisorCommissionDao(): AdvisorCommissionDao

    companion object {
        @Volatile
        private var INSTANCE: AppDatabase? = null

        fun getInstance(context: Context): AppDatabase {
            return INSTANCE ?: synchronized(this) {
                val instance = Room.databaseBuilder(
                    context.applicationContext,
                    AppDatabase::class.java,
                    "ar_control_lotes.db"
                )
                .fallbackToDestructiveMigration(dropAllTables = true)
                .build()
                INSTANCE = instance
                instance
            }
        }
    }
}
