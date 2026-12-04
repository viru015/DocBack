package com.docback.service;

import java.time.OffsetDateTime;

/**
 * Backend-only abstraction over private Supabase Storage buckets.
 */
public interface StorageService {

    void uploadObject(String bucket, String objectPath, String contentType, byte[] data);

    byte[] downloadObject(String bucket, String objectPath);

    SignedUrlResult createSignedDownloadUrl(String bucket, String objectPath, int expiresInSeconds);

    void deleteObject(String bucket, String objectPath);

    record SignedUrlResult(String signedUrl, OffsetDateTime expiresAt) {
    }
}
