package com.docback.dto;

import java.time.OffsetDateTime;
import java.util.Map;
import java.util.UUID;

public record ActivityLogResponse(
        UUID id,
        String entityType,
        UUID entityId,
        String action,
        Map<String, Object> metadata,
        OffsetDateTime createdAt) {
}
