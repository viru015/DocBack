package com.docback.dto;

import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.util.UUID;

public record DocumentUpdateRequest(
        @Size(min = 1, max = 255, message = "Title must be between 1 and 255 characters")
        String title,

        UUID categoryId,
        UUID folderId,
        Boolean clearFolder,
        LocalDate issueDate,
        LocalDate expiryDate,
        Boolean clearIssueDate,
        Boolean clearExpiryDate,

        @Size(max = 2000, message = "Description must be at most 2000 characters")
        String description) {
}
