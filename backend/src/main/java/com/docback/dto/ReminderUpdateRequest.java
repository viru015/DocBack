package com.docback.dto;

import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.OffsetDateTime;
import java.util.UUID;

public record ReminderUpdateRequest(
        @Size(min = 2, max = 255, message = "Title must be between 2 and 255 characters")
        String title,

        @Pattern(
                regexp = "Exam & Academic|Document Renewal|Scholarship & Aid|Career & Internship|Fee Deadline|General",
                message = "Invalid reminder type")
        String reminderType,

        OffsetDateTime dueAt,
        UUID documentId,
        Boolean clearDocument,
        Boolean completed,

        @Size(max = 2000, message = "Notes must be at most 2000 characters")
        String notes) {
}
