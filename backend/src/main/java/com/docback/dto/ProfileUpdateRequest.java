package com.docback.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.Map;

public record ProfileUpdateRequest(
        @NotBlank(message = "Full name is required")
        @Size(min = 2, max = 120, message = "Full name must be between 2 and 120 characters")
        String fullName,

        @NotBlank(message = "Education level is required")
        @Pattern(
                regexp = "High School|Undergraduate|Postgraduate|Doctoral",
                message = "Education level must be High School, Undergraduate, Postgraduate, or Doctoral")
        String educationLevel,

        @Size(max = 200, message = "Institution must be at most 200 characters")
        String institution,

        @Size(max = 120, message = "Academic year must be at most 120 characters")
        String academicYear,

        @Size(max = 80, message = "Student ID label must be at most 80 characters")
        String studentIdLabel,

        Map<String, Object> notificationPreferences) {
}
