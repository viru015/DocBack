package com.docback.dto;

import java.util.UUID;

public record TagSummary(
        UUID id,
        String name,
        String color) {
}
