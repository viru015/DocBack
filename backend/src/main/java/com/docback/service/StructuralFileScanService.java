package com.docback.service;

import com.docback.exception.BadRequestException;
import java.nio.charset.StandardCharsets;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Service;

/**
 * Performs non-destructive binary signature and executable/script header inspection
 * on validated document payloads before upload or backup restoration.
 */
@Service
@ConditionalOnProperty(name = "docback.scan.clamav-enabled", havingValue = "false", matchIfMissing = true)
public class StructuralFileScanService implements FileScanService {

    @Override
    public ScanResult scan(String fileName, String mimeType, byte[] bytes) {
        if (bytes == null || bytes.length == 0) {
            throw new BadRequestException("File content cannot be empty.");
        }

        // Reject common executable/script polyglot headers at offset 0 regardless of extension
        if (bytes.length >= 2 && bytes[0] == 'M' && bytes[1] == 'Z') {
            throw new BadRequestException("Executable PE payload rejected.");
        }
        if (bytes.length >= 4
                && bytes[0] == 0x7F
                && bytes[1] == 'E'
                && bytes[2] == 'L'
                && bytes[3] == 'F') {
            throw new BadRequestException("Executable ELF payload rejected.");
        }
        if (bytes.length >= 2 && bytes[0] == '#' && bytes[1] == '!') {
            throw new BadRequestException("Script payload rejected.");
        }

        String prefix = new String(
                bytes,
                0,
                Math.min(bytes.length, 64),
                StandardCharsets.US_ASCII).toLowerCase();
        if (prefix.contains("<script") || prefix.contains("<!doctype html") || prefix.contains("<svg")) {
            throw new BadRequestException("Active HTML/SVG script payload rejected.");
        }

        return new ScanResult(true, "structural-clean");
    }
}
