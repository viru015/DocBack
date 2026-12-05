package com.docback.service;

import com.docback.entity.BackupRecord;
import com.docback.entity.Document;
import com.docback.repository.ActivityLogRepository;
import com.docback.repository.BackupRecordRepository;
import com.docback.repository.CategoryRepository;
import com.docback.repository.DocumentRepository;
import com.docback.repository.DocumentTagRepository;
import com.docback.repository.FolderRepository;
import com.docback.repository.ProfileRepository;
import com.docback.repository.ReminderRepository;
import com.docback.repository.TagRepository;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Provides short, isolated database transactions for account deletion so that blocking
 * Supabase Storage and Auth Admin HTTP requests never hold a database transaction open.
 */
@Service
public class AccountDatabaseCleanupService {

    public record StorageObjectRef(String bucket, String path) {
    }

    private final DocumentRepository documentRepository;
    private final BackupRecordRepository backupRecordRepository;
    private final DocumentTagRepository documentTagRepository;
    private final ReminderRepository reminderRepository;
    private final FolderRepository folderRepository;
    private final TagRepository tagRepository;
    private final CategoryRepository categoryRepository;
    private final ActivityLogRepository activityLogRepository;
    private final ProfileRepository profileRepository;

    public AccountDatabaseCleanupService(
            DocumentRepository documentRepository,
            BackupRecordRepository backupRecordRepository,
            DocumentTagRepository documentTagRepository,
            ReminderRepository reminderRepository,
            FolderRepository folderRepository,
            TagRepository tagRepository,
            CategoryRepository categoryRepository,
            ActivityLogRepository activityLogRepository,
            ProfileRepository profileRepository) {
        this.documentRepository = documentRepository;
        this.backupRecordRepository = backupRecordRepository;
        this.documentTagRepository = documentTagRepository;
        this.reminderRepository = reminderRepository;
        this.folderRepository = folderRepository;
        this.tagRepository = tagRepository;
        this.categoryRepository = categoryRepository;
        this.activityLogRepository = activityLogRepository;
        this.profileRepository = profileRepository;
    }

    /**
     * Reads all owned document and backup Storage paths for the given user in a short read-only
     * transaction, verifying every path starts with {@code userId + "/"}.
     */
    @Transactional(readOnly = true)
    public List<StorageObjectRef> snapshotStorageTargets(UUID userId) {
        String expectedPrefix = userId + "/";
        Set<StorageObjectRef> targets = new LinkedHashSet<>();

        for (Document doc : documentRepository.findAllByUserIdOrderByUploadedAtDesc(userId)) {
            addOwnedTarget(targets, doc.getStorageBucket(), doc.getStoragePath(), expectedPrefix);
        }
        for (BackupRecord backup : backupRecordRepository.findAllByUserIdOrderByCreatedAtDesc(userId)) {
            addOwnedTarget(targets, backup.getStorageBucket(), backup.getStoragePath(), expectedPrefix);
        }

        return List.copyOf(targets);
    }

    /**
     * Explicitly removes any remaining database records owned by {@code userId} in foreign-key order.
     * In production PostgreSQL this safely complements {@code auth.users ON DELETE CASCADE}; in
     * non-cascading schemas (such as integration tests) it deletes every row cleanly.
     */
    @Transactional
    public void purgeUserRecords(UUID userId) {
        documentTagRepository.deleteAllByUserId(userId);
        reminderRepository.deleteAllByUserId(userId);
        documentRepository.deleteAllByUserId(userId);
        folderRepository.clearParentLinksByUserId(userId);
        folderRepository.deleteAllByUserId(userId);
        tagRepository.deleteAllByUserId(userId);
        categoryRepository.deleteAllByUserId(userId);
        backupRecordRepository.deleteAllByUserId(userId);
        activityLogRepository.deleteAllByUserId(userId);
        profileRepository.deleteProfileById(userId);
    }

    private void addOwnedTarget(
            Set<StorageObjectRef> targets,
            String bucket,
            String path,
            String expectedPrefix) {
        if (bucket == null || bucket.isBlank() || path == null || path.isBlank()) {
            return;
        }
        String trimmedPath = path.trim();
        if (!trimmedPath.startsWith(expectedPrefix) || trimmedPath.contains("..")) {
            return;
        }
        targets.add(new StorageObjectRef(bucket.trim(), trimmedPath));
    }
}
