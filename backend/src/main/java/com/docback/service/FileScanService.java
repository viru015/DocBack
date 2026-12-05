package com.docback.service;

import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;

/**
 * Security hook for scanning uploaded and restored file payloads before persistence or storage.
 * Configured with structural/signature inspection by default and designed to integrate
 * an external daemon (e.g. ClamAV INSTREAM) in production deployments.
 */
public interface FileScanService {

    ScanResult scan(String fileName, String mimeType, byte[] bytes);

    default ScanResult scanFile(String fileName, String mimeType, Path file) {
        try (InputStream in = Files.newInputStream(file)) {
            return scan(fileName, mimeType, in.readAllBytes());
        } catch (IOException ex) {
            throw new com.docback.exception.BadRequestException("Unable to read file content for scanning.");
        }
    }

    record ScanResult(boolean clean, String detail) {
    }
}
