package com.docback.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.UUID;

public record FolderCreateRequest(
        @NotBlank(message = "Folder name is required")
        @Size(min = 1, max = 120, message = "Folder name must be between 1 and 120 characters")
        String name,

        @Size(max = 500, message = "Description must be at most 500 characters")
        String description,

        @Pattern(
                regexp = "blue|teal|indigo|amber|slate",
                message = "Color must be blue, teal, indigo, amber, or slate")
        String color,

        UUID parentFolderId) {
}
