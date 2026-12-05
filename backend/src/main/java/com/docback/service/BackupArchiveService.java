package com.docback.service;

import com.docback.entity.Category;
import com.docback.entity.Document;
import com.docback.entity.Folder;
import com.docback.entity.Tag;
import com.docback.exception.BadRequestException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.BufferedInputStream;
import java.io.BufferedOutputStream;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicLong;
import java.util.regex.Pattern;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import java.util.zip.ZipOutputStream;
import org.springframework.stereotype.Service;

/**
 * Builds and validates DocBack ZIP backup archives using bounded streaming I/O.
 * Enforces path traversal protection, compressed and uncompressed ZIP-bomb limits,
 * manifest and SHA-256 checksum integrity, backward compatibility with v1.0 manifests,
 * and user ownership.
 */
@Service
public class BackupArchiveService {

    public static final String MANIFEST_ENTRY = "manifest.json";
    public static final String MANIFEST_VERSION = "1.0";

    public static final int MAX_ZIP_ENTRIES = 1_000;
    public static final long MAX_MANIFEST_BYTES = 5L * 1024 * 1024;
    public static final long MAX_ENTRY_BYTES = 10L * 1024 * 1024; // 10 MB per document entry
    public static final long MAX_TOTAL_UNCOMPRESSED_BYTES = 62_914_560L; // 60 MB extracted archive limit

    private static final Pattern SHA256_HEX_PATTERN = Pattern.compile("^[a-fA-F0-9]{64}$");
    private static final Set<String> ALLOWED_COLORS =
            Set.of("blue", "teal", "indigo", "amber", "slate");

    private final ObjectMapper objectMapper;

    public BackupArchiveService(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    /**
     * Backward-compatible in-memory ZIP creation helper for small archives & tests.
     */
    public byte[] createArchive(
            UUID userId,
            String backupName,
            List<Folder> folders,
            List<Category> categories,
            List<Document> documents,
            Map<UUID, byte[]> documentPayloads) throws IOException {
        return createArchive(
                userId,
                backupName,
                folders,
                categories,
                List.of(),
                documents,
                Map.of(),
                documentPayloads);
    }

    public byte[] createArchive(
            UUID userId,
            String backupName,
            List<Folder> folders,
            List<Category> categories,
            List<Tag> tags,
            List<Document> documents,
            Map<UUID, List<UUID>> documentTagIds,
            Map<UUID, byte[]> documentPayloads) throws IOException {

        ByteArrayOutputStream baos = new ByteArrayOutputStream();
        try (ZipOutputStream zos = new ZipOutputStream(baos, StandardCharsets.UTF_8)) {
            writeArchiveEntries(
                    zos,
                    userId,
                    backupName,
                    folders,
                    categories,
                    tags,
                    documents,
                    documentTagIds,
                    doc -> documentPayloads.get(doc.getId()),
                    null);
        }
        return baos.toByteArray();
    }

    /**
     * Streams a backup archive directly to a temporary ZIP file on disk, fetching each document
     * payload lazily one at a time so large vaults never buffer all files in JVM heap.
     */
    public void createArchiveToFile(
            Path targetZipFile,
            UUID userId,
            String backupName,
            List<Folder> folders,
            List<Category> categories,
            List<Tag> tags,
            List<Document> documents,
            Map<UUID, List<UUID>> documentTagIds,
            PayloadSupplier payloadSupplier) throws IOException {

        try (ZipOutputStream zos = new ZipOutputStream(
                new BufferedOutputStream(Files.newOutputStream(targetZipFile)),
                StandardCharsets.UTF_8)) {
            writeArchiveEntries(
                    zos,
                    userId,
                    backupName,
                    folders,
                    categories,
                    tags,
                    documents,
                    documentTagIds,
                    null,
                    payloadSupplier);
        }
    }

    private void writeArchiveEntries(
            ZipOutputStream zos,
            UUID userId,
            String backupName,
            List<Folder> folders,
            List<Category> categories,
            List<Tag> tags,
            List<Document> documents,
            Map<UUID, List<UUID>> documentTagIds,
            java.util.function.Function<Document, byte[]> inMemoryLookup,
            PayloadSupplier streamLookup) throws IOException {

        List<Map<String, Object>> manifestDocs = new ArrayList<>();

        for (Document doc : documents) {
            String safeName = sanitizeEntryFileName(doc.getFileName());
            String archiveEntryPath = "files/" + doc.getId() + "_" + safeName;

            String computedChecksum = null;
            if (streamLookup != null) {
                MessageDigest digest = newSha256();
                zos.putNextEntry(new ZipEntry(archiveEntryPath));
                DigestingZipEntryOutputStream digestOut = new DigestingZipEntryOutputStream(zos, digest);
                streamLookup.writePayload(doc, digestOut);
                zos.closeEntry();
                computedChecksum = HexFormat.of().formatHex(digest.digest());
            } else if (inMemoryLookup != null) {
                byte[] payload = inMemoryLookup.apply(doc);
                if (payload != null) {
                    zos.putNextEntry(new ZipEntry(archiveEntryPath));
                    zos.write(payload);
                    zos.closeEntry();
                    computedChecksum = HexFormat.of().formatHex(newSha256().digest(payload));
                }
            }

            String recordedChecksum = doc.getChecksumSha256();
            if (computedChecksum != null
                    && recordedChecksum != null
                    && !recordedChecksum.isBlank()
                    && !computedChecksum.equalsIgnoreCase(recordedChecksum.trim())) {
                throw new BadRequestException(
                        "Stored file content does not match expected checksum for document: " + doc.getTitle());
            }
            String effectiveChecksum = computedChecksum != null ? computedChecksum : recordedChecksum;

            List<String> docTags = documentTagIds != null
                    ? documentTagIds.getOrDefault(doc.getId(), List.of()).stream().map(UUID::toString).toList()
                    : List.of();

            Map<String, Object> docMeta = new LinkedHashMap<>();
            docMeta.put("id", doc.getId().toString());
            docMeta.put("title", doc.getTitle());
            docMeta.put("fileName", doc.getFileName());
            docMeta.put("fileType", doc.getFileType());
            docMeta.put("mimeType", doc.getMimeType());
            docMeta.put("fileSizeBytes", doc.getFileSizeBytes());
            docMeta.put("folderId", doc.getFolderId() != null ? doc.getFolderId().toString() : null);
            docMeta.put("categoryId", doc.getCategoryId().toString());
            docMeta.put("issueDate", doc.getIssueDate() != null ? doc.getIssueDate().toString() : null);
            docMeta.put("expiryDate", doc.getExpiryDate() != null ? doc.getExpiryDate().toString() : null);
            docMeta.put("description", doc.getDescription());
            docMeta.put("pageCount", doc.getPageCount());
            docMeta.put("checksumSha256", effectiveChecksum);
            docMeta.put("tagIds", docTags);
            docMeta.put("uploadedAt", doc.getUploadedAt().toString());
            docMeta.put("archiveEntryPath", archiveEntryPath);
            manifestDocs.add(docMeta);
        }

        List<Map<String, Object>> manifestFolders = folders.stream().map(f -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", f.getId().toString());
            m.put("name", f.getName());
            m.put("color", f.getColor());
            m.put("description", f.getDescription());
            m.put("parentFolderId", f.getParentFolderId() != null ? f.getParentFolderId().toString() : null);
            return m;
        }).toList();

        List<Map<String, Object>> manifestCategories = categories.stream().map(c -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", c.getId().toString());
            m.put("name", c.getName());
            m.put("slug", c.getSlug());
            m.put("description", c.getDescription());
            m.put("system", c.isSystem());
            return m;
        }).toList();

        List<Map<String, Object>> manifestTags = (tags != null ? tags : List.<Tag>of()).stream().map(t -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", t.getId().toString());
            m.put("name", t.getName());
            m.put("color", t.getColor());
            return m;
        }).toList();

        Map<String, Object> manifest = new LinkedHashMap<>();
        manifest.put("manifestVersion", MANIFEST_VERSION);
        manifest.put("userId", userId.toString());
        manifest.put("backupName", backupName);
        manifest.put("createdAt", OffsetDateTime.now(ZoneOffset.UTC).toString());
        manifest.put("folders", manifestFolders);
        manifest.put("categories", manifestCategories);
        manifest.put("tags", manifestTags);
        manifest.put("documents", manifestDocs);

        byte[] manifestBytes = objectMapper.writerWithDefaultPrettyPrinter().writeValueAsBytes(manifest);
        zos.putNextEntry(new ZipEntry(MANIFEST_ENTRY));
        zos.write(manifestBytes);
        zos.closeEntry();
    }

    public ValidatedArchiveManifest validateArchiveForRestore(byte[] zipBytes, UUID expectedUserId) throws IOException {
        ParsedBackupArchive parsed = parseAndValidateArchive(zipBytes, expectedUserId);
        List<String> fileEntries = parsed.documents().stream()
                .map(ArchivedDocument::archiveEntryPath)
                .toList();
        return new ValidatedArchiveManifest(parsed.manifestVersion(), expectedUserId, fileEntries);
    }

    /**
     * In-memory convenience wrapper primarily for small archives and unit tests.
     */
    public ParsedBackupArchive parseAndValidateArchive(byte[] zipBytes, UUID expectedUserId) throws IOException {
        if (zipBytes == null || zipBytes.length == 0) {
            throw new BadRequestException("Backup archive is empty.");
        }
        if (zipBytes.length > MAX_TOTAL_UNCOMPRESSED_BYTES) {
            throw new BadRequestException("Backup archive exceeds maximum allowed size.");
        }

        Path extractDir = Files.createTempDirectory("docback-parse-mem-");
        try (ZipInputStream zis = new ZipInputStream(new ByteArrayInputStream(zipBytes), StandardCharsets.UTF_8)) {
            StreamedBackupArchive streamed =
                    parseZipStreamToDir(zis, expectedUserId, extractDir, MAX_TOTAL_UNCOMPRESSED_BYTES);
            Map<String, byte[]> payloads = new HashMap<>();
            for (Map.Entry<String, Path> entry : streamed.extractedFiles().entrySet()) {
                payloads.put(entry.getKey(), Files.readAllBytes(entry.getValue()));
            }
            return new ParsedBackupArchive(
                    streamed.manifestVersion(),
                    streamed.userId(),
                    streamed.backupName(),
                    streamed.categories(),
                    streamed.folders(),
                    streamed.tags(),
                    streamed.documents(),
                    payloads);
        } finally {
            deleteTempDirQuietly(extractDir);
        }
    }

    /**
     * Streams and validates a disk-backed backup ZIP without buffering all archive bytes in heap.
     * Extracted file payloads are written to bounded temporary files inside {@code extractDir}.
     */
    public StreamedBackupArchive parseAndValidateArchiveFromFile(
            Path zipFile,
            UUID expectedUserId,
            Path extractDir,
            long maxCompressedBytes) throws IOException {
        return parseAndValidateArchiveFromFile(
                zipFile,
                expectedUserId,
                extractDir,
                maxCompressedBytes,
                MAX_TOTAL_UNCOMPRESSED_BYTES);
    }

    /**
     * Streams and validates a disk-backed backup ZIP without buffering all archive bytes in heap.
     * Enforces configurable compressed and total uncompressed bounds.
     */
    public StreamedBackupArchive parseAndValidateArchiveFromFile(
            Path zipFile,
            UUID expectedUserId,
            Path extractDir,
            long maxCompressedBytes,
            long maxUncompressedBytes) throws IOException {

        if (zipFile == null || !Files.exists(zipFile)) {
            throw new BadRequestException("Backup archive file is missing.");
        }
        long compressedSize = Files.size(zipFile);
        if (compressedSize <= 0) {
            throw new BadRequestException("Backup archive is empty.");
        }
        if (compressedSize > maxCompressedBytes) {
            throw new BadRequestException("Backup archive exceeds maximum allowed compressed size limit.");
        }

        try (ZipInputStream zis = new ZipInputStream(
                new BufferedInputStream(Files.newInputStream(zipFile)),
                StandardCharsets.UTF_8)) {
            return parseZipStreamToDir(zis, expectedUserId, extractDir, maxUncompressedBytes);
        }
    }

    /**
     * Copies a compressed input stream to a temp file while strictly bounding byte count.
     */
    public long copyBoundedStreamToFile(InputStream in, Path targetFile, long maxCompressedBytes) throws IOException {
        byte[] buffer = new byte[8192];
        long total = 0L;
        try (OutputStream out = new BufferedOutputStream(Files.newOutputStream(targetFile))) {
            int read;
            while ((read = in.read(buffer)) != -1) {
                total += read;
                if (total > maxCompressedBytes) {
                    throw new BadRequestException(
                            "Uploaded backup archive exceeds the maximum allowed compressed size.");
                }
                out.write(buffer, 0, read);
            }
        }
        if (total == 0L) {
            throw new BadRequestException("Backup archive is empty.");
        }
        return total;
    }

    private StreamedBackupArchive parseZipStreamToDir(
            ZipInputStream zis,
            UUID expectedUserId,
            Path extractDir,
            long maxUncompressedBytes) throws IOException {

        byte[] manifestBytes = null;
        Map<String, Path> extractedFiles = new HashMap<>();
        Map<String, String> extractedChecksums = new HashMap<>();
        Set<String> seenEntries = new HashSet<>();
        AtomicLong totalUncompressed = new AtomicLong(0L);
        int entryCount = 0;

        ZipEntry entry;
        while ((entry = zis.getNextEntry()) != null) {
            entryCount++;
            if (entryCount > MAX_ZIP_ENTRIES) {
                throw new BadRequestException("Backup archive exceeds maximum allowed entry count.");
            }

            String entryName = entry.getName();
            validateSafeEntryPath(entryName);

            if (!seenEntries.add(entryName)) {
                throw new BadRequestException("Backup archive contains a duplicate entry: " + entryName);
            }

            if (!entry.isDirectory()) {
                if (MANIFEST_ENTRY.equals(entryName)) {
                    manifestBytes = readBoundedBytes(zis, MAX_MANIFEST_BYTES, totalUncompressed, maxUncompressedBytes);
                } else if (entryName.startsWith("files/")) {
                    Path target = extractDir.resolve(UUID.randomUUID() + ".part").normalize();
                    if (!target.startsWith(extractDir.normalize())) {
                        throw new BadRequestException("Invalid extraction path resolved.");
                    }
                    ExtractedEntryResult written = writeBoundedEntryToFile(
                            zis,
                            target,
                            MAX_ENTRY_BYTES,
                            totalUncompressed,
                            maxUncompressedBytes);
                    if (written.bytesWritten() <= 0) {
                        throw new BadRequestException("Backup archive contains empty file payload: " + entryName);
                    }
                    extractedFiles.put(entryName, target);
                    extractedChecksums.put(entryName, written.sha256Hex());
                } else {
                    throw new BadRequestException("Unexpected archive entry outside manifest/files: " + entryName);
                }
            }
            zis.closeEntry();
        }

        if (manifestBytes == null) {
            throw new BadRequestException("Backup archive is missing manifest.json.");
        }

        JsonNode root;
        try {
            root = objectMapper.readTree(manifestBytes);
        } catch (IOException ex) {
            throw new BadRequestException("Backup archive manifest.json is malformed JSON.");
        }
        if (root == null || !root.isObject()) {
            throw new BadRequestException("Backup archive manifest.json must be a JSON object.");
        }

        String manifestVersion = root.path("manifestVersion").asText("").trim();
        if (!MANIFEST_VERSION.equals(manifestVersion)) {
            throw new BadRequestException("Unsupported backup manifest version: " + manifestVersion);
        }

        String ownerStr = root.path("userId").asText("").trim();
        if (ownerStr.isEmpty() || !expectedUserId.toString().equals(ownerStr)) {
            throw new BadRequestException("Backup archive belongs to a different user and cannot be restored.");
        }

        String backupName = root.path("backupName").asText("Restored Backup").trim();
        if (backupName.isEmpty()) {
            backupName = "Restored Backup";
        }

        List<ArchivedCategory> categories = parseCategories(root.get("categories"));
        List<ArchivedFolder> folders = parseFolders(root.get("folders"));
        List<ArchivedTag> tags = parseTags(root.get("tags"));
        List<ArchivedDocument> documents = parseDocuments(root.get("documents"), extractedFiles, extractedChecksums);

        Set<String> referencedEntries = new HashSet<>();
        for (ArchivedDocument doc : documents) {
            if (!referencedEntries.add(doc.archiveEntryPath())) {
                throw new BadRequestException("Duplicate archiveEntryPath in manifest: " + doc.archiveEntryPath());
            }
        }
        if (extractedFiles.size() != referencedEntries.size()) {
            throw new BadRequestException("Backup archive contains unreferenced file entries not declared in manifest.");
        }

        return new StreamedBackupArchive(
                manifestVersion,
                expectedUserId,
                backupName,
                categories,
                folders,
                tags,
                documents,
                extractedFiles);
    }

    private List<ArchivedCategory> parseCategories(JsonNode node) {
        if (node == null || node.isNull()) {
            return List.of();
        }
        if (!node.isArray()) {
            throw new BadRequestException("Manifest categories field must be an array.");
        }
        List<ArchivedCategory> list = new ArrayList<>();
        Set<UUID> seenIds = new HashSet<>();
        for (JsonNode item : node) {
            UUID id = parseRequiredUuid(item, "id", "category");
            if (!seenIds.add(id)) {
                throw new BadRequestException("Manifest contains duplicate category id: " + id);
            }
            String name = item.path("name").asText("").trim();
            String slug = item.path("slug").asText("").trim();
            if (name.isEmpty() || name.length() > 60 || slug.isEmpty()) {
                throw new BadRequestException("Manifest contains an invalid category definition.");
            }
            String description = optionalTrimmedText(item.get("description"), 300);
            boolean system = item.path("system").asBoolean(false);
            list.add(new ArchivedCategory(id, name, slug, description, system));
        }
        return list;
    }

    private List<ArchivedFolder> parseFolders(JsonNode node) {
        if (node == null || node.isNull()) {
            return List.of();
        }
        if (!node.isArray()) {
            throw new BadRequestException("Manifest folders field must be an array.");
        }
        List<ArchivedFolder> list = new ArrayList<>();
        Set<UUID> seenIds = new HashSet<>();
        for (JsonNode item : node) {
            UUID id = parseRequiredUuid(item, "id", "folder");
            if (!seenIds.add(id)) {
                throw new BadRequestException("Manifest contains duplicate folder id: " + id);
            }
            String name = item.path("name").asText("").trim();
            if (name.isEmpty() || name.length() > 120) {
                throw new BadRequestException("Manifest contains an invalid folder name.");
            }
            String color = sanitizeColor(item.path("color").asText("blue"));
            String description = optionalTrimmedText(item.get("description"), 500);
            UUID parentFolderId = parseOptionalUuid(item.get("parentFolderId"), "folder.parentFolderId");
            if (id.equals(parentFolderId)) {
                throw new BadRequestException("Manifest folder cannot reference itself as parent.");
            }
            list.add(new ArchivedFolder(id, name, color, description, parentFolderId));
        }
        return list;
    }

    private List<ArchivedTag> parseTags(JsonNode node) {
        if (node == null || node.isNull()) {
            return List.of();
        }
        if (!node.isArray()) {
            throw new BadRequestException("Manifest tags field must be an array.");
        }
        List<ArchivedTag> list = new ArrayList<>();
        Set<UUID> seenIds = new HashSet<>();
        for (JsonNode item : node) {
            UUID id = parseRequiredUuid(item, "id", "tag");
            if (!seenIds.add(id)) {
                throw new BadRequestException("Manifest contains duplicate tag id: " + id);
            }
            String name = item.path("name").asText("").trim();
            if (name.isEmpty() || name.length() > 50) {
                throw new BadRequestException("Manifest contains an invalid tag name.");
            }
            String color = sanitizeColor(item.path("color").asText("slate"));
            list.add(new ArchivedTag(id, name, color));
        }
        return list;
    }

    private List<ArchivedDocument> parseDocuments(
            JsonNode node,
            Map<String, Path> extractedFiles,
            Map<String, String> extractedChecksums) {
        if (node == null || node.isNull()) {
            return List.of();
        }
        if (!node.isArray()) {
            throw new BadRequestException("Manifest documents field must be an array.");
        }
        List<ArchivedDocument> list = new ArrayList<>();
        Set<UUID> seenIds = new HashSet<>();
        for (JsonNode item : node) {
            UUID id = parseRequiredUuid(item, "id", "document");
            if (!seenIds.add(id)) {
                throw new BadRequestException("Manifest contains duplicate document id: " + id);
            }
            String title = item.path("title").asText("").trim();
            String fileName = item.path("fileName").asText("").trim();
            if (title.isEmpty() || title.length() > 255 || fileName.isEmpty() || fileName.length() > 255) {
                throw new BadRequestException("Manifest contains invalid document title or filename.");
            }
            String mimeType = optionalTrimmedText(item.get("mimeType"), 100);
            UUID folderId = parseOptionalUuid(item.get("folderId"), "document.folderId");
            UUID categoryId = parseRequiredUuid(item, "categoryId", "document");
            LocalDate issueDate = parseOptionalDate(item.get("issueDate"), "issueDate");
            LocalDate expiryDate = parseOptionalDate(item.get("expiryDate"), "expiryDate");
            if (issueDate != null && expiryDate != null && expiryDate.isBefore(issueDate)) {
                throw new BadRequestException("Manifest document expiryDate cannot be earlier than issueDate.");
            }
            String description = optionalTrimmedText(item.get("description"), 2000);
            Integer pageCount = item.hasNonNull("pageCount") && item.get("pageCount").isInt()
                    ? item.get("pageCount").asInt()
                    : null;
            OffsetDateTime uploadedAt = parseOptionalOffsetDateTime(item.get("uploadedAt"));

            List<UUID> tagIds = parseOptionalUuidList(item.get("tagIds"), "document.tagIds");

            String entryPath = item.path("archiveEntryPath").asText("").trim();
            if (entryPath.isEmpty() || !entryPath.startsWith("files/")) {
                throw new BadRequestException("Manifest document references invalid archiveEntryPath: " + entryPath);
            }
            validateSafeEntryPath(entryPath);

            Path extracted = extractedFiles.get(entryPath);
            if (extracted == null || !Files.exists(extracted)) {
                throw new BadRequestException("Backup archive is missing file payload for document: " + title);
            }

            String rawChecksum = item.path("checksumSha256").asText("").trim();
            if (rawChecksum.isEmpty() || !SHA256_HEX_PATTERN.matcher(rawChecksum).matches()) {
                throw new BadRequestException(
                        "Backup archive manifest is missing a valid SHA-256 checksum for document: " + title);
            }
            String expectedChecksum = rawChecksum.toLowerCase(Locale.ROOT);
            String actualChecksum = extractedChecksums.get(entryPath);
            if (actualChecksum == null || !actualChecksum.equals(expectedChecksum)) {
                throw new BadRequestException(
                        "Backup archive integrity check failed: checksum mismatch for document \"" + title + "\".");
            }

            list.add(new ArchivedDocument(
                    id,
                    title,
                    fileName,
                    mimeType,
                    folderId,
                    categoryId,
                    issueDate,
                    expiryDate,
                    description,
                    pageCount,
                    uploadedAt,
                    tagIds,
                    entryPath,
                    expectedChecksum));
        }
        return list;
    }

    private List<UUID> parseOptionalUuidList(JsonNode node, String field) {
        if (node == null || node.isNull()) {
            return List.of();
        }
        if (!node.isArray()) {
            throw new BadRequestException("Manifest " + field + " field must be an array.");
        }
        List<UUID> list = new ArrayList<>();
        for (JsonNode el : node) {
            UUID id = parseOptionalUuid(el, field);
            if (id != null) {
                list.add(id);
            }
        }
        return list;
    }

    private String sanitizeColor(String raw) {
        String clean = raw == null ? "slate" : raw.trim().toLowerCase();
        return ALLOWED_COLORS.contains(clean) ? clean : "slate";
    }

    private byte[] readBoundedBytes(
            InputStream is,
            long maxEntryBytes,
            AtomicLong totalUncompressed,
            long maxUncompressedBytes) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buffer = new byte[8192];
        long entryBytes = 0L;
        int read;
        while ((read = is.read(buffer)) != -1) {
            entryBytes += read;
            if (entryBytes > maxEntryBytes) {
                throw new BadRequestException("Backup archive entry exceeds maximum allowed uncompressed size.");
            }
            long cumulative = totalUncompressed.addAndGet(read);
            if (cumulative > maxUncompressedBytes) {
                throw new BadRequestException("Backup archive total uncompressed size exceeds safe limit (ZIP bomb protection).");
            }
            out.write(buffer, 0, read);
        }
        return out.toByteArray();
    }

    private ExtractedEntryResult writeBoundedEntryToFile(
            InputStream is,
            Path targetFile,
            long maxEntryBytes,
            AtomicLong totalUncompressed,
            long maxUncompressedBytes) throws IOException {
        MessageDigest digest = newSha256();
        byte[] buffer = new byte[8192];
        long entryBytes = 0L;
        try (OutputStream out = new BufferedOutputStream(Files.newOutputStream(targetFile))) {
            int read;
            while ((read = is.read(buffer)) != -1) {
                entryBytes += read;
                if (entryBytes > maxEntryBytes) {
                    throw new BadRequestException("Backup archive entry exceeds maximum allowed uncompressed size.");
                }
                long cumulative = totalUncompressed.addAndGet(read);
                if (cumulative > maxUncompressedBytes) {
                    throw new BadRequestException("Backup archive total uncompressed size exceeds safe limit (ZIP bomb protection).");
                }
                digest.update(buffer, 0, read);
                out.write(buffer, 0, read);
            }
        }
        return new ExtractedEntryResult(entryBytes, HexFormat.of().formatHex(digest.digest()));
    }

    private MessageDigest newSha256() {
        try {
            return MessageDigest.getInstance("SHA-256");
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 algorithm unavailable", ex);
        }
    }

    private UUID parseRequiredUuid(JsonNode parent, String field, String context) {
        String value = parent.path(field).asText("").trim();
        if (value.isEmpty()) {
            throw new BadRequestException("Manifest " + context + " is missing required UUID field: " + field);
        }
        try {
            return UUID.fromString(value);
        } catch (IllegalArgumentException ex) {
            throw new BadRequestException("Manifest " + context + " has invalid UUID for " + field + ".");
        }
    }

    private UUID parseOptionalUuid(JsonNode node, String field) {
        if (node == null || node.isNull()) {
            return null;
        }
        String text = node.asText("").trim();
        if (text.isEmpty()) {
            return null;
        }
        try {
            return UUID.fromString(text);
        } catch (IllegalArgumentException ex) {
            throw new BadRequestException("Manifest has invalid UUID for " + field + ".");
        }
    }

    private LocalDate parseOptionalDate(JsonNode node, String field) {
        if (node == null || node.isNull()) {
            return null;
        }
        String text = node.asText("").trim();
        if (text.isEmpty()) {
            return null;
        }
        try {
            return LocalDate.parse(text);
        } catch (DateTimeParseException ex) {
            throw new BadRequestException("Manifest has invalid date for " + field + ".");
        }
    }

    private OffsetDateTime parseOptionalOffsetDateTime(JsonNode node) {
        if (node == null || node.isNull()) {
            return null;
        }
        String text = node.asText("").trim();
        if (text.isEmpty()) {
            return null;
        }
        try {
            return OffsetDateTime.parse(text);
        } catch (DateTimeParseException ex) {
            return null;
        }
    }

    private String optionalTrimmedText(JsonNode node, int maxLength) {
        if (node == null || node.isNull()) {
            return null;
        }
        String text = node.asText("").trim();
        if (text.isEmpty()) {
            return null;
        }
        return text.length() > maxLength ? text.substring(0, maxLength) : text;
    }

    public void validateSafeEntryPath(String entryName) {
        if (entryName == null || entryName.isBlank()) {
            throw new BadRequestException("Archive contains an empty entry name.");
        }
        if (entryName.contains("\0")
                || entryName.startsWith("/")
                || entryName.startsWith("\\")
                || entryName.contains("\\")
                || entryName.matches("^[A-Za-z]:.*")
                || entryName.equals("..")
                || entryName.contains("../")
                || entryName.contains("/..")
                || entryName.contains("..")) {
            throw new BadRequestException("Archive contains an unsafe path entry: " + entryName);
        }
    }

    public String sanitizeEntryFileName(String original) {
        if (original == null || original.isBlank()) {
            return "document.bin";
        }
        String clean = original.replace("\\", "/");
        int slash = clean.lastIndexOf('/');
        if (slash >= 0) clean = clean.substring(slash + 1);
        clean = clean.replaceAll("[^A-Za-z0-9._-]", "_");
        if (clean.isBlank() || clean.contains("..")) {
            return "document.bin";
        }
        return clean;
    }

    public void deleteTempFileQuietly(Path tempFile) {
        if (tempFile != null) {
            try {
                Files.deleteIfExists(tempFile);
            } catch (IOException ignored) {
                // Best-effort cleanup
            }
        }
    }

    public void deleteTempDirQuietly(Path dir) {
        if (dir == null || !Files.exists(dir)) {
            return;
        }
        try (var walk = Files.walk(dir)) {
            walk.sorted(Comparator.reverseOrder())
                    .forEach(this::deleteTempFileQuietly);
        } catch (IOException ignored) {
            // Best-effort cleanup
        }
    }

    @FunctionalInterface
    public interface PayloadSupplier {
        void writePayload(Document doc, OutputStream target) throws IOException;
    }

    public record ValidatedArchiveManifest(
            String manifestVersion,
            UUID userId,
            List<String> fileEntries) {
    }

    public record ArchivedCategory(
            UUID id,
            String name,
            String slug,
            String description,
            boolean system) {
    }

    public record ArchivedFolder(
            UUID id,
            String name,
            String color,
            String description,
            UUID parentFolderId) {
    }

    public record ArchivedTag(
            UUID id,
            String name,
            String color) {
    }

    public record ArchivedDocument(
            UUID id,
            String title,
            String fileName,
            String mimeType,
            UUID folderId,
            UUID categoryId,
            LocalDate issueDate,
            LocalDate expiryDate,
            String description,
            Integer pageCount,
            OffsetDateTime uploadedAt,
            List<UUID> tagIds,
            String archiveEntryPath,
            String checksumSha256) {
    }

    private record ExtractedEntryResult(long bytesWritten, String sha256Hex) {
    }

    private static final class DigestingZipEntryOutputStream extends OutputStream {
        private final OutputStream delegate;
        private final MessageDigest digest;

        private DigestingZipEntryOutputStream(OutputStream delegate, MessageDigest digest) {
            this.delegate = delegate;
            this.digest = digest;
        }

        @Override
        public void write(int b) throws IOException {
            digest.update((byte) b);
            delegate.write(b);
        }

        @Override
        public void write(byte[] b, int off, int len) throws IOException {
            digest.update(b, off, len);
            delegate.write(b, off, len);
        }

        @Override
        public void flush() throws IOException {
            delegate.flush();
        }
    }

    public record StreamedBackupArchive(
            String manifestVersion,
            UUID userId,
            String backupName,
            List<ArchivedCategory> categories,
            List<ArchivedFolder> folders,
            List<ArchivedTag> tags,
            List<ArchivedDocument> documents,
            Map<String, Path> extractedFiles) {
    }

    public record ParsedBackupArchive(
            String manifestVersion,
            UUID userId,
            String backupName,
            List<ArchivedCategory> categories,
            List<ArchivedFolder> folders,
            List<ArchivedTag> tags,
            List<ArchivedDocument> documents,
            Map<String, byte[]> filePayloads) {
    }
}
