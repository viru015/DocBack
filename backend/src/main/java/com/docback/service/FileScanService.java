package com.docback.service;

/**
 * Security hook for scanning uploaded and restored file payloads before persistence or storage.
 * Configured with structural/signature inspection by default and designed to integrate
 * an external daemon (e.g. ClamAV INSTREAM) in production deployments.
 */
public interface FileScanService {

    ScanResult scan(String fileName, String mimeType, byte[] bytes);

    record ScanResult(boolean clean, String detail) {
    }
}
