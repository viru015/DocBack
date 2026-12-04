package com.docback.dto;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

public record DocumentResponse(
        UUID id,
        UUID folderId,
        String folderName,
        UUID categoryId,
        String categoryName,
        String title,
        String fileName,
        String fileType,
        String mimeType,
        long fileSizeBytes,
        Integer pageCount,
        LocalDate issueDate,
        LocalDate expiryDate,
        String description,
        boolean archived,
        List<TagSummary> tags,
        OffsetDateTime uploadedAt,
        OffsetDateTime updatedAt) {
}
