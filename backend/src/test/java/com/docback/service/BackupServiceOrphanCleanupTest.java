package com.docback.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.docback.config.DocBackProperties;
import com.docback.dto.BackupCreateRequest;
import com.docback.entity.BackupRecord;
import com.docback.entity.Document;
import com.docback.exception.StorageException;
import com.docback.repository.BackupRecordRepository;
import com.docback.repository.CategoryRepository;
import com.docback.repository.DocumentRepository;
import com.docback.repository.DocumentTagRepository;
import com.docback.repository.FolderRepository;
import com.docback.repository.TagRepository;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.nio.charset.StandardCharsets;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.SimpleTransactionStatus;

class BackupServiceOrphanCleanupTest {

    @Test
    void deletesUploadedBackupObjectWhenFinalDbPersistenceFailsAndPreservesOriginalDbFailure() {
        UUID userId = UUID.randomUUID();
        AtomicInteger commitCalls = new AtomicInteger(0);
        BackupRecord persistedRecord = new BackupRecord();

        BackupService service = buildService(userId, persistedRecord, commitCalls, false);

        assertThatThrownBy(() -> service.createBackup(userId, new BackupCreateRequest("DB Failure Test")))
                .isInstanceOf(DataAccessResourceFailureException.class)
                .hasMessageContaining("Simulated database commit outage");

        assertThat(persistedRecord.getStatus()).isEqualTo("failed");
        assertThat(persistedRecord.getStoragePath()).isNull();
    }

    @Test
    void suppressesStorageCleanupFailureAndMarkFailureWithoutMaskingOriginalDbException() {
        UUID userId = UUID.randomUUID();
        AtomicInteger commitCalls = new AtomicInteger(0);
        BackupRecord persistedRecord = new BackupRecord();

        BackupService service = buildService(userId, persistedRecord, commitCalls, true);

        assertThatThrownBy(() -> service.createBackup(userId, new BackupCreateRequest("Double Failure Test")))
                .isInstanceOf(DataAccessResourceFailureException.class)
                .hasMessageContaining("Simulated database commit outage");
    }

    private BackupService buildService(
            UUID userId,
            BackupRecord trackedRecord,
            AtomicInteger saveCalls,
            boolean failCleanupAndMark) {
        Document doc = new Document();
        doc.setId(UUID.randomUUID());
        doc.setUserId(userId);
        doc.setCategoryId(UUID.randomUUID());
        doc.setTitle("Transcript");
        doc.setFileName("transcript.pdf");
        doc.setFileType("PDF");
        doc.setMimeType("application/pdf");
        doc.setFileSizeBytes(20);
        doc.setStorageBucket("documents");
        doc.setStoragePath(userId + "/" + doc.getId() + "/transcript.pdf");
        doc.setUploadedAt(OffsetDateTime.now(ZoneOffset.UTC));

        DocumentRepository docRepo = mock(DocumentRepository.class);
        FolderRepository folderRepo = mock(FolderRepository.class);
        CategoryRepository catRepo = mock(CategoryRepository.class);
        TagRepository tagRepo = mock(TagRepository.class);
        DocumentTagRepository docTagRepo = mock(DocumentTagRepository.class);
        BackupRecordRepository backupRepo = mock(BackupRecordRepository.class);
        ActivityLogService activityLogService = mock(ActivityLogService.class);
        StorageService storageService = mock(StorageService.class);
        StorageQuotaService quotaService = mock(StorageQuotaService.class);

        when(docRepo.findAllByUserIdOrderByUploadedAtDesc(userId)).thenReturn(List.of(doc));
        when(folderRepo.findAllByUserIdOrderByUpdatedAtDesc(userId)).thenReturn(List.of());
        when(catRepo.findAllByUserIdOrderBySystemDescNameAsc(userId)).thenReturn(List.of());
        when(tagRepo.findAllByUserIdOrderByNameAsc(userId)).thenReturn(List.of());
        when(docTagRepo.findAllByUserId(userId)).thenReturn(List.of());

        when(storageService.downloadObject("documents", doc.getStoragePath()))
                .thenReturn("%PDF-1.7\nhello world!".getBytes(StandardCharsets.US_ASCII));

        when(backupRepo.findByIdAndUserId(any(UUID.class), eq(userId))).thenAnswer(inv -> Optional.of(trackedRecord));
        when(backupRepo.save(any(BackupRecord.class))).thenAnswer(inv -> {
            BackupRecord arg = inv.getArgument(0);
            int call = saveCalls.incrementAndGet();
            if (call == 2) {
                throw new DataAccessResourceFailureException("Simulated database commit outage");
            }
            if (failCleanupAndMark && call == 3) {
                throw new DataAccessResourceFailureException("Simulated secondary mark-failed DB outage");
            }
            trackedRecord.setId(arg.getId());
            trackedRecord.setUserId(arg.getUserId());
            trackedRecord.setName(arg.getName());
            trackedRecord.setStatus(arg.getStatus());
            trackedRecord.setStorageBucket(arg.getStorageBucket());
            trackedRecord.setStoragePath(arg.getStoragePath());
            return trackedRecord;
        });

        if (failCleanupAndMark) {
            doThrow(new StorageException("Simulated deleteObject outage"))
                    .when(storageService).deleteObject(eq("backups"), argThat(p -> p.startsWith(userId + "/")));
        }

        DocBackProperties props = new DocBackProperties();
        PlatformTransactionManager txManager = mock(PlatformTransactionManager.class);
        when(txManager.getTransaction(any(TransactionDefinition.class))).thenReturn(new SimpleTransactionStatus());

        return new BackupService(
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
                txManager) {
            // Helper check verifies deleteObject was called only for owner's prefix after failure
            @Override
            public com.docback.dto.BackupResponse createBackup(UUID uId, BackupCreateRequest req) {
                try {
                    return super.createBackup(uId, req);
                } finally {
                    verify(storageService).deleteObject(
                            eq("backups"),
                            argThat(path -> path.startsWith(uId + "/") && path.endsWith("/backup.zip")));
                }
            }
        };
    }
}
