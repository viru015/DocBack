package com.docback.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.OffsetDateTime;
import java.util.UUID;

public record ReminderCreateRequest(
        @NotBlank(message = "Reminder title is required")
        @Size(min = 2, max = 255, message = "Title must be between 2 and 255 characters")
        String title,

        @NotBlank(message = "Reminder type is required")
        @Pattern(
                regexp = "Exam & Academic|Document Renewal|Scholarship & Aid|Career & Internship|Fee Deadline|General",
                message = "Invalid reminder type")
        String reminderType,

        @NotNull(message = "Due date and time are required")
        OffsetDateTime dueAt,

        UUID documentId,

        @Size(max = 2000, message = "Notes must be at most 2000 characters")
        String notes) {
}
