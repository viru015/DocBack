package com.docback.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.docback.exception.BadRequestException;
import java.nio.charset.StandardCharsets;
import org.junit.jupiter.api.Test;

class StructuralFileScanServiceTest {

    private final StructuralFileScanService scanService = new StructuralFileScanService();

    @Test
    void acceptsCleanDocumentPayload() {
        byte[] cleanPdf = "%PDF-1.7\n1 0 obj\n<< /Type /Catalog >>\nendobj\n".getBytes(StandardCharsets.US_ASCII);
        FileScanService.ScanResult result = scanService.scan("transcript.pdf", "application/pdf", cleanPdf);
        assertThat(result.clean()).isTrue();
    }

    @Test
    void rejectsExecutablePeElfShebangAndScriptPolyglotPayloads() {
        assertThatThrownBy(() -> scanService.scan("evil.pdf", "application/pdf", new byte[]{'M', 'Z', 0x00, 0x01}))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("PE");

        assertThatThrownBy(() -> scanService.scan("evil.png", "image/png", new byte[]{0x7F, 'E', 'L', 'F', 1}))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("ELF");

        assertThatThrownBy(() -> scanService.scan("evil.jpg", "image/jpeg", "#!/bin/sh\necho hi".getBytes(StandardCharsets.US_ASCII)))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("Script");

        assertThatThrownBy(() -> scanService.scan("xss.pdf", "application/pdf", "%PDF-1.7<script>alert(1)</script>".getBytes(StandardCharsets.US_ASCII)))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("HTML/SVG script");
    }
}
