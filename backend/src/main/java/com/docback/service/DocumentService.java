package com.docback.service;

import com.docback.config.DocBackProperties;
import com.docback.dto.DocumentResponse;
import com.docback.dto.DocumentUpdateRequest;
import com.docback.dto.PagedResponse;
import com.docback.dto.SignedDownloadResponse;
import com.docback.dto.TagSummary;
import com.docback.entity.Category;
import com.docback.entity.Document;
import com.docback.entity.DocumentTag;
import com.docback.entity.DocumentTagId;
import com.docback.entity.Folder;
import com.docback.entity.Tag;
import com.docback.exception.BadRequestException;
import com.docback.exception.ResourceNotFoundException;
import com.docback.repository.CategoryRepository;
import com.docback.repository.DocumentRepository;
import com.docback.repository.DocumentTagRepository;
import com.docback.repository.FolderRepository;
import com.docback.repository.TagRepository;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.multipart.MultipartFile;

@Service
public class DocumentService {

    private static final Logger log = LoggerFactory.getLogger(DocumentService.class);

    private final DocumentRepository documentRepository;
    private final CategoryRepository categoryRepository;
    private final FolderRepository folderRepository;
    private final TagRepository tagRepository;
    private final DocumentTagRepository documentTagRepository;
    private final FileValidationService fileValidationService;
    private final FileScanService fileScanService;
    private final StorageService storageService;
    private final StorageQuotaService storageQuotaService;
    private final ActivityLogService activityLogService;
    private final DocBackProperties properties;
    private final TransactionTemplate readTxTemplate;
    private final TransactionTemplate writeTxTemplate;

    public DocumentService(
            DocumentRepository documentRepository,
            CategoryRepository categoryRepository,
            FolderRepository folderRepository,
            TagRepository tagRepository,
            DocumentTagRepository documentTagRepository,
            FileValidationService fileValidationService,
            FileScanService fileScanService,
            StorageService storageService,
            StorageQuotaService storageQuotaService,
            ActivityLogService activityLogService,
            DocBackProperties properties,
            PlatformTransactionManager transactionManager) {
        this.documentRepository = documentRepository;
        this.categoryRepository = categoryRepository;
        this.folderRepository = folderRepository;
        this.tagRepository = tagRepository;
        this.documentTagRepository = documentTagRepository;
        this.fileValidationService = fileValidationService;
        this.fileScanService = fileScanService;
        this.storageService = storageService;
        this.storageQuotaService = storageQuotaService;
        this.activityLogService = activityLogService;
        this.properties = properties;
        this.writeTxTemplate = new TransactionTemplate(transactionManager);
        this.readTxTemplate = new TransactionTemplate(transactionManager);
        this.readTxTemplate.setReadOnly(true);
    }

    @Transactional(readOnly = true)
    public PagedResponse<DocumentResponse> listDocuments(
            UUID userId,
            String search,
            UUID categoryId,
            UUID folderId,
            boolean unfiledOnly,
            UUID tagId,
            String sortBy,
            String sortDir,
            int page,
            int size) {

        int safePage = Math.max(0, page);
        int safeSize = Math.min(100, Math.max(1, size));
        Sort sort = resolveSort(sortBy, sortDir);
        String searchPattern = (search == null || search.isBlank())
                ? null
                : "%" + search.trim().toLowerCase() + "%";

        Page<Document> result = documentRepository.searchActiveDocuments(
                userId,
                categoryId,
                unfiledOnly ? null : folderId,
                unfiledOnly,
                tagId,
                searchPattern,
                PageRequest.of(safePage, safeSize, sort));

        Map<UUID, String> folderNames = folderRepository.findAllByUserIdOrderByUpdatedAtDesc(userId)
                .stream()
                .collect(Collectors.toMap(Folder::getId, Folder::getName, (a, b) -> a));
        Map<UUID, String> categoryNames = categoryRepository.findAllByUserIdOrderBySystemDescNameAsc(userId)
                .stream()
                .collect(Collectors.toMap(Category::getId, Category::getName, (a, b) -> a));
        List<UUID> pageDocIds = result.getContent().stream().map(Document::getId).toList();
        Map<UUID, List<TagSummary>> tagsByDocument = buildDocumentTagMap(userId, pageDocIds);

        return new PagedResponse<>(
                result.getContent().stream()
                        .map(d -> toDto(d, folderNames, categoryNames, tagsByDocument.getOrDefault(d.getId(), List.of())))
                        .toList(),
                result.getNumber(),
                result.getSize(),
                result.getTotalElements(),
                result.getTotalPages());
    }

    @Transactional(readOnly = true)
    public DocumentResponse getDocument(UUID userId, UUID documentId) {
        Document doc = documentRepository.findByIdAndUserId(documentId, userId)
                .orElseThrow(() -> new ResourceNotFoundException("Document not found."));
        return toSingleDto(userId, doc);
    }

    public DocumentResponse uploadDocument(
            UUID userId,
            MultipartFile file,
            String title,
            UUID categoryId,
            UUID folderId,
            LocalDate issueDate,
            LocalDate expiryDate,
            String description,
            List<UUID> tagIds) {

        if (title == null || title.isBlank() || title.trim().length() > 255) {
            throw new BadRequestException("Document title must be between 1 and 255 characters.");
        }
        validateDates(issueDate, expiryDate);

        // Verify ownership in a short read-only transaction before staging or reserving quota
        UploadTargets targets = readTxTemplate.execute(status -> {
            Category category = categoryRepository.findByIdAndUserId(categoryId, userId)
                    .orElseThrow(() -> new ResourceNotFoundException("Category not found."));
            if (folderId != null && !folderRepository.existsByIdAndUserId(folderId, userId)) {
                throw new ResourceNotFoundException("Folder not found.");
            }
            List<Tag> verifiedTags = resolveOwnedTags(userId, tagIds);
            return new UploadTargets(category.getId(), verifiedTags);
        });

        Path tempFile = null;
        StorageQuotaService.ReservationHandle reservation = StorageQuotaService.ReservationHandle.noop();
        boolean uploadedToStorage = false;
        UUID documentId = UUID.randomUUID();
        String bucket = properties.getSupabase().getDocumentsBucket();
        String storagePath = null;

        try {
            tempFile = Files.createTempFile("docback-upload-", ".tmp");
            FileValidationService.ValidatedFileMeta validated = fileValidationService.validateToTempFile(file, tempFile);
            fileScanService.scanFile(validated.fileName(), validated.mimeType(), tempFile);

            // Reserve quota atomically (locks user's Profile briefly) and release DB connection before Storage HTTP
            reservation = storageQuotaService.reserve(
                    userId,
                    validated.fileSizeBytes(),
                    "Uploading this document exceeds your storage quota.");

            // Backend constructs the storage path exclusively from the authenticated user's UUID
            storagePath = userId + "/" + documentId + "/" + validated.fileName();
            uploadTempFileToStorage(bucket, storagePath, validated.mimeType(), tempFile);
            uploadedToStorage = true;

            String finalStoragePath = storagePath;
            return storageQuotaService.commitWithQuotaVerification(
                    userId,
                    reservation,
                    "Uploading this document exceeds your storage quota.",
                    () -> {
                        Document doc = new Document();
                        doc.setId(documentId);
                        doc.setUserId(userId);
                        doc.setCategoryId(targets.categoryId());
                        doc.setFolderId(folderId);
                        doc.setTitle(title.trim());
                        doc.setFileName(validated.fileName());
                        doc.setFileType(validated.fileType());
                        doc.setMimeType(validated.mimeType());
                        doc.setFileSizeBytes(validated.fileSizeBytes());
                        doc.setStorageBucket(bucket);
                        doc.setStoragePath(finalStoragePath);
                        doc.setChecksumSha256(validated.checksumSha256());
                        doc.setIssueDate(issueDate);
                        doc.setExpiryDate(expiryDate);
                        doc.setDescription(description != null && !description.isBlank() ? description.trim() : null);

                        Document saved = documentRepository.save(doc);

                        if (!targets.verifiedTags().isEmpty()) {
                            List<DocumentTag> associations = targets.verifiedTags().stream().map(tag -> {
                                DocumentTag dt = new DocumentTag();
                                dt.setId(new DocumentTagId(saved.getId(), tag.getId()));
                                dt.setUserId(userId);
                                return dt;
                            }).toList();
                            documentTagRepository.saveAll(associations);
                        }

                        activityLogService.record(
                                userId,
                                "document",
                                saved.getId(),
                                "document.uploaded",
                                Map.of("title", saved.getTitle(), "fileType", saved.getFileType()));
                        return toSingleDto(userId, saved);
                    });
        } catch (IOException ex) {
            throw new BadRequestException("Unable to stage uploaded file safely.");
        } catch (RuntimeException ex) {
            if (uploadedToStorage && storagePath != null) {
                try {
                    storageService.deleteObject(bucket, storagePath);
                } catch (RuntimeException cleanupEx) {
                    log.warn("Failed to roll back storage object after DB error for document {}", documentId);
                }
            }
            throw ex;
        } finally {
            reservation.release();
            deleteTempFileQuietly(tempFile);
        }
    }

    @Transactional
    public DocumentResponse updateDocument(UUID userId, UUID documentId, DocumentUpdateRequest request) {
        Document doc = documentRepository.findByIdAndUserId(documentId, userId)
                .orElseThrow(() -> new ResourceNotFoundException("Document not found."));

        if (request.title() != null) {
            if (request.title().isBlank()) {
                throw new BadRequestException("Document title cannot be blank.");
            }
            doc.setTitle(request.title().trim());
        }

        if (request.categoryId() != null) {
            categoryRepository.findByIdAndUserId(request.categoryId(), userId)
                    .orElseThrow(() -> new ResourceNotFoundException("Category not found."));
            doc.setCategoryId(request.categoryId());
        }

        if (Boolean.TRUE.equals(request.clearFolder())) {
            doc.setFolderId(null);
        } else if (request.folderId() != null) {
            if (!folderRepository.existsByIdAndUserId(request.folderId(), userId)) {
                throw new ResourceNotFoundException("Folder not found.");
            }
            doc.setFolderId(request.folderId());
        }

        LocalDate nextIssue = Boolean.TRUE.equals(request.clearIssueDate())
                ? null
                : (request.issueDate() != null ? request.issueDate() : doc.getIssueDate());
        LocalDate nextExpiry = Boolean.TRUE.equals(request.clearExpiryDate())
                ? null
                : (request.expiryDate() != null ? request.expiryDate() : doc.getExpiryDate());
        validateDates(nextIssue, nextExpiry);
        doc.setIssueDate(nextIssue);
        doc.setExpiryDate(nextExpiry);

        if (request.description() != null) {
            doc.setDescription(request.description().isBlank() ? null : request.description().trim());
        }

        Document saved = documentRepository.save(doc);
        activityLogService.record(
                userId,
                "document",
                saved.getId(),
                "document.updated",
                Map.of("title", saved.getTitle()));
        return toSingleDto(userId, saved);
    }

    @Transactional
    public DocumentResponse attachTag(UUID userId, UUID documentId, UUID tagId) {
        Document doc = documentRepository.findByIdAndUserId(documentId, userId)
                .orElseThrow(() -> new ResourceNotFoundException("Document not found."));
        Tag tag = tagRepository.findByIdAndUserId(tagId, userId)
                .orElseThrow(() -> new ResourceNotFoundException("Tag not found."));

        if (!documentTagRepository.existsByUserIdAndIdDocumentIdAndIdTagId(userId, documentId, tagId)) {
            DocumentTag assoc = new DocumentTag();
            assoc.setId(new DocumentTagId(documentId, tagId));
            assoc.setUserId(userId);
            documentTagRepository.save(assoc);
            activityLogService.record(
                    userId,
                    "document",
                    documentId,
                    "document.tag_attached",
                    Map.of("title", doc.getTitle(), "tag", tag.getName()));
        }
        return toSingleDto(userId, doc);
    }

    @Transactional
    public DocumentResponse detachTag(UUID userId, UUID documentId, UUID tagId) {
        Document doc = documentRepository.findByIdAndUserId(documentId, userId)
                .orElseThrow(() -> new ResourceNotFoundException("Document not found."));
        if (documentTagRepository.existsByUserIdAndIdDocumentIdAndIdTagId(userId, documentId, tagId)) {
            documentTagRepository.deleteByUserIdAndIdDocumentIdAndIdTagId(userId, documentId, tagId);
            activityLogService.record(
                    userId,
                    "document",
                    documentId,
                    "document.tag_detached",
                    Map.of("title", doc.getTitle(), "tagId", tagId.toString()));
        }
        return toSingleDto(userId, doc);
    }

    @Transactional
    public DocumentResponse replaceDocumentTags(UUID userId, UUID documentId, List<UUID> tagIds) {
        Document doc = documentRepository.findByIdAndUserId(documentId, userId)
                .orElseThrow(() -> new ResourceNotFoundException("Document not found."));
        List<Tag> verifiedTags = resolveOwnedTags(userId, tagIds);

        documentTagRepository.deleteAllByUserIdAndIdDocumentId(userId, documentId);
        documentTagRepository.flush();

        if (!verifiedTags.isEmpty()) {
            List<DocumentTag> associations = verifiedTags.stream().map(tag -> {
                DocumentTag assoc = new DocumentTag();
                assoc.setId(new DocumentTagId(documentId, tag.getId()));
                assoc.setUserId(userId);
                return assoc;
            }).toList();
            documentTagRepository.saveAll(associations);
        }

        activityLogService.record(
                userId,
                "document",
                documentId,
                "document.tags_updated",
                Map.of("title", doc.getTitle(), "tagCount", verifiedTags.size()));
        return toSingleDto(userId, doc);
    }

    public void deleteDocument(UUID userId, UUID documentId) {
        DocumentTarget target = readTxTemplate.execute(status -> {
            Document doc = documentRepository.findByIdAndUserId(documentId, userId)
                    .orElseThrow(() -> new ResourceNotFoundException("Document not found."));
            return new DocumentTarget(doc.getId(), doc.getTitle(), doc.getFileName(), doc.getStorageBucket(), doc.getStoragePath());
        });

        // Delete private storage object outside DB transaction so no connection is held across HTTP
        storageService.deleteObject(target.storageBucket(), target.storagePath());

        writeTxTemplate.executeWithoutResult(status -> {
            documentTagRepository.deleteAllByUserIdAndIdDocumentId(userId, documentId);
            documentRepository.findByIdAndUserId(documentId, userId).ifPresent(doc -> {
                documentRepository.delete(doc);
                activityLogService.record(
                        userId,
                        "document",
                        documentId,
                        "document.deleted",
                        Map.of("title", target.title()));
            });
        });
    }

    public SignedDownloadResponse createDownloadLink(UUID userId, UUID documentId) {
        DocumentTarget target = readTxTemplate.execute(status -> {
            Document doc = documentRepository.findByIdAndUserId(documentId, userId)
                    .orElseThrow(() -> new ResourceNotFoundException("Document not found."));
            return new DocumentTarget(doc.getId(), doc.getTitle(), doc.getFileName(), doc.getStorageBucket(), doc.getStoragePath());
        });

        int expiresIn = properties.getSupabase().getSignedUrlExpirySeconds();
        StorageService.SignedUrlResult result = storageService.createSignedDownloadUrl(
                target.storageBucket(),
                target.storagePath(),
                expiresIn);

        writeTxTemplate.executeWithoutResult(status -> activityLogService.record(
                userId,
                "document",
                target.id(),
                "document.download_requested",
                Map.of("title", target.title())));
        return new SignedDownloadResponse(
                result.signedUrl(),
                expiresIn,
                result.expiresAt(),
                target.fileName());
    }

    private void uploadTempFileToStorage(String bucket, String storagePath, String contentType, Path sourceFile)
            throws IOException {
        if (storageService instanceof StreamingStorageService streaming) {
            streaming.uploadFile(bucket, storagePath, contentType, sourceFile);
            return;
        }
        storageService.uploadObject(bucket, storagePath, contentType, Files.readAllBytes(sourceFile));
    }

    private void deleteTempFileQuietly(Path tempFile) {
        if (tempFile != null) {
            try {
                Files.deleteIfExists(tempFile);
            } catch (IOException ignored) {
                // Best-effort cleanup
            }
        }
    }

    private List<Tag> resolveOwnedTags(UUID userId, List<UUID> tagIds) {
        if (tagIds == null || tagIds.isEmpty()) {
            return List.of();
        }
        Set<UUID> uniqueIds = new LinkedHashSet<>(tagIds);
        List<Tag> tags = new ArrayList<>(uniqueIds.size());
        for (UUID tagId : uniqueIds) {
            if (tagId == null) continue;
            Tag ownedTag = tagRepository.findByIdAndUserId(tagId, userId)
                    .orElseThrow(() -> new ResourceNotFoundException("Tag not found."));
            tags.add(ownedTag);
        }
        return tags;
    }

    private Map<UUID, List<TagSummary>> buildDocumentTagMap(UUID userId, Collection<UUID> documentIds) {
        if (documentIds == null || documentIds.isEmpty()) {
            return Map.of();
        }
        Map<UUID, TagSummary> tagSummaryById = tagRepository.findAllByUserIdOrderByNameAsc(userId)
                .stream()
                .collect(Collectors.toMap(
                        Tag::getId,
                        t -> new TagSummary(t.getId(), t.getName(), t.getColor()),
                        (a, b) -> a));

        Map<UUID, List<TagSummary>> result = new HashMap<>();
        for (DocumentTag assoc : documentTagRepository.findAllByUserIdAndIdDocumentIdIn(userId, documentIds)) {
            TagSummary summary = tagSummaryById.get(assoc.getId().getTagId());
            if (summary != null) {
                result.computeIfAbsent(assoc.getId().getDocumentId(), k -> new ArrayList<>()).add(summary);
            }
        }
        result.values().forEach(list -> list.sort(Comparator.comparing(TagSummary::name, String.CASE_INSENSITIVE_ORDER)));
        return result;
    }

    private record UploadTargets(UUID categoryId, List<Tag> verifiedTags) {
    }

    private record DocumentTarget(
            UUID id,
            String title,
            String fileName,
            String storageBucket,
            String storagePath) {
    }

    private void validateDates(LocalDate issueDate, LocalDate expiryDate) {
        if (issueDate != null && expiryDate != null && expiryDate.isBefore(issueDate)) {
            throw new BadRequestException("Expiry date cannot be earlier than issue date.");
        }
    }

    private Sort resolveSort(String sortBy, String sortDir) {
        Sort.Direction direction = "asc".equalsIgnoreCase(sortDir)
                ? Sort.Direction.ASC
                : Sort.Direction.DESC;
        String field = switch (sortBy == null ? "date" : sortBy.toLowerCase()) {
            case "name", "title" -> "title";
            case "size" -> "fileSizeBytes";
            default -> "uploadedAt";
        };
        return Sort.by(direction, field);
    }

    private DocumentResponse toSingleDto(UUID userId, Document doc) {
        String folderName = doc.getFolderId() != null
                ? folderRepository.findByIdAndUserId(doc.getFolderId(), userId)
                        .map(Folder::getName)
                        .orElse(null)
                : null;
        String categoryName = categoryRepository.findByIdAndUserId(doc.getCategoryId(), userId)
                .map(Category::getName)
                .orElse("Others");

        Map<UUID, TagSummary> userTags = tagRepository.findAllByUserIdOrderByNameAsc(userId)
                .stream()
                .collect(Collectors.toMap(
                        Tag::getId,
                        t -> new TagSummary(t.getId(), t.getName(), t.getColor()),
                        (a, b) -> a));

        List<TagSummary> docTags = documentTagRepository.findAllByUserIdAndIdDocumentId(userId, doc.getId())
                .stream()
                .map(dt -> userTags.get(dt.getId().getTagId()))
                .filter(java.util.Objects::nonNull)
                .sorted(Comparator.comparing(TagSummary::name, String.CASE_INSENSITIVE_ORDER))
                .toList();

        return new DocumentResponse(
                doc.getId(),
                doc.getFolderId(),
                folderName,
                doc.getCategoryId(),
                categoryName,
                doc.getTitle(),
                doc.getFileName(),
                doc.getFileType(),
                doc.getMimeType(),
                doc.getFileSizeBytes(),
                doc.getPageCount(),
                doc.getIssueDate(),
                doc.getExpiryDate(),
                doc.getDescription(),
                doc.isArchived(),
                docTags,
                doc.getUploadedAt(),
                doc.getUpdatedAt());
    }

    private DocumentResponse toDto(
            Document doc,
            Map<UUID, String> folderNames,
            Map<UUID, String> categoryNames,
            List<TagSummary> tags) {
        String folderName = doc.getFolderId() != null ? folderNames.get(doc.getFolderId()) : null;
        String categoryName = categoryNames.getOrDefault(doc.getCategoryId(), "Others");
        return new DocumentResponse(
                doc.getId(),
                doc.getFolderId(),
                folderName,
                doc.getCategoryId(),
                categoryName,
                doc.getTitle(),
                doc.getFileName(),
                doc.getFileType(),
                doc.getMimeType(),
                doc.getFileSizeBytes(),
                doc.getPageCount(),
                doc.getIssueDate(),
                doc.getExpiryDate(),
                doc.getDescription(),
                doc.isArchived(),
                tags,
                doc.getUploadedAt(),
                doc.getUpdatedAt());
    }
}
