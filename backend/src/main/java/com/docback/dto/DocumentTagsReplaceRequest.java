package com.docback.dto;

import jakarta.validation.constraints.NotNull;
import java.util.List;
import java.util.UUID;

public record DocumentTagsReplaceRequest(
        @NotNull(message = "tagIds list is required")
        List<UUID> tagIds) {
}
