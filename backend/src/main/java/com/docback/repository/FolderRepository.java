package com.docback.repository;

import com.docback.entity.Folder;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface FolderRepository extends JpaRepository<Folder, UUID> {

    List<Folder> findAllByUserIdOrderByUpdatedAtDesc(UUID userId);

    Optional<Folder> findByIdAndUserId(UUID id, UUID userId);

    boolean existsByIdAndUserId(UUID id, UUID userId);

    @Query("""
            SELECT COUNT(f) > 0 FROM Folder f
            WHERE f.userId = :userId
              AND ((:parentId IS NULL AND f.parentFolderId IS NULL) OR f.parentFolderId = :parentId)
              AND LOWER(TRIM(f.name)) = LOWER(TRIM(:name))
              AND (:excludeId IS NULL OR f.id <> :excludeId)
            """)
    boolean existsDuplicateName(
            @Param("userId") UUID userId,
            @Param("parentId") UUID parentId,
            @Param("name") String name,
            @Param("excludeId") UUID excludeId);

    long countByUserId(UUID userId);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("UPDATE Folder f SET f.parentFolderId = null WHERE f.userId = :userId AND f.parentFolderId IS NOT NULL")
    int clearParentLinksByUserId(@Param("userId") UUID userId);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("DELETE FROM Folder f WHERE f.userId = :userId")
    int deleteAllByUserId(@Param("userId") UUID userId);
}
