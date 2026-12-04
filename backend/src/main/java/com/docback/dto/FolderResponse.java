package com.docback.dto;

import java.time.OffsetDateTime;
import java.util.UUID;

public record FolderResponse(
        UUID id,
        UUID parentFolderId,
        String name,
        String description,
        String color,
        long documentCount,
        OffsetDateTime createdAt,
        OffsetDateTime updatedAt) {
}
