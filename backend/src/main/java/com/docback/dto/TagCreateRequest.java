package com.docback.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record TagCreateRequest(
        @NotBlank(message = "Tag name is required")
        @Size(min = 1, max = 50, message = "Tag name must be between 1 and 50 characters")
        String name,

        @Pattern(
                regexp = "blue|teal|indigo|amber|slate",
                message = "Color must be blue, teal, indigo, amber, or slate")
        String color) {
}
