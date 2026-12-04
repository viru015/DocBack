package com.docback.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record CategoryCreateRequest(
        @NotBlank(message = "Category name is required")
        @Size(min = 2, max = 60, message = "Category name must be between 2 and 60 characters")
        String name,

        @Size(max = 300, message = "Description must be at most 300 characters")
        String description) {
}
