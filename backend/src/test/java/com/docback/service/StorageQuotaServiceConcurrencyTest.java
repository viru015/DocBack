package com.docback.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.docback.entity.Profile;
import com.docback.exception.BadRequestException;
import com.docback.exception.ResourceNotFoundException;
import com.docback.repository.DocumentRepository;
import com.docback.repository.ProfileRepository;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;
import java.util.concurrent.locks.ReentrantLock;
import org.junit.jupiter.api.Test;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.SimpleTransactionStatus;

class StorageQuotaServiceConcurrencyTest {

    @Test
    void concurrentReserveAndEmptyReleaseKeepLedgerAtomicAndPreventQuotaOverrun() throws Exception {
        UUID userId = UUID.randomUUID();
        Profile profile = profile(userId, 100L);

        ReentrantLock dbRowLock = new ReentrantLock();
        ProfileRepository profileRepo = mock(ProfileRepository.class);
        DocumentRepository docRepo = mock(DocumentRepository.class);
        PlatformTransactionManager txManager = rowLockingTxManager(dbRowLock);

        when(profileRepo.findByIdForUpdate(userId)).thenReturn(Optional.of(profile));
        when(docRepo.sumFileSizeBytesByUserId(userId)).thenReturn(0L);

        StorageQuotaService quotaService = new StorageQuotaService(profileRepo, docRepo, txManager);

        // Repeat tight interleavings between empty-release and concurrent reserve
        for (int iter = 0; iter < 50; iter++) {
            StorageQuotaService.ReservationHandle initial = quotaService.reserve(userId, 60L, "Quota exceeded");

            CountDownLatch ready = new CountDownLatch(3);
            CountDownLatch go = new CountDownLatch(1);
            ExecutorService pool = Executors.newFixedThreadPool(3);
            AtomicInteger reservedSuccess = new AtomicInteger(0);
            List<StorageQuotaService.ReservationHandle> granted = Collections.synchronizedList(new ArrayList<>());

            try {
                Future<?> releaseTask = pool.submit(() -> {
                    ready.countDown();
                    await(go);
                    initial.release();
                });

                Future<?> reserveOne = pool.submit(() -> {
                    ready.countDown();
                    await(go);
                    try {
                        granted.add(quotaService.reserve(userId, 60L, "Quota exceeded"));
                        reservedSuccess.incrementAndGet();
                    } catch (BadRequestException ignored) {
                        // Expected if quota exceeded
                    }
                });

                Future<?> reserveTwo = pool.submit(() -> {
                    ready.countDown();
                    await(go);
                    try {
                        granted.add(quotaService.reserve(userId, 60L, "Quota exceeded"));
                        reservedSuccess.incrementAndGet();
                    } catch (BadRequestException ignored) {
                        // Expected if quota exceeded
                    }
                });

                assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
                go.countDown();

                releaseTask.get(5, TimeUnit.SECONDS);
                reserveOne.get(5, TimeUnit.SECONDS);
                reserveTwo.get(5, TimeUnit.SECONDS);

                // Under a 100-byte quota, at most ONE 60-byte reservation may succeed (0 if both raced before release, 1 after)
                int winners = reservedSuccess.get();
                assertThat(winners).isBetween(0, 1);
                assertThat(quotaService.getInFlightReservedBytes(userId)).isEqualTo(winners * 60L);
                assertThat(quotaService.hasActiveLedger(userId)).isEqualTo(winners > 0);

                for (StorageQuotaService.ReservationHandle h : granted) {
                    h.close();
                }
                assertThat(quotaService.getInFlightReservedBytes(userId)).isZero();
                assertThat(quotaService.hasActiveLedger(userId)).isFalse();

                // Full quota must always be cleanly available after all concurrent handles are released
                try (StorageQuotaService.ReservationHandle fullQuota =
                        quotaService.reserve(userId, 100L, "Quota exceeded")) {
                    assertThat(quotaService.getInFlightReservedBytes(userId)).isEqualTo(100L);
                }
                assertThat(quotaService.hasActiveLedger(userId)).isFalse();
            } finally {
                pool.shutdownNow();
            }
        }
    }

    @Test
    void supportsMultipleConcurrentReservationsReleasesOnRollbackAndIsolatesUsers() throws Exception {
        UUID userA = UUID.randomUUID();
        UUID userB = UUID.randomUUID();
        AtomicLong userACommitted = new AtomicLong(0L);
        AtomicLong userBCommitted = new AtomicLong(0L);

        ProfileRepository profileRepo = mock(ProfileRepository.class);
        DocumentRepository docRepo = mock(DocumentRepository.class);
        when(profileRepo.findByIdForUpdate(userA)).thenReturn(Optional.of(profile(userA, 100L)));
        when(profileRepo.findByIdForUpdate(userB)).thenReturn(Optional.of(profile(userB, 100L)));
        when(docRepo.sumFileSizeBytesByUserId(userA)).thenAnswer(inv -> userACommitted.get());
        when(docRepo.sumFileSizeBytesByUserId(userB)).thenAnswer(inv -> userBCommitted.get());

        CountDownLatch userABlockedInDb = new CountDownLatch(1);
        CountDownLatch releaseUserADb = new CountDownLatch(1);
        when(profileRepo.findByIdForUpdate(userA)).thenAnswer(inv -> {
            if (userABlockedInDb.getCount() > 0) {
                userABlockedInDb.countDown();
                releaseUserADb.await(5, TimeUnit.SECONDS);
            }
            return Optional.of(profile(userA, 100L));
        });

        StorageQuotaService quotaService = new StorageQuotaService(profileRepo, docRepo, simpleTxManager());

        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            // User A starts reserving and pauses inside DB lock; User B proceeds independently without waiting
            Future<StorageQuotaService.ReservationHandle> userAFuture =
                    pool.submit(() -> quotaService.reserve(userA, 40L, "Quota exceeded"));
            assertThat(userABlockedInDb.await(5, TimeUnit.SECONDS)).isTrue();

            StorageQuotaService.ReservationHandle userBHandle = quotaService.reserve(userB, 75L, "Quota exceeded");
            assertThat(quotaService.getInFlightReservedBytes(userB)).isEqualTo(75L);
            userBHandle.release();
            assertThat(quotaService.hasActiveLedger(userB)).isFalse();

            releaseUserADb.countDown();
            StorageQuotaService.ReservationHandle h1 = userAFuture.get(5, TimeUnit.SECONDS);
            StorageQuotaService.ReservationHandle h2 = quotaService.reserve(userA, 40L, "Quota exceeded");
            assertThat(quotaService.getInFlightReservedBytes(userA)).isEqualTo(80L);

            assertThatThrownBy(() -> quotaService.reserve(userA, 30L, "Quota exceeded"))
                    .isInstanceOf(BadRequestException.class);
            assertThat(quotaService.getInFlightReservedBytes(userA)).isEqualTo(80L);

            // Simulate DB exception causing transaction rollback during commitWithQuotaVerification
            assertThatThrownBy(() -> quotaService.commitWithQuotaVerification(
                    userA, h1, "Quota exceeded", () -> {
                        throw new IllegalStateException("Simulated DB constraint failure");
                    }))
                    .isInstanceOf(IllegalStateException.class);
            // h1 must have been released on rollback while h2 remains intact
            assertThat(quotaService.getInFlightReservedBytes(userA)).isEqualTo(40L);

            // Commit h2 cleanly and release remaining ledger
            String committed = quotaService.commitWithQuotaVerification(
                    userA, h2, "Quota exceeded", () -> {
                        userACommitted.addAndGet(40L);
                        return "ok";
                    });
            assertThat(committed).isEqualTo("ok");
            assertThat(quotaService.getInFlightReservedBytes(userA)).isZero();
            assertThat(quotaService.hasActiveLedger(userA)).isFalse();
        } finally {
            releaseUserADb.countDown();
            pool.shutdownNow();
        }
    }

    @Test
    void missingProfileThrowsResourceNotFoundWithoutSilentlyFallingBackToDefaultQuota() {
        UUID missingUser = UUID.randomUUID();
        ProfileRepository profileRepo = mock(ProfileRepository.class);
        DocumentRepository docRepo = mock(DocumentRepository.class);
        when(profileRepo.findByIdForUpdate(missingUser)).thenReturn(Optional.empty());

        StorageQuotaService quotaService = new StorageQuotaService(profileRepo, docRepo, simpleTxManager());

        assertThatThrownBy(() -> quotaService.reserve(missingUser, 50L, "Quota exceeded"))
                .isInstanceOf(ResourceNotFoundException.class)
                .hasMessageContaining("Profile not found");
        assertThat(quotaService.hasActiveLedger(missingUser)).isFalse();
    }

    private Profile profile(UUID userId, long quotaBytes) {
        Profile p = new Profile();
        p.setId(userId);
        p.setEmail("student@docback.edu");
        p.setFullName("Test Student");
        p.setStorageQuotaBytes(quotaBytes);
        return p;
    }

    private PlatformTransactionManager rowLockingTxManager(ReentrantLock lock) {
        return new PlatformTransactionManager() {
            @Override
            public org.springframework.transaction.TransactionStatus getTransaction(TransactionDefinition definition) {
                lock.lock();
                return new SimpleTransactionStatus();
            }

            @Override
            public void commit(org.springframework.transaction.TransactionStatus status) {
                if (lock.isHeldByCurrentThread()) {
                    lock.unlock();
                }
            }

            @Override
            public void rollback(org.springframework.transaction.TransactionStatus status) {
                if (lock.isHeldByCurrentThread()) {
                    lock.unlock();
                }
            }
        };
    }

    private PlatformTransactionManager simpleTxManager() {
        PlatformTransactionManager txManager = mock(PlatformTransactionManager.class);
        when(txManager.getTransaction(any(TransactionDefinition.class))).thenReturn(new SimpleTransactionStatus());
        return txManager;
    }

    private void await(CountDownLatch latch) {
        try {
            if (!latch.await(5, TimeUnit.SECONDS)) {
                throw new IllegalStateException("Timed out waiting on test latch");
            }
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException(ex);
        }
    }
}
