package com.docback.dto;

import java.time.OffsetDateTime;
import java.util.UUID;

public record ReminderResponse(
        UUID id,
        UUID documentId,
        String documentTitle,
        String title,
        String reminderType,
        OffsetDateTime dueAt,
        boolean completed,
        OffsetDateTime completedAt,
        String notes,
        OffsetDateTime createdAt,
        OffsetDateTime updatedAt) {
}
