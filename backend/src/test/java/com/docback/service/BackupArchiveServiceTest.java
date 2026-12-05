package com.docback.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.docback.entity.Category;
import com.docback.entity.Document;
import com.docback.entity.Folder;
import com.docback.exception.BadRequestException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import java.util.zip.ZipOutputStream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class BackupArchiveServiceTest {

    private BackupArchiveService service;

    @BeforeEach
    void setUp() {
        service = new BackupArchiveService(new ObjectMapper());
    }

    @Test
    void createsAndValidatesArchiveWithManifest() throws Exception {
        UUID userId = UUID.randomUUID();
        UUID docId = UUID.randomUUID();
        UUID catId = UUID.randomUUID();

        Folder folder = new Folder();
        folder.setId(UUID.randomUUID());
        folder.setName("Transcripts");
        folder.setColor("blue");

        Category cat = new Category();
        cat.setId(catId);
        cat.setName("Academic");
        cat.setSlug("academic");

        Document doc = new Document();
        doc.setId(docId);
        doc.setUserId(userId);
        doc.setCategoryId(catId);
        doc.setTitle("Semester 1 Marksheet");
        doc.setFileName("marksheet.pdf");
        doc.setFileType("PDF");
        doc.setMimeType("application/pdf");
        doc.setFileSizeBytes(12);
        doc.setUploadedAt(OffsetDateTime.now(ZoneOffset.UTC));

        byte[] zip = service.createArchive(
                userId,
                "Test Backup",
                List.of(folder),
                List.of(cat),
                List.of(doc),
                Map.of(docId, "%PDF-1.4\ntest".getBytes(StandardCharsets.US_ASCII)));

        BackupArchiveService.ValidatedArchiveManifest validated =
                service.validateArchiveForRestore(zip, userId);

        assertThat(validated.manifestVersion()).isEqualTo(BackupArchiveService.MANIFEST_VERSION);
        assertThat(validated.fileEntries()).containsExactly("files/" + docId + "_marksheet.pdf");
    }

    @Test
    void rejectsPathTraversalInZipEntries() throws Exception {
        UUID userId = UUID.randomUUID();
        ByteArrayOutputStream baos = new ByteArrayOutputStream();
        try (ZipOutputStream zos = new ZipOutputStream(baos)) {
            zos.putNextEntry(new ZipEntry("../evil.txt"));
            zos.write("bad".getBytes(StandardCharsets.UTF_8));
            zos.closeEntry();
        }

        assertThatThrownBy(() -> service.validateArchiveForRestore(baos.toByteArray(), userId))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("unsafe path");
    }

    @Test
    void rejectsCrossUserBackupRestore() throws Exception {
        UUID ownerA = UUID.randomUUID();
        UUID ownerB = UUID.randomUUID();
        byte[] zip = service.createArchive(ownerA, "User A Backup", List.of(), List.of(), List.of(), Map.of());

        assertThatThrownBy(() -> service.validateArchiveForRestore(zip, ownerB))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("different user");
    }

    @Test
    void rejectsZipBombExceedingEntrySizeLimits() throws Exception {
        UUID userId = UUID.randomUUID();
        ByteArrayOutputStream baos = new ByteArrayOutputStream();
        try (ZipOutputStream zos = new ZipOutputStream(baos)) {
            zos.putNextEntry(new ZipEntry("files/" + UUID.randomUUID() + "_huge.pdf"));
            // Compress 21 MB of zeros (exceeds 20 MB per-entry uncompressed limit)
            byte[] block = new byte[1024 * 1024];
            for (int i = 0; i < 21; i++) {
                zos.write(block);
            }
            zos.closeEntry();
        }

        assertThatThrownBy(() -> service.parseAndValidateArchive(baos.toByteArray(), userId))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("exceeds maximum allowed uncompressed size");
    }

    @Test
    void rejectsArchiveMissingReferencedDocumentPayload() throws Exception {
        UUID userId = UUID.randomUUID();
        UUID docId = UUID.randomUUID();
        UUID catId = UUID.randomUUID();

        Document doc = new Document();
        doc.setId(docId);
        doc.setUserId(userId);
        doc.setCategoryId(catId);
        doc.setTitle("Missing File Doc");
        doc.setFileName("missing.pdf");
        doc.setFileType("PDF");
        doc.setMimeType("application/pdf");
        doc.setFileSizeBytes(12);
        doc.setUploadedAt(OffsetDateTime.now(ZoneOffset.UTC));

        // Intentionally omit docId from documentPayloads so ZIP lacks the files/ entry
        byte[] zip = service.createArchive(userId, "Broken Backup", List.of(), List.of(), List.of(doc), Map.of());

        assertThatThrownBy(() -> service.parseAndValidateArchive(zip, userId))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("missing file payload");
    }

    @Test
    void rejectsUnreferencedSmuggledFileEntriesAndCyclicFolders() throws Exception {
        UUID userId = UUID.randomUUID();
        byte[] baseZip = service.createArchive(userId, "Empty", List.of(), List.of(), List.of(), Map.of());

        // Inject extra undeclared file alongside valid manifest.json
        ByteArrayOutputStream tampered = new ByteArrayOutputStream();
        try (java.util.zip.ZipInputStream zis = new java.util.zip.ZipInputStream(new java.io.ByteArrayInputStream(baseZip));
             ZipOutputStream zos = new ZipOutputStream(tampered)) {
            ZipEntry e;
            while ((e = zis.getNextEntry()) != null) {
                zos.putNextEntry(new ZipEntry(e.getName()));
                zos.write(zis.readAllBytes());
                zos.closeEntry();
            }
            zos.putNextEntry(new ZipEntry("files/smuggled.pdf"));
            zos.write("%PDF-1.4\nsmuggled".getBytes(StandardCharsets.US_ASCII));
            zos.closeEntry();
        }

        assertThatThrownBy(() -> service.parseAndValidateArchive(tampered.toByteArray(), userId))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("unreferenced file entries");

        // Reject cyclic self/parent manifest JSON
        String cyclicManifest = """
                {
                  "manifestVersion": "1.0",
                  "userId": "%s",
                  "backupName": "Cyclic",
                  "folders": [
                    { "id": "11111111-1111-1111-1111-111111111111", "name": "A", "color": "blue", "parentFolderId": "11111111-1111-1111-1111-111111111111" }
                  ],
                  "categories": [],
                  "documents": []
                }
                """.formatted(userId);
        ByteArrayOutputStream cyclicZip = new ByteArrayOutputStream();
        try (ZipOutputStream zos = new ZipOutputStream(cyclicZip)) {
            zos.putNextEntry(new ZipEntry("manifest.json"));
            zos.write(cyclicManifest.getBytes(StandardCharsets.UTF_8));
            zos.closeEntry();
        }
        assertThatThrownBy(() -> service.parseAndValidateArchive(cyclicZip.toByteArray(), userId))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("cannot reference itself");
    }

    @Test
    void supportsBackwardCompatibleV1ManifestWithoutTagsOrTagIds() throws Exception {
        UUID userId = UUID.randomUUID();
        UUID catId = UUID.randomUUID();
        UUID docId = UUID.randomUUID();
        byte[] pdfBytes = "%PDF-1.7\nLegacy v1.0 Payload".getBytes(StandardCharsets.US_ASCII);
        String entryPath = "files/" + docId + "_legacy.pdf";
        String checksumSha256 = sha256Hex(pdfBytes);

        String legacyV1Manifest = """
                {
                  "manifestVersion": "1.0",
                  "userId": "%s",
                  "backupName": "Legacy Snapshot",
                  "categories": [
                    { "id": "%s", "name": "Academic", "slug": "academic", "system": true }
                  ],
                  "folders": [],
                  "documents": [
                    {
                      "id": "%s",
                      "title": "Legacy Transcript",
                      "fileName": "legacy.pdf",
                      "fileType": "PDF",
                      "mimeType": "application/pdf",
                      "fileSizeBytes": %d,
                      "checksumSha256": "%s",
                      "categoryId": "%s",
                      "archiveEntryPath": "%s"
                    }
                  ]
                }
                """.formatted(userId, catId, docId, pdfBytes.length, checksumSha256, catId, entryPath);

        ByteArrayOutputStream legacyZip = new ByteArrayOutputStream();
        try (ZipOutputStream zos = new ZipOutputStream(legacyZip)) {
            zos.putNextEntry(new ZipEntry("manifest.json"));
            zos.write(legacyV1Manifest.getBytes(StandardCharsets.UTF_8));
            zos.closeEntry();
            zos.putNextEntry(new ZipEntry(entryPath));
            zos.write(pdfBytes);
            zos.closeEntry();
        }

        BackupArchiveService.ParsedBackupArchive parsed =
                service.parseAndValidateArchive(legacyZip.toByteArray(), userId);

        assertThat(parsed.manifestVersion()).isEqualTo("1.0");
        assertThat(parsed.tags()).isEmpty();
        assertThat(parsed.documents()).hasSize(1);
        assertThat(parsed.documents().get(0).tagIds()).isEmpty();
    }

    @Test
    void streamsArchiveCreationAndValidationToDiskWithinConfiguredBounds() throws Exception {
        UUID userId = UUID.randomUUID();
        UUID docId = UUID.randomUUID();
        UUID catId = UUID.randomUUID();
        byte[] pdfBytes = "%PDF-1.7\nStreamed Backup Payload".getBytes(StandardCharsets.US_ASCII);

        Document doc = new Document();
        doc.setId(docId);
        doc.setUserId(userId);
        doc.setCategoryId(catId);
        doc.setTitle("Streamed Doc");
        doc.setFileName("streamed.pdf");
        doc.setFileType("PDF");
        doc.setMimeType("application/pdf");
        doc.setFileSizeBytes(pdfBytes.length);
        doc.setUploadedAt(OffsetDateTime.now(ZoneOffset.UTC));

        java.nio.file.Path zipFile = java.nio.file.Files.createTempFile("docback-test-stream-", ".zip");
        java.nio.file.Path extractDir = java.nio.file.Files.createTempDirectory("docback-test-extract-");
        try {
            service.createArchiveToFile(
                    zipFile,
                    userId,
                    "Disk Streamed Snapshot",
                    List.of(),
                    List.of(),
                    List.of(),
                    List.of(doc),
                    Map.of(),
                    (d, out) -> out.write(pdfBytes));

            BackupArchiveService.StreamedBackupArchive streamed =
                    service.parseAndValidateArchiveFromFile(zipFile, userId, extractDir, 1024 * 1024);

            assertThat(streamed.documents()).hasSize(1);
            assertThat(streamed.extractedFiles()).containsKey("files/" + docId + "_streamed.pdf");
            assertThat(java.nio.file.Files.readAllBytes(
                    streamed.extractedFiles().get("files/" + docId + "_streamed.pdf"))).isEqualTo(pdfBytes);

            assertThatThrownBy(() -> service.parseAndValidateArchiveFromFile(zipFile, userId, extractDir, 32))
                    .isInstanceOf(BadRequestException.class)
                    .hasMessageContaining("compressed size limit");

            assertThatThrownBy(() -> service.parseAndValidateArchiveFromFile(
                    zipFile, userId, extractDir, 1024 * 1024, 16))
                    .isInstanceOf(BadRequestException.class)
                    .hasMessageContaining("ZIP bomb protection");
        } finally {
            service.deleteTempFileQuietly(zipFile);
            service.deleteTempDirQuietly(extractDir);
        }
    }

    @Test
    void rejectsModifiedDocumentPayloadCorruptedChecksumAndMissingChecksum() throws Exception {
        UUID userId = UUID.randomUUID();
        UUID docId = UUID.randomUUID();
        UUID catId = UUID.randomUUID();
        byte[] originalPdf = "%PDF-1.7\nGenuine Document".getBytes(StandardCharsets.US_ASCII);
        String entryPath = "files/" + docId + "_genuine.pdf";

        Document doc = new Document();
        doc.setId(docId);
        doc.setUserId(userId);
        doc.setCategoryId(catId);
        doc.setTitle("Genuine Doc");
        doc.setFileName("genuine.pdf");
        doc.setFileType("PDF");
        doc.setMimeType("application/pdf");
        doc.setFileSizeBytes(originalPdf.length);
        doc.setUploadedAt(OffsetDateTime.now(ZoneOffset.UTC));

        byte[] genuineZip = service.createArchive(
                userId, "Checksum Archive", List.of(), List.of(), List.of(doc), Map.of(docId, originalPdf));

        // 1. Replace document entry bytes in ZIP while leaving original manifest checksum intact -> must fail
        byte[] modifiedZip = rewriteZipEntry(
                genuineZip,
                entryPath,
                "%PDF-1.7\nTampered Document".getBytes(StandardCharsets.US_ASCII));
        assertThatThrownBy(() -> service.parseAndValidateArchive(modifiedZip, userId))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("checksum mismatch");

        // 2. Replace manifest checksum with corrupted hex -> must fail
        String badChecksumJson = buildManifestJson(userId, catId, docId, entryPath, originalPdf.length, "0".repeat(64));
        byte[] badChecksumZip = rewriteZipEntry(genuineZip, "manifest.json", badChecksumJson.getBytes(StandardCharsets.UTF_8));
        assertThatThrownBy(() -> service.parseAndValidateArchive(badChecksumZip, userId))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("checksum mismatch");

        // 3. Omit/strip checksumSha256 from manifest -> must fail rather than skipping verification
        String missingChecksumJson = """
                {
                  "manifestVersion": "1.0",
                  "userId": "%s",
                  "backupName": "Stripped Checksum",
                  "folders": [],
                  "categories": [],
                  "documents": [
                    {
                      "id": "%s",
                      "title": "Genuine Doc",
                      "fileName": "genuine.pdf",
                      "fileType": "PDF",
                      "mimeType": "application/pdf",
                      "fileSizeBytes": %d,
                      "categoryId": "%s",
                      "archiveEntryPath": "%s"
                    }
                  ]
                }
                """.formatted(userId, docId, originalPdf.length, catId, entryPath);
        byte[] missingChecksumZip = rewriteZipEntry(
                genuineZip, "manifest.json", missingChecksumJson.getBytes(StandardCharsets.UTF_8));
        assertThatThrownBy(() -> service.parseAndValidateArchive(missingChecksumZip, userId))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("missing a valid SHA-256 checksum");
    }

    private String buildManifestJson(
            UUID userId,
            UUID catId,
            UUID docId,
            String entryPath,
            int fileSizeBytes,
            String checksumSha256) {
        return """
                {
                  "manifestVersion": "1.0",
                  "userId": "%s",
                  "backupName": "Checksum Test",
                  "folders": [],
                  "categories": [],
                  "documents": [
                    {
                      "id": "%s",
                      "title": "Genuine Doc",
                      "fileName": "genuine.pdf",
                      "fileType": "PDF",
                      "mimeType": "application/pdf",
                      "fileSizeBytes": %d,
                      "checksumSha256": "%s",
                      "categoryId": "%s",
                      "archiveEntryPath": "%s"
                    }
                  ]
                }
                """.formatted(userId, docId, fileSizeBytes, checksumSha256, catId, entryPath);
    }

    private byte[] rewriteZipEntry(byte[] zipBytes, String targetEntry, byte[] replacementBytes) throws Exception {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        try (ZipInputStream zis = new ZipInputStream(new ByteArrayInputStream(zipBytes), StandardCharsets.UTF_8);
             ZipOutputStream zos = new ZipOutputStream(out, StandardCharsets.UTF_8)) {
            ZipEntry entry;
            while ((entry = zis.getNextEntry()) != null) {
                byte[] bytes = targetEntry.equals(entry.getName()) ? replacementBytes : zis.readAllBytes();
                zos.putNextEntry(new ZipEntry(entry.getName()));
                zos.write(bytes);
                zos.closeEntry();
            }
        }
        return out.toByteArray();
    }

    private String sha256Hex(byte[] bytes) throws Exception {
        return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));
    }
}
