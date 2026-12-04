package com.docback.service;

import com.docback.config.DocBackProperties;
import com.docback.dto.BackupCreateRequest;
import com.docback.dto.BackupResponse;
import com.docback.dto.BackupRestoreRequest;
import com.docback.dto.BackupRestoreResponse;
import com.docback.dto.BackupRestoreValidationResponse;
import com.docback.dto.RestoreConflictMode;
import com.docback.dto.SignedDownloadResponse;
import com.docback.entity.BackupRecord;
import com.docback.entity.Category;
import com.docback.entity.Document;
import com.docback.entity.DocumentTag;
import com.docback.entity.DocumentTagId;
import com.docback.entity.Folder;
import com.docback.entity.Tag;
import com.docback.exception.BadRequestException;
import com.docback.exception.ConflictException;
import com.docback.exception.ResourceNotFoundException;
import com.docback.exception.StorageException;
import com.docback.repository.BackupRecordRepository;
import com.docback.repository.CategoryRepository;
import com.docback.repository.DocumentRepository;
import com.docback.repository.DocumentTagRepository;
import com.docback.repository.FolderRepository;
import com.docback.repository.ProfileRepository;
import com.docback.repository.TagRepository;
import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.multipart.MultipartFile;

@Service
public class BackupService {

    private static final Logger log = LoggerFactory.getLogger(BackupService.class);

    private final BackupRecordRepository backupRepository;
    private final DocumentRepository documentRepository;
    private final FolderRepository folderRepository;
    private final CategoryRepository categoryRepository;
    private final TagRepository tagRepository;
    private final DocumentTagRepository documentTagRepository;
    private final ProfileRepository profileRepository;
    private final FileValidationService fileValidationService;
    private final FileScanService fileScanService;
    private final StorageService storageService;
    private final BackupArchiveService archiveService;
    private final ActivityLogService activityLogService;
    private final DocBackProperties properties;
    private final TransactionTemplate transactionTemplate;

    public BackupService(
            BackupRecordRepository backupRepository,
            DocumentRepository documentRepository,
            FolderRepository folderRepository,
            CategoryRepository categoryRepository,
            TagRepository tagRepository,
            DocumentTagRepository documentTagRepository,
            ProfileRepository profileRepository,
            FileValidationService fileValidationService,
            FileScanService fileScanService,
            StorageService storageService,
            BackupArchiveService archiveService,
            ActivityLogService activityLogService,
            DocBackProperties properties,
            PlatformTransactionManager transactionManager) {
        this.backupRepository = backupRepository;
        this.documentRepository = documentRepository;
        this.folderRepository = folderRepository;
        this.categoryRepository = categoryRepository;
        this.tagRepository = tagRepository;
        this.documentTagRepository = documentTagRepository;
        this.profileRepository = profileRepository;
        this.fileValidationService = fileValidationService;
        this.fileScanService = fileScanService;
        this.storageService = storageService;
        this.archiveService = archiveService;
        this.activityLogService = activityLogService;
        this.properties = properties;
        this.transactionTemplate = new TransactionTemplate(transactionManager);
    }

    @EventListener(ApplicationReadyEvent.class)
    public void reconcileInterruptedBackupsOnStartup() {
        Integer recovered = transactionTemplate.execute(status ->
                reconcileStaleProcessingBackups(OffsetDateTime.now(ZoneOffset.UTC).minusMinutes(15)));
        if (recovered != null && recovered > 0) {
            log.warn("Marked {} interrupted processing backup record(s) as failed during startup.", recovered);
        }
    }

    @Transactional
    public int reconcileStaleProcessingBackups(OffsetDateTime cutoff) {
        return backupRepository.markStaleProcessingBackupsFailed(
                cutoff,
                "Backup was interrupted before completion.");
    }

    @Transactional(readOnly = true)
    public List<BackupResponse> listBackups(UUID userId) {
        return backupRepository.findAllByUserIdOrderByCreatedAtDesc(userId)
                .stream()
                .map(this::toDto)
                .toList();
    }

    public BackupResponse createBackup(UUID userId, BackupCreateRequest request) {
        List<Document> docs = documentRepository.findAllByUserIdOrderByUploadedAtDesc(userId);
        List<Folder> folders = folderRepository.findAllByUserIdOrderByUpdatedAtDesc(userId);
        List<Category> categories = categoryRepository.findAllByUserIdOrderBySystemDescNameAsc(userId);
        List<Tag> tags = tagRepository.findAllByUserIdOrderByNameAsc(userId);

        Map<UUID, List<UUID>> docTagIds = new HashMap<>();
        for (DocumentTag dt : documentTagRepository.findAllByUserId(userId)) {
            docTagIds.computeIfAbsent(dt.getId().getDocumentId(), k -> new ArrayList<>())
                    .add(dt.getId().getTagId());
        }

        String name = (request != null && request.name() != null && !request.name().isBlank())
                ? request.name().trim()
                : "DocBack Snapshot — " + DateTimeFormatter.ISO_LOCAL_DATE.format(OffsetDateTime.now(ZoneOffset.UTC));

        UUID backupId = UUID.randomUUID();
        String backupsBucket = properties.getSupabase().getBackupsBucket();
        String storagePath = userId + "/" + backupId + "/backup.zip";

        BackupRecord record = new BackupRecord();
        record.setId(backupId);
        record.setUserId(userId);
        record.setName(name);
        record.setStatus("processing");
        record.setFormat("zip");
        record.setDocumentCount(docs.size());
        record.setFolderCount(folders.size());
        record.setTotalSizeBytes(docs.stream().mapToLong(Document::getFileSizeBytes).sum());
        record.setStorageBucket(backupsBucket);
        record = backupRepository.save(record);

        Path tempZipFile = null;
        try {
            tempZipFile = Files.createTempFile("docback-backup-", ".zip");
            archiveService.createArchiveToFile(
                    tempZipFile,
                    userId,
                    name,
                    folders,
                    categories,
                    tags,
                    docs,
                    docTagIds,
                    (doc, out) -> {
                        byte[] fileBytes = storageService.downloadObject(doc.getStorageBucket(), doc.getStoragePath());
                        if (fileBytes != null) {
                            out.write(fileBytes);
                        }
                    });

            long archiveBytes = Files.size(tempZipFile);
            long maxArchiveBytes = properties.getUpload().getMaxBackupArchiveBytes();
            if (archiveBytes > maxArchiveBytes) {
                throw new BadRequestException(
                        "Generated backup archive exceeds the maximum allowed backup size of "
                                + Math.max(1L, maxArchiveBytes / (1024L * 1024L)) + " MB.");
            }
            uploadFromTempFile(backupsBucket, storagePath, "application/zip", tempZipFile);

            record.setStoragePath(storagePath);
            record.setStatus("completed");
            record.setCompletedAt(OffsetDateTime.now(ZoneOffset.UTC));
            record.setTotalSizeBytes(archiveBytes);
            BackupRecord completed = backupRepository.save(record);

            activityLogService.record(
                    userId,
                    "backup",
                    completed.getId(),
                    "backup.created",
                    Map.of("name", completed.getName(), "documentCount", completed.getDocumentCount()));
            return toDto(completed);
        } catch (BadRequestException ex) {
            log.warn("Backup generation rejected for user {}: {}", userId, ex.getMessage());
            record.setStatus("failed");
            record.setErrorMessage(ex.getMessage());
            backupRepository.save(record);
            throw ex;
        } catch (IOException | RuntimeException ex) {
            log.warn("Backup generation failed for user {}: {}", userId, ex.getMessage());
            record.setStatus("failed");
            record.setErrorMessage("Backup archive could not be completed: " + ex.getMessage());
            BackupRecord failed = backupRepository.save(record);
            throw new StorageException(failed.getErrorMessage(), ex);
        } finally {
            archiveService.deleteTempFileQuietly(tempZipFile);
        }
    }

    @Transactional
    public SignedDownloadResponse createDownloadLink(UUID userId, UUID backupId) {
        BackupRecord record = loadAvailableBackup(userId, backupId);
        int expiresIn = properties.getSupabase().getSignedUrlExpirySeconds();
        StorageService.SignedUrlResult result = storageService.createSignedDownloadUrl(
                record.getStorageBucket(),
                record.getStoragePath(),
                expiresIn);

        activityLogService.record(
                userId,
                "backup",
                record.getId(),
                "backup.download_requested",
                Map.of("name", record.getName()));

        return new SignedDownloadResponse(
                result.signedUrl(),
                expiresIn,
                result.expiresAt(),
                buildDownloadFileName(record));
    }

    @Transactional
    public BackupRestoreValidationResponse validateBackupRestore(UUID userId, UUID backupId) {
        BackupRecord record = loadAvailableBackup(userId, backupId);
        long maxBackupBytes = properties.getUpload().getMaxBackupArchiveBytes();
        Path tempZip = null;
        Path extractDir = null;

        try {
            tempZip = Files.createTempFile("docback-validate-", ".zip");
            extractDir = Files.createTempDirectory("docback-validate-dir-");
            downloadToTempFile(
                    record.getStorageBucket(),
                    record.getStoragePath(),
                    tempZip,
                    maxBackupBytes);

            long maxUncompressedBytes = properties.getUpload().getMaxBackupUncompressedBytes();
            BackupArchiveService.StreamedBackupArchive archive = archiveService.parseAndValidateArchiveFromFile(
                    tempZip,
                    userId,
                    extractDir,
                    maxBackupBytes,
                    maxUncompressedBytes);

            for (BackupArchiveService.ArchivedDocument doc : archive.documents()) {
                Path extractedFile = archive.extractedFiles().get(doc.archiveEntryPath());
                byte[] payload = Files.readAllBytes(extractedFile);
                FileValidationService.ValidatedUpload validated =
                        fileValidationService.validateBytes(doc.fileName(), doc.mimeType(), payload);
                fileScanService.scan(validated.fileName(), validated.mimeType(), validated.bytes());
            }

            List<String> fileEntries = archive.documents().stream()
                    .map(BackupArchiveService.ArchivedDocument::archiveEntryPath)
                    .toList();

            activityLogService.record(
                    userId,
                    "backup",
                    record.getId(),
                    "backup.restore_validated",
                    Map.of(
                            "name", record.getName(),
                            "fileCount", fileEntries.size()));

            return new BackupRestoreValidationResponse(
                    record.getId(),
                    archive.manifestVersion(),
                    fileEntries.size(),
                    fileEntries,
                    true);
        } catch (IOException ex) {
            throw new BadRequestException("Backup archive could not be parsed: " + ex.getMessage());
        } finally {
            archiveService.deleteTempFileQuietly(tempZip);
            archiveService.deleteTempDirQuietly(extractDir);
        }
    }

    /**
     * Restores categories, folders, tags, documents, tag links, and file payloads from a stored backup.
     * Validates archive bounds, magic bytes, and ownership cleanly via streaming temp files before writes.
     */
    public BackupRestoreResponse restoreBackup(
            UUID userId,
            UUID backupId,
            BackupRestoreRequest request) {
        BackupRecord record = loadAvailableBackup(userId, backupId);
        RestoreConflictMode conflictMode = (request != null && request.onConflict() != null)
                ? request.onConflict()
                : RestoreConflictMode.SKIP;

        long maxBackupBytes = properties.getUpload().getMaxBackupArchiveBytes();
        Path tempZip = null;
        try {
            tempZip = Files.createTempFile("docback-restore-src-", ".zip");
            downloadToTempFile(
                    record.getStorageBucket(),
                    record.getStoragePath(),
                    tempZip,
                    maxBackupBytes);
            return executeRestoreFromZipFile(userId, tempZip, record, conflictMode);
        } catch (IOException ex) {
            throw new BadRequestException("Unable to stage stored backup archive for restoration.");
        } finally {
            archiveService.deleteTempFileQuietly(tempZip);
        }
    }

    /**
     * Validates and restores from an exported backup ZIP uploaded directly via bounded streaming,
     * never loading the entire compressed archive or full uncompressed tree into heap memory.
     */
    public BackupRestoreResponse restoreUploadedBackup(
            UUID userId,
            MultipartFile zipFile,
            RestoreConflictMode conflictMode) {
        if (zipFile == null || zipFile.isEmpty()) {
            throw new BadRequestException("A non-empty backup ZIP file is required.");
        }
        String fileName = archiveService.sanitizeEntryFileName(zipFile.getOriginalFilename());
        if (!fileName.toLowerCase(Locale.ROOT).endsWith(".zip")) {
            throw new BadRequestException("Backup restore file must use the .zip extension.");
        }
        long maxBackupBytes = properties.getUpload().getMaxBackupArchiveBytes();
        if (zipFile.getSize() > maxBackupBytes) {
            throw new BadRequestException("Uploaded backup archive exceeds the maximum allowed size.");
        }

        RestoreConflictMode effectiveMode = conflictMode != null ? conflictMode : RestoreConflictMode.SKIP;
        Path tempZip = null;
        try {
            tempZip = Files.createTempFile("docback-restore-up-", ".zip");
            try (InputStream in = zipFile.getInputStream()) {
                archiveService.copyBoundedStreamToFile(in, tempZip, maxBackupBytes);
            }
            return executeRestoreFromZipFile(userId, tempZip, null, effectiveMode);
        } catch (IOException ex) {
            throw new BadRequestException("Unable to read uploaded backup archive.");
        } finally {
            archiveService.deleteTempFileQuietly(tempZip);
        }
    }

    private BackupRestoreResponse executeRestoreFromZipFile(
            UUID userId,
            Path zipFilePath,
            BackupRecord sourceRecord,
            RestoreConflictMode conflictMode) {

        long maxBackupBytes = properties.getUpload().getMaxBackupArchiveBytes();
        long maxUncompressedBytes = properties.getUpload().getMaxBackupUncompressedBytes();
        Path extractDir = null;
        BackupArchiveService.StreamedBackupArchive archive;

        try {
            extractDir = Files.createTempDirectory("docback-restore-dir-");
            archive = archiveService.parseAndValidateArchiveFromFile(
                    zipFilePath,
                    userId,
                    extractDir,
                    maxBackupBytes,
                    maxUncompressedBytes);

            // 1. Validate & scan every extracted payload one file at a time before any writes
            Map<UUID, ValidatedRestoreFile> validatedFiles = new HashMap<>();
            for (BackupArchiveService.ArchivedDocument archivedDoc : archive.documents()) {
                Path extractedPath = archive.extractedFiles().get(archivedDoc.archiveEntryPath());
                byte[] payload = Files.readAllBytes(extractedPath);
                FileValidationService.ValidatedUpload validated =
                        fileValidationService.validateBytes(archivedDoc.fileName(), archivedDoc.mimeType(), payload);
                fileScanService.scan(validated.fileName(), validated.mimeType(), validated.bytes());
                validatedFiles.put(
                        archivedDoc.id(),
                        new ValidatedRestoreFile(
                                validated.fileName(),
                                validated.fileType(),
                                validated.mimeType(),
                                validated.fileSizeBytes(),
                                validated.checksumSha256(),
                                extractedPath));
            }

            // 2. Plan non-destructive category, folder, tag, and document restoration
            RestorePlan plan = buildRestorePlan(userId, archive, validatedFiles, conflictMode);

            // 3. Enforce user's storage quota before uploading any payloads
            if (plan.bytesRestored() > 0) {
                long currentUsed = documentRepository.sumFileSizeBytesByUserId(userId);
                profileRepository.findById(userId).ifPresent(profile -> {
                    if (currentUsed + plan.bytesRestored() > profile.getStorageQuotaBytes()) {
                        throw new BadRequestException(
                                "Restoring these documents exceeds your available storage quota.");
                    }
                });
            }

            // 4. Stream each non-duplicate document file to private storage, tracking paths for rollback
            String documentsBucket = properties.getSupabase().getDocumentsBucket();
            List<String> uploadedStoragePaths = new ArrayList<>();

            try {
                for (PlannedDocumentUpload upload : plan.documentsToCreate()) {
                    Document doc = upload.entity();
                    uploadFromTempFile(
                            doc.getStorageBucket(),
                            doc.getStoragePath(),
                            doc.getMimeType(),
                            upload.sourceFile());
                    uploadedStoragePaths.add(doc.getStoragePath());
                }

                // 5. Commit all database changes atomically inside a single transaction
                OffsetDateTime restoredAt = OffsetDateTime.now(ZoneOffset.UTC);
                transactionTemplate.executeWithoutResult(status -> {
                    if (!plan.categoriesToCreate().isEmpty()) {
                        categoryRepository.saveAll(plan.categoriesToCreate());
                    }
                    if (!plan.foldersToCreate().isEmpty()) {
                        folderRepository.saveAll(plan.foldersToCreate());
                    }
                    if (!plan.tagsToCreate().isEmpty()) {
                        tagRepository.saveAll(plan.tagsToCreate());
                    }
                    if (!plan.documentsToCreate().isEmpty()) {
                        documentRepository.saveAll(
                                plan.documentsToCreate().stream().map(PlannedDocumentUpload::entity).toList());
                    }
                    if (!plan.documentTagsToCreate().isEmpty()) {
                        documentTagRepository.saveAll(plan.documentTagsToCreate());
                    }
                    if (sourceRecord != null) {
                        BackupRecord managed = backupRepository.findByIdAndUserId(sourceRecord.getId(), userId)
                                .orElseThrow(() -> new ResourceNotFoundException("Backup not found."));
                        managed.setStatus("restored");
                        backupRepository.save(managed);
                    }
                    Map<String, Object> auditMeta = new LinkedHashMap<>();
                    auditMeta.put("backupName", archive.backupName());
                    auditMeta.put("documentsRestored", plan.documentsToCreate().size());
                    auditMeta.put("documentsSkipped", plan.skippedDocumentTitles().size());
                    auditMeta.put("foldersRestored", plan.foldersToCreate().size());
                    auditMeta.put("categoriesRestored", plan.categoriesToCreate().size());
                    auditMeta.put("tagsRestored", plan.tagsToCreate().size());
                    auditMeta.put("conflictMode", conflictMode.name());
                    activityLogService.record(
                            userId,
                            "backup",
                            sourceRecord != null ? sourceRecord.getId() : null,
                            "backup.restored",
                            auditMeta);
                });

                return new BackupRestoreResponse(
                        sourceRecord != null ? sourceRecord.getId() : null,
                        archive.backupName(),
                        archive.manifestVersion(),
                        conflictMode.name(),
                        plan.categoriesToCreate().size(),
                        plan.categoriesSkipped(),
                        plan.foldersToCreate().size(),
                        plan.foldersSkipped(),
                        plan.tagsToCreate().size(),
                        plan.tagsSkipped(),
                        plan.documentsToCreate().size(),
                        plan.skippedDocumentTitles().size(),
                        plan.bytesRestored(),
                        plan.skippedDocumentTitles(),
                        restoredAt);
            } catch (IOException ex) {
                rollbackStorageObjects(documentsBucket, uploadedStoragePaths);
                throw new StorageException("Failed while streaming restored file to storage.", ex);
            } catch (RuntimeException ex) {
                rollbackStorageObjects(documentsBucket, uploadedStoragePaths);
                throw ex;
            }
        } catch (IOException ex) {
            throw new BadRequestException("Backup archive could not be parsed: " + ex.getMessage());
        } finally {
            archiveService.deleteTempDirQuietly(extractDir);
        }
    }

    private RestorePlan buildRestorePlan(
            UUID userId,
            BackupArchiveService.StreamedBackupArchive archive,
            Map<UUID, ValidatedRestoreFile> validatedFiles,
            RestoreConflictMode conflictMode) {

        // --- Categories ---
        List<Category> existingCategories = categoryRepository.findAllByUserIdOrderBySystemDescNameAsc(userId);
        Map<UUID, Category> existingCategoriesById = new HashMap<>();
        Map<String, Category> existingCategoriesByName = new HashMap<>();
        Map<String, Category> existingCategoriesBySlug = new HashMap<>();
        Set<String> usedCategorySlugs = new HashSet<>();

        for (Category c : existingCategories) {
            existingCategoriesById.put(c.getId(), c);
            existingCategoriesByName.put(c.getName().trim().toLowerCase(Locale.ROOT), c);
            existingCategoriesBySlug.put(c.getSlug().trim().toLowerCase(Locale.ROOT), c);
            usedCategorySlugs.add(c.getSlug().trim().toLowerCase(Locale.ROOT));
        }

        Map<UUID, UUID> resolvedCategoryIdMap = new HashMap<>();
        List<Category> categoriesToCreate = new ArrayList<>();
        int categoriesSkipped = 0;

        for (BackupArchiveService.ArchivedCategory ac : archive.categories()) {
            String normalizedName = ac.name().trim().toLowerCase(Locale.ROOT);
            String normalizedSlug = ac.slug().trim().toLowerCase(Locale.ROOT);
            Category matched = existingCategoriesById.get(ac.id());
            if (matched == null) matched = existingCategoriesByName.get(normalizedName);
            if (matched == null) matched = existingCategoriesBySlug.get(normalizedSlug);

            if (matched != null) {
                resolvedCategoryIdMap.put(ac.id(), matched.getId());
                categoriesSkipped++;
            } else {
                String uniqueSlug = ensureUniqueSlug(normalizedSlug, usedCategorySlugs);
                Category created = new Category();
                created.setId(UUID.randomUUID());
                created.setUserId(userId);
                created.setName(ac.name().trim());
                created.setSlug(uniqueSlug);
                created.setDescription(ac.description());
                created.setSystem(false);
                categoriesToCreate.add(created);

                existingCategoriesById.put(created.getId(), created);
                existingCategoriesByName.put(normalizedName, created);
                existingCategoriesBySlug.put(uniqueSlug, created);
                resolvedCategoryIdMap.put(ac.id(), created.getId());
            }
        }

        // --- Folders (topologically sorted parents before children) ---
        List<BackupArchiveService.ArchivedFolder> orderedFolders = sortFoldersTopologically(archive.folders());
        List<Folder> existingFolders = folderRepository.findAllByUserIdOrderByUpdatedAtDesc(userId);
        Map<UUID, Folder> existingFoldersById = new HashMap<>();
        Map<String, Folder> existingFoldersByParentAndName = new HashMap<>();

        for (Folder f : existingFolders) {
            existingFoldersById.put(f.getId(), f);
            existingFoldersByParentAndName.put(folderNameKey(f.getParentFolderId(), f.getName()), f);
        }

        Map<UUID, UUID> resolvedFolderIdMap = new HashMap<>();
        List<Folder> foldersToCreate = new ArrayList<>();
        int foldersSkipped = 0;

        for (BackupArchiveService.ArchivedFolder af : orderedFolders) {
            UUID resolvedParentId = null;
            if (af.parentFolderId() != null) {
                if (resolvedFolderIdMap.containsKey(af.parentFolderId())) {
                    resolvedParentId = resolvedFolderIdMap.get(af.parentFolderId());
                } else if (existingFoldersById.containsKey(af.parentFolderId())) {
                    resolvedParentId = af.parentFolderId();
                }
            }

            Folder matched = existingFoldersById.get(af.id());
            if (matched == null) {
                matched = existingFoldersByParentAndName.get(folderNameKey(resolvedParentId, af.name()));
            }

            if (matched != null) {
                resolvedFolderIdMap.put(af.id(), matched.getId());
                foldersSkipped++;
            } else {
                Folder created = new Folder();
                created.setId(UUID.randomUUID());
                created.setUserId(userId);
                created.setParentFolderId(resolvedParentId);
                created.setName(af.name().trim());
                created.setColor(af.color());
                created.setDescription(af.description());
                foldersToCreate.add(created);

                existingFoldersById.put(created.getId(), created);
                existingFoldersByParentAndName.put(folderNameKey(resolvedParentId, created.getName()), created);
                resolvedFolderIdMap.put(af.id(), created.getId());
            }
        }

        // --- Tags ---
        List<Tag> existingTags = tagRepository.findAllByUserIdOrderByNameAsc(userId);
        Map<UUID, Tag> existingTagsById = new HashMap<>();
        Map<String, Tag> existingTagsByName = new HashMap<>();
        for (Tag t : existingTags) {
            existingTagsById.put(t.getId(), t);
            existingTagsByName.put(t.getName().trim().toLowerCase(Locale.ROOT), t);
        }

        Map<UUID, UUID> resolvedTagIdMap = new HashMap<>();
        List<Tag> tagsToCreate = new ArrayList<>();
        int tagsSkipped = 0;

        for (BackupArchiveService.ArchivedTag at : archive.tags()) {
            String normalizedName = at.name().trim().toLowerCase(Locale.ROOT);
            Tag matched = existingTagsById.get(at.id());
            if (matched == null) {
                matched = existingTagsByName.get(normalizedName);
            }
            if (matched != null) {
                resolvedTagIdMap.put(at.id(), matched.getId());
                tagsSkipped++;
            } else {
                Tag created = new Tag();
                created.setId(UUID.randomUUID());
                created.setUserId(userId);
                created.setName(at.name().trim());
                created.setColor(at.color());
                tagsToCreate.add(created);

                existingTagsById.put(created.getId(), created);
                existingTagsByName.put(normalizedName, created);
                resolvedTagIdMap.put(at.id(), created.getId());
            }
        }

        // --- Documents & DocumentTags ---
        List<Document> existingDocs = documentRepository.findAllByUserIdOrderByUploadedAtDesc(userId);
        Set<UUID> existingDocIds = new HashSet<>();
        Set<String> existingDocContentKeys = new HashSet<>();
        for (Document d : existingDocs) {
            existingDocIds.add(d.getId());
            if (d.getChecksumSha256() != null) {
                existingDocContentKeys.add(documentChecksumKey(d.getFolderId(), d.getFileName(), d.getChecksumSha256()));
            }
            existingDocContentKeys.add(documentTitleSizeKey(d.getFolderId(), d.getFileName(), d.getTitle(), d.getFileSizeBytes()));
        }

        String documentsBucket = properties.getSupabase().getDocumentsBucket();
        List<PlannedDocumentUpload> documentsToCreate = new ArrayList<>();
        List<DocumentTag> documentTagsToCreate = new ArrayList<>();
        List<String> skippedDocumentTitles = new ArrayList<>();
        long bytesRestored = 0L;

        for (BackupArchiveService.ArchivedDocument ad : archive.documents()) {
            UUID targetCategoryId = resolvedCategoryIdMap.get(ad.categoryId());
            if (targetCategoryId == null && existingCategoriesById.containsKey(ad.categoryId())) {
                targetCategoryId = ad.categoryId();
            }
            if (targetCategoryId == null) {
                throw new BadRequestException(
                        "Backup document \"" + ad.title() + "\" references unknown categoryId: " + ad.categoryId());
            }

            UUID targetFolderId = null;
            if (ad.folderId() != null) {
                if (resolvedFolderIdMap.containsKey(ad.folderId())) {
                    targetFolderId = resolvedFolderIdMap.get(ad.folderId());
                } else if (existingFoldersById.containsKey(ad.folderId())) {
                    targetFolderId = ad.folderId();
                }
            }

            ValidatedRestoreFile validated = validatedFiles.get(ad.id());
            String checksumKey = documentChecksumKey(targetFolderId, validated.fileName(), validated.checksumSha256());
            String titleSizeKey = documentTitleSizeKey(targetFolderId, validated.fileName(), ad.title(), validated.fileSizeBytes());

            boolean isDuplicate = existingDocIds.contains(ad.id())
                    || existingDocContentKeys.contains(checksumKey)
                    || existingDocContentKeys.contains(titleSizeKey);

            if (isDuplicate) {
                if (conflictMode == RestoreConflictMode.FAIL) {
                    throw new ConflictException(
                            "Document \"" + ad.title() + "\" (" + validated.fileName() + ") already exists in your workspace.");
                }
                skippedDocumentTitles.add(ad.title());
                continue;
            }

            UUID newDocId = UUID.randomUUID();
            String safeFileName = archiveService.sanitizeEntryFileName(validated.fileName());
            String storagePath = userId + "/" + newDocId + "/" + safeFileName;

            Document entity = new Document();
            entity.setId(newDocId);
            entity.setUserId(userId);
            entity.setCategoryId(targetCategoryId);
            entity.setFolderId(targetFolderId);
            entity.setTitle(ad.title());
            entity.setFileName(validated.fileName());
            entity.setFileType(validated.fileType());
            entity.setMimeType(validated.mimeType());
            entity.setFileSizeBytes(validated.fileSizeBytes());
            entity.setStorageBucket(documentsBucket);
            entity.setStoragePath(storagePath);
            entity.setChecksumSha256(validated.checksumSha256());
            entity.setPageCount(ad.pageCount());
            entity.setIssueDate(ad.issueDate());
            entity.setExpiryDate(ad.expiryDate());
            entity.setDescription(ad.description());
            if (ad.uploadedAt() != null) {
                entity.setUploadedAt(ad.uploadedAt());
            }

            documentsToCreate.add(new PlannedDocumentUpload(entity, validated.tempFile()));
            existingDocIds.add(newDocId);
            existingDocContentKeys.add(checksumKey);
            existingDocContentKeys.add(titleSizeKey);
            bytesRestored += validated.fileSizeBytes();

            if (ad.tagIds() != null && !ad.tagIds().isEmpty()) {
                Set<UUID> seenTagLinks = new HashSet<>();
                for (UUID oldTagId : ad.tagIds()) {
                    UUID resolvedTagId = resolvedTagIdMap.get(oldTagId);
                    if (resolvedTagId == null && existingTagsById.containsKey(oldTagId)) {
                        resolvedTagId = oldTagId;
                    }
                    if (resolvedTagId != null && seenTagLinks.add(resolvedTagId)) {
                        DocumentTag link = new DocumentTag();
                        link.setId(new DocumentTagId(newDocId, resolvedTagId));
                        link.setUserId(userId);
                        documentTagsToCreate.add(link);
                    }
                }
            }
        }

        return new RestorePlan(
                categoriesToCreate,
                categoriesSkipped,
                foldersToCreate,
                foldersSkipped,
                tagsToCreate,
                tagsSkipped,
                documentsToCreate,
                documentTagsToCreate,
                skippedDocumentTitles,
                bytesRestored);
    }

    private List<BackupArchiveService.ArchivedFolder> sortFoldersTopologically(
            List<BackupArchiveService.ArchivedFolder> input) {
        if (input.isEmpty()) {
            return input;
        }
        Map<UUID, BackupArchiveService.ArchivedFolder> byId = new LinkedHashMap<>();
        for (BackupArchiveService.ArchivedFolder folder : input) {
            byId.put(folder.id(), folder);
        }

        List<BackupArchiveService.ArchivedFolder> sorted = new ArrayList<>(input.size());
        Set<UUID> visited = new HashSet<>();
        Set<UUID> visiting = new HashSet<>();

        for (BackupArchiveService.ArchivedFolder folder : input) {
            visitFolder(folder, byId, visiting, visited, sorted);
        }
        return sorted;
    }

    private void visitFolder(
            BackupArchiveService.ArchivedFolder folder,
            Map<UUID, BackupArchiveService.ArchivedFolder> byId,
            Set<UUID> visiting,
            Set<UUID> visited,
            List<BackupArchiveService.ArchivedFolder> sorted) {
        if (visited.contains(folder.id())) {
            return;
        }
        if (!visiting.add(folder.id())) {
            throw new BadRequestException("Backup archive contains cyclic folder hierarchy.");
        }
        if (folder.parentFolderId() != null && byId.containsKey(folder.parentFolderId())) {
            visitFolder(byId.get(folder.parentFolderId()), byId, visiting, visited, sorted);
        }
        visiting.remove(folder.id());
        visited.add(folder.id());
        sorted.add(folder);
    }

    private String ensureUniqueSlug(String baseSlug, Set<String> usedSlugs) {
        String clean = baseSlug.replaceAll("[^a-z0-9-]+", "-").replaceAll("^-+|-+$", "");
        if (clean.isEmpty()) clean = "restored-category";
        String candidate = clean;
        int counter = 2;
        while (!usedSlugs.add(candidate)) {
            candidate = clean + "-" + counter++;
        }
        return candidate;
    }

    private String folderNameKey(UUID parentId, String name) {
        return (parentId != null ? parentId.toString() : "root")
                + "::"
                + name.trim().toLowerCase(Locale.ROOT);
    }

    private String documentChecksumKey(UUID folderId, String fileName, String sha256) {
        return (folderId != null ? folderId.toString() : "root")
                + "::"
                + fileName.trim().toLowerCase(Locale.ROOT)
                + "::sha256:"
                + sha256;
    }

    private String documentTitleSizeKey(UUID folderId, String fileName, String title, long sizeBytes) {
        return (folderId != null ? folderId.toString() : "root")
                + "::"
                + fileName.trim().toLowerCase(Locale.ROOT)
                + "::"
                + title.trim().toLowerCase(Locale.ROOT)
                + "::"
                + sizeBytes;
    }

    private void uploadFromTempFile(String bucket, String objectPath, String contentType, Path sourceFile)
            throws IOException {
        if (storageService instanceof StreamingStorageService streaming) {
            streaming.uploadFile(bucket, objectPath, contentType, sourceFile);
            return;
        }
        storageService.uploadObject(bucket, objectPath, contentType, Files.readAllBytes(sourceFile));
    }

    private void downloadToTempFile(String bucket, String objectPath, Path targetFile, long maxBytes)
            throws IOException {
        if (storageService instanceof StreamingStorageService streaming) {
            streaming.downloadObjectToFile(bucket, objectPath, targetFile, maxBytes);
            return;
        }
        byte[] bytes = storageService.downloadObject(bucket, objectPath);
        if (bytes != null && bytes.length > maxBytes) {
            throw new BadRequestException("Stored archive exceeds allowed size limit.");
        }
        Files.write(targetFile, bytes != null ? bytes : new byte[0]);
    }

    private void rollbackStorageObjects(String bucket, List<String> paths) {
        for (int i = paths.size() - 1; i >= 0; i--) {
            String path = paths.get(i);
            try {
                storageService.deleteObject(bucket, path);
            } catch (RuntimeException cleanupEx) {
                log.warn("Best-effort storage rollback failed for path {} during restore abort: {}", path, cleanupEx.getMessage());
            }
        }
    }

    private BackupRecord loadAvailableBackup(UUID userId, UUID backupId) {
        BackupRecord record = backupRepository.findByIdAndUserId(backupId, userId)
                .orElseThrow(() -> new ResourceNotFoundException("Backup not found."));
        boolean availableStatus = "completed".equalsIgnoreCase(record.getStatus())
                || "restored".equalsIgnoreCase(record.getStatus());
        if (!availableStatus || record.getStoragePath() == null) {
            throw new BadRequestException(
                    "Backup archive is not available because its status is " + record.getStatus() + ".");
        }
        return record;
    }

    private String buildDownloadFileName(BackupRecord record) {
        String safeSlug = record.getName()
                .toLowerCase()
                .replaceAll("[^a-z0-9]+", "-")
                .replaceAll("^-|-$", "");
        if (safeSlug.isBlank()) {
            safeSlug = "docback-backup";
        }
        return safeSlug + ".zip";
    }

    private BackupResponse toDto(BackupRecord b) {
        return new BackupResponse(
                b.getId(),
                b.getName(),
                b.getStatus(),
                b.getFormat(),
                b.getDocumentCount(),
                b.getFolderCount(),
                b.getTotalSizeBytes(),
                b.getErrorMessage(),
                b.getCompletedAt(),
                b.getCreatedAt());
    }

    private record ValidatedRestoreFile(
            String fileName,
            String fileType,
            String mimeType,
            long fileSizeBytes,
            String checksumSha256,
            Path tempFile) {
    }

    private record PlannedDocumentUpload(Document entity, Path sourceFile) {
    }

    private record RestorePlan(
            List<Category> categoriesToCreate,
            int categoriesSkipped,
            List<Folder> foldersToCreate,
            int foldersSkipped,
            List<Tag> tagsToCreate,
            int tagsSkipped,
            List<PlannedDocumentUpload> documentsToCreate,
            List<DocumentTag> documentTagsToCreate,
            List<String> skippedDocumentTitles,
            long bytesRestored) {
    }
}
