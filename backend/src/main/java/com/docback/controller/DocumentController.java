package com.docback.controller;

import com.docback.dto.DocumentResponse;
import com.docback.dto.DocumentTagsReplaceRequest;
import com.docback.dto.DocumentUpdateRequest;
import com.docback.dto.PagedResponse;
import com.docback.dto.SignedDownloadResponse;
import com.docback.security.CurrentUserService;
import com.docback.service.DocumentService;
import jakarta.validation.Valid;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/documents")
public class DocumentController {

    private final DocumentService documentService;
    private final CurrentUserService currentUserService;

    public DocumentController(DocumentService documentService, CurrentUserService currentUserService) {
        this.documentService = documentService;
        this.currentUserService = currentUserService;
    }

    @GetMapping
    public PagedResponse<DocumentResponse> listDocuments(
            @RequestParam(required = false) String search,
            @RequestParam(required = false) UUID categoryId,
            @RequestParam(required = false) UUID folderId,
            @RequestParam(defaultValue = "false") boolean unfiledOnly,
            @RequestParam(required = false) UUID tagId,
            @RequestParam(defaultValue = "date") String sortBy,
            @RequestParam(defaultValue = "desc") String sortDir,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "25") int size) {
        return documentService.listDocuments(
                currentUserService.getCurrentUserId(),
                search,
                categoryId,
                folderId,
                unfiledOnly,
                tagId,
                sortBy,
                sortDir,
                page,
                size);
    }

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<DocumentResponse> uploadDocument(
            @RequestPart("file") MultipartFile file,
            @RequestParam("title") String title,
            @RequestParam("categoryId") UUID categoryId,
            @RequestParam(value = "folderId", required = false) UUID folderId,
            @RequestParam(value = "issueDate", required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate issueDate,
            @RequestParam(value = "expiryDate", required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate expiryDate,
            @RequestParam(value = "description", required = false) String description,
            @RequestParam(value = "tagIds", required = false) List<UUID> tagIds) {

        DocumentResponse created = documentService.uploadDocument(
                currentUserService.getCurrentUserId(),
                file,
                title,
                categoryId,
                folderId,
                issueDate,
                expiryDate,
                description,
                tagIds);
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @GetMapping("/{id}")
    public DocumentResponse getDocument(@PathVariable UUID id) {
        return documentService.getDocument(currentUserService.getCurrentUserId(), id);
    }

    @PatchMapping("/{id}")
    public DocumentResponse updateDocument(
            @PathVariable UUID id,
            @Valid @RequestBody DocumentUpdateRequest request) {
        return documentService.updateDocument(currentUserService.getCurrentUserId(), id, request);
    }

    @PostMapping("/{id}/tags/{tagId}")
    public DocumentResponse attachTag(@PathVariable UUID id, @PathVariable UUID tagId) {
        return documentService.attachTag(currentUserService.getCurrentUserId(), id, tagId);
    }

    @DeleteMapping("/{id}/tags/{tagId}")
    public DocumentResponse detachTag(@PathVariable UUID id, @PathVariable UUID tagId) {
        return documentService.detachTag(currentUserService.getCurrentUserId(), id, tagId);
    }

    @PutMapping("/{id}/tags")
    public DocumentResponse replaceTags(
            @PathVariable UUID id,
            @Valid @RequestBody DocumentTagsReplaceRequest request) {
        return documentService.replaceDocumentTags(currentUserService.getCurrentUserId(), id, request.tagIds());
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteDocument(@PathVariable UUID id) {
        documentService.deleteDocument(currentUserService.getCurrentUserId(), id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/download")
    public SignedDownloadResponse createDownloadLink(@PathVariable UUID id) {
        return documentService.createDownloadLink(currentUserService.getCurrentUserId(), id);
    }
}
