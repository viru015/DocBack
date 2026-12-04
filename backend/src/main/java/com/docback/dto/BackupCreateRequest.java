package com.docback.dto;

import jakarta.validation.constraints.Size;

public record BackupCreateRequest(
        @Size(max = 255, message = "Backup name must be at most 255 characters")
        String name) {
}
