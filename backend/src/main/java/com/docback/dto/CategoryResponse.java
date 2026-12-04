package com.docback.dto;

import java.time.OffsetDateTime;
import java.util.UUID;

public record CategoryResponse(
        UUID id,
        String name,
        String slug,
        String description,
        boolean system,
        long documentCount,
        OffsetDateTime createdAt) {
}
