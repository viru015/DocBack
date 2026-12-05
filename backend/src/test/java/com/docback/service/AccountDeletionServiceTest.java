package com.docback.service;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.docback.exception.AccountDeletionException;
import com.docback.service.AccountDatabaseCleanupService.StorageObjectRef;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.mockito.InOrder;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.http.HttpStatus;

class AccountDeletionServiceTest {

    @Test
    void enforcesStrictOrderingStorageThenAuthThenDatabaseCleanup() {
        AccountDatabaseCleanupService dbCleanup = mock(AccountDatabaseCleanupService.class);
        StorageService storage = mock(StorageService.class);
        SupabaseAuthAdminService authAdmin = mock(SupabaseAuthAdminService.class);

        UUID userId = UUID.randomUUID();
        String docPath = userId + "/doc-1/file.pdf";
        String backupPath = userId + "/bak-1/archive.zip";

        when(dbCleanup.snapshotStorageTargets(userId)).thenReturn(List.of(
                new StorageObjectRef("documents", docPath),
                new StorageObjectRef("backups", backupPath)));

        AccountDeletionService service = new AccountDeletionService(dbCleanup, storage, authAdmin);
        service.deleteAccount(userId);

        InOrder order = inOrder(dbCleanup, storage, authAdmin);
        order.verify(dbCleanup).snapshotStorageTargets(userId);
        order.verify(storage).deleteObject("documents", docPath);
        order.verify(storage).deleteObject("backups", backupPath);
        order.verify(authAdmin).deleteUser(userId);
        order.verify(dbCleanup).purgeUserRecords(userId);
    }

    @Test
    void skipsAnyStoragePathNotOwnedByUserUuidPrefix() {
        AccountDatabaseCleanupService dbCleanup = mock(AccountDatabaseCleanupService.class);
        StorageService storage = mock(StorageService.class);
        SupabaseAuthAdminService authAdmin = mock(SupabaseAuthAdminService.class);

        UUID userId = UUID.randomUUID();
        UUID otherUser = UUID.randomUUID();
        String validPath = userId + "/doc-1/owned.pdf";

        when(dbCleanup.snapshotStorageTargets(userId)).thenReturn(List.of(
                new StorageObjectRef("documents", otherUser + "/doc-2/foreign.pdf"),
                new StorageObjectRef("documents", userId + "/../" + otherUser + "/traversal.pdf"),
                new StorageObjectRef("documents", validPath)));

        AccountDeletionService service = new AccountDeletionService(dbCleanup, storage, authAdmin);
        service.deleteAccount(userId);

        verify(storage).deleteObject("documents", validPath);
        verify(storage, never()).deleteObject("documents", otherUser + "/doc-2/foreign.pdf");
        verify(storage, never()).deleteObject("documents", userId + "/../" + otherUser + "/traversal.pdf");
    }

    @Test
    void reportsErrorWithoutFalseSuccessWhenDatabaseCleanupFailsAfterAuthDeletion() {
        AccountDatabaseCleanupService dbCleanup = mock(AccountDatabaseCleanupService.class);
        StorageService storage = mock(StorageService.class);
        SupabaseAuthAdminService authAdmin = mock(SupabaseAuthAdminService.class);

        UUID userId = UUID.randomUUID();
        when(dbCleanup.snapshotStorageTargets(userId)).thenReturn(List.of());
        doThrow(new DataAccessResourceFailureException("DB connection dropped"))
                .when(dbCleanup).purgeUserRecords(userId);

        AccountDeletionService service = new AccountDeletionService(dbCleanup, storage, authAdmin);

        assertThatThrownBy(() -> service.deleteAccount(userId))
                .isInstanceOf(AccountDeletionException.class)
                .satisfies(ex -> {
                    AccountDeletionException ade = (AccountDeletionException) ex;
                    org.assertj.core.api.Assertions.assertThat(ade.getStatus())
                            .isEqualTo(HttpStatus.INTERNAL_SERVER_ERROR);
                    org.assertj.core.api.Assertions.assertThat(ade.getMessage())
                            .doesNotContain("DB connection dropped");
                });

        verify(storage, never()).deleteObject(anyString(), anyString());
        verify(authAdmin).deleteUser(userId);
    }
}
