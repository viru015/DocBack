package com.docback.dto;

import java.time.OffsetDateTime;

public record SignedDownloadResponse(
        String signedUrl,
        int expiresInSeconds,
        OffsetDateTime expiresAt,
        String fileName) {
}
