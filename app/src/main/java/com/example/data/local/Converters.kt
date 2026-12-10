package com.example.data.local

import androidx.room.TypeConverter
import com.example.data.model.LotStatus
import com.example.data.model.SyncStatus

class Converters {
    @TypeConverter
    fun fromLotStatus(status: LotStatus?): String {
        return status?.name ?: LotStatus.AVAILABLE.name
    }

    @TypeConverter
    fun toLotStatus(value: String?): LotStatus {
        return try {
            if (value != null) LotStatus.valueOf(value) else LotStatus.AVAILABLE
        } catch (e: Exception) {
            LotStatus.AVAILABLE
        }
    }

    @TypeConverter
    fun fromSyncStatus(status: SyncStatus?): String {
        return status?.name ?: SyncStatus.SYNCED.name
    }

    @TypeConverter
    fun toSyncStatus(value: String?): SyncStatus {
        return try {
            if (value != null) SyncStatus.valueOf(value) else SyncStatus.SYNCED
        } catch (e: Exception) {
            SyncStatus.SYNCED
        }
    }
}
