package com.docback.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.docback.config.DocBackProperties;
import com.docback.exception.BadRequestException;
import java.nio.charset.StandardCharsets;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;

class FileValidationServiceTest {

    private FileValidationService service;

    @BeforeEach
    void setUp() {
        DocBackProperties props = new DocBackProperties();
        service = new FileValidationService(props);
    }

    @Test
    void acceptsValidPdfFile() {
        byte[] pdfBytes = "%PDF-1.7\n1 0 obj\n".getBytes(StandardCharsets.US_ASCII);
        MockMultipartFile file = new MockMultipartFile(
                "file", "marksheet.pdf", "application/pdf", pdfBytes);

        FileValidationService.ValidatedUpload result = service.validate(file);

        assertThat(result.fileType()).isEqualTo("PDF");
        assertThat(result.mimeType()).isEqualTo("application/pdf");
        assertThat(result.fileName()).isEqualTo("marksheet.pdf");
        assertThat(result.checksumSha256()).hasSize(64);
    }

    @Test
    void acceptsValidPngFile() {
        byte[] pngBytes = new byte[]{(byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00};
        MockMultipartFile file = new MockMultipartFile(
                "file", "id-card.png", "image/png", pngBytes);

        FileValidationService.ValidatedUpload result = service.validate(file);

        assertThat(result.fileType()).isEqualTo("PNG");
        assertThat(result.mimeType()).isEqualTo("image/png");
    }

    @Test
    void rejectsSpoofedMimeContent() {
        byte[] textBytes = "not really a pdf".getBytes(StandardCharsets.UTF_8);
        MockMultipartFile file = new MockMultipartFile(
                "file", "fake.pdf", "application/pdf", textBytes);

        assertThatThrownBy(() -> service.validate(file))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("PDF header");
    }

    @Test
    void rejectsUnsupportedExtension() {
        MockMultipartFile file = new MockMultipartFile(
                "file", "script.sh", "text/plain", "#!/bin/sh".getBytes(StandardCharsets.UTF_8));

        assertThatThrownBy(() -> service.validate(file))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("Unsupported file type");
    }

    @Test
    void rejectsOversizedFileUsingConfiguredTenMbDefaultAndCustomBounds() {
        byte[] elevenMb = new byte[10 * 1024 * 1024 + 1024];
        elevenMb[0] = '%';
        elevenMb[1] = 'P';
        elevenMb[2] = 'D';
        elevenMb[3] = 'F';
        elevenMb[4] = '-';
        MockMultipartFile overDefault = new MockMultipartFile(
                "file", "over-default.pdf", "application/pdf", elevenMb);

        assertThatThrownBy(() -> service.validate(overDefault))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("10 MB");

        DocBackProperties smallLimit = new DocBackProperties();
        smallLimit.getUpload().setMaxFileSizeBytes(10L);
        FileValidationService strictService = new FileValidationService(smallLimit);

        byte[] pdfBytes = "%PDF-1.7\n1 0 obj\n".getBytes(StandardCharsets.US_ASCII);
        MockMultipartFile file = new MockMultipartFile(
                "file", "large.pdf", "application/pdf", pdfBytes);

        assertThatThrownBy(() -> strictService.validate(file))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("maximum allowed size");
    }

    @Test
    void rejectsTraversalFilename() {
        assertThatThrownBy(() -> service.sanitizeFileName(".."))
                .isInstanceOf(BadRequestException.class);
    }
}
