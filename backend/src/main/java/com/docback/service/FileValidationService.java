package com.docback.service;

import com.docback.config.DocBackProperties;
import com.docback.exception.BadRequestException;
import java.io.BufferedOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.DigestInputStream;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.Locale;
import java.util.Set;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

/**
 * Performs strict backend validation of uploaded files:
 * size bounds, safe filenames, declared MIME types, and magic-byte signature verification.
 */
@Service
public class FileValidationService {

    private static final Set<String> ALLOWED_EXTENSIONS = Set.of("PDF", "JPG", "JPEG", "PNG");

    private final DocBackProperties properties;

    public FileValidationService(DocBackProperties properties) {
        this.properties = properties;
    }

    public ValidatedUpload validate(MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new BadRequestException("A non-empty file is required.");
        }
        long maxBytes = properties.getUpload().getMaxFileSizeBytes();
        if (file.getSize() > maxBytes) {
            throw new BadRequestException(maxSizeMessage(maxBytes));
        }

        String safeFileName = sanitizeFileName(file.getOriginalFilename());
        String ext = extractExtension(safeFileName);
        if (!ALLOWED_EXTENSIONS.contains(ext)) {
            throw new BadRequestException("Unsupported file type. Allowed formats: PDF, JPG, JPEG, PNG.");
        }

        byte[] bytes;
        try (java.io.InputStream is = file.getInputStream();
             java.io.ByteArrayOutputStream baos = new java.io.ByteArrayOutputStream()) {
            byte[] buffer = new byte[8192];
            long total = 0L;
            int read;
            while ((read = is.read(buffer)) != -1) {
                total += read;
                if (total > maxBytes) {
                    throw new BadRequestException(maxSizeMessage(maxBytes));
                }
                baos.write(buffer, 0, read);
            }
            bytes = baos.toByteArray();
        } catch (IOException ex) {
            throw new BadRequestException("Unable to read uploaded file content.");
        }

        return validateBytes(safeFileName, file.getContentType(), bytes);
    }

    private String maxSizeMessage(long maxBytes) {
        long mb = Math.max(1L, maxBytes / (1024L * 1024L));
        return "File exceeds the maximum allowed size of " + mb + " MB.";
    }

    /**
     * Validates raw file bytes, extension, MIME declaration, size bounds, filename safety, and magic bytes.
     * Shared by both live multipart uploads and backup archive restoration.
     */
    public ValidatedUpload validateBytes(String originalFilename, String declaredMime, byte[] bytes) {
        long maxBytes = properties.getUpload().getMaxFileSizeBytes();
        String safeFileName = sanitizeFileName(originalFilename);
        String ext = extractExtension(safeFileName);
        if (!ALLOWED_EXTENSIONS.contains(ext)) {
            throw new BadRequestException("Unsupported file type. Allowed formats: PDF, JPG, JPEG, PNG.");
        }

        if (bytes == null || bytes.length == 0 || bytes.length > maxBytes) {
            throw new BadRequestException("File size is invalid or exceeds the maximum allowed size.");
        }

        String canonicalMime = verifyMagicBytesAndExtension(ext, declaredMime, bytes, bytes.length);
        String sha256 = sha256Hex(bytes);

        return new ValidatedUpload(safeFileName, ext, canonicalMime, bytes.length, bytes, sha256);
    }

    /**
     * Streams a multipart upload directly to {@code targetFile} while bounding size,
     * computing SHA-256, and validating extension, MIME type, and magic-byte header without buffering
     * the full payload in heap memory.
     */
    public ValidatedFileMeta validateToTempFile(MultipartFile file, Path targetFile) {
        if (file == null || file.isEmpty()) {
            throw new BadRequestException("A non-empty file is required.");
        }
        long maxBytes = properties.getUpload().getMaxFileSizeBytes();
        if (file.getSize() > maxBytes) {
            throw new BadRequestException(maxSizeMessage(maxBytes));
        }

        String safeFileName = sanitizeFileName(file.getOriginalFilename());
        String ext = extractExtension(safeFileName);
        if (!ALLOWED_EXTENSIONS.contains(ext)) {
            throw new BadRequestException("Unsupported file type. Allowed formats: PDF, JPG, JPEG, PNG.");
        }

        MessageDigest digest = newSha256();
        byte[] header = new byte[16];
        int headerLen = 0;
        long total = 0L;

        try (InputStream is = file.getInputStream();
             OutputStream os = new BufferedOutputStream(Files.newOutputStream(targetFile))) {
            byte[] buffer = new byte[8192];
            int read;
            while ((read = is.read(buffer)) != -1) {
                total += read;
                if (total > maxBytes) {
                    throw new BadRequestException(maxSizeMessage(maxBytes));
                }
                if (headerLen < header.length) {
                    int copyLen = Math.min(read, header.length - headerLen);
                    System.arraycopy(buffer, 0, header, headerLen, copyLen);
                    headerLen += copyLen;
                }
                digest.update(buffer, 0, read);
                os.write(buffer, 0, read);
            }
        } catch (IOException ex) {
            throw new BadRequestException("Unable to read uploaded file content.");
        }

        if (total == 0L) {
            throw new BadRequestException("A non-empty file is required.");
        }

        String canonicalMime = verifyMagicBytesAndExtension(ext, file.getContentType(), header, headerLen);
        String sha256 = HexFormat.of().formatHex(digest.digest());
        return new ValidatedFileMeta(safeFileName, ext, canonicalMime, total, sha256);
    }

    /**
     * Validates a file already staged on disk using bounded streaming (no full-file heap allocation).
     */
    public ValidatedFileMeta validateFile(String originalFilename, String declaredMime, Path file) {
        long maxBytes = properties.getUpload().getMaxFileSizeBytes();
        String safeFileName = sanitizeFileName(originalFilename);
        String ext = extractExtension(safeFileName);
        if (!ALLOWED_EXTENSIONS.contains(ext)) {
            throw new BadRequestException("Unsupported file type. Allowed formats: PDF, JPG, JPEG, PNG.");
        }

        MessageDigest digest = newSha256();
        byte[] header = new byte[16];
        int headerLen = 0;
        long total = 0L;

        try (DigestInputStream is = new DigestInputStream(Files.newInputStream(file), digest)) {
            byte[] buffer = new byte[8192];
            int read;
            while ((read = is.read(buffer)) != -1) {
                total += read;
                if (total > maxBytes) {
                    throw new BadRequestException("File size is invalid or exceeds the maximum allowed size.");
                }
                if (headerLen < header.length) {
                    int copyLen = Math.min(read, header.length - headerLen);
                    System.arraycopy(buffer, 0, header, headerLen, copyLen);
                    headerLen += copyLen;
                }
            }
        } catch (IOException ex) {
            throw new BadRequestException("Unable to read restored file content.");
        }

        if (total == 0L) {
            throw new BadRequestException("File size is invalid or exceeds the maximum allowed size.");
        }

        String canonicalMime = verifyMagicBytesAndExtension(ext, declaredMime, header, headerLen);
        String sha256 = HexFormat.of().formatHex(digest.digest());
        return new ValidatedFileMeta(safeFileName, ext, canonicalMime, total, sha256);
    }

    public String sanitizeFileName(String originalName) {
        if (originalName == null || originalName.isBlank()) {
            throw new BadRequestException("Original filename is missing.");
        }
        // Strip any directory components and disallow traversal characters
        String baseName = originalName.replace("\\", "/");
        int lastSlash = baseName.lastIndexOf('/');
        if (lastSlash >= 0) {
            baseName = baseName.substring(lastSlash + 1);
        }
        baseName = baseName.replaceAll("[\\p{Cntrl}]", "").trim();
        if (baseName.isEmpty() || baseName.contains("..") || baseName.equals(".")) {
            throw new BadRequestException("Filename contains unsafe path characters.");
        }
        if (baseName.length() > 200) {
            baseName = baseName.substring(baseName.length() - 200);
        }
        return baseName;
    }

    private String extractExtension(String fileName) {
        int dot = fileName.lastIndexOf('.');
        if (dot <= 0 || dot == fileName.length() - 1) {
            throw new BadRequestException("File must include a valid extension (.pdf, .jpg, .jpeg, or .png).");
        }
        return fileName.substring(dot + 1).toUpperCase(Locale.ROOT);
    }

    private String verifyMagicBytesAndExtension(String ext, String declaredMime, byte[] bytes, int length) {
        String normalizedMime = declaredMime == null ? "" : declaredMime.toLowerCase(Locale.ROOT).trim();

        if ("PDF".equals(ext)) {
            if (!isPdfSignature(bytes, length)) {
                throw new BadRequestException("File content does not match a valid PDF header.");
            }
            if (!normalizedMime.isEmpty() && !"application/pdf".equals(normalizedMime)
                    && !"application/octet-stream".equals(normalizedMime)) {
                throw new BadRequestException("Declared MIME type does not match PDF file.");
            }
            return "application/pdf";
        }

        if ("PNG".equals(ext)) {
            if (!isPngSignature(bytes, length)) {
                throw new BadRequestException("File content does not match a valid PNG signature.");
            }
            if (!normalizedMime.isEmpty() && !"image/png".equals(normalizedMime)
                    && !"application/octet-stream".equals(normalizedMime)) {
                throw new BadRequestException("Declared MIME type does not match PNG image.");
            }
            return "image/png";
        }

        // JPG / JPEG
        if (!isJpegSignature(bytes, length)) {
            throw new BadRequestException("File content does not match a valid JPEG signature.");
        }
        if (!normalizedMime.isEmpty()
                && !"image/jpeg".equals(normalizedMime)
                && !"image/jpg".equals(normalizedMime)
                && !"application/octet-stream".equals(normalizedMime)) {
            throw new BadRequestException("Declared MIME type does not match JPEG image.");
        }
        return "image/jpeg";
    }

    private boolean isPdfSignature(byte[] bytes, int length) {
        if (length < 5) return false;
        String header = new String(bytes, 0, 5, StandardCharsets.US_ASCII);
        return "%PDF-".equals(header);
    }

    private boolean isPngSignature(byte[] bytes, int length) {
        if (length < 8) return false;
        return (bytes[0] & 0xFF) == 0x89
                && bytes[1] == 0x50
                && bytes[2] == 0x4E
                && bytes[3] == 0x47
                && bytes[4] == 0x0D
                && bytes[5] == 0x0A
                && bytes[6] == 0x1A
                && bytes[7] == 0x0A;
    }

    private boolean isJpegSignature(byte[] bytes, int length) {
        if (length < 3) return false;
        return (bytes[0] & 0xFF) == 0xFF
                && (bytes[1] & 0xFF) == 0xD8
                && (bytes[2] & 0xFF) == 0xFF;
    }

    private MessageDigest newSha256() {
        try {
            return MessageDigest.getInstance("SHA-256");
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 algorithm unavailable", ex);
        }
    }

    private String sha256Hex(byte[] bytes) {
        return HexFormat.of().formatHex(newSha256().digest(bytes));
    }

    public record ValidatedUpload(
            String fileName,
            String fileType,
            String mimeType,
            long fileSizeBytes,
            byte[] bytes,
            String checksumSha256) {
    }

    public record ValidatedFileMeta(
            String fileName,
            String fileType,
            String mimeType,
            long fileSizeBytes,
            String checksumSha256) {
    }
}
