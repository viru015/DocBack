package com.docback.service;

import com.docback.exception.BadRequestException;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Service;

/**
 * Performs non-destructive binary signature and executable/script header inspection
 * on validated document payloads before upload or backup restoration.
 */
@Service
@ConditionalOnProperty(name = "docback.scan.clamav-enabled", havingValue = "false", matchIfMissing = true)
public class StructuralFileScanService implements FileScanService {

    private static final int HEADER_INSPECTION_BYTES = 4096;

    @Override
    public ScanResult scan(String fileName, String mimeType, byte[] bytes) {
        if (bytes == null || bytes.length == 0) {
            throw new BadRequestException("File content cannot be empty.");
        }
        return scanHeader(bytes, Math.min(bytes.length, HEADER_INSPECTION_BYTES));
    }

    @Override
    public ScanResult scanFile(String fileName, String mimeType, Path file) {
        byte[] header = new byte[HEADER_INSPECTION_BYTES];
        int read = 0;
        try (InputStream in = Files.newInputStream(file)) {
            int n;
            while (read < HEADER_INSPECTION_BYTES
                    && (n = in.read(header, read, HEADER_INSPECTION_BYTES - read)) != -1) {
                read += n;
            }
        } catch (IOException ex) {
            throw new BadRequestException("Unable to read file content for scanning.");
        }
        if (read == 0) {
            throw new BadRequestException("File content cannot be empty.");
        }
        return scanHeader(header, read);
    }

    private ScanResult scanHeader(byte[] bytes, int length) {
        // Reject common executable/script polyglot headers at offset 0 regardless of extension
        if (length >= 2 && bytes[0] == 'M' && bytes[1] == 'Z') {
            throw new BadRequestException("Executable PE payload rejected.");
        }
        if (length >= 4
                && bytes[0] == 0x7F
                && bytes[1] == 'E'
                && bytes[2] == 'L'
                && bytes[3] == 'F') {
            throw new BadRequestException("Executable ELF payload rejected.");
        }
        if (length >= 2 && bytes[0] == '#' && bytes[1] == '!') {
            throw new BadRequestException("Script payload rejected.");
        }

        String prefix = new String(bytes, 0, length, StandardCharsets.US_ASCII).toLowerCase();
        if (prefix.contains("<script")
                || prefix.contains("<!doctype html")
                || prefix.contains("<html")
                || prefix.contains("<svg")
                || prefix.contains("<?php")) {
            throw new BadRequestException("Active HTML/SVG script payload rejected.");
        }

        return new ScanResult(true, "structural-clean");
    }
}
