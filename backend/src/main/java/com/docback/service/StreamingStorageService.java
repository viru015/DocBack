package com.docback.service;

import java.nio.file.Path;

/**
 * Optional streaming extension of {@link StorageService} for large backup/restore transfers
 * that read and write directly against disk temp files rather than buffering in heap memory.
 */
public interface StreamingStorageService extends StorageService {

    /**
     * Streams a local file directly to private storage without buffering the full object in memory.
     */
    void uploadFile(String bucket, String objectPath, String contentType, Path sourceFile);

    /**
     * Streams an object from private storage directly into {@code targetFile}, aborting if the
     * received byte count exceeds {@code maxBytes}.
     */
    void downloadObjectToFile(String bucket, String objectPath, Path targetFile, long maxBytes);
}
