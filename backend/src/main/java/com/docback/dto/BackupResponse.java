package com.docback.dto;

import java.time.OffsetDateTime;
import java.util.UUID;

public record BackupResponse(
        UUID id,
        String name,
        String status,
        String format,
        int documentCount,
        int folderCount,
        long totalSizeBytes,
        String errorMessage,
        OffsetDateTime completedAt,
        OffsetDateTime createdAt) {
}
