package com.docback.service;

import com.docback.entity.Profile;
import com.docback.exception.BadRequestException;
import com.docback.exception.ResourceNotFoundException;
import com.docback.repository.DocumentRepository;
import com.docback.repository.ProfileRepository;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicLong;
import java.util.function.Supplier;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Concurrency-safe storage quota coordinator that separates short database locking/checks
 * from blocking external Supabase Storage HTTP calls.
 *
 * <p>Uses a two-phase protocol:
 * <ol>
 *   <li><strong>Reserve:</strong> In a short transaction acquiring a {@code PESSIMISTIC_WRITE} lock
 *       on the user's {@code Profile} row, verifies {@code committedBytes + inFlightReserved + bytes <= quota}
 *       and records an in-flight reservation token before releasing the DB connection.</li>
 *   <li><strong>Commit:</strong> After external Storage upload finishes, re-acquires the {@code Profile} row lock
 *       in a second short transaction, re-verifies committed capacity, executes persistence, and atomically clears
 *       the reservation upon commit (or releases via {@link ReservationHandle#close()} on failure).</li>
 * </ol>
 */
@Service
public class StorageQuotaService {

    public static final long DEFAULT_QUOTA_BYTES = 104_857_600L;

    private final ProfileRepository profileRepository;
    private final DocumentRepository documentRepository;
    private final TransactionTemplate transactionTemplate;
    private final ConcurrentHashMap<UUID, UserReservationLedger> activeReservations = new ConcurrentHashMap<>();

    public StorageQuotaService(
            ProfileRepository profileRepository,
            DocumentRepository documentRepository,
            PlatformTransactionManager transactionManager) {
        this.profileRepository = profileRepository;
        this.documentRepository = documentRepository;
        this.transactionTemplate = new TransactionTemplate(transactionManager);
    }

    /**
     * Atomically reserves {@code bytesToReserve} against the user's storage quota and releases the DB lock
     * before external Storage HTTP calls start.
     */
    public ReservationHandle reserve(UUID userId, long bytesToReserve, String exceededMessage) {
        if (bytesToReserve <= 0) {
            return ReservationHandle.noop();
        }
        UUID tokenId = UUID.randomUUID();
        transactionTemplate.executeWithoutResult(status -> {
            long quota = loadLockedUserQuota(userId);
            long committedUsed = documentRepository.sumFileSizeBytesByUserId(userId);

            // Atomically create/update per-user ledger inside CHM.compute so releaseToken() cannot evict
            // an empty ledger concurrently while another reservation is being added for the same user.
            activeReservations.compute(userId, (uid, existing) -> {
                UserReservationLedger ledger = existing != null ? existing : new UserReservationLedger();
                long inFlightOther = ledger.totalReservedBytes();
                if (committedUsed + inFlightOther + bytesToReserve > quota) {
                    throw new BadRequestException(exceededMessage);
                }
                ledger.add(tokenId, bytesToReserve);
                return ledger;
            });
        });
        return new ActiveReservation(userId, tokenId, bytesToReserve);
    }

    /**
     * Commits database changes inside a short locked transaction while re-verifying committed quota
     * bounds and releasing the in-flight reservation right before commit.
     */
    public <T> T commitWithQuotaVerification(
            UUID userId,
            ReservationHandle handle,
            String exceededMessage,
            Supplier<T> dbAction) {
        try {
            return transactionTemplate.execute(status -> {
                long reservedBytes = handle.reservedBytes();
                if (reservedBytes > 0) {
                    long quota = loadLockedUserQuota(userId);
                    long committedUsed = documentRepository.sumFileSizeBytesByUserId(userId);
                    if (committedUsed + reservedBytes > quota) {
                        throw new BadRequestException(exceededMessage);
                    }
                    if (TransactionSynchronizationManager.isSynchronizationActive()) {
                        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                            @Override
                            public void beforeCommit(boolean readOnly) {
                                // DB commit holds the Profile lock until COMMIT makes new document rows visible.
                                handle.release();
                            }
                        });
                    }
                }
                return dbAction.get();
            });
        } finally {
            handle.release();
        }
    }

    private long loadLockedUserQuota(UUID userId) {
        Profile profile = profileRepository.findByIdForUpdate(userId)
                .orElseThrow(() -> new ResourceNotFoundException("Profile not found."));
        Long quota = profile.getStorageQuotaBytes();
        if (quota == null || quota < 0L) {
            throw new BadRequestException("Account storage quota configuration is invalid.");
        }
        return quota;
    }

    private void releaseToken(UUID userId, UUID tokenId) {
        activeReservations.computeIfPresent(userId, (uid, ledger) -> {
            ledger.remove(tokenId);
            return ledger.isEmpty() ? null : ledger;
        });
    }

    public long getInFlightReservedBytes(UUID userId) {
        AtomicLong total = new AtomicLong(0L);
        activeReservations.computeIfPresent(userId, (uid, ledger) -> {
            total.set(ledger.totalReservedBytes());
            return ledger;
        });
        return total.get();
    }

    boolean hasActiveLedger(UUID userId) {
        return activeReservations.containsKey(userId);
    }

    public interface ReservationHandle extends AutoCloseable {
        long reservedBytes();

        void release();

        @Override
        default void close() {
            release();
        }

        static ReservationHandle noop() {
            return NoopReservation.INSTANCE;
        }
    }

    private enum NoopReservation implements ReservationHandle {
        INSTANCE;

        @Override
        public long reservedBytes() {
            return 0L;
        }

        @Override
        public void release() {
            // no-op
        }
    }

    private final class ActiveReservation implements ReservationHandle {
        private final UUID userId;
        private final UUID tokenId;
        private final long bytes;
        private final AtomicBoolean released = new AtomicBoolean(false);

        private ActiveReservation(UUID userId, UUID tokenId, long bytes) {
            this.userId = userId;
            this.tokenId = tokenId;
            this.bytes = bytes;
        }

        @Override
        public long reservedBytes() {
            return bytes;
        }

        @Override
        public void release() {
            if (released.compareAndSet(false, true)) {
                releaseToken(userId, tokenId);
            }
        }
    }

    private static final class UserReservationLedger {
        private final Map<UUID, Long> reservations = new HashMap<>();
        private long totalBytes = 0L;

        void add(UUID tokenId, long bytes) {
            reservations.put(tokenId, bytes);
            totalBytes += bytes;
        }

        void remove(UUID tokenId) {
            Long removed = reservations.remove(tokenId);
            if (removed != null) {
                totalBytes = Math.max(0L, totalBytes - removed);
            }
        }

        long totalReservedBytes() {
            return totalBytes;
        }

        boolean isEmpty() {
            return reservations.isEmpty();
        }
    }
}
