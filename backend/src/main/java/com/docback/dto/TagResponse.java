package com.docback.dto;

import java.time.OffsetDateTime;
import java.util.UUID;

public record TagResponse(
        UUID id,
        String name,
        String color,
        long documentCount,
        OffsetDateTime createdAt,
        OffsetDateTime updatedAt) {
}
