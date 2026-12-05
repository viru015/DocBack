package com.docback.controller;

import com.docback.dto.BackupCreateRequest;
import com.docback.dto.BackupResponse;
import com.docback.dto.BackupRestoreRequest;
import com.docback.dto.BackupRestoreResponse;
import com.docback.dto.BackupRestoreValidationResponse;
import com.docback.dto.RestoreConflictMode;
import com.docback.dto.SignedDownloadResponse;
import com.docback.security.CurrentUserService;
import com.docback.service.BackupService;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/backups")
public class BackupController {

    private final BackupService backupService;
    private final CurrentUserService currentUserService;

    public BackupController(BackupService backupService, CurrentUserService currentUserService) {
        this.backupService = backupService;
        this.currentUserService = currentUserService;
    }

    @GetMapping
    public List<BackupResponse> listBackups() {
        return backupService.listBackups(currentUserService.getCurrentUserId());
    }

    @PostMapping
    public ResponseEntity<BackupResponse> createBackup(
            @Valid @RequestBody(required = false) BackupCreateRequest request) {
        BackupResponse created = backupService.createBackup(
                currentUserService.getCurrentUserId(), request);
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteBackup(@PathVariable UUID id) {
        backupService.deleteBackup(currentUserService.getCurrentUserId(), id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/download")
    public SignedDownloadResponse createDownloadLink(@PathVariable UUID id) {
        return backupService.createDownloadLink(currentUserService.getCurrentUserId(), id);
    }

    @PostMapping("/{id}/validate-restore")
    public BackupRestoreValidationResponse validateRestore(@PathVariable UUID id) {
        return backupService.validateBackupRestore(currentUserService.getCurrentUserId(), id);
    }

    @PostMapping("/{id}/restore")
    public BackupRestoreResponse restoreBackup(
            @PathVariable UUID id,
            @RequestBody(required = false) BackupRestoreRequest request) {
        return backupService.restoreBackup(currentUserService.getCurrentUserId(), id, request);
    }

    @PostMapping(value = "/restore", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public BackupRestoreResponse restoreUploadedBackup(
            @RequestParam("file") MultipartFile file,
            @RequestParam(value = "onConflict", required = false, defaultValue = "SKIP")
            RestoreConflictMode onConflict) {
        return backupService.restoreUploadedBackup(currentUserService.getCurrentUserId(), file, onConflict);
    }
}
