package com.docback.service;

import com.docback.exception.AccountDeletionException;
import com.docback.exception.BadRequestException;
import com.docback.exception.StorageException;
import com.docback.service.AccountDatabaseCleanupService.StorageObjectRef;
import java.util.List;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

/**
 * Orchestrates complete, retry-safe account deletion across private Supabase Storage,
 * Supabase Auth, and PostgreSQL without holding a long-running database transaction open
 * during external HTTP calls.
 *
 * <p><strong>Deletion ordering &amp; partial-failure recovery strategy:</strong>
 * <ol>
 *   <li>Snapshot owned Storage object paths in a short read-only transaction, strictly scoped to
 *       {@code userId + "/"}.</li>
 *   <li>Delete every owned document and backup archive from private Supabase Storage buckets
 *       <em>before</em> removing database or identity records. Because {@code deleteObject} is
 *       idempotent (HTTP 404 treated as already deleted) and paths remain queryable if any object
 *       deletion fails, retrying {@code DELETE /api/profile} safely finishes remaining objects.</li>
 *   <li>Delete the identity in Supabase Auth via {@link SupabaseAuthAdminService#deleteUser(UUID)}.
 *       In production PostgreSQL, removing {@code auth.users} triggers {@code ON DELETE CASCADE}
 *       across all 9 application tables. If the Admin API fails (leaving Auth + DB intact), the
 *       user retains their valid JWT and can safely retry; previously removed Storage files
 *       simply return 404 on retry.</li>
 *   <li>Run explicit FK-ordered database cleanup in a short transaction to clear any remaining rows
 *       (and provide full cleanup when running without {@code auth.users} cascades). If this
 *       post-Auth database step fails, an error is returned so the caller never receives a false
 *       success confirmation.</li>
 * </ol>
 */
@Service
public class AccountDeletionService {

    private static final Logger log = LoggerFactory.getLogger(AccountDeletionService.class);

    private final AccountDatabaseCleanupService databaseCleanupService;
    private final StorageService storageService;
    private final SupabaseAuthAdminService supabaseAuthAdminService;

    public AccountDeletionService(
            AccountDatabaseCleanupService databaseCleanupService,
            StorageService storageService,
            SupabaseAuthAdminService supabaseAuthAdminService) {
        this.databaseCleanupService = databaseCleanupService;
        this.storageService = storageService;
        this.supabaseAuthAdminService = supabaseAuthAdminService;
    }

    public void deleteAccount(UUID userId) {
        if (userId == null) {
            throw new BadRequestException("Authenticated user identity is required.");
        }

        String ownedPrefix = userId + "/";
        List<StorageObjectRef> storageTargets = databaseCleanupService.snapshotStorageTargets(userId);

        deleteOwnedStorageObjects(storageTargets, ownedPrefix);
        supabaseAuthAdminService.deleteUser(userId);

        try {
            databaseCleanupService.purgeUserRecords(userId);
        } catch (RuntimeException ex) {
            log.error("Database cleanup failed after Supabase Auth deletion for user {}", userId, ex);
            throw new AccountDeletionException(
                    HttpStatus.INTERNAL_SERVER_ERROR,
                    "Authentication account was removed, but workspace database cleanup did not complete cleanly. Please contact support.",
                    ex);
        }
    }

    private void deleteOwnedStorageObjects(List<StorageObjectRef> targets, String ownedPrefix) {
        int failedCount = 0;
        StorageException firstFailure = null;

        for (StorageObjectRef target : targets) {
            if (!target.path().startsWith(ownedPrefix) || target.path().contains("..")) {
                continue;
            }
            try {
                storageService.deleteObject(target.bucket(), target.path());
            } catch (StorageException ex) {
                failedCount++;
                if (firstFailure == null) {
                    firstFailure = ex;
                }
            }
        }

        if (firstFailure != null) {
            throw new StorageException(
                    "Failed to delete " + failedCount + " file(s) from private storage. Your account was not deleted; please retry.",
                    firstFailure);
        }
    }
}
