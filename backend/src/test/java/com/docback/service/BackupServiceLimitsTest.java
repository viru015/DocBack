package com.docback.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.docback.config.DocBackProperties;
import com.docback.dto.BackupCreateRequest;
import com.docback.entity.BackupRecord;
import com.docback.entity.Document;
import com.docback.exception.BadRequestException;
import com.docback.repository.BackupRecordRepository;
import com.docback.repository.CategoryRepository;
import com.docback.repository.DocumentRepository;
import com.docback.repository.DocumentTagRepository;
import com.docback.repository.FolderRepository;
import com.docback.repository.ProfileRepository;
import com.docback.repository.TagRepository;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.nio.charset.StandardCharsets;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.SimpleTransactionStatus;

class BackupServiceLimitsTest {

    @Test
    void failsSafelyAndSkipsStorageUploadWhenGeneratedArchiveExceedsConfiguredMaxBackupBytes() {
        BackupRecordRepository backupRepo = mock(BackupRecordRepository.class);
        DocumentRepository docRepo = mock(DocumentRepository.class);
        FolderRepository folderRepo = mock(FolderRepository.class);
        CategoryRepository catRepo = mock(CategoryRepository.class);
        TagRepository tagRepo = mock(TagRepository.class);
        DocumentTagRepository docTagRepo = mock(DocumentTagRepository.class);
        ProfileRepository profileRepo = mock(ProfileRepository.class);
        StorageService storageService = mock(StorageService.class);
        ActivityLogService activityLogService = mock(ActivityLogService.class);

        DocBackProperties props = new DocBackProperties();
        // Set tight 100-byte limit to prove createBackup checks archive size before Storage upload
        props.getUpload().setMaxBackupArchiveBytes(100L);

        StorageQuotaService quotaService = mock(StorageQuotaService.class);
        PlatformTransactionManager txManager = mock(PlatformTransactionManager.class);
        when(txManager.getTransaction(any(TransactionDefinition.class))).thenReturn(new SimpleTransactionStatus());

        BackupService service = new BackupService(
                backupRepo,
                docRepo,
                folderRepo,
                catRepo,
                tagRepo,
                docTagRepo,
                new FileValidationService(props),
                new StructuralFileScanService(),
                storageService,
                quotaService,
                new BackupArchiveService(new ObjectMapper()),
                activityLogService,
                props,
                txManager);

        UUID userId = UUID.randomUUID();
        UUID catId = UUID.randomUUID();
        Document doc = new Document();
        doc.setId(UUID.randomUUID());
        doc.setUserId(userId);
        doc.setCategoryId(catId);
        doc.setTitle("Large Sample");
        doc.setFileName("sample.pdf");
        doc.setFileType("PDF");
        doc.setMimeType("application/pdf");
        doc.setFileSizeBytes(20);
        doc.setStorageBucket("documents");
        doc.setStoragePath(userId + "/sample.pdf");
        doc.setUploadedAt(OffsetDateTime.now(ZoneOffset.UTC));

        when(docRepo.findAllByUserIdOrderByUploadedAtDesc(userId)).thenReturn(List.of(doc));
        when(folderRepo.findAllByUserIdOrderByUpdatedAtDesc(userId)).thenReturn(List.of());
        when(catRepo.findAllByUserIdOrderBySystemDescNameAsc(userId)).thenReturn(List.of());
        when(tagRepo.findAllByUserIdOrderByNameAsc(userId)).thenReturn(List.of());
        when(docTagRepo.findAllByUserId(userId)).thenReturn(List.of());
        when(storageService.downloadObject("documents", doc.getStoragePath()))
                .thenReturn("%PDF-1.7\n1234567890".getBytes(StandardCharsets.US_ASCII));

        BackupRecord savedRecord = new BackupRecord();
        when(backupRepo.save(any(BackupRecord.class))).thenAnswer(inv -> inv.getArgument(0));

        assertThatThrownBy(() -> service.createBackup(userId, new BackupCreateRequest("Over Limit")))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("exceeds the maximum allowed backup size");

        verify(storageService, never()).uploadObject(anyString(), anyString(), anyString(), any());
        assertThat(savedRecord).isNotNull();
    }
}
