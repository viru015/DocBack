package com.docback.repository;

import com.docback.entity.BackupRecord;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface BackupRecordRepository extends JpaRepository<BackupRecord, UUID> {

    List<BackupRecord> findAllByUserIdOrderByCreatedAtDesc(UUID userId);

    Optional<BackupRecord> findByIdAndUserId(UUID id, UUID userId);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("""
            UPDATE BackupRecord b
            SET b.status = 'failed',
                b.errorMessage = :errorMessage
            WHERE b.status = 'processing'
              AND b.createdAt < :cutoff
            """)
    int markStaleProcessingBackupsFailed(
            @Param("cutoff") OffsetDateTime cutoff,
            @Param("errorMessage") String errorMessage);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("DELETE FROM BackupRecord b WHERE b.userId = :userId")
    int deleteAllByUserId(@Param("userId") UUID userId);
}
