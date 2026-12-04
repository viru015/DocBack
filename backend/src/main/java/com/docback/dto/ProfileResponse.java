package com.docback.dto;

import java.time.OffsetDateTime;
import java.util.Map;
import java.util.UUID;

public record ProfileResponse(
        UUID id,
        String fullName,
        String email,
        String educationLevel,
        String institution,
        String academicYear,
        String studentIdLabel,
        long storageQuotaBytes,
        long storageUsedBytes,
        Map<String, Object> notificationPreferences,
        OffsetDateTime updatedAt) {
}
