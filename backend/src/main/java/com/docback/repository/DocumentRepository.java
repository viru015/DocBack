package com.docback.repository;

import com.docback.entity.Document;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface DocumentRepository extends JpaRepository<Document, UUID> {

    Optional<Document> findByIdAndUserId(UUID id, UUID userId);

    List<Document> findAllByUserIdOrderByUploadedAtDesc(UUID userId);

    @Query("""
            SELECT d FROM Document d
            WHERE d.userId = :userId
              AND d.archived = false
              AND (:categoryId IS NULL OR d.categoryId = :categoryId)
              AND (:unfiledOnly = false OR d.folderId IS NULL)
              AND (:folderId IS NULL OR d.folderId = :folderId)
              AND (:tagId IS NULL OR EXISTS (
                    SELECT 1 FROM DocumentTag dt
                    WHERE dt.id.documentId = d.id
                      AND dt.id.tagId = :tagId
                      AND dt.userId = :userId
              ))
              AND (:searchPattern IS NULL
                   OR LOWER(d.title) LIKE :searchPattern
                   OR LOWER(d.fileName) LIKE :searchPattern)
            """)
    Page<Document> searchActiveDocuments(
            @Param("userId") UUID userId,
            @Param("categoryId") UUID categoryId,
            @Param("folderId") UUID folderId,
            @Param("unfiledOnly") boolean unfiledOnly,
            @Param("tagId") UUID tagId,
            @Param("searchPattern") String searchPattern,
            Pageable pageable);

    long countByUserIdAndFolderId(UUID userId, UUID folderId);

    long countByUserIdAndCategoryId(UUID userId, UUID categoryId);

    long countByUserIdAndArchivedFalse(UUID userId);

    @Query("SELECT d.folderId, COUNT(d) FROM Document d WHERE d.userId = :userId AND d.folderId IS NOT NULL GROUP BY d.folderId")
    List<Object[]> countDocumentsByFolderForUser(@Param("userId") UUID userId);

    @Query("SELECT d.categoryId, COUNT(d) FROM Document d WHERE d.userId = :userId GROUP BY d.categoryId")
    List<Object[]> countDocumentsByCategoryForUser(@Param("userId") UUID userId);

    @Query("SELECT COALESCE(SUM(d.fileSizeBytes), 0) FROM Document d WHERE d.userId = :userId")
    long sumFileSizeBytesByUserId(@Param("userId") UUID userId);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("""
            UPDATE Document d
            SET d.categoryId = :targetCategoryId
            WHERE d.userId = :userId AND d.categoryId = :sourceCategoryId
            """)
    int reassignCategory(
            @Param("userId") UUID userId,
            @Param("sourceCategoryId") UUID sourceCategoryId,
            @Param("targetCategoryId") UUID targetCategoryId);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("DELETE FROM Document d WHERE d.userId = :userId")
    int deleteAllByUserId(@Param("userId") UUID userId);
}
